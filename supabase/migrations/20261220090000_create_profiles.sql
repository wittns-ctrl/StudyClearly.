-- One row per account, holding the optional study preferences.
-- The email address lives only in auth.users.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  education_level text check (
    education_level in ('primary', 'secondary', 'university', 'self_learner', 'not_sure')
  ),
  learning_styles text[] not null default '{}' check (
    cardinality(learning_styles) <= 2
    and array_position(learning_styles, null) is null
    and learning_styles <@ array['step_by_step', 'examples', 'short_summary', 'comparisons']
  ),
  -- Set when onboarding is finished or skipped, so it is shown only once.
  onboarded_at timestamptz
);

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (education_level, learning_styles, onboarded_at) on public.profiles to authenticated;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Create the profile when an account is created.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts made before this migration need a profile too.
insert into public.profiles (id) select id from auth.users;

-- Delete the caller's own account. Everything that references it cascades.
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
