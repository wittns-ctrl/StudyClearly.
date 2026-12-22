-- Unit 6: "Explain my error" from the code canvas.
-- The request is a learner message of kind 'code_error'. It is answered like a
-- question but counted as a quick fix, and left out of the answer metrics.

alter table public.messages
  add column kind text check (kind in ('code_error')),
  add constraint messages_kind_role check (kind is null or role = 'user');

-- Learners cannot set kind themselves (they may insert only chat_id, role and
-- content), so these requests are added through this function.
create function public.add_code_error(p_chat_id uuid, p_content text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id bigint;
begin
  if not exists (
    select 1 from public.chats where id = p_chat_id and user_id = (select auth.uid())
  ) then
    raise exception 'chat not found';
  end if;
  insert into public.messages (chat_id, role, content, kind)
  values (p_chat_id, 'user', p_content, 'code_error')
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.add_code_error(uuid, text) from public, anon, authenticated;
grant execute on function public.add_code_error(uuid, text) to authenticated;

create or replace function public.begin_answer(
  p_user_id uuid,
  p_source_id bigint,
  p_quick_fix text,
  p_question_limit integer,
  p_quick_fix_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  fix text := coalesce(p_quick_fix, '');
  is_new boolean;
  source_kind text;
begin
  select m.kind into source_kind
  from public.messages m join public.chats c on c.id = m.chat_id
  where m.id = p_source_id
    and c.user_id = p_user_id
    and m.role = case when fix = '' then 'user' else 'assistant' end
  for update of m;
  if not found then
    return 'none';
  end if;

  if exists (
    select 1 from public.messages
    where source_id = p_source_id and coalesce(quick_fix, '') = fix
  ) then
    return 'done';
  end if;

  -- A job that never finished can be taken over after two minutes.
  insert into public.answer_jobs as job (source_id, quick_fix)
  values (p_source_id, fix)
  on conflict (source_id, quick_fix) do update
    set running = true, started_at = now()
    where not job.running or job.started_at < now() - interval '2 minutes'
  returning (xmax = 0) into is_new;
  if not found then
    return 'busy';
  end if;
  if not is_new then
    return 'ok'; -- A retry. It was counted the first time.
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;

  -- "Explain my error" counts as a quick fix, not a question.
  if fix = '' and source_kind is null then
    update public.daily_usage set questions = questions + 1
    where user_id = p_user_id and day = public.utc_today() and questions < p_question_limit;
  else
    update public.daily_usage set quick_fixes = quick_fixes + 1
    where user_id = p_user_id and day = public.utc_today() and quick_fixes < p_quick_fix_limit;
  end if;
  if not found then
    delete from public.answer_jobs where source_id = p_source_id and quick_fix = fix;
    return 'limit';
  end if;
  return 'ok';
end;
$$;

-- Unchanged apart from leaving out "Explain my error" requests.
create or replace view public.answer_metrics
with (security_invoker = true)
as
with recursive answer_root as (
  -- Every answer, with the question it ultimately answers.
  select m.id, m.source_id as question_id, m.quick_fix, m.created_at, m.links
  from public.messages m
  where m.role = 'assistant' and m.quick_fix is null
  union all
  select m.id, r.question_id, m.quick_fix, m.created_at, m.links
  from public.messages m
  join answer_root r on m.source_id = r.id
  where m.role = 'assistant' and m.quick_fix is not null
),
per_question as (
  select
    r.question_id,
    min(r.created_at) filter (where r.quick_fix is null) as asked_at,
    bool_or(r.quick_fix is null and cardinality(r.links) > 0) as answered,
    (array_agg(f.usable) filter (where r.quick_fix is null))[1] as first_usable,
    min(r.created_at) filter (where f.usable) as usable_at
  from answer_root r
  left join public.answer_feedback f on f.message_id = r.id
  group by r.question_id
),
follow_ups as (
  select p.question_id, count(r.id) as count
  from per_question p
  join answer_root r
    on r.question_id = p.question_id
    and r.quick_fix is not null
    and r.created_at <= p.usable_at
  group by p.question_id
)
select
  date_trunc('week', p.asked_at at time zone 'utc')::date as week,
  c.category,
  count(*) as first_answers,
  count(p.first_usable) as first_answers_marked,
  round(100.0 * count(p.first_usable) / nullif(count(*), 0), 1) as percent_marked,
  round(
    100.0 * count(*) filter (where p.first_usable) / nullif(count(p.first_usable), 0),
    1
  ) as first_try_success_percent,
  count(p.usable_at) as questions_with_a_usable_answer,
  round(avg(coalesce(f.count, 0)) filter (where p.usable_at is not null), 2)
    as average_follow_ups
from per_question p
join public.messages q on q.id = p.question_id
join public.chats c on c.id = q.chat_id
left join follow_ups f on f.question_id = p.question_id
where p.answered and q.kind is null
group by 1, 2;

revoke all on public.answer_metrics from public, anon, authenticated;
