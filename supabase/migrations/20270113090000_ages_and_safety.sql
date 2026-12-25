-- Age groups, a parent's yes for learners of 13 to 15, blocks and reports.
--
-- Whether an account may be used is copied into the log-in token (app_metadata, which users
-- cannot change), so that the site can check it on every request without asking the database.

-- Only the group, never a birth date.
create table public.age_groups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  age_group text not null check (age_group in ('under_13', '13_15', '16_17', 'adult')),
  -- People grow, so the question comes back after a year.
  chosen_on date not null default (now() at time zone 'utc')::date
);

create table public.parent_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Gone as soon as the parent answers, or after a week.
  email text check (char_length(email) <= 254),
  -- The link holds the token itself. It keeps working after a yes, so that a parent can take it back.
  token_hash text not null unique,
  status text not null default 'waiting' check (status in ('waiting', 'agreed', 'refused')),
  sent_at timestamptz not null default now(),
  sent_today smallint not null default 1,
  answered_at timestamptz
);

-- Who reads reports. Add a person here in the Supabase dashboard.
create table public.safety_team (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  -- A report outlives both accounts, so that nobody can delete an account to hide something.
  reporter_id uuid references auth.users (id) on delete set null,
  reported_id uuid references auth.users (id) on delete set null,
  reported_name text not null check (char_length(reported_name) <= 60),
  -- A copy, because the item may be changed or removed.
  content text not null check (char_length(content) <= 4000),
  reason text not null check (reason in ('unkind', 'unsafe', 'private', 'spam', 'other')),
  details text not null default '' check (char_length(details) <= 500),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index reports_created_idx on public.reports (created_at);
create index reports_reporter_idx on public.reports (reporter_id);
create index reports_reported_idx on public.reports (reported_id);

alter table public.age_groups enable row level security;
alter table public.parent_requests enable row level security;
alter table public.safety_team enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
revoke all on public.age_groups, public.parent_requests, public.safety_team, public.blocks,
  public.reports from public, anon, authenticated, service_role;

-- Everything below is for the server only.

-- Copies the state of an account into its log-in token.
create function public.sync_access(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update auth.users u
  set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
    'access',
    (
      select jsonb_build_object(
        'age', a.age_group,
        'until', a.chosen_on + interval '1 year',
        'ok', a.age_group in ('16_17', 'adult') or (
          a.age_group = '13_15' and exists (
            select 1 from public.parent_requests r
            where r.user_id = a.user_id and r.status = 'agreed'
          )
        )
      )
      from public.age_groups a where a.user_id = p_user_id
    )
  )
  where u.id = p_user_id;
$$;

-- False if the question was answered less than a year ago.
create function public.set_age_group(p_user_id uuid, p_age_group text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.age_groups as a (user_id, age_group) values (p_user_id, p_age_group)
  on conflict (user_id) do update
    set age_group = excluded.age_group, chosen_on = excluded.chosen_on
    where a.chosen_on + interval '1 year' <= now();
  if not found then
    return false;
  end if;
  perform public.sync_access(p_user_id);
  return true;
end;
$$;

create function public.account_access(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'age', a.age_group,
    'isOver', a.chosen_on + interval '1 year' <= now(),
    'parent', r.status,
    -- Null when the week is over.
    'sentTo', r.email,
    'answeredAt', r.answered_at
  )
  from public.age_groups a
  left join public.parent_requests r on r.user_id = a.user_id
  where a.user_id = p_user_id;
$$;

-- Records that a parent is about to be asked. A new request ends the link of the one before.
--   ok, own: it is the learner's own inbox, limit: 3 emails a day for a learner and for a parent,
--   none: this learner does not need to ask.
create function public.ask_parent(p_user_id uuid, p_email text, p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today constant date := (now() at time zone 'utc')::date;
  v_request public.parent_requests;
  v_sent integer;
begin
  perform 1 from public.age_groups
  where user_id = p_user_id and age_group = '13_15' for update;
  if not found then
    return 'none';
  end if;
  select * into v_request from public.parent_requests where user_id = p_user_id;
  if v_request.status = 'agreed' then
    return 'none';
  end if;
  if exists (
    select 1 from auth.users
    where id = p_user_id and public.inbox_key(email) = public.inbox_key(p_email)
  ) then
    return 'own';
  end if;
  v_sent := case
    when (v_request.sent_at at time zone 'utc')::date = v_today then v_request.sent_today else 0
  end;
  if v_sent >= 3 or 3 <= (
    select coalesce(sum(sent_today), 0) from public.parent_requests
    where user_id <> p_user_id and (sent_at at time zone 'utc')::date = v_today
      and public.inbox_key(email) = public.inbox_key(p_email)
  ) then
    return 'limit';
  end if;
  insert into public.parent_requests as r (user_id, email, token_hash, sent_today)
  values (p_user_id, p_email, p_token_hash, v_sent + 1)
  on conflict (user_id) do update
    set email = excluded.email, token_hash = excluded.token_hash, status = 'waiting',
      sent_at = now(), sent_today = excluded.sent_today, answered_at = null;
  return 'ok';
end;
$$;

-- The email could not be sent.
create function public.forget_parent_request(p_token_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.parent_requests set email = null
  where token_hash = p_token_hash and status = 'waiting';
$$;

-- What a parent sees. The learner's address is mostly hidden, in case the email went to a stranger.
create function public.parent_request(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', r.status,
    'answeredAt', r.answered_at,
    'learner', left(u.email, 2) || '…' || substring(u.email from '@[^@]*$')
  )
  from public.parent_requests r join auth.users u on u.id = r.user_id
  where r.token_hash = p_token_hash
    and (r.status <> 'waiting' or r.sent_at > now() - interval '7 days');
$$;

-- A parent's yes or no. They can change it later with the same link.
create function public.answer_parent_request(p_token_hash text, p_agrees boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  update public.parent_requests
  set status = case when p_agrees then 'agreed' else 'refused' end,
    email = null, answered_at = now()
  where token_hash = p_token_hash
    and (status <> 'waiting' or sent_at > now() - interval '7 days')
  returning user_id into v_user_id;
  if v_user_id is null then
    return false;
  end if;
  perform public.sync_access(v_user_id);
  return true;
end;
$$;

create function public.is_on_safety_team(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.safety_team where user_id = p_user_id);
$$;

-- For someone who chose the wrong age: the question comes back.
create function public.reset_age_group(p_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  delete from public.age_groups a using auth.users u
  where u.id = a.user_id and lower(u.email) = lower(trim(p_email))
  returning a.user_id into v_user_id;
  if v_user_id is null then
    return false;
  end if;
  perform public.sync_access(v_user_id);
  return true;
end;
$$;

create function public.block_person(p_blocker_id uuid, p_blocked_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.blocks (blocker_id, blocked_id) values (p_blocker_id, p_blocked_id)
  on conflict do nothing;
$$;

create function public.unblock_person(p_blocker_id uuid, p_blocked_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.blocks where blocker_id = p_blocker_id and blocked_id = p_blocked_id;
$$;

-- In either direction: neither of the two should see the other.
create function public.is_blocked(p_one uuid, p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id, blocked_id) in ((p_one, p_other), (p_other, p_one))
  );
$$;

-- Null if this learner has sent too many reports today.
create function public.add_report(
  p_reporter_id uuid, p_reported_id uuid, p_reported_name text, p_content text, p_reason text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('report ' || p_reporter_id, 0));
  if 20 <= (
    select count(*) from public.reports
    where reporter_id = p_reporter_id and created_at > now() - interval '1 day'
  ) then
    return null;
  end if;
  insert into public.reports
    (reporter_id, reported_id, reported_name, content, reason, details)
  values
    (p_reporter_id, p_reported_id, p_reported_name, left(p_content, 4000), p_reason, p_details)
  returning id into v_id;
  return v_id;
end;
$$;

-- For the safety page: open reports first, the oldest first, then the ones closed last.
create function public.list_reports()
returns table (
  id uuid, reported_name text, content text, reason text, details text, created_at timestamptz,
  closed_at timestamptz, earlier integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.reported_name, r.content, r.reason, r.details, r.created_at, r.closed_at,
    (
      select count(*)::integer from public.reports e
      where e.reported_id = r.reported_id and e.created_at < r.created_at
    )
  from public.reports r
  order by r.closed_at is not null, r.closed_at desc, r.created_at
  limit 100;
$$;

create function public.count_open_reports()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.reports where closed_at is null;
$$;

create function public.close_report(p_report_id uuid, p_is_closed boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.reports set closed_at = case when p_is_closed then now() end
  where id = p_report_id;
$$;

-- Runs every night.
create function public.clean_up_safety()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.parent_requests set email = null
  where status = 'waiting' and sent_at <= now() - interval '7 days';

  delete from public.reports where closed_at < now() - interval '90 days';

  -- Sage is not for children under 13. A paid plan has to be ended at Dodo first, by the team.
  delete from auth.users u using public.age_groups a
  where a.user_id = u.id and a.age_group = 'under_13'
    and a.chosen_on <= (now() at time zone 'utc')::date - 7
    and not exists (
      select 1 from public.subscriptions s
      where s.user_id = u.id and (s.auto_renew or s.paid_until > now())
    );
$$;

revoke execute on function
  public.sync_access(uuid),
  public.set_age_group(uuid, text),
  public.account_access(uuid),
  public.ask_parent(uuid, text, text),
  public.forget_parent_request(text),
  public.parent_request(text),
  public.answer_parent_request(text, boolean),
  public.is_on_safety_team(uuid),
  public.reset_age_group(text),
  public.block_person(uuid, uuid),
  public.unblock_person(uuid, uuid),
  public.is_blocked(uuid, uuid),
  public.add_report(uuid, uuid, text, text, text, text),
  public.list_reports(),
  public.count_open_reports(),
  public.close_report(uuid, boolean),
  public.clean_up_safety()
from public, anon, authenticated;

grant execute on function
  public.set_age_group(uuid, text),
  public.account_access(uuid),
  public.ask_parent(uuid, text, text),
  public.forget_parent_request(text),
  public.parent_request(text),
  public.answer_parent_request(text, boolean),
  public.is_on_safety_team(uuid),
  public.reset_age_group(text),
  public.block_person(uuid, uuid),
  public.unblock_person(uuid, uuid),
  public.is_blocked(uuid, uuid),
  public.add_report(uuid, uuid, text, text, text, text),
  public.list_reports(),
  public.count_open_reports(),
  public.close_report(uuid, boolean)
to service_role;

select cron.schedule('clean-up-safety', '25 0 * * *', $$select public.clean_up_safety()$$);
