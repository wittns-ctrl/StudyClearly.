-- Quiz me: five questions made from an answer, and the learner's results. Quizzes are kept when
-- their chat is deleted, because they feed the learner's progress. All of it goes with the account.

-- What a learner is studying, named by the AI, such as "Quadratic equations".
create table public.topics (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index topics_one_name_per_subject_idx
  on public.topics (user_id, category, lower(name));

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The answer it was made from. One quiz for each answer.
  message_id bigint unique references public.messages (id) on delete set null,
  topic_id bigint references public.topics (id) on delete set null,
  -- See QuizQuestion in src/lib/quiz.ts. Null while the quiz is being written.
  questions jsonb check (
    jsonb_typeof(questions) = 'array' and char_length(questions::text) <= 40000
  ),
  -- The day it was counted, to give the question back if writing fails.
  counted_on date not null,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index quizzes_user_id_idx on public.quizzes (user_id, created_at desc);
create index quizzes_topic_id_idx on public.quizzes (topic_id);

create table public.quiz_attempts (
  -- Chosen by the browser, so saving twice changes nothing.
  id uuid primary key,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The AI's marks for short answers, by question number: {"3": {"answer", "correct", "note"}}.
  marks jsonb not null default '{}',
  -- Every answer, once finished: [{"answer", "correct"}].
  answers jsonb check (char_length(answers::text) <= 20000),
  score smallint,
  total smallint,
  -- "Explain what I got wrong", kept so that it is written once.
  review text check (char_length(review) <= 20000),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  check (score between 0 and total),
  check ((finished_at is null) = (score is null) and (finished_at is null) = (answers is null))
);
create index quiz_attempts_quiz_id_idx on public.quiz_attempts (quiz_id);
create index quiz_attempts_user_id_idx on public.quiz_attempts (user_id, finished_at desc);

alter table public.topics enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_attempts enable row level security;
revoke all on public.topics, public.quizzes, public.quiz_attempts from anon, authenticated;
grant select on public.topics, public.quizzes, public.quiz_attempts to authenticated;

create policy "Users can read their own topics"
  on public.topics for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own quizzes"
  on public.quizzes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own quiz attempts"
  on public.quiz_attempts for select to authenticated
  using ((select auth.uid()) = user_id);

-- Marking short answers and explaining mistakes, which have their own daily limit.
alter table public.daily_usage add column study_tools integer not null default 0;

-- Reserve a quiz for an answer and count it as a question. Returns {"status", "id"}:
--   ok     the caller should write the quiz now
--   ready  it is already written
--   busy   it is being written by another request
--   limit  the user has no questions left today
--   none   the answer does not exist, is not the user's, or was a refusal
create function public.begin_quiz(p_user_id uuid, p_message_id bigint, p_question_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  quiz public.quizzes%rowtype;
begin
  -- The lock makes a second tap wait for the first.
  perform 1
  from public.messages m join public.chats c on c.id = m.chat_id
  where m.id = p_message_id
    and c.user_id = p_user_id
    and m.role = 'assistant'
    and cardinality(m.links) > 0
  for update of m;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;

  select * into quiz from public.quizzes where message_id = p_message_id;
  if found then
    if quiz.questions is not null then
      return jsonb_build_object('status', 'ready', 'id', quiz.id);
    end if;
    -- One that never finished can be taken over. It was counted the first time.
    if quiz.started_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'busy');
    end if;
    update public.quizzes set started_at = now() where id = quiz.id;
    return jsonb_build_object('status', 'ok', 'id', quiz.id);
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set questions = questions + 1
  where user_id = p_user_id and day = public.utc_today() and questions < p_question_limit;
  if not found then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.quizzes (user_id, message_id, counted_on)
  values (p_user_id, p_message_id, public.utc_today())
  returning * into quiz;
  return jsonb_build_object('status', 'ok', 'id', quiz.id);
end;
$$;

-- Safe to repeat: a quiz that is already written stays as it is.
create function public.save_quiz(
  p_quiz_id uuid,
  p_category text,
  p_topic text,
  p_questions jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  topic bigint;
begin
  select user_id into owner from public.quizzes
  where id = p_quiz_id and questions is null
  for update;
  if not found then
    return;
  end if;

  insert into public.topics (user_id, category, name) values (owner, p_category, p_topic)
  on conflict do nothing;
  select id into topic from public.topics
  where user_id = owner and category = p_category and lower(name) = lower(p_topic);

  update public.quizzes set questions = p_questions, topic_id = topic where id = p_quiz_id;
end;
$$;

-- Drop a quiz that could not be written, and give the question back.
create function public.cancel_quiz(p_quiz_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with dropped as (
    delete from public.quizzes where id = p_quiz_id and questions is null
    returning user_id, counted_on
  )
  update public.daily_usage usage set questions = usage.questions - 1
  from dropped
  where usage.user_id = dropped.user_id
    and usage.day = dropped.counted_on
    and usage.questions > 0;
$$;

-- Count one use of a study tool. False when none are left today.
create function public.use_study_tool(p_user_id uuid, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set study_tools = study_tools + 1
  where user_id = p_user_id and day = public.utc_today() and study_tools < p_limit;
  return found;
end;
$$;

-- Give it back when the AI failed.
create function public.refund_study_tool(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.daily_usage set study_tools = study_tools - 1
  where user_id = p_user_id and day = public.utc_today() and study_tools > 0;
$$;

-- Find or start a learner's unfinished attempt. Null if it is not theirs, is finished, or the
-- quiz already has 100 attempts.
create function public.open_quiz_attempt(p_user_id uuid, p_quiz_id uuid, p_attempt_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  result uuid;
begin
  perform 1 from public.quizzes
  where id = p_quiz_id and user_id = p_user_id and questions is not null
  for update;
  if not found then
    return null;
  end if;

  if (select count(*) from public.quiz_attempts where quiz_id = p_quiz_id) < 100 then
    insert into public.quiz_attempts (id, quiz_id, user_id)
    values (p_attempt_id, p_quiz_id, p_user_id)
    on conflict do nothing;
  end if;
  select id into result from public.quiz_attempts
  where id = p_attempt_id and quiz_id = p_quiz_id and finished_at is null;
  return result;
end;
$$;

-- Keep the AI's mark for one short answer.
create function public.save_quiz_mark(
  p_user_id uuid,
  p_quiz_id uuid,
  p_attempt_id uuid,
  p_question integer,
  p_mark jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.open_quiz_attempt(p_user_id, p_quiz_id, p_attempt_id) is null then
    return false;
  end if;
  update public.quiz_attempts
  set marks = marks || jsonb_build_object(p_question::text, p_mark)
  where id = p_attempt_id;
  return true;
end;
$$;

-- Save the result of an attempt. Safe to repeat: the first result stays.
create function public.finish_quiz(
  p_user_id uuid,
  p_quiz_id uuid,
  p_attempt_id uuid,
  p_answers jsonb,
  p_score integer,
  p_total integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.open_quiz_attempt(p_user_id, p_quiz_id, p_attempt_id) is not null then
    update public.quiz_attempts
    set answers = p_answers, score = p_score, total = p_total, finished_at = now()
    where id = p_attempt_id;
    return true;
  end if;
  return exists (
    select 1 from public.quiz_attempts
    where id = p_attempt_id and quiz_id = p_quiz_id and user_id = p_user_id
      and finished_at is not null
  );
end;
$$;

create function public.save_quiz_review(p_user_id uuid, p_attempt_id uuid, p_review text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.quiz_attempts set review = p_review
  where id = p_attempt_id and user_id = p_user_id and finished_at is not null and review is null;
$$;

-- Only the server calls these, with the secret key.
revoke execute on function
  public.begin_quiz(uuid, bigint, integer),
  public.save_quiz(uuid, text, text, jsonb),
  public.cancel_quiz(uuid),
  public.use_study_tool(uuid, integer),
  public.refund_study_tool(uuid),
  public.open_quiz_attempt(uuid, uuid, uuid),
  public.save_quiz_mark(uuid, uuid, uuid, integer, jsonb),
  public.finish_quiz(uuid, uuid, uuid, jsonb, integer, integer),
  public.save_quiz_review(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function
  public.begin_quiz(uuid, bigint, integer),
  public.save_quiz(uuid, text, text, jsonb),
  public.cancel_quiz(uuid),
  public.use_study_tool(uuid, integer),
  public.refund_study_tool(uuid),
  public.save_quiz_mark(uuid, uuid, uuid, integer, jsonb),
  public.finish_quiz(uuid, uuid, uuid, jsonb, integer, integer),
  public.save_quiz_review(uuid, uuid, text)
to service_role;
