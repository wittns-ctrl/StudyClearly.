-- Answers are written by the server with the secret key, never by a user's login.
alter table public.messages
  -- The question answered, or the answer that a quick fix rewrote.
  add column source_id bigint references public.messages (id) on delete cascade,
  add column quick_fix text check (quick_fix in ('simpler', 'shorter', 'more_detail', 'example')),
  -- Addresses from src/lib/trusted-links.ts.
  add column links text[] not null default '{}' check (cardinality(links) <= 3),
  add constraint messages_only_answers_have_a_source
    check (role = 'assistant' or (source_id is null and quick_fix is null and links = '{}'));

-- One answer per question, and one of each quick fix per answer.
create unique index messages_one_answer_per_source_idx
  on public.messages (source_id, coalesce(quick_fix, ''));

-- Tracks answers being written, so a question is counted once and never
-- answered twice at the same time.
create table public.answer_jobs (
  source_id bigint not null references public.messages (id) on delete cascade,
  quick_fix text not null default '',
  running boolean not null default true,
  started_at timestamptz not null default now(),
  primary key (source_id, quick_fix)
);

-- Kept apart from messages, so deleting chats does not reset the count.
create table public.daily_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  questions integer not null default 0,
  quick_fixes integer not null default 0,
  primary key (user_id, day)
);

-- Guest questions and quick fixes per day. The key is 'all' for the shared
-- total, or a keyed hash of the network address. Rows are removed after a day.
create table public.guest_daily_usage (
  day date not null,
  key text not null,
  answers integer not null default 1,
  primary key (day, key)
);

alter table public.answer_jobs enable row level security;
alter table public.daily_usage enable row level security;
alter table public.guest_daily_usage enable row level security;
revoke all on public.answer_jobs, public.daily_usage, public.guest_daily_usage
  from anon, authenticated;

grant select on public.daily_usage to authenticated;
create policy "Users can read their own usage"
  on public.daily_usage for select to authenticated
  using ((select auth.uid()) = user_id);

create function public.utc_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'utc')::date $$;

-- Reserve an answer and count it. Returns:
--   ok     the caller should write the answer now
--   done   it has already been answered
--   busy   it is being written by another request
--   limit  the user has no questions (or quick fixes) left today
--   none   the message does not exist, or is not the user's
create function public.begin_answer(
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
begin
  perform 1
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

  if fix = '' then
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

create function public.save_answer(
  p_source_id bigint,
  p_quick_fix text,
  p_content text,
  p_links text[]
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.messages (chat_id, role, content, source_id, quick_fix, links)
  select chat_id, 'assistant', p_content, id, p_quick_fix, p_links
  from public.messages where id = p_source_id
  on conflict do nothing;
  update public.answer_jobs set running = false
  where source_id = p_source_id and quick_fix = coalesce(p_quick_fix, '');
$$;

-- Let a failed answer be tried again straight away.
create function public.release_answer(p_source_id bigint, p_quick_fix text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.answer_jobs set running = false
  where source_id = p_source_id and quick_fix = coalesce(p_quick_fix, '');
$$;

-- Count a guest's question or quick fix against every guest limit at once.
-- Returns {"status": "ok" | "guest" | "network" | "all", "left": questions left}.
create function public.begin_guest_answer(
  p_guest_id uuid,
  p_network_hash text,
  p_is_quick_fix boolean,
  p_guest_limit integer,
  p_network_limit integer,
  p_all_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  delete from public.guest_daily_usage where day < public.utc_today();

  -- An exception undoes every count made in this block.
  begin
    if p_is_quick_fix then
      select question_count into used from public.guest_usage where guest_id = p_guest_id;
      if used is null then
        raise exception using errcode = 'GL001', message = 'guest';
      end if;
    else
      insert into public.guest_usage as usage (guest_id) values (p_guest_id)
      on conflict (guest_id) do update set question_count = usage.question_count + 1
        where usage.question_count < p_guest_limit
      returning question_count into used;
      if used is null then
        raise exception using errcode = 'GL001', message = 'guest';
      end if;
    end if;

    insert into public.guest_daily_usage as usage (day, key)
    values (public.utc_today(), p_network_hash)
    on conflict (day, key) do update set answers = usage.answers + 1
      where usage.answers < p_network_limit;
    if not found then
      raise exception using errcode = 'GL001', message = 'network';
    end if;

    insert into public.guest_daily_usage as usage (day, key)
    values (public.utc_today(), 'all')
    on conflict (day, key) do update set answers = usage.answers + 1
      where usage.answers < p_all_limit;
    if not found then
      raise exception using errcode = 'GL001', message = 'all';
    end if;
  exception when sqlstate 'GL001' then
    return jsonb_build_object('status', sqlerrm, 'left', 0);
  end;

  return jsonb_build_object('status', 'ok', 'left', greatest(p_guest_limit - used, 0));
end;
$$;

-- Give a guest their question back when the answer failed.
create function public.refund_guest_question(p_guest_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.guest_usage set question_count = question_count - 1
  where guest_id = p_guest_id and question_count > 0;
$$;

-- Replaced by begin_guest_answer, which only the server can call.
drop function public.consume_guest_question(uuid);

revoke execute on function
  public.utc_today(),
  public.begin_answer(uuid, bigint, text, integer, integer),
  public.save_answer(bigint, text, text, text[]),
  public.release_answer(bigint, text),
  public.begin_guest_answer(uuid, text, boolean, integer, integer, integer),
  public.refund_guest_question(uuid)
from public, anon, authenticated;

grant execute on function
  public.begin_answer(uuid, bigint, text, integer, integer),
  public.save_answer(bigint, text, text, text[]),
  public.release_answer(bigint, text),
  public.begin_guest_answer(uuid, text, boolean, integer, integer, integer),
  public.refund_guest_question(uuid)
to service_role;
