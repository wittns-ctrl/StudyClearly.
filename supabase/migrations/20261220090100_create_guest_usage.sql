-- Counts questions per guest. The id is a random value kept in a cookie.
create table public.guest_usage (
  guest_id uuid primary key,
  question_count smallint not null default 1,
  created_at timestamptz not null default now()
);

-- RLS with no policies: the table is reachable only through the function below.
alter table public.guest_usage enable row level security;
revoke all on public.guest_usage from anon, authenticated;

-- Count one question. Returns how many are left, or null when the limit was
-- already reached. A single statement, so parallel requests cannot exceed it.
create function public.consume_guest_question(p_guest_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  insert into public.guest_usage as usage (guest_id)
  values (p_guest_id)
  on conflict (guest_id) do update
    set question_count = usage.question_count + 1
    where usage.question_count < 3
  returning 3 - question_count;
$$;

revoke execute on function public.consume_guest_question(uuid) from public, anon, authenticated;
grant execute on function public.consume_guest_question(uuid) to anon;
