-- File upload (US-17): a learner attaches a photo, PDF or Word file to a question.
-- The file is used for that one answer, then deleted. Only its name stays in the chat.

-- A private bucket. Browsers upload only through one-time signed URLs made by the server;
-- there are no storage policies, so no learner can list, read or change files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'uploads',
  'uploads',
  false,
  10485760, -- 10 MB
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

-- One row per file in the bucket, so the server can find, use and remove it.
create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 200),
  kind text not null check (kind in ('image', 'pdf', 'word')),
  -- Set once the file is attached to a question.
  message_id bigint unique references public.messages (id) on delete set null,
  created_at timestamptz not null default now()
);

create index uploads_created_at_idx on public.uploads (created_at);
create index uploads_user_id_idx on public.uploads (user_id);

alter table public.uploads enable row level security;
-- Only the server, with the secret key, uses this table.
revoke all on public.uploads from public, anon, authenticated;
grant select, insert, delete on public.uploads to service_role;

-- What a question had attached. The file itself is deleted after the answer.
alter table public.messages
  add column attachment_name text check (char_length(attachment_name) between 1 and 200),
  add column attachment_kind text check (attachment_kind in ('image', 'pdf', 'word')),
  add constraint messages_attachment_check check (
    (attachment_name is null) = (attachment_kind is null)
    and (attachment_name is null or role = 'user')
  );

-- Learners already cannot insert these columns: their insert grant names only
-- chat_id, role and content.

-- Links a fresh, unused upload to the user's own question. Server only.
create function public.attach_upload(p_user_id uuid, p_upload_id uuid, p_message_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  upload public.uploads%rowtype;
begin
  select * into upload from public.uploads
  where id = p_upload_id
    and user_id = p_user_id
    and message_id is null
    and created_at > now() - interval '1 hour'
  for update;
  if not found then
    return false;
  end if;

  update public.messages m
  set attachment_name = upload.name, attachment_kind = upload.kind
  from public.chats c
  where m.id = p_message_id
    and m.role = 'user'
    and m.kind is null
    and m.attachment_name is null
    and c.id = m.chat_id
    and c.user_id = p_user_id;
  if not found then
    return false;
  end if;

  update public.uploads set message_id = p_message_id where id = p_upload_id;
  return true;
end;
$$;

revoke execute on function public.attach_upload(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.attach_upload(uuid, uuid, bigint) to service_role;
grant update (message_id) on public.uploads to service_role;
