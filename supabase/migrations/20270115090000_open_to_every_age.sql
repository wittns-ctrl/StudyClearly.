-- Sage is open to everyone: no age question, no parent's yes, and no account is deleted for its age.
-- Reports and blocks stay.

create or replace function public.clean_up_safety()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.reports where closed_at < now() - interval '90 days';
$$;

-- Groups no longer know who is an adult. The lock keeps one person's limit right.
create or replace function public.create_group(
  p_user_id uuid, p_name text, p_own_name text, p_code text, p_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('groups ' || p_user_id, 0));
  if public.count_groups(p_user_id) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.study_groups (name, invite_code) values (p_name, p_code)
  returning id into v_id;
  insert into public.group_members (group_id, user_id, name, status, is_owner)
  values (v_id, p_user_id, p_own_name, 'member', true);
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

create or replace function public.join_group(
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
begin
  perform pg_advisory_xact_lock(hashtextextended('groups ' || p_user_id, 0));
  select * into v_group from public.study_groups
  where invite_code = p_code and invite_until > now() for update;
  if v_group.id is null then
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

alter table public.study_groups drop column adults;

drop function public.sync_access(uuid), public.set_age_group(uuid, text),
  public.account_access(uuid), public.ask_parent(uuid, text, text),
  public.forget_parent_request(text), public.parent_request(text),
  public.answer_parent_request(text, boolean), public.reset_age_group(text);
-- With their triggers.
drop table public.age_groups, public.parent_requests;
drop function public.leave_wrong_groups();

update auth.users set raw_app_meta_data = raw_app_meta_data - 'access'
where raw_app_meta_data ? 'access';
