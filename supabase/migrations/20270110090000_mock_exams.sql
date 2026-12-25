-- Mock exams: 10 or 20 questions on topics that the learner chose, with an optional clock, marked
-- at the end. Each topic's result joins the progress map. All of it goes with the account.

create table public.mock_exams (
  -- Chosen by the browser, so asking twice makes one exam.
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  length smallint not null check (length in (10, 20)),
  -- See MockQuestion in src/lib/mock-exam.ts. Null while the exam is being written.
  questions jsonb check (
    jsonb_typeof(questions) = 'array' and char_length(questions::text) <= 120000
  ),
  -- How many questions it used, and on which day, to give them back if writing fails.
  cost smallint not null check (cost between 1 and 10),
  counted_on date not null,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- When the learner began to answer, and whether the clock is on.
  begun_at timestamptz,
  timed boolean not null default false,
  -- Saved while the learner works: a choice's number, words, or null.
  answers jsonb check (char_length(answers::text) <= 30000),
  marking_at timestamptz,
  -- [{"correct", "note", "byAi"}]
  marks jsonb check (char_length(marks::text) <= 30000),
  -- Questions that the learner marked as right against the AI. They change no score.
  own_marks smallint[] not null default '{}',
  score smallint,
  total smallint,
  finished_at timestamptz,
  check (score between 0 and total),
  check (
    (finished_at is null) = (marks is null) and (finished_at is null) = (score is null)
    and (finished_at is null or answers is not null)
  )
);
create index mock_exams_user_id_idx on public.mock_exams (user_id, created_at desc);

-- The topics of an exam, with their results once it is marked.
create table public.mock_exam_topics (
  mock_id uuid not null references public.mock_exams (id) on delete cascade,
  topic_id bigint not null references public.topics (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  score smallint not null default 0,
  total smallint not null default 0,
  primary key (mock_id, topic_id),
  check (score between 0 and total)
);
create index mock_exam_topics_topic_id_idx on public.mock_exam_topics (topic_id);
create index mock_exam_topics_user_id_idx on public.mock_exam_topics (user_id);

alter table public.mock_exams enable row level security;
alter table public.mock_exam_topics enable row level security;
revoke all on public.mock_exams, public.mock_exam_topics from anon, authenticated;
grant select on public.mock_exams, public.mock_exam_topics to authenticated;

create policy "Users can read their own mock exams"
  on public.mock_exams for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read the topics of their own mock exams"
  on public.mock_exam_topics for select to authenticated
  using ((select auth.uid()) = user_id);

-- Reserve an exam and count its questions. Returns a status:
--   ok     the caller should write the exam now
--   ready  it is already written
--   busy   it is being written by another request
--   limit  the user has too few questions left today
--   none   a topic, or the exam, is not the user's
create function public.begin_mock_exam(
  p_user_id uuid,
  p_mock_id uuid,
  p_category text,
  p_length integer,
  p_topic_ids bigint[],
  p_cost integer,
  p_question_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  exam public.mock_exams%rowtype;
begin
  -- One at a time, so that a second tap finds the first one's exam.
  perform 1 from public.profiles where id = p_user_id for update;

  select * into exam from public.mock_exams where id = p_mock_id for update;
  if found then
    if exam.user_id <> p_user_id then return 'none'; end if;
    if exam.questions is not null then return 'ready'; end if;
    -- One that never finished can be taken over. It was counted the first time.
    if exam.started_at > now() - interval '2 minutes' then return 'busy'; end if;
    update public.mock_exams set started_at = now() where id = p_mock_id;
    return 'ok';
  end if;

  if cardinality(p_topic_ids) = 0 or cardinality(p_topic_ids) <> (
    select count(*) from public.topics
    where user_id = p_user_id and category = p_category and id = any (p_topic_ids)
  ) then
    return 'none';
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set questions = questions + p_cost
  where user_id = p_user_id and day = public.utc_today()
    and questions + p_cost <= p_question_limit;
  if not found then return 'limit'; end if;

  insert into public.mock_exams (id, user_id, category, length, cost, counted_on)
  values (p_mock_id, p_user_id, p_category, p_length, p_cost, public.utc_today());
  insert into public.mock_exam_topics (mock_id, topic_id, user_id)
  select p_mock_id, topic, p_user_id from unnest(p_topic_ids) as list (topic);
  return 'ok';
end;
$$;

-- Safe to repeat: an exam that is already written stays as it is.
create function public.save_mock_exam(p_mock_id uuid, p_questions jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.mock_exams set questions = p_questions
  where id = p_mock_id and questions is null;
$$;

-- Drop an exam that could not be written, and give its questions back.
create function public.cancel_mock_exam(p_mock_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with dropped as (
    delete from public.mock_exams where id = p_mock_id and questions is null
    returning user_id, counted_on, cost
  )
  update public.daily_usage usage set questions = greatest(usage.questions - dropped.cost, 0)
  from dropped
  where usage.user_id = dropped.user_id and usage.day = dropped.counted_on;
$$;

-- Begin to answer, with or without the clock, or turn the clock off later. It cannot be turned on
-- again, and beginning twice does not start it again.
create function public.set_mock_clock(p_user_id uuid, p_mock_id uuid, p_timed boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mock_exams
  set timed = p_timed and (begun_at is null or timed), begun_at = coalesce(begun_at, now())
  where id = p_mock_id and user_id = p_user_id and questions is not null and finished_at is null;
  return found;
end;
$$;

-- Keep the answers so far. Nothing changes once the exam is handed in.
create function public.save_mock_answers(p_user_id uuid, p_mock_id uuid, p_answers jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mock_exams set answers = p_answers
  where id = p_mock_id and user_id = p_user_id and begun_at is not null
    and marking_at is null and finished_at is null;
  return found;
end;
$$;

-- Hand in: keep the answers and reserve the marking, so that two taps are marked once. Returns
-- ok, busy, done (it is marked already) or none.
create function public.begin_mock_marking(p_user_id uuid, p_mock_id uuid, p_answers jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  exam public.mock_exams%rowtype;
begin
  select * into exam from public.mock_exams
  where id = p_mock_id and user_id = p_user_id and begun_at is not null
  for update;
  if not found then return 'none'; end if;
  if exam.finished_at is not null then return 'done'; end if;
  if exam.marking_at > now() - interval '2 minutes' then return 'busy'; end if;
  update public.mock_exams set answers = p_answers, marking_at = now() where id = p_mock_id;
  return 'ok';
end;
$$;

-- Marking failed: the learner can try again, or change an answer.
create function public.cancel_mock_marking(p_mock_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.mock_exams set marking_at = null where id = p_mock_id and finished_at is null;
$$;

-- Save the marks, and the result of each topic: [{"topicId", "score", "total", "answered"}].
-- Safe to repeat: the first result stays.
create function public.finish_mock_exam(
  p_mock_id uuid,
  p_answers jsonb,
  p_marks jsonb,
  p_score integer,
  p_total integer,
  p_topics jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  item record;
begin
  update public.mock_exams
  set answers = p_answers, marks = p_marks, score = p_score, total = p_total, finished_at = now()
  where id = p_mock_id and finished_at is null and begun_at is not null
  returning user_id into owner;
  if not found then return; end if;

  update public.mock_exam_topics t set score = r.score, total = r.total
  from jsonb_to_recordset(p_topics) as r ("topicId" bigint, score smallint, total smallint)
  where t.mock_id = p_mock_id and t.topic_id = r."topicId";

  for item in
    select r."topicId" as topic, r.answered
    from jsonb_to_recordset(p_topics) as r ("topicId" bigint, answered integer)
    join public.mock_exam_topics t on t.mock_id = p_mock_id and t.topic_id = r."topicId"
    where r.answered > 0
  loop
    perform public.record_practice(owner, item.topic, item.answered);
    perform public.tick_plan_tasks(owner, item.topic);
  end loop;
end;
$$;

-- "I think this is right", for an answer that the AI marked as wrong. Kept beside the score.
create function public.set_mock_own_mark(
  p_user_id uuid,
  p_mock_id uuid,
  p_question integer,
  p_on boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mock_exams
  set own_marks = array_remove(own_marks, p_question::smallint)
    || case when p_on then array[p_question::smallint] else '{}'::smallint[] end
  where id = p_mock_id and user_id = p_user_id
    and marks -> p_question @> '{"correct": false, "byAi": true}';
  return found;
end;
$$;

revoke execute on function
  public.begin_mock_exam(uuid, uuid, text, integer, bigint[], integer, integer),
  public.save_mock_exam(uuid, jsonb),
  public.cancel_mock_exam(uuid),
  public.set_mock_clock(uuid, uuid, boolean),
  public.save_mock_answers(uuid, uuid, jsonb),
  public.begin_mock_marking(uuid, uuid, jsonb),
  public.cancel_mock_marking(uuid),
  public.finish_mock_exam(uuid, jsonb, jsonb, integer, integer, jsonb),
  public.set_mock_own_mark(uuid, uuid, integer, boolean)
from public, anon, authenticated;
grant execute on function
  public.begin_mock_exam(uuid, uuid, text, integer, bigint[], integer, integer),
  public.save_mock_exam(uuid, jsonb),
  public.cancel_mock_exam(uuid),
  public.set_mock_clock(uuid, uuid, boolean),
  public.save_mock_answers(uuid, uuid, jsonb),
  public.begin_mock_marking(uuid, uuid, jsonb),
  public.cancel_mock_marking(uuid),
  public.finish_mock_exam(uuid, jsonb, jsonb, integer, integer, jsonb),
  public.set_mock_own_mark(uuid, uuid, integer, boolean)
to service_role;

-- The two functions below are as before, and now know about mock exams.

create or replace function public.drop_unused_topics(p_user_id uuid, p_topic_ids bigint[])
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
    and not exists (select 1 from public.mock_exam_topics where topic_id = t.id)
    and not exists (select 1 from public.topic_badges where topic_id = t.id);
$$;

-- A topic's level, as in 20270104090000_progress.sql, also counting mock exams.
create or replace function public.topic_progress(p_user_id uuid, p_topic_id bigint default null)
returns table (
  topic_id bigint,
  name text,
  category text,
  level text,
  quiz_score integer,
  cards integer,
  cards_known integer,
  cards_due integer,
  good_days integer,
  last_studied date,
  -- The quiz to take next: one never taken, or else the weakest.
  quiz_id uuid,
  quiz_taken_on date
)
language sql
stable
security invoker
set search_path = ''
as $$
  with mine as (
    select t.id, t.name, t.category from public.topics t
    where t.user_id = p_user_id and (p_topic_id is null or t.id = p_topic_id)
  ),
  attempts as (
    select
      q.topic_id, a.quiz_id, a.finished_at, a.score::numeric / a.total as ratio,
      (a.finished_at at time zone 'utc')::date as day
    from public.quiz_attempts a
    join public.quizzes q on q.id = a.quiz_id
    join mine on mine.id = q.topic_id
    where a.finished_at is not null and a.total > 0
  ),
  latest as (
    select distinct on (quiz_id) * from attempts order by quiz_id, finished_at desc
  ),
  mock as (
    select
      r.topic_id, e.finished_at, r.score, r.total,
      (e.finished_at at time zone 'utc')::date as day
    from public.mock_exam_topics r
    join public.mock_exams e on e.id = r.mock_id
    join mine on mine.id = r.topic_id
    where e.finished_at is not null and r.total > 0
  ),
  -- The latest mock exam counts with the quizzes until a quiz on the topic is taken after it, so
  -- that a quiz can always repair a weak exam.
  latest_mock as (
    select distinct on (m.topic_id) m.* from mock m
    where not exists (
      select 1 from attempts a where a.topic_id = m.topic_id and a.finished_at > m.finished_at
    )
    order by m.topic_id, m.finished_at desc
  ),
  -- Each quiz weighs the same, and an exam weighs as much as the questions it had on the topic.
  quiz as (
    select r.topic_id, sum(r.ratio * r.weight) / sum(r.weight) as score
    from (
      select l.topic_id, l.ratio, 5 as weight from latest l
      union all
      select m.topic_id, m.score::numeric / m.total, m.total from latest_mock m
    ) r
    group by r.topic_id
  ),
  next_quiz as (
    select distinct on (q.topic_id) q.topic_id, q.id, l.day
    from public.quizzes q
    join mine on mine.id = q.topic_id
    left join latest l on l.quiz_id = q.id
    where q.questions is not null
    order by q.topic_id, l.ratio nulls first, l.finished_at, q.created_at
  ),
  card as (
    select
      f.topic_id, count(*) as total,
      count(*) filter (where f.interval_days >= 5) as known,
      count(*) filter (where f.due_on <= (now() at time zone 'utc')::date) as due,
      count(*) filter (where f.reviews > 0 and f.interval_days = 0) as forgotten
    from public.flashcards f join mine on mine.id = f.topic_id
    group by f.topic_id
  ),
  study as (
    select a.topic_id, a.day, a.ratio >= 0.8 as good from attempts a
    union all
    -- One or two exam questions are too few to call it a good day.
    select m.topic_id, m.day, m.total >= 3 and m.score >= 0.8 * m.total from mock m
    union all
    -- With cards, a good day needs three remembered.
    select
      f.topic_id, (r.created_at at time zone 'utc')::date,
      count(distinct f.id) filter (where r.rating in ('good', 'easy')) >= 3
    from public.card_reviews r
    join public.flashcards f on f.id = r.card_id
    join mine on mine.id = f.topic_id
    group by 1, 2
  ),
  days as (
    select s.topic_id, count(distinct s.day) filter (where s.good) as good, max(s.day) as latest
    from study s group by s.topic_id
  )
  select
    m.id, m.name, m.category,
    case
      when days.latest is null then 'new'
      when days.good >= 2
        and case
          when quiz.score is null then card.known >= 0.8 * card.total
          else quiz.score >= 0.8 and coalesce(card.forgotten <= 0.2 * card.total, true)
        end
      then 'strong'
      else 'learning'
    end,
    round(quiz.score * 100)::integer,
    coalesce(card.total, 0)::integer,
    coalesce(card.known, 0)::integer,
    coalesce(card.due, 0)::integer,
    coalesce(days.good, 0)::integer,
    days.latest,
    next_quiz.id,
    next_quiz.day
  from mine m
  left join quiz on quiz.topic_id = m.id
  left join card on card.topic_id = m.id
  left join days on days.topic_id = m.id
  left join next_quiz on next_quiz.topic_id = m.id
  -- A topic is left behind when its cards are deleted and it has no quiz.
  where card.total > 0 or next_quiz.id is not null or days.latest is not null;
$$;
