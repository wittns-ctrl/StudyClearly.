-- Classes. A teacher whom the safety team approved gives quizzes to learners who joined with a code.
-- The teacher sees only the learners' names and, for the quizzes given, each learner's first
-- result. Learners never see each other, and nobody can write messages.
--
-- No table can be read directly; every function below checks who is asking.

create table public.teachers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- What the safety team gets, instead of the account's id.
  id uuid not null unique default gen_random_uuid(),
  -- Learners see both.
  name text not null check (char_length(name) between 1 and 30),
  school text not null check (char_length(school) between 1 and 80),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'refused')),
  asked_at timestamptz not null default now(),
  answered_at timestamptz
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (user_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  join_code text not null unique,
  join_until timestamptz not null default now() + interval '7 days',
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index classes_teacher_id_idx on public.classes (teacher_id);

create table public.class_members (
  -- What the teacher gets, instead of the account's id.
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  -- Kept, so that the learner cannot join again.
  is_removed boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (class_id, user_id)
);
create index class_members_user_id_idx on public.class_members (user_id);

create table public.class_quizzes (
  -- Chosen by the browser, so that giving it twice makes one.
  id uuid primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  title text not null check (char_length(title) between 1 and 120),
  -- A copy; see QuizQuestion in src/lib/quiz.ts.
  questions jsonb not null check (char_length(questions::text) <= 40000),
  created_at timestamptz not null default now()
);
create index class_quizzes_class_id_idx on public.class_quizzes (class_id, created_at desc);

-- The quiz that a learner's own one is a copy of. Not a reference, because the copy outlives it.
alter table public.quizzes add column class_quiz_id uuid;
create unique index quizzes_one_class_copy_idx on public.quizzes (user_id, class_quiz_id);
create index quizzes_class_quiz_id_idx on public.quizzes (class_quiz_id)
  where class_quiz_id is not null;

alter table public.reports
  add column class_quiz_id uuid references public.class_quizzes (id) on delete set null,
  add column about_teacher boolean not null default false;
create index reports_class_quiz_id_idx on public.reports (class_quiz_id);
create unique index reports_once_for_each_class_quiz_idx
  on public.reports (reporter_id, class_quiz_id);

alter table public.teachers enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.class_quizzes enable row level security;
revoke all on public.teachers, public.classes, public.class_members, public.class_quizzes
  from public, anon, authenticated, service_role;

-- Teachers -------------------------------------------------------------------------------------

-- Can be corrected until the team answers.
create function public.ask_to_teach(p_user_id uuid, p_name text, p_school text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.teachers as t (user_id, name, school) values (p_user_id, p_name, p_school)
  on conflict (user_id) do update set name = excluded.name, school = excluded.school
    where t.status = 'waiting';
  return found;
end;
$$;

create function public.teacher_state(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('status', status, 'name', name, 'school', school)
  from public.teachers where user_id = p_user_id;
$$;

-- For the safety page, which needs the email address to find out who is asking.
create function public.list_teachers()
returns table (
  id uuid, name text, school text, email text, status text, asked_at timestamptz, classes integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.school, u.email, t.status, t.asked_at,
    (select count(*)::integer from public.classes c where c.teacher_id = t.user_id)
  from public.teachers t join auth.users u on u.id = t.user_id
  order by t.status <> 'waiting', t.status, t.asked_at
  limit 500;
$$;

create function public.count_waiting_teachers()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.teachers where status = 'waiting';
$$;

-- A yes can be taken back, which closes the classes.
create function public.settle_teacher(p_teacher_id uuid, p_approves boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.teachers
  set status = case when p_approves then 'approved' else 'refused' end, answered_at = now()
  where id = p_teacher_id;
  if not p_approves then
    delete from public.classes c using public.teachers t
    where t.id = p_teacher_id and c.teacher_id = t.user_id;
  end if;
end;
$$;

-- Classes --------------------------------------------------------------------------------------

create function public.teaches(p_user_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.classes c join public.teachers t on t.user_id = c.teacher_id
    where c.id = p_class_id and c.teacher_id = p_user_id and t.status = 'approved'
  );
$$;

create function public.learns_in(p_user_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.class_members
    where class_id = p_class_id and user_id = p_user_id and not is_removed
  );
$$;

-- Returns {"status": "ok", "id"}, or limit, or none for someone who may not teach.
create function public.create_class(p_user_id uuid, p_name text, p_code text, p_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform 1 from public.teachers
  where user_id = p_user_id and status = 'approved' for update;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  if (select count(*) from public.classes where teacher_id = p_user_id) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.classes (teacher_id, name, join_code) values (p_user_id, p_name, p_code)
  returning id into v_id;
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

-- Whose class it is, so that a learner can check before joining.
create function public.class_by_code(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('name', c.name, 'teacher', t.name, 'school', t.school)
  from public.classes c join public.teachers t on t.user_id = c.teacher_id
  where c.join_code = p_code and c.join_until > now() and t.status = 'approved';
$$;

-- Returns {"status", "id"}: ok, own (the caller teaches it), name (taken), full, limit (too many
-- classes) or none (a wrong or old code, or someone the teacher removed).
create function public.join_class(
  p_user_id uuid, p_code text, p_name text, p_max_learners integer, p_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
  v_removed boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('classes ' || p_user_id, 0));
  select c.* into v_class from public.classes c
  where c.join_code = p_code and c.join_until > now() for update;
  if v_class.id is null then
    return jsonb_build_object('status', 'none');
  end if;
  if v_class.teacher_id = p_user_id then
    return jsonb_build_object('status', 'own', 'id', v_class.id);
  end if;
  select is_removed into v_removed from public.class_members
  where class_id = v_class.id and user_id = p_user_id;
  if found then
    return case when v_removed then jsonb_build_object('status', 'none')
      else jsonb_build_object('status', 'ok', 'id', v_class.id) end;
  end if;
  if (
    select count(*) from public.class_members where user_id = p_user_id and not is_removed
  ) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  if (
    select count(*) from public.class_members where class_id = v_class.id and not is_removed
  ) >= p_max_learners then
    return jsonb_build_object('status', 'full');
  end if;
  if exists (
    select 1 from public.class_members
    where class_id = v_class.id and not is_removed and lower(name) = lower(p_name)
  ) then
    return jsonb_build_object('status', 'name');
  end if;
  insert into public.class_members (class_id, user_id, name)
  values (v_class.id, p_user_id, p_name);
  return jsonb_build_object('status', 'ok', 'id', v_class.id);
end;
$$;

-- The teacher then no longer sees any result of this learner.
create function public.leave_class(p_user_id uuid, p_class_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.class_members
  where user_id = p_user_id and class_id = p_class_id and not is_removed;
$$;

create function public.remove_class_member(p_user_id uuid, p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.class_members set is_removed = true
  where id = p_member_id and public.teaches(p_user_id, class_id);
  return found;
end;
$$;

create function public.close_class(p_user_id uuid, p_class_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.classes where id = p_class_id and public.teaches(p_user_id, id);
  return found;
end;
$$;

create function public.renew_class_code(p_user_id uuid, p_class_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.classes set join_code = p_code, join_until = now() + interval '7 days'
  where id = p_class_id and public.teaches(p_user_id, id);
  return found;
end;
$$;

-- Quizzes --------------------------------------------------------------------------------------

-- ok, limit (for today, together with shares in groups), full or none.
create function public.give_class_quiz(
  p_user_id uuid, p_class_id uuid, p_quiz_id uuid, p_category text, p_title text,
  p_questions jsonb, p_day_limit integer, p_max_quizzes integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.classes where id = p_class_id for update;
  if not public.teaches(p_user_id, p_class_id) then
    return 'none';
  end if;
  if exists (select 1 from public.class_quizzes where id = p_quiz_id and class_id = p_class_id) then
    return 'ok';
  end if;
  if (select count(*) from public.class_quizzes where class_id = p_class_id) >= p_max_quizzes then
    return 'full';
  end if;
  insert into public.daily_usage (user_id, day) values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set shares = shares + 1
  where user_id = p_user_id and day = public.utc_today() and shares < p_day_limit;
  if not found then
    return 'limit';
  end if;
  insert into public.class_quizzes (id, class_id, category, title, questions)
  values (p_quiz_id, p_class_id, p_category, p_title, p_questions);
  update public.classes set last_used_at = now() where id = p_class_id;
  return 'ok';
end;
$$;

create function public.remove_class_quiz(p_user_id uuid, p_quiz_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.class_quizzes where id = p_quiz_id and public.teaches(p_user_id, class_id);
  return found;
end;
$$;

-- A learner's first finished try at a class's quiz. Later ones are practice, and stay private.
create function public.first_class_result(p_user_id uuid, p_quiz_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('score', a.score, 'total', a.total, 'answers', a.answers)
  from public.quizzes q join public.quiz_attempts a on a.quiz_id = q.id
  where q.user_id = p_user_id and q.class_quiz_id = p_quiz_id and a.finished_at is not null
  order by a.finished_at, a.id limit 1;
$$;

-- What a learner may still see: not what they reported.
create function public.can_take_class_quiz(p_user_id uuid, p_quiz_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.class_quizzes q
    where q.id = p_quiz_id and public.learns_in(p_user_id, q.class_id)
      and not exists (
        select 1 from public.reports r
        where r.class_quiz_id = q.id and r.reporter_id = p_user_id
      )
  );
$$;

-- Gives the learner a quiz of their own, once. Null if they may not have it.
create function public.copy_class_quiz(p_user_id uuid, p_quiz_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz public.class_quizzes;
  v_topic bigint;
  v_id uuid;
begin
  if not public.can_take_class_quiz(p_user_id, p_quiz_id) then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('copy ' || p_user_id || p_quiz_id, 0));
  select id into v_id from public.quizzes
  where user_id = p_user_id and class_quiz_id = p_quiz_id;
  if v_id is not null then
    return v_id;
  end if;
  select * into v_quiz from public.class_quizzes where id = p_quiz_id;
  insert into public.topics (user_id, category, name)
  values (p_user_id, v_quiz.category, left(v_quiz.title, 80))
  on conflict do nothing;
  select id into v_topic from public.topics
  where user_id = p_user_id and category = v_quiz.category
    and lower(name) = lower(left(v_quiz.title, 80));
  insert into public.quizzes (user_id, class_quiz_id, topic_id, questions, counted_on)
  values (p_user_id, p_quiz_id, v_topic, v_quiz.questions, public.utc_today())
  returning id into v_id;
  return v_id;
end;
$$;

-- Reading --------------------------------------------------------------------------------------

create function public.list_classes(p_user_id uuid)
returns table (
  id uuid, name text, teacher text, is_mine boolean, learners integer, quizzes integer,
  to_do integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, t.name, c.teacher_id = p_user_id,
    -- Learners do not learn how many others there are.
    case when c.teacher_id = p_user_id then (
      select count(*)::integer from public.class_members m
      where m.class_id = c.id and not m.is_removed
    ) end,
    (select count(*)::integer from public.class_quizzes q where q.class_id = c.id),
    (
      select count(*)::integer from public.class_quizzes q
      where q.class_id = c.id and public.can_take_class_quiz(p_user_id, q.id)
        and public.first_class_result(p_user_id, q.id) is null
    )
  from public.classes c join public.teachers t on t.user_id = c.teacher_id
  where public.teaches(p_user_id, c.id) or public.learns_in(p_user_id, c.id)
  order by c.teacher_id = p_user_id, c.last_used_at desc, c.id;
$$;

-- A class's page, for its teacher or for one of its learners. Null for everyone else.
create function public.load_class(p_user_id uuid, p_class_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.classes;
  t public.teachers;
begin
  if not public.teaches(p_user_id, p_class_id) and not public.learns_in(p_user_id, p_class_id) then
    return null;
  end if;
  update public.classes set last_used_at = now()
  where id = p_class_id and last_used_at < now() - interval '1 day';
  select * into c from public.classes where id = p_class_id;
  select * into t from public.teachers where user_id = c.teacher_id;
  if c.teacher_id <> p_user_id then
    return jsonb_build_object(
      'role', 'learner', 'id', c.id, 'name', c.name, 'teacher', t.name, 'school', t.school,
      'myName', (
        select name from public.class_members where class_id = c.id and user_id = p_user_id
      ),
      'quizzes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', q.id, 'title', q.title, 'createdAt', q.created_at,
          'result', public.first_class_result(p_user_id, q.id) - 'answers'
        ) order by q.created_at desc, q.id), '[]'::jsonb)
        from public.class_quizzes q
        where q.class_id = c.id and public.can_take_class_quiz(p_user_id, q.id)
      )
    );
  end if;
  return jsonb_build_object(
    'role', 'teacher', 'id', c.id, 'name', c.name, 'teacher', t.name, 'school', t.school,
    'code', case when c.join_until > now() then c.join_code end,
    'codeUntil', case when c.join_until > now() then c.join_until end,
    'learners', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', m.id, 'name', m.name) order by lower(m.name), m.id
      ), '[]'::jsonb)
      from public.class_members m where m.class_id = c.id and not m.is_removed
    ),
    'quizzes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'title', q.title, 'createdAt', q.created_at,
        'finished', (
          select count(*) from public.class_members m
          where m.class_id = c.id and not m.is_removed
            and public.first_class_result(m.user_id, q.id) is not null
        )
      ) order by q.created_at desc, q.id), '[]'::jsonb)
      from public.class_quizzes q where q.class_id = c.id
    )
  );
end;
$$;

-- The results of one quiz, for the teacher only.
create function public.load_class_results(p_user_id uuid, p_quiz_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', q.id, 'classId', c.id, 'class', c.name, 'title', q.title, 'createdAt', q.created_at,
    'questions', q.questions,
    'learners', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'result', public.first_class_result(m.user_id, q.id)
      ) order by lower(m.name), m.id), '[]'::jsonb)
      from public.class_members m where m.class_id = c.id and not m.is_removed
    )
  )
  from public.class_quizzes q join public.classes c on c.id = q.class_id
  where q.id = p_quiz_id and public.teaches(p_user_id, c.id);
$$;

-- The words of a quiz, for a report.
create function public.load_class_quiz(p_user_id uuid, p_quiz_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('title', title, 'questions', questions)
  from public.class_quizzes
  where id = p_quiz_id and public.can_take_class_quiz(p_user_id, id);
$$;

-- Reports -------------------------------------------------------------------------------------

-- ok, limit or none.
create function public.report_class_quiz(
  p_reporter_id uuid, p_quiz_id uuid, p_content text, p_reason text, p_details text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('report ' || p_reporter_id, 0));
  if not public.can_take_class_quiz(p_reporter_id, p_quiz_id) then
    return 'none';
  end if;
  if 20 <= (
    select count(*) from public.reports
    where reporter_id = p_reporter_id and created_at > now() - interval '1 day'
  ) then
    return 'limit';
  end if;
  insert into public.reports (
    reporter_id, reported_id, reported_name, content, reason, details, group_name, class_quiz_id,
    about_teacher
  )
  select p_reporter_id, t.user_id, t.name, p_content, p_reason, p_details, c.name, q.id, true
  from public.class_quizzes q
  join public.classes c on c.id = q.class_id
  join public.teachers t on t.user_id = c.teacher_id
  where q.id = p_quiz_id;
  return 'ok';
end;
$$;

drop function public.list_reports();
create function public.list_reports()
returns table (
  id uuid, reported_name text, group_name text, content text, reason text, details text,
  created_at timestamptz, closed_at timestamptz, outcome text, earlier integer, has_item boolean,
  has_person boolean, about_teacher boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.reported_name, r.group_name, r.content, r.reason, r.details, r.created_at,
    r.closed_at, r.outcome,
    (
      select count(*)::integer from public.reports e
      where e.reported_id = r.reported_id and e.created_at < r.created_at
    ),
    r.item_id is not null or r.class_quiz_id is not null,
    case when r.about_teacher then exists (
      select 1 from public.teachers t where t.user_id = r.reported_id and t.status = 'approved'
    ) else exists (
      select 1 from public.group_members m where m.id = r.member_id and m.status <> 'removed'
    ) end,
    r.about_teacher
  from public.reports r
  order by r.closed_at is not null, r.closed_at desc, r.created_at
  limit 100;
$$;

-- For a teacher, person_removed takes back the yes and closes all their classes.
create or replace function public.settle_report(p_report_id uuid, p_outcome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports;
begin
  select * into v_report from public.reports where id = p_report_id and closed_at is null;
  if v_report.id is null then
    return;
  end if;
  update public.reports set closed_at = now(), outcome = p_outcome
  where closed_at is null and (
    id = p_report_id
    or item_id = v_report.item_id
    or class_quiz_id = v_report.class_quiz_id
    or (p_outcome = 'person_removed' and (
      member_id = v_report.member_id
      or (about_teacher and v_report.about_teacher and reported_id = v_report.reported_id)
    ))
  );
  if p_outcome = 'fine' then
    update public.group_items set approved_at = now() where id = v_report.item_id;
  elsif p_outcome = 'item_removed' then
    delete from public.group_items where id = v_report.item_id;
    delete from public.class_quizzes where id = v_report.class_quiz_id;
  elsif p_outcome = 'person_removed' and v_report.about_teacher then
    perform public.settle_teacher(id, false)
    from public.teachers where user_id = v_report.reported_id;
  elsif p_outcome = 'person_removed' then
    perform public.expel_member(v_report.member_id);
  end if;
end;
$$;

-- Also classes that nobody used for a year.
create or replace function public.clean_up_groups()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.study_groups where last_used_at < now() - interval '12 months';
  delete from public.classes where last_used_at < now() - interval '12 months';
$$;

revoke execute on function
  public.ask_to_teach(uuid, text, text), public.teacher_state(uuid), public.list_teachers(),
  public.count_waiting_teachers(), public.settle_teacher(uuid, boolean),
  public.teaches(uuid, uuid), public.learns_in(uuid, uuid),
  public.create_class(uuid, text, text, integer), public.class_by_code(text),
  public.join_class(uuid, text, text, integer, integer), public.leave_class(uuid, uuid),
  public.remove_class_member(uuid, uuid), public.close_class(uuid, uuid),
  public.renew_class_code(uuid, uuid, text),
  public.give_class_quiz(uuid, uuid, uuid, text, text, jsonb, integer, integer),
  public.remove_class_quiz(uuid, uuid), public.first_class_result(uuid, uuid),
  public.can_take_class_quiz(uuid, uuid), public.copy_class_quiz(uuid, uuid),
  public.list_classes(uuid), public.load_class(uuid, uuid),
  public.load_class_results(uuid, uuid), public.load_class_quiz(uuid, uuid),
  public.report_class_quiz(uuid, uuid, text, text, text), public.list_reports()
from public, anon, authenticated;

grant execute on function
  public.ask_to_teach(uuid, text, text), public.teacher_state(uuid), public.list_teachers(),
  public.count_waiting_teachers(), public.settle_teacher(uuid, boolean),
  public.create_class(uuid, text, text, integer), public.class_by_code(text),
  public.join_class(uuid, text, text, integer, integer), public.leave_class(uuid, uuid),
  public.remove_class_member(uuid, uuid), public.close_class(uuid, uuid),
  public.renew_class_code(uuid, uuid, text),
  public.give_class_quiz(uuid, uuid, uuid, text, text, jsonb, integer, integer),
  public.remove_class_quiz(uuid, uuid), public.copy_class_quiz(uuid, uuid),
  public.list_classes(uuid), public.load_class(uuid, uuid),
  public.load_class_results(uuid, uuid), public.load_class_quiz(uuid, uuid),
  public.report_class_quiz(uuid, uuid, text, text, text), public.list_reports()
to service_role;
