-- AI pictures: illustrations for an answer, made when a learner asks. They have their own daily
-- limits, for each learner and for the whole site, because each one costs money.

-- A private bucket without storage policies: only the server, with the secret key, reads it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pictures', 'pictures', false, 2097152 /* 2 MB */, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.daily_usage
  -- Pictures that were made, or are being made.
  add column pictures integer not null default 0,
  -- Every try, also those that were refused or failed.
  add column picture_tries integer not null default 0;

-- Pictures for everyone together.
create table public.picture_days (
  day date primary key,
  made integer not null default 0
);

create table public.pictures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  message_id bigint not null references public.messages (id) on delete cascade,
  path text not null unique,
  -- What it shows, for people who cannot see it. Null until the picture is ready.
  about text check (char_length(about) between 1 and 300),
  counted_on date not null,
  started_at timestamptz not null default now()
);

create index pictures_message_id_idx on public.pictures (message_id);
create index pictures_user_id_idx on public.pictures (user_id);

-- Files are not deleted with their rows, so the paths wait here until the server has done it.
create table public.picture_trash (
  path text primary key,
  created_at timestamptz not null default now()
);

create function public.trash_picture()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.picture_trash (path) values (old.path) on conflict do nothing;
  return null;
end;
$$;
create trigger trash_picture after delete on public.pictures
for each row execute function public.trash_picture();

alter table public.picture_days enable row level security;
alter table public.pictures enable row level security;
alter table public.picture_trash enable row level security;
revoke all on public.picture_days, public.pictures, public.picture_trash
from public, anon, authenticated;
grant select, delete on public.pictures to service_role;
grant select, delete on public.picture_trash to service_role;

-- Learners see and delete only their own finished pictures.
grant select (id, message_id, about, started_at), delete on public.pictures to authenticated;
create policy "Learners see their own pictures" on public.pictures
  for select to authenticated
  using ((select auth.uid()) = user_id and about is not null);
create policy "Learners delete their own pictures" on public.pictures
  for delete to authenticated
  using ((select auth.uid()) = user_id and about is not null);

-- Reserve a picture for an answer. Returns {"status", "id", "path"}:
--   ok     the caller should make it now
--   busy   another one is being made for this learner
--   limit  the learner has no pictures left today
--   tries  the learner has asked too often today
--   full   the site has no pictures left today
--   none   the answer does not exist, is not the learner's, or was a refusal
create function public.begin_picture(
  p_user_id uuid,
  p_message_id bigint,
  p_picture_limit integer,
  p_try_limit integer,
  p_site_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.utc_today();
  usage public.daily_usage%rowtype;
  picture public.pictures%rowtype;
  new_id uuid := gen_random_uuid();
begin
  perform 1
  from public.messages m join public.chats c on c.id = m.chat_id
  where m.id = p_message_id
    and c.user_id = p_user_id
    and m.role = 'assistant'
    and cardinality(m.links) > 0;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;

  insert into public.daily_usage (user_id, day) values (p_user_id, today) on conflict do nothing;
  -- The lock makes a second tap, or another tab, wait for the first.
  select * into usage from public.daily_usage
  where user_id = p_user_id and day = today
  for update;

  select * into picture from public.pictures
  where user_id = p_user_id and about is null
  order by started_at desc
  limit 1;
  if found then
    if picture.started_at > now() - interval '3 minutes' then
      return jsonb_build_object('status', 'busy');
    end if;
    -- It never finished, so it is given back.
    perform public.cancel_picture(picture.id, true);
    select * into usage from public.daily_usage where user_id = p_user_id and day = today;
  end if;

  if usage.pictures >= p_picture_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  if usage.picture_tries >= p_try_limit then
    return jsonb_build_object('status', 'tries');
  end if;

  insert into public.picture_days (day) values (today) on conflict do nothing;
  update public.picture_days set made = made + 1 where day = today and made < p_site_limit;
  if not found then
    return jsonb_build_object('status', 'full');
  end if;
  update public.daily_usage
  set pictures = pictures + 1, picture_tries = picture_tries + 1
  where user_id = p_user_id and day = today;

  insert into public.pictures (id, user_id, message_id, path, counted_on)
  values (new_id, p_user_id, p_message_id, p_user_id || '/' || new_id || '.jpg', today)
  returning * into picture;
  return jsonb_build_object('status', 'ok', 'id', picture.id, 'path', picture.path);
end;
$$;

-- Drop a picture that failed, and give it back to the learner. The try stays counted. For the
-- site it stays counted too if it may have been paid for.
create function public.cancel_picture(p_picture_id uuid, p_was_paid boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  picture public.pictures%rowtype;
begin
  delete from public.pictures where id = p_picture_id and about is null returning * into picture;
  if found then
    update public.daily_usage set pictures = pictures - 1
    where user_id = picture.user_id and day = picture.counted_on and pictures > 0;
    if not p_was_paid then
      update public.picture_days set made = made - 1
      where day = picture.counted_on and made > 0;
    end if;
  end if;
end;
$$;

-- Drop a picture that was made and paid for, but must not be shown. It stays counted.
create function public.drop_picture(p_picture_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.pictures where id = p_picture_id and about is null;
$$;

-- False if it is gone, for example because the chat was deleted meanwhile. Safe to repeat.
create function public.save_picture(p_picture_id uuid, p_about text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pictures set about = coalesce(about, left(p_about, 300)) where id = p_picture_id;
  return found;
end;
$$;

revoke execute on function
  public.trash_picture(),
  public.begin_picture(uuid, bigint, integer, integer, integer),
  public.cancel_picture(uuid, boolean),
  public.drop_picture(uuid),
  public.save_picture(uuid, text)
from public, anon, authenticated;
grant execute on function
  public.begin_picture(uuid, bigint, integer, integer, integer),
  public.cancel_picture(uuid, boolean),
  public.drop_picture(uuid),
  public.save_picture(uuid, text)
to service_role;
