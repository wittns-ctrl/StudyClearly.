-- Hints first: a chat can give hints before the answer. A hint is an answer with a number.
-- "Another hint" and "Show the answer" are quick fixes of a hint, so they count as those.
-- Hints have no links, so quizzes, flashcards, pictures and answer_metrics leave them out.

alter table public.chats add column hints_first boolean not null default false;
grant insert (hints_first), update (hints_first) on public.chats to authenticated;

alter table public.messages
  add column hint smallint check (hint between 1 and 3),
  add constraint messages_hint_role check (hint is null or role = 'assistant'),
  drop constraint messages_quick_fix_check,
  add constraint messages_quick_fix_check check (
    quick_fix in ('simpler', 'shorter', 'more_detail', 'example', 'next_hint', 'full_answer')
  );

-- Unchanged apart from p_hints_first.
drop function public.start_chat(text, text, text, text[]);
create function public.start_chat(
  p_category text,
  p_question text,
  p_education_level text,
  p_learning_styles text[],
  p_hints_first boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_chat_id uuid;
begin
  insert into public.chats (category, title, education_level, learning_styles, hints_first)
  values (
    p_category,
    left(regexp_replace(p_question, '\s+', ' ', 'g'), 80),
    p_education_level,
    p_learning_styles,
    p_hints_first
  )
  returning id into new_chat_id;

  insert into public.messages (chat_id, role, content)
  values (new_chat_id, 'user', p_question);

  return new_chat_id;
end;
$$;

revoke execute on function public.start_chat(text, text, text, text[], boolean)
from public, anon, authenticated;
grant execute on function public.start_chat(text, text, text, text[], boolean) to authenticated;

-- Unchanged apart from p_hint.
drop function public.save_answer(bigint, text, text, text[]);
create function public.save_answer(
  p_source_id bigint,
  p_quick_fix text,
  p_content text,
  p_links text[],
  p_hint smallint default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.messages (chat_id, role, content, source_id, quick_fix, links, hint)
  select chat_id, 'assistant', p_content, id, p_quick_fix, p_links, p_hint
  from public.messages where id = p_source_id
  on conflict do nothing;
  update public.answer_jobs set running = false
  where source_id = p_source_id and quick_fix = coalesce(p_quick_fix, '');
$$;

revoke execute on function public.save_answer(bigint, text, text, text[], smallint)
from public, anon, authenticated;
grant execute on function public.save_answer(bigint, text, text, text[], smallint) to service_role;

-- Unchanged apart from "Show the answer".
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
    where user_id = p_user_id and day = public.utc_today()
      -- Seeing the answer is counted but never refused, so a hint cannot leave anyone stuck.
      and (quick_fixes < p_quick_fix_limit or fix = 'full_answer');
  end if;
  if not found then
    delete from public.answer_jobs where source_id = p_source_id and quick_fix = fix;
    return 'limit';
  end if;
  return 'ok';
end;
$$;
