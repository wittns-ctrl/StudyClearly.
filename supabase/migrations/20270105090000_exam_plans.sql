-- The exam planner: exams, their topics, and the tasks for today. Later days are not stored: they
-- are worked out from the topics' progress each time (src/lib/exam-plan.ts), which is how a plan
-- adjusts after a day off. No AI is used. Days are UTC.

-- Names typed by the learner have not been through the safety check yet. They are checked before
-- a model sees them; see topicNames() in src/lib/study-progress.ts.
alter table public.topics add column screened boolean not null default true;

create table public.exam_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  exam_on date not null,
  minutes smallint not null check (minutes in (20, 30, 45, 60, 90)),
  -- The days to study on: 0 is Sunday.
  weekdays smallint[] not null
    check (cardinality(weekdays) between 1 and 7 and weekdays <@ '{0,1,2,3,4,5,6}'),
  -- The last day whose tasks were chosen. Null after a change, to choose them again.
  planned_on date,
  created_at timestamptz not null default now()
);
create index exam_plans_user_id_idx on public.exam_plans (user_id, exam_on);

create table public.exam_plan_topics (
  plan_id uuid not null references public.exam_plans (id) on delete cascade,
  topic_id bigint not null references public.topics (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (plan_id, topic_id)
);
create index exam_plan_topics_topic_id_idx on public.exam_plan_topics (topic_id);
create index exam_plan_topics_user_id_idx on public.exam_plan_topics (user_id);

-- Today's tasks, and the finished ones of earlier days.
create table public.plan_tasks (
  id bigint generated always as identity primary key,
  plan_id uuid not null,
  topic_id bigint not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('learn', 'practise')),
  minutes smallint not null check (minutes between 1 and 90),
  done boolean not null default false,
  unique (plan_id, day, topic_id),
  -- Taking a topic out of a plan takes its tasks out too.
  foreign key (plan_id, topic_id)
    references public.exam_plan_topics (plan_id, topic_id) on delete cascade
);
create index plan_tasks_plan_topic_idx on public.plan_tasks (plan_id, topic_id);
create index plan_tasks_user_id_idx on public.plan_tasks (user_id, day);

alter table public.exam_plans enable row level security;
alter table public.exam_plan_topics enable row level security;
alter table public.plan_tasks enable row level security;
revoke all on public.exam_plans, public.exam_plan_topics, public.plan_tasks
from anon, authenticated;
grant select on public.exam_plans, public.exam_plan_topics, public.plan_tasks to authenticated;

create policy "Users can read their own exam plans"
  on public.exam_plans for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read the topics of their own plans"
  on public.exam_plan_topics for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own plan tasks"
  on public.plan_tasks for select to authenticated
  using ((select auth.uid()) = user_id);

-- Delete those of the topics that nothing uses any more, such as names typed for a deleted plan.
create function public.drop_unused_topics(p_user_id uuid, p_topic_ids bigint[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.topics t
  where t.id = any (p_topic_ids) and t.user_id = p_user_id
    and not exists (select 1 from public.exam_plan_topics where topic_id = t.id)
    and not exists (select 1 from public.quizzes where topic_id = t.id)
    and not exists (select 1 from public.card_sets where topic_id = t.id)
    and not exists (select 1 from public.topic_badges where topic_id = t.id);
$$;

-- Make a plan, or change one when p_plan_id is given. Returns {"status", "id"}:
--   ok     saved
--   limit  the user has 5 exams ahead already
--   none   the plan does not exist or is not the user's
--   empty  no topics, or more than 30
create function public.save_exam_plan(
  p_user_id uuid,
  p_plan_id uuid,
  p_name text,
  p_category text,
  p_exam_on date,
  p_minutes integer,
  p_weekdays integer[],
  p_topic_ids bigint[],
  p_new_topics text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan uuid := p_plan_id;
  subject text := p_category;
  wanted bigint[];
  dropped bigint[];
begin
  -- One at a time, so that two taps cannot pass the limit.
  perform 1 from public.profiles where id = p_user_id for update;

  if plan is null then
    if (
      select count(*) from public.exam_plans
      where user_id = p_user_id and exam_on >= public.utc_today()
    ) >= 5 then
      return jsonb_build_object('status', 'limit');
    end if;
  else
    -- The subject stays: the topics belong to it.
    select category into subject from public.exam_plans
    where id = plan and user_id = p_user_id for update;
    if not found then return jsonb_build_object('status', 'none'); end if;
  end if;

  select array_agg(distinct id) into wanted from (
    select id from public.topics
    where user_id = p_user_id and category = subject and id = any (p_topic_ids)
    union all
    select t.id from public.topics t
    join unnest(p_new_topics) as typed (name) on lower(t.name) = lower(typed.name)
    where t.user_id = p_user_id and t.category = subject
  ) known;
  -- Counted before anything is written.
  if (
    select coalesce(cardinality(wanted), 0) + count(distinct lower(typed.name))
    from unnest(p_new_topics) as typed (name)
    where not exists (
      select 1 from public.topics t
      where t.user_id = p_user_id and t.category = subject and lower(t.name) = lower(typed.name)
    )
  ) not between 1 and 30 then
    return jsonb_build_object('status', 'empty');
  end if;

  insert into public.topics (user_id, category, name, screened)
  select p_user_id, subject, typed.name, false from unnest(p_new_topics) as typed (name)
  on conflict do nothing;
  select coalesce(wanted, '{}') || coalesce(array_agg(t.id), '{}') into wanted
  from public.topics t
  where t.user_id = p_user_id and t.category = subject
    and lower(t.name) in (select lower(typed.name) from unnest(p_new_topics) as typed (name));

  if plan is null then
    insert into public.exam_plans (user_id, name, category, exam_on, minutes, weekdays)
    values (p_user_id, p_name, subject, p_exam_on, p_minutes, p_weekdays)
    returning id into plan;
  else
    update public.exam_plans
    set name = p_name, exam_on = p_exam_on, minutes = p_minutes, weekdays = p_weekdays,
        planned_on = null
    where id = plan;
    delete from public.plan_tasks where plan_id = plan and not done;
    with gone as (
      delete from public.exam_plan_topics
      where plan_id = plan and topic_id <> all (wanted)
      returning topic_id
    )
    select array_agg(topic_id) into dropped from gone;
  end if;

  insert into public.exam_plan_topics (plan_id, topic_id, user_id)
  select distinct plan, topic, p_user_id from unnest(wanted) as list (topic)
  on conflict do nothing;
  perform public.drop_unused_topics(p_user_id, dropped);
  return jsonb_build_object('status', 'ok', 'id', plan);
end;
$$;

create function public.delete_exam_plan(p_user_id uuid, p_plan_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  dropped bigint[];
begin
  select array_agg(topic_id) into dropped
  from public.exam_plan_topics where plan_id = p_plan_id and user_id = p_user_id;
  delete from public.exam_plans where id = p_plan_id and user_id = p_user_id;
  if not found then return false; end if;
  perform public.drop_unused_topics(p_user_id, dropped);
  return true;
end;
$$;

-- Keep today's tasks: [{"topicId", "kind", "minutes"}]. Only the first call of a day does anything,
-- so the list stays the same all day. Returns the day's tasks.
create function public.set_plan_day(p_user_id uuid, p_plan_id uuid, p_day date, p_tasks jsonb)
returns setof public.plan_tasks
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.exam_plans set planned_on = p_day
  where id = p_plan_id and user_id = p_user_id and p_day = public.utc_today()
    and planned_on is distinct from p_day;
  if found then
    -- What was not done is planned again, so its old task is not needed.
    delete from public.plan_tasks where plan_id = p_plan_id and day < p_day and not done;
    insert into public.plan_tasks (plan_id, topic_id, user_id, day, kind, minutes)
    select p_plan_id, t.topic_id, p_user_id, p_day, task ->> 'kind', (task ->> 'minutes')::smallint
    from jsonb_array_elements(p_tasks) with ordinality as list (task, place)
    join public.exam_plan_topics t
      on t.plan_id = p_plan_id and t.topic_id = (task ->> 'topicId')::bigint
    order by place
    on conflict do nothing;
  end if;
  return query select * from public.plan_tasks
  where plan_id = p_plan_id and user_id = p_user_id and day = p_day order by id;
end;
$$;

-- Tick or untick one of today's tasks.
create function public.set_plan_task(p_user_id uuid, p_task_id bigint, p_done boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.plan_tasks set done = p_done
  where id = p_task_id and user_id = p_user_id and day = public.utc_today();
  return found;
end;
$$;

-- Tick today's tasks on a topic, after its quiz or the last of its cards.
create function public.tick_plan_tasks(p_user_id uuid, p_topic_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.plan_tasks set done = true
  where user_id = p_user_id and topic_id = p_topic_id and day = public.utc_today() and not done;
$$;

create or replace function public.on_quiz_finished()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  topic bigint := (select topic_id from public.quizzes where id = new.quiz_id);
begin
  perform public.record_practice(new.user_id, topic, jsonb_array_length(new.answers));
  perform public.tick_plan_tasks(new.user_id, topic);
  return null;
end;
$$;

create or replace function public.on_card_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  topic bigint := (select topic_id from public.flashcards where id = new.card_id);
begin
  perform public.record_practice(new.user_id, topic, 1);
  if not exists (
    select 1 from public.flashcards where topic_id = topic and due_on <= public.utc_today()
  ) then
    perform public.tick_plan_tasks(new.user_id, topic);
  end if;
  return null;
end;
$$;

revoke execute on function
  public.drop_unused_topics(uuid, bigint[]),
  public.save_exam_plan(uuid, uuid, text, text, date, integer, integer[], bigint[], text[]),
  public.delete_exam_plan(uuid, uuid),
  public.set_plan_day(uuid, uuid, date, jsonb),
  public.set_plan_task(uuid, bigint, boolean),
  public.tick_plan_tasks(uuid, bigint)
from public, anon, authenticated;
grant execute on function
  public.save_exam_plan(uuid, uuid, text, text, date, integer, integer[], bigint[], text[]),
  public.delete_exam_plan(uuid, uuid),
  public.set_plan_day(uuid, uuid, date, jsonb),
  public.set_plan_task(uuid, bigint, boolean)
to service_role;
