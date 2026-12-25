-- The essay coach. The learner writes; the AI only asks questions, puts the learner's own ideas in
-- order and gives feedback. Essays are private and go with the account.

create table public.essays (
  -- Chosen by the browser, so that saving a new essay twice makes one.
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_]{1,20}$'),
  -- The task: the essay question.
  question text not null check (char_length(question) between 1 and 1000),
  draft text not null default '' check (char_length(draft) <= 12000),
  -- The coach's questions: ["..."]. Null until the learner asks for help with the plan.
  plan_questions jsonb check (char_length(plan_questions::text) <= 4000),
  -- The learner's answers to them, in the same order.
  plan_answers text[] not null default '{}',
  -- The learner's ideas in an order; see EssayPart in src/lib/essay.ts.
  plan_order jsonb check (char_length(plan_order::text) <= 40000),
  -- While the questions are being written, and the day they were counted.
  plan_started_at timestamptz,
  plan_counted_on date,
  -- Changes with every save, so that an old copy on another screen cannot replace newer text.
  version uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index essays_user_id_idx on public.essays (user_id, updated_at desc);

-- The latest feedback on an essay, and for a moment the one being written.
create table public.essay_feedback (
  id uuid primary key default gen_random_uuid(),
  essay_id uuid not null references public.essays (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- What it is about, to compare the next draft with.
  question text not null,
  draft text not null,
  -- See EssayFeedback in src/lib/essay.ts. Null while it is being written.
  feedback jsonb check (char_length(feedback::text) <= 40000),
  -- The day it was counted, to give the question back if writing fails.
  counted_on date not null,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index essay_feedback_essay_id_idx on public.essay_feedback (essay_id);
create index essay_feedback_user_id_idx on public.essay_feedback (user_id);

alter table public.essays enable row level security;
alter table public.essay_feedback enable row level security;
revoke all on public.essays, public.essay_feedback from anon, authenticated;
grant select, delete on public.essays to authenticated;
grant select on public.essay_feedback to authenticated;

create policy "Users can read their own essays"
  on public.essays for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can delete their own essays"
  on public.essays for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own essay feedback"
  on public.essay_feedback for select to authenticated
  using ((select auth.uid()) = user_id);

-- Adds or changes an essay. Works like save_note(), with the same results. p_copy_of is the essay
-- whose words are kept as a new one, so that its plan comes along.
create function public.save_essay(
  p_user_id uuid,
  p_essay_id uuid,
  p_is_new boolean,
  p_known uuid[],
  p_version uuid,
  p_kind text,
  p_question text,
  p_draft text,
  p_answers text[],
  p_copy_of uuid,
  p_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  essay public.essays%rowtype;
begin
  select * into essay from public.essays
  where id = p_essay_id and user_id = p_user_id for update;
  if found then
    if essay.version = p_version then
      return 'ok';
    end if;
    if essay.version <> all (p_known) then
      return 'changed';
    end if;
    update public.essays
    set kind = p_kind, question = p_question, draft = p_draft, plan_answers = p_answers,
        version = p_version, updated_at = now()
    where id = p_essay_id;
    return 'ok';
  end if;
  if not p_is_new then
    return 'gone';
  end if;

  perform pg_advisory_xact_lock(hashtext('essays'), hashtext(p_user_id::text));
  if (select count(*) from public.essays where user_id = p_user_id) >= p_limit then
    return 'limit';
  end if;
  insert into public.essays (
    id, user_id, kind, question, draft, plan_answers, version, plan_questions, plan_order
  )
  select p_essay_id, p_user_id, p_kind, p_question, p_draft, p_answers, p_version,
    source.plan_questions, source.plan_order
  from (values (1)) as one
  left join public.essays source on source.id = p_copy_of and source.user_id = p_user_id
  on conflict do nothing;
  if found then
    return 'ok';
  end if;
  -- A second request for the same essay arrived first.
  return case
    when exists (select 1 from public.essays where id = p_essay_id and user_id = p_user_id)
    then 'changed' else 'gone'
  end;
end;
$$;

-- Count one question. False when none are left today.
create function public.count_question(p_user_id uuid, p_question_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set questions = questions + 1
  where user_id = p_user_id and day = public.utc_today() and questions < p_question_limit;
  return found;
end;
$$;

-- Reserve the planning questions of an essay and count them as a question. Returns:
--   ok     the caller should write them now
--   ready  they are there already
--   busy   another request is writing them
--   limit  the user has no questions left today
--   none   the essay does not exist, or is not the user's
create function public.begin_essay_plan(
  p_user_id uuid,
  p_essay_id uuid,
  p_question_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  essay public.essays%rowtype;
begin
  -- The lock makes a second tap wait for the first.
  select * into essay from public.essays
  where id = p_essay_id and user_id = p_user_id for update;
  if not found then
    return 'none';
  end if;
  if essay.plan_questions is not null then
    return 'ready';
  end if;
  if essay.plan_started_at > now() - interval '2 minutes' then
    return 'busy';
  end if;
  -- One that never finished can be taken over. It was counted the first time.
  if essay.plan_started_at is null then
    if not public.count_question(p_user_id, p_question_limit) then
      return 'limit';
    end if;
    update public.essays set plan_counted_on = public.utc_today() where id = p_essay_id;
  end if;
  update public.essays set plan_started_at = now() where id = p_essay_id;
  return 'ok';
end;
$$;

create function public.save_essay_plan(p_essay_id uuid, p_questions jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.essays set plan_questions = p_questions, plan_started_at = null
  where id = p_essay_id and plan_questions is null;
$$;

-- Planning questions that could not be written. p_refund gives the question back, which is for
-- failures of ours; after a refused text it stays counted.
create function public.cancel_essay_plan(p_essay_id uuid, p_refund boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  with stopped as (
    update public.essays essay set plan_started_at = null
    from (select id, plan_counted_on from public.essays where id = p_essay_id for update) before
    where essay.id = before.id and essay.plan_questions is null
      and essay.plan_started_at is not null
    returning essay.user_id, before.plan_counted_on as counted_on
  )
  update public.daily_usage usage set questions = usage.questions - 1
  from stopped
  where p_refund
    and usage.user_id = stopped.user_id
    and usage.day = stopped.counted_on
    and usage.questions > 0;
$$;

-- The learner's ideas in an order. False if the essay is gone.
create function public.save_essay_order(p_user_id uuid, p_essay_id uuid, p_order jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.essays set plan_order = p_order where id = p_essay_id and user_id = p_user_id;
  return found;
end;
$$;

-- Reserve feedback on the draft as it is saved now, and count it as a question. Returns
-- {"status", "id"}, with the statuses of begin_essay_plan(). "ready" means that this same draft
-- has its feedback already.
create function public.begin_essay_feedback(
  p_user_id uuid,
  p_essay_id uuid,
  p_question_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  essay public.essays%rowtype;
  latest public.essay_feedback%rowtype;
begin
  select * into essay from public.essays
  where id = p_essay_id and user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  -- One that is being written comes first.
  select * into latest from public.essay_feedback
  where essay_id = p_essay_id
  order by feedback is null desc, created_at desc limit 1;
  if latest.id is not null and latest.feedback is null then
    if latest.started_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'busy');
    end if;
    -- One that never finished can be taken over. It was counted the first time.
    update public.essay_feedback
    set started_at = now(), question = essay.question, draft = essay.draft
    where id = latest.id;
    return jsonb_build_object('status', 'ok', 'id', latest.id);
  end if;
  if latest.draft = essay.draft and latest.question = essay.question then
    return jsonb_build_object('status', 'ready', 'id', latest.id);
  end if;

  if not public.count_question(p_user_id, p_question_limit) then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.essay_feedback (essay_id, user_id, question, draft, counted_on)
  values (p_essay_id, p_user_id, essay.question, essay.draft, public.utc_today())
  returning * into latest;
  return jsonb_build_object('status', 'ok', 'id', latest.id);
end;
$$;

-- Safe to repeat. Only the latest feedback is kept.
create function public.save_essay_feedback(p_feedback_id uuid, p_feedback jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  essay uuid;
begin
  update public.essay_feedback set feedback = p_feedback, created_at = now()
  where id = p_feedback_id and feedback is null
  returning essay_id into essay;
  delete from public.essay_feedback where essay_id = essay and id <> p_feedback_id;
end;
$$;

-- Feedback that could not be written. p_refund as in cancel_essay_plan().
create function public.cancel_essay_feedback(p_feedback_id uuid, p_refund boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  with dropped as (
    delete from public.essay_feedback where id = p_feedback_id and feedback is null
    returning user_id, counted_on
  )
  update public.daily_usage usage set questions = usage.questions - 1
  from dropped
  where p_refund
    and usage.user_id = dropped.user_id
    and usage.day = dropped.counted_on
    and usage.questions > 0;
$$;

revoke execute on function
  public.save_essay(uuid, uuid, boolean, uuid[], uuid, text, text, text, text[], uuid, integer),
  public.count_question(uuid, integer),
  public.begin_essay_plan(uuid, uuid, integer),
  public.save_essay_plan(uuid, jsonb),
  public.cancel_essay_plan(uuid, boolean),
  public.save_essay_order(uuid, uuid, jsonb),
  public.begin_essay_feedback(uuid, uuid, integer),
  public.save_essay_feedback(uuid, jsonb),
  public.cancel_essay_feedback(uuid, boolean)
from public, anon, authenticated;
-- Only the server calls these, with the secret key.
grant execute on function
  public.save_essay(uuid, uuid, boolean, uuid[], uuid, text, text, text, text[], uuid, integer),
  public.begin_essay_plan(uuid, uuid, integer),
  public.save_essay_plan(uuid, jsonb),
  public.cancel_essay_plan(uuid, boolean),
  public.save_essay_order(uuid, uuid, jsonb),
  public.begin_essay_feedback(uuid, uuid, integer),
  public.save_essay_feedback(uuid, jsonb),
  public.cancel_essay_feedback(uuid, boolean)
to service_role;
