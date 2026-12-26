-- The parent view. A learner makes a code, a parent types it, and the learner then says yes. The
-- parent sees the days the learner studied, the topics with their level, and the badges, and
-- nothing else. Either of them can end it at any time.
--
-- The table cannot be read directly; every function below checks who is asking.

create table public.family_links (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users (id) on delete cascade,
  -- Works once, and is gone when a parent has used it.
  code text unique,
  code_until timestamptz,
  parent_id uuid references auth.users (id) on delete cascade,
  -- What the learner sees about the parent. The ids are in src/lib/family.ts.
  relation text check (relation ~ '^[a-z_]{1,20}$'),
  -- What the parent calls the learner. Only the parent sees it.
  child_name text check (char_length(child_name) between 1 and 30),
  asked_at timestamptz,
  -- Null until the learner says yes.
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (learner_id, parent_id),
  check (parent_id <> learner_id),
  check (
    case when parent_id is null
      then code is not null and code_until is not null and accepted_at is null
      else code is null and relation is not null and child_name is not null
        and asked_at is not null
    end
  )
);
create index family_links_parent_id_idx on public.family_links (parent_id);
create unique index family_links_one_code_idx on public.family_links (learner_id)
  where parent_id is null;

alter table public.family_links enable row level security;
revoke all on public.family_links from public, anon, authenticated, service_role;

-- ok, or limit when the learner has enough parents.
create function public.make_family_code(p_user_id uuid, p_code text, p_limit integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('family ' || p_user_id, 0));
  if (
    select count(*) from public.family_links
    where learner_id = p_user_id and parent_id is not null
  ) >= p_limit then
    return 'limit';
  end if;
  delete from public.family_links where learner_id = p_user_id and parent_id is null;
  insert into public.family_links (learner_id, code, code_until)
  values (p_user_id, p_code, now() + interval '7 days');
  return 'ok';
end;
$$;

-- ok, own (the caller's own code), already (connected or waiting), limit (too many children) or
-- none (a wrong, old or used code). The parent sees nothing before the learner says yes.
create function public.enter_family_code(
  p_user_id uuid, p_code text, p_relation text, p_child_name text, p_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.family_links;
begin
  perform pg_advisory_xact_lock(hashtextextended('children ' || p_user_id, 0));
  select * into v_link from public.family_links
  where code = p_code and code_until > now() for update;
  if v_link.id is null then
    return 'none';
  end if;
  if v_link.learner_id = p_user_id then
    return 'own';
  end if;
  if exists (
    select 1 from public.family_links
    where learner_id = v_link.learner_id and parent_id = p_user_id
  ) then
    return 'already';
  end if;
  if (select count(*) from public.family_links where parent_id = p_user_id) >= p_limit then
    return 'limit';
  end if;
  update public.family_links
  set parent_id = p_user_id, relation = p_relation, child_name = p_child_name,
    asked_at = now(), code = null, code_until = null
  where id = v_link.id;
  return 'ok';
end;
$$;

-- The learner says yes.
create function public.accept_parent(p_user_id uuid, p_link_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.family_links set accepted_at = coalesce(accepted_at, now())
  where id = p_link_id and learner_id = p_user_id and parent_id is not null;
  return found;
end;
$$;

-- The learner says no, or one of them ends it.
create function public.end_family_link(p_user_id uuid, p_link_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.family_links
  where id = p_link_id and parent_id is not null and p_user_id in (learner_id, parent_id);
$$;

-- Both sides of one person: the parents who follow them, and the children they follow.
create function public.load_family(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'code', (
      select jsonb_build_object('code', code, 'until', code_until) from public.family_links
      where learner_id = p_user_id and parent_id is null and code_until > now()
    ),
    'parents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'relation', relation, 'isAccepted', accepted_at is not null
      ) order by asked_at, id)
      from public.family_links where learner_id = p_user_id and parent_id is not null
    ), '[]'),
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', child_name, 'isAccepted', accepted_at is not null
      ) order by asked_at, id)
      from public.family_links where parent_id = p_user_id
    ), '[]')
  );
$$;

-- All that a parent sees. No points, scores, questions, answers, notes or email address. Null
-- unless the learner said yes.
create function public.load_child(p_user_id uuid, p_link_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', l.child_name,
    'days', coalesce((
      select jsonb_agg(d.day order by d.day)
      from (
        select s.day from public.study_days s where s.user_id = l.learner_id and s.practice > 0
        union
        select u.day from public.daily_usage u where u.user_id = l.learner_id and u.questions > 0
      ) d
      where d.day > (now() at time zone 'utc')::date - 28
    ), '[]'),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.topic_id, 'name', t.name, 'category', t.category, 'level', t.level
      ) order by t.name, t.topic_id)
      from public.topic_progress(l.learner_id) t
    ), '[]'),
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object(
        'topicId', b.topic_id, 'name', t.name, 'earnedOn', b.earned_on
      ) order by b.earned_on desc, b.topic_id)
      from public.topic_badges b join public.topics t on t.id = b.topic_id
      where b.user_id = l.learner_id
    ), '[]')
  )
  from public.family_links l
  where l.id = p_link_id and l.parent_id = p_user_id and l.accepted_at is not null;
$$;

-- Also old codes, and requests that nobody answered.
create or replace function public.clean_up_groups()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.study_groups where last_used_at < now() - interval '12 months';
  delete from public.classes where last_used_at < now() - interval '12 months';
  delete from public.family_links
  where code_until < now() or (accepted_at is null and asked_at < now() - interval '30 days');
$$;

revoke execute on function
  public.make_family_code(uuid, text, integer),
  public.enter_family_code(uuid, text, text, text, integer),
  public.accept_parent(uuid, uuid), public.end_family_link(uuid, uuid),
  public.load_family(uuid), public.load_child(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.make_family_code(uuid, text, integer),
  public.enter_family_code(uuid, text, text, text, integer),
  public.accept_parent(uuid, uuid), public.end_family_link(uuid, uuid),
  public.load_family(uuid), public.load_child(uuid, uuid)
to service_role;
