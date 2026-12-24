-- One inbox, one account. Supabase already refuses the same address twice, but
-- name+1@example.com and, at Gmail, n.a.m.e@gmail.com all reach the same person.

-- The same value for every spelling of an inbox. Hashed, so the address itself
-- still lives only in auth.users.
create function public.inbox_key(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  with parts as (
    select
      split_part(regexp_replace(lower(trim(p_email)), '@[^@]*$', ''), '+', 1) as name,
      regexp_replace(lower(trim(p_email)), '^.*@', '') as domain
  )
  select encode(sha256(convert_to(
    case
      when domain in ('gmail.com', 'googlemail.com') then replace(name, '.', '') || '@gmail.com'
      else name || '@' || domain
    end, 'UTF8')), 'hex')
  from parts;
$$;

-- Only confirmed accounts are listed, so nobody can keep a person out by signing
-- up with their address first.
create table public.account_inboxes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  inbox_key text not null unique
);

alter table public.account_inboxes enable row level security;
revoke all on public.account_inboxes from public, anon, authenticated, service_role;

-- If two older accounts share an inbox, both keep working and the first one holds it.
insert into public.account_inboxes (user_id, inbox_key)
select id, public.inbox_key(email)
from auth.users
where email <> '' and email_confirmed_at is not null
order by created_at
on conflict do nothing;

-- Runs for every way in: email, Google, and calls straight to Supabase.
create function public.claim_inbox()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text;
begin
  if coalesce(new.email, '') = '' then
    return new;
  end if;
  key := public.inbox_key(new.email);
  if exists (
    select 1 from public.account_inboxes where inbox_key = key and user_id <> new.id
  ) then
    raise exception 'This inbox already has an account' using errcode = '23505';
  end if;
  if new.email_confirmed_at is not null then
    -- The unique key settles two confirmations at the same moment.
    insert into public.account_inboxes as held (user_id, inbox_key)
    values (new.id, key)
    on conflict (user_id) do update set inbox_key = excluded.inbox_key;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created_claim_inbox
  after insert on auth.users
  for each row execute function public.claim_inbox();

create trigger on_auth_user_changed_claim_inbox
  after update on auth.users
  for each row
  when (
    old.email is distinct from new.email
    or (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  )
  execute function public.claim_inbox();

-- Lets the sign-up form explain what is wrong. Server only.
create function public.inbox_has_account(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.account_inboxes where inbox_key = public.inbox_key(p_email)
  );
$$;

revoke execute on function
  public.inbox_key(text), public.claim_inbox(), public.inbox_has_account(text)
from public, anon, authenticated;
grant execute on function public.inbox_has_account(text) to service_role;
