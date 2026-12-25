-- Private study groups. Learners join with a code, the owner accepts each one, and members share
-- copies of quizzes, flashcards and notes. There is no chat.
--
-- No table can be read directly. load_group() and load_group_item() leave out what a learner may
-- not see: items from someone blocked, items they reported, and items reported by two people.

create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  -- Adults and learners under 18 are never in one group.
  adults boolean not null,
  invite_code text not null unique,
  invite_until timestamptz not null default now() + interval '7 days',
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.group_members (
  -- What the others get, instead of the account's id.
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Typed for this group only.
  name text not null check (char_length(name) between 1 and 30),
  -- removed: kept, so that the person cannot join again.
  status text not null check (status in ('waiting', 'member', 'removed')),
  is_owner boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id),
  check (not is_owner or status = 'member')
);
create index group_members_user_id_idx on public.group_members (user_id);
create unique index group_members_one_owner_idx on public.group_members (group_id) where is_owner;

create table public.group_items (
  -- Chosen by the browser, so that sharing twice makes one.
  id uuid primary key,
  -- Goes when the person leaves.
  member_id uuid not null references public.group_members (id) on delete cascade,
  group_id uuid not null references public.study_groups (id) on delete cascade,
  kind text not null check (kind in ('quiz', 'cards', 'note')),
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  title text not null check (char_length(title) between 1 and 120),
  -- A copy; see SharedItem in src/lib/group.ts.
  content jsonb not null check (char_length(content::text) <= 120000),
  created_at timestamptz not null default now(),
  -- Set when the safety team looked at a report and found nothing wrong.
  approved_at timestamptz
);
create index group_items_group_id_idx on public.group_items (group_id, created_at desc);
create index group_items_member_id_idx on public.group_items (member_id);

create table public.group_cheers (
  item_id uuid not null references public.group_items (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  cheer text not null check (cheer ~ '^[a-z]{1,20}$'),
  primary key (item_id, member_id)
);
create index group_cheers_member_id_idx on public.group_cheers (member_id);

alter table public.reports
  add column group_id uuid references public.study_groups (id) on delete set null,
  add column member_id uuid references public.group_members (id) on delete set null,
  add column item_id uuid references public.group_items (id) on delete set null,
  add column group_name text not null default '' check (char_length(group_name) <= 40),
  -- What the safety team did.
  add column outcome text check (outcome in ('fine', 'item_removed', 'person_removed')),
  drop constraint reports_content_check,
  add constraint reports_content_check check (char_length(content) <= 120000);
create index reports_group_id_idx on public.reports (group_id);
create index reports_member_id_idx on public.reports (member_id);
create index reports_item_id_idx on public.reports (item_id);
create unique index reports_once_for_each_item_idx on public.reports (reporter_id, item_id);

alter table public.daily_usage add column shares integer not null default 0;

-- The item that something is a copy of. Not a reference, because the copy outlives the item.
alter table public.quizzes add column group_item_id uuid;
alter table public.card_sets
  add column group_item_id uuid,
  drop constraint card_sets_source_check,
  add constraint card_sets_source_check
    check (num_nonnulls(last_message_id, upload_id, note_hash, group_item_id) = 1);
alter table public.notes add column group_item_id uuid;
create unique index quizzes_one_copy_idx on public.quizzes (user_id, group_item_id);
create unique index card_sets_one_copy_idx on public.card_sets (user_id, group_item_id);
create unique index notes_one_copy_idx on public.notes (user_id, group_item_id);

alter table public.study_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_items enable row level security;
alter table public.group_cheers enable row level security;
revoke all on public.study_groups, public.group_members, public.group_items, public.group_cheers
  from public, anon, authenticated, service_role;

-- An empty group goes, and a group without an owner gets the member who joined first.
create function public.keep_group_owned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.group_members where group_id = old.group_id and is_owner) then
    return null;
  end if;
  update public.group_members set is_owner = true
  where id = (
    select id from public.group_members
    where group_id = old.group_id and status = 'member'
    order by joined_at, id limit 1
  );
  if not found then
    delete from public.study_groups where id = old.group_id;
  end if;
  return null;
end;
$$;
create trigger on_group_member_gone
  after delete on public.group_members
  for each row execute function public.keep_group_owned();

-- When an age group changes, or a parent says no, groups that no longer fit are left.
create function public.leave_wrong_groups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_age text;
begin
  select age_group into v_age from public.age_groups where user_id = new.user_id;
  delete from public.group_members m using public.study_groups g
  where m.user_id = new.user_id and g.id = m.group_id and (
    v_age is null or v_age = 'under_13' or g.adults <> (v_age = 'adult') or (
      v_age = '13_15' and not exists (
        select 1 from public.parent_requests r
        where r.user_id = new.user_id and r.status = 'agreed'
      )
    )
  );
  return null;
end;
$$;
create trigger on_age_group_changed_leave_groups
  after insert or update on public.age_groups
  for each row execute function public.leave_wrong_groups();
create trigger on_parent_answer_leave_groups
  after update on public.parent_requests
  for each row execute function public.leave_wrong_groups();

-- The caller's own membership, or null. Locks the group when members or items may change.
create function public.my_membership(p_user_id uuid, p_group_id uuid, p_lock boolean default false)
returns public.group_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.group_members;
begin
  if p_lock then
    perform 1 from public.study_groups where id = p_group_id for update;
  end if;
  select * into me from public.group_members
  where group_id = p_group_id and user_id = p_user_id and status = 'member';
  return me;
end;
$$;

create function public.can_see_group_item(p_user_id uuid, p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_items i
    join public.group_members me
      on me.group_id = i.group_id and me.user_id = p_user_id and me.status = 'member'
    join public.group_members sharer on sharer.id = i.member_id
    where i.id = p_item_id
      and not public.is_blocked(p_user_id, sharer.user_id)
      and not exists (
        select 1 from public.reports r where r.item_id = i.id and r.reporter_id = p_user_id
      )
      and (
        i.approved_at is not null
        or (select count(*) from public.reports r where r.item_id = i.id) < 2
      )
  );
$$;

create function public.count_groups(p_user_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from public.group_members where user_id = p_user_id and status <> 'removed';
$$;

-- Returns {"status": "ok", "id"} or {"status": "limit"}.
create function public.create_group(
  p_user_id uuid, p_name text, p_own_name text, p_code text, p_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_adult boolean;
begin
  select age_group = 'adult' into v_adult from public.age_groups where user_id = p_user_id for update;
  if v_adult is null or public.count_groups(p_user_id) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.study_groups (name, adults, invite_code) values (p_name, v_adult, p_code)
  returning id into v_id;
  insert into public.group_members (group_id, user_id, name, status, is_owner)
  values (v_id, p_user_id, p_own_name, 'member', true);
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

-- Asks to join. Returns {"status", "id"}:
--   ok     the owner has to answer now, or the caller is in the group already
--   name   someone in the group has this name
--   age    adults and learners under 18 are never in one group
--   full, limit (too many groups)
--   none   a wrong or old code, or a person who may not join; nobody is told that they are blocked
create function public.join_group(
  p_user_id uuid, p_code text, p_name text, p_max_members integer, p_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.study_groups;
  v_mine text;
  v_adult boolean;
begin
  select age_group = 'adult' into v_adult from public.age_groups where user_id = p_user_id for update;
  select * into v_group from public.study_groups
  where invite_code = p_code and invite_until > now() for update;
  if v_group.id is null or v_adult is null then
    return jsonb_build_object('status', 'none');
  end if;
  select status into v_mine from public.group_members
  where group_id = v_group.id and user_id = p_user_id;
  if v_mine in ('waiting', 'member') then
    return jsonb_build_object('status', 'ok', 'id', v_group.id);
  end if;
  if v_mine = 'removed' or exists (
    select 1 from public.group_members m
    where m.group_id = v_group.id and m.status = 'member'
      and public.is_blocked(p_user_id, m.user_id)
  ) then
    return jsonb_build_object('status', 'none');
  end if;
  if v_group.adults <> v_adult then
    return jsonb_build_object('status', 'age');
  end if;
  if public.count_groups(p_user_id) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  if (
    select count(*) filter (where status = 'member') >= p_max_members
      or count(*) filter (where status = 'waiting') >= p_max_members
    from public.group_members where group_id = v_group.id
  ) then
    return jsonb_build_object('status', 'full');
  end if;
  if exists (
    select 1 from public.group_members
    where group_id = v_group.id and status <> 'removed' and lower(name) = lower(p_name)
  ) then
    return jsonb_build_object('status', 'name');
  end if;
  insert into public.group_members (group_id, user_id, name, status)
  values (v_group.id, p_user_id, p_name, 'waiting');
  return jsonb_build_object('status', 'ok', 'id', v_group.id);
end;
$$;

-- The owner's answer: ok, full, or none if the person is not waiting any more.
create function public.answer_group_request(
  p_user_id uuid, p_member_id uuid, p_accepts boolean, p_max_members integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.group_members;
begin
  select * into v_person from public.group_members where id = p_member_id;
  if not coalesce((public.my_membership(p_user_id, v_person.group_id, true)).is_owner, false) then
    return 'none';
  end if;
  if not p_accepts or exists (
    select 1 from public.group_members m
    where m.group_id = v_person.group_id and m.status = 'member'
      and public.is_blocked(v_person.user_id, m.user_id)
  ) then
    delete from public.group_members where id = p_member_id and status = 'waiting';
    return case when p_accepts then 'none' else 'ok' end;
  end if;
  if (
    select count(*) from public.group_members
    where group_id = v_person.group_id and status = 'member'
  ) >= p_max_members then
    return 'full';
  end if;
  update public.group_members set status = 'member', joined_at = now()
  where id = p_member_id and status = 'waiting';
  return case when found then 'ok' else 'none' end;
end;
$$;

-- Takes someone out for good, with everything they shared.
create function public.expel_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.group_members;
begin
  delete from public.group_items where member_id = p_member_id;
  delete from public.group_cheers where member_id = p_member_id;
  select * into v_person from public.group_members where id = p_member_id;
  update public.group_members set status = 'removed', is_owner = false where id = p_member_id;
  if v_person.is_owner then
    update public.group_members set is_owner = true
    where id = (
      select id from public.group_members
      where group_id = v_person.group_id and status = 'member'
      order by joined_at, id limit 1
    );
    if not found then
      delete from public.study_groups where id = v_person.group_id;
    end if;
  end if;
end;
$$;

create function public.remove_group_member(p_user_id uuid, p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.group_members;
begin
  select * into v_person from public.group_members where id = p_member_id;
  if v_person.user_id = p_user_id
    or not coalesce((public.my_membership(p_user_id, v_person.group_id, true)).is_owner, false)
  then
    return false;
  end if;
  perform public.expel_member(p_member_id);
  return true;
end;
$$;

-- Also takes back a request to join.
create function public.leave_group(p_user_id uuid, p_group_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.group_members
  where user_id = p_user_id and group_id = p_group_id and status <> 'removed';
$$;

create function public.close_group(p_user_id uuid, p_group_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((public.my_membership(p_user_id, p_group_id)).is_owner, false) then
    return false;
  end if;
  delete from public.study_groups where id = p_group_id;
  return true;
end;
$$;

-- The old code stops working.
create function public.renew_group_code(p_user_id uuid, p_group_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((public.my_membership(p_user_id, p_group_id)).is_owner, false) then
    return false;
  end if;
  update public.study_groups set invite_code = p_code, invite_until = now() + interval '7 days'
  where id = p_group_id;
  return true;
end;
$$;

-- ok, limit (for today), full or none.
create function public.share_group_item(
  p_user_id uuid, p_group_id uuid, p_item_id uuid, p_kind text, p_category text, p_title text,
  p_content jsonb, p_day_limit integer, p_max_items integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.group_members := public.my_membership(p_user_id, p_group_id, true);
begin
  if me.id is null then
    return 'none';
  end if;
  if exists (select 1 from public.group_items where id = p_item_id and member_id = me.id) then
    return 'ok';
  end if;
  if (select count(*) from public.group_items where group_id = p_group_id) >= p_max_items then
    return 'full';
  end if;
  insert into public.daily_usage (user_id, day) values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set shares = shares + 1
  where user_id = p_user_id and day = public.utc_today() and shares < p_day_limit;
  if not found then
    return 'limit';
  end if;
  insert into public.group_items (id, member_id, group_id, kind, category, title, content)
  values (p_item_id, me.id, p_group_id, p_kind, p_category, p_title, p_content);
  update public.study_groups set last_used_at = now() where id = p_group_id;
  return 'ok';
end;
$$;

-- By the person who shared it, or the owner of the group.
create function public.remove_group_item(p_user_id uuid, p_item_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.group_items i using public.group_members me
  where i.id = p_item_id and me.group_id = i.group_id and me.user_id = p_user_id
    and me.status = 'member' and (me.is_owner or me.id = i.member_id);
  return found;
end;
$$;

-- Null takes the cheer back.
create function public.cheer_group_item(p_user_id uuid, p_item_id uuid, p_cheer text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
begin
  if not public.can_see_group_item(p_user_id, p_item_id) then
    return false;
  end if;
  select me.id into v_member_id
  from public.group_items i join public.group_members me on me.group_id = i.group_id
  where i.id = p_item_id and me.user_id = p_user_id;
  if p_cheer is null then
    delete from public.group_cheers where item_id = p_item_id and member_id = v_member_id;
  else
    insert into public.group_cheers (item_id, member_id, cheer)
    values (p_item_id, v_member_id, p_cheer)
    on conflict (item_id, member_id) do update set cheer = excluded.cheer;
  end if;
  return true;
end;
$$;

create function public.list_groups(p_user_id uuid)
returns table (
  id uuid, name text, status text, members integer, waiting integer, items integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.name, me.status,
    (
      select count(*)::integer from public.group_members m
      where m.group_id = g.id and m.status = 'member'
    ),
    -- Only the owner has something to do.
    (
      select count(*)::integer from public.group_members m
      where m.group_id = g.id and m.status = 'waiting' and me.is_owner
    ),
    (
      select count(*)::integer from public.group_items i
      where i.group_id = g.id and me.status = 'member'
        and public.can_see_group_item(p_user_id, i.id)
    )
  from public.group_members me join public.study_groups g on g.id = me.group_id
  where me.user_id = p_user_id and me.status <> 'removed'
  order by g.last_used_at desc, g.id;
$$;

-- One shared item without its content, as the caller sees it.
create function public.describe_group_item(p_user_id uuid, p_item public.group_items)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_item.id,
    'kind', p_item.kind,
    'category', p_item.category,
    'title', p_item.title,
    'createdAt', p_item.created_at,
    'by', sharer.name,
    'memberId', sharer.id,
    'isMine', sharer.user_id = p_user_id,
    'cheers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'cheer', c.cheer, 'name', m.name, 'isMine', m.user_id = p_user_id
      ) order by m.joined_at, m.id), '[]'::jsonb)
      from public.group_cheers c join public.group_members m on m.id = c.member_id
      where c.item_id = p_item.id and not public.is_blocked(p_user_id, m.user_id)
    )
  )
  from public.group_members sharer where sharer.id = p_item.member_id;
$$;

-- Everything on a group's page, or null. Someone who waits gets only the name.
create function public.load_group(p_user_id uuid, p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.study_groups;
  me public.group_members;
begin
  select * into me from public.group_members
  where group_id = p_group_id and user_id = p_user_id and status <> 'removed';
  if me.id is null then
    return null;
  end if;
  update public.study_groups set last_used_at = now()
  where id = p_group_id and last_used_at < now() - interval '1 day';
  select * into g from public.study_groups where id = p_group_id;
  if me.status = 'waiting' then
    return jsonb_build_object('status', 'waiting', 'id', g.id, 'name', g.name, 'myName', me.name);
  end if;
  return jsonb_build_object(
    'status', 'member',
    'id', g.id,
    'name', g.name,
    'myName', me.name,
    'isOwner', me.is_owner,
    'code', case when me.is_owner and g.invite_until > now() then g.invite_code end,
    'codeUntil', case when me.is_owner and g.invite_until > now() then g.invite_until end,
    'people', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'isWaiting', m.status = 'waiting',
        'isOwner', m.is_owner,
        'isMe', m.user_id = p_user_id,
        -- Only the caller's own blocks: nobody learns that they were blocked.
        'isBlocked', exists (
          select 1 from public.blocks b
          where b.blocker_id = p_user_id and b.blocked_id = m.user_id
        )
      ) order by m.joined_at, m.id), '[]'::jsonb)
      from public.group_members m
      where m.group_id = g.id and (m.status = 'member' or (m.status = 'waiting' and me.is_owner))
    ),
    'items', (
      select coalesce(jsonb_agg(
        public.describe_group_item(p_user_id, i) order by i.created_at desc, i.id
      ), '[]'::jsonb)
      from public.group_items i
      where i.group_id = g.id and public.can_see_group_item(p_user_id, i.id)
    )
  );
end;
$$;

create function public.load_group_item(p_user_id uuid, p_item_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.describe_group_item(p_user_id, i) || jsonb_build_object(
    'groupId', g.id, 'group', g.name, 'content', i.content,
    'isOwner', (public.my_membership(p_user_id, g.id)).is_owner
  )
  from public.group_items i join public.study_groups g on g.id = i.group_id
  where i.id = p_item_id and public.can_see_group_item(p_user_id, i.id);
$$;

-- Saves an item as the learner's own quiz, flashcards or note. Free, and once for each item.
-- Returns {"status": "ok", "id"} with the quiz, the topic of the cards or the note, "limit" for
-- too many notes, or "none".
create function public.copy_group_item(p_user_id uuid, p_item_id uuid, p_note_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.group_items;
  v_topic bigint;
  v_id uuid;
begin
  if not public.can_see_group_item(p_user_id, p_item_id) then
    return jsonb_build_object('status', 'none');
  end if;
  select * into item from public.group_items where id = p_item_id;
  perform pg_advisory_xact_lock(hashtextextended('copy ' || p_user_id || p_item_id, 0));

  if item.kind = 'note' then
    select id into v_id from public.notes
    where user_id = p_user_id and group_item_id = p_item_id;
    if v_id is null then
      perform public.lock_notes(p_user_id);
      if (select count(*) from public.notes where user_id = p_user_id) >= p_note_limit then
        return jsonb_build_object('status', 'limit');
      end if;
      insert into public.notes (id, user_id, category, title, content, group_item_id)
      values (
        gen_random_uuid(), p_user_id, item.category, item.title, item.content ->> 'text', p_item_id
      )
      returning id into v_id;
    end if;
    return jsonb_build_object('status', 'ok', 'id', v_id);
  end if;

  if item.kind = 'quiz' then
    select id into v_id from public.quizzes
    where user_id = p_user_id and group_item_id = p_item_id;
  else
    select id, topic_id into v_id, v_topic from public.card_sets
    where user_id = p_user_id and group_item_id = p_item_id;
  end if;
  if v_id is null then
    insert into public.topics (user_id, category, name)
    values (p_user_id, item.category, left(item.title, 80))
    on conflict do nothing;
    select id into v_topic from public.topics
    where user_id = p_user_id and category = item.category
      and lower(name) = lower(left(item.title, 80));
    if item.kind = 'quiz' then
      insert into public.quizzes (user_id, group_item_id, topic_id, questions, counted_on)
      values (p_user_id, p_item_id, v_topic, item.content -> 'questions', public.utc_today())
      returning id into v_id;
    else
      insert into public.card_sets (user_id, group_item_id, topic_id, ready, counted_on)
      values (p_user_id, p_item_id, v_topic, true, public.utc_today())
      returning id into v_id;
      insert into public.flashcards (user_id, set_id, topic_id, front, back)
      select p_user_id, v_id, v_topic, card ->> 'front', card ->> 'back'
      from jsonb_array_elements(item.content -> 'cards') with ordinality as list (card, place)
      order by place;
    end if;
  end if;
  return jsonb_build_object(
    'status', 'ok', 'id', case when item.kind = 'quiz' then v_id::text else v_topic::text end
  );
end;
$$;

-- Blocks or unblocks someone in one of the caller's groups.
create function public.block_group_member(p_user_id uuid, p_member_id uuid, p_blocks boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.group_members;
begin
  select * into v_person from public.group_members where id = p_member_id;
  if v_person.id is null or v_person.user_id = p_user_id
    or (public.my_membership(p_user_id, v_person.group_id)).id is null
  then
    return false;
  end if;
  if p_blocks then
    perform public.block_person(p_user_id, v_person.user_id);
  else
    perform public.unblock_person(p_user_id, v_person.user_id);
  end if;
  return true;
end;
$$;

-- Reports an item, or a person when there is no item: ok, limit or none.
drop function public.add_report(uuid, uuid, text, text, text, text);
create function public.add_report(
  p_reporter_id uuid, p_member_id uuid, p_item_id uuid, p_content text, p_reason text,
  p_details text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.group_members;
begin
  perform pg_advisory_xact_lock(hashtextextended('report ' || p_reporter_id, 0));
  if p_item_id is not null then
    if exists (
      select 1 from public.reports where reporter_id = p_reporter_id and item_id = p_item_id
    ) then
      return 'ok';
    end if;
    if not public.can_see_group_item(p_reporter_id, p_item_id) then
      return 'none';
    end if;
    select m.* into v_person from public.group_items i
    join public.group_members m on m.id = i.member_id where i.id = p_item_id;
  else
    select * into v_person from public.group_members where id = p_member_id;
  end if;
  if v_person.id is null or v_person.user_id = p_reporter_id
    or (public.my_membership(p_reporter_id, v_person.group_id)).id is null
  then
    return 'none';
  end if;
  if 20 <= (
    select count(*) from public.reports
    where reporter_id = p_reporter_id and created_at > now() - interval '1 day'
  ) then
    return 'limit';
  end if;
  insert into public.reports (
    reporter_id, reported_id, reported_name, content, reason, details, group_id, member_id,
    item_id, group_name
  )
  select p_reporter_id, v_person.user_id, v_person.name, p_content, p_reason, p_details, g.id,
    v_person.id, p_item_id, g.name
  from public.study_groups g where g.id = v_person.group_id;
  return 'ok';
end;
$$;

drop function public.list_reports();
create function public.list_reports()
returns table (
  id uuid, reported_name text, group_name text, content text, reason text, details text,
  created_at timestamptz, closed_at timestamptz, outcome text, earlier integer, has_item boolean,
  has_person boolean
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
    r.item_id is not null,
    exists (
      select 1 from public.group_members m where m.id = r.member_id and m.status <> 'removed'
    )
  from public.reports r
  order by r.closed_at is not null, r.closed_at desc, r.created_at
  limit 100;
$$;

-- What the safety team decides. It finishes every open report about the same thing.
drop function public.close_report(uuid, boolean);
create function public.settle_report(p_report_id uuid, p_outcome text)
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
    or (p_outcome = 'person_removed' and member_id = v_report.member_id)
  );
  if p_outcome = 'fine' then
    update public.group_items set approved_at = now() where id = v_report.item_id;
  elsif p_outcome = 'item_removed' then
    delete from public.group_items where id = v_report.item_id;
  elsif p_outcome = 'person_removed' then
    perform public.expel_member(v_report.member_id);
  end if;
end;
$$;

-- To tell the team about a new report.
create function public.safety_team_emails()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email from public.safety_team t join auth.users u on u.id = t.user_id;
$$;

create function public.clean_up_groups()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.study_groups where last_used_at < now() - interval '12 months';
$$;

revoke execute on function
  public.keep_group_owned(), public.leave_wrong_groups(),
  public.my_membership(uuid, uuid, boolean), public.can_see_group_item(uuid, uuid),
  public.count_groups(uuid), public.expel_member(uuid),
  public.describe_group_item(uuid, public.group_items), public.clean_up_groups(),
  public.create_group(uuid, text, text, text, integer),
  public.join_group(uuid, text, text, integer, integer),
  public.answer_group_request(uuid, uuid, boolean, integer),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid, uuid),
  public.close_group(uuid, uuid), public.renew_group_code(uuid, uuid, text),
  public.share_group_item(uuid, uuid, uuid, text, text, text, jsonb, integer, integer),
  public.remove_group_item(uuid, uuid), public.cheer_group_item(uuid, uuid, text),
  public.list_groups(uuid), public.load_group(uuid, uuid), public.load_group_item(uuid, uuid),
  public.copy_group_item(uuid, uuid, integer), public.block_group_member(uuid, uuid, boolean),
  public.add_report(uuid, uuid, uuid, text, text, text), public.list_reports(),
  public.settle_report(uuid, text), public.safety_team_emails()
from public, anon, authenticated;

grant execute on function
  public.create_group(uuid, text, text, text, integer),
  public.join_group(uuid, text, text, integer, integer),
  public.answer_group_request(uuid, uuid, boolean, integer),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid, uuid),
  public.close_group(uuid, uuid), public.renew_group_code(uuid, uuid, text),
  public.share_group_item(uuid, uuid, uuid, text, text, text, jsonb, integer, integer),
  public.remove_group_item(uuid, uuid), public.cheer_group_item(uuid, uuid, text),
  public.list_groups(uuid), public.load_group(uuid, uuid), public.load_group_item(uuid, uuid),
  public.copy_group_item(uuid, uuid, integer), public.block_group_member(uuid, uuid, boolean),
  public.add_report(uuid, uuid, uuid, text, text, text), public.list_reports(),
  public.settle_report(uuid, text), public.safety_team_emails()
to service_role;

select cron.schedule('clean-up-groups', '35 0 * * *', $$select public.clean_up_groups()$$);
