-- One row per conversation. Level and styles are copied from the account when
-- the chat starts, so the Adjust button can change them for that chat only.
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Ids come from src/lib/categories.ts, so categories can change without a migration.
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  title text not null check (char_length(title) between 1 and 80),
  education_level text check (
    education_level in ('primary', 'secondary', 'university', 'self_learner', 'not_sure')
  ),
  learning_styles text[] not null default '{}' check (
    cardinality(learning_styles) <= 2
    and array_position(learning_styles, null) is null
    and learning_styles <@ array['step_by_step', 'examples', 'short_summary', 'comparisons']
  ),
  created_at timestamptz not null default now()
);

create table public.messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  created_at timestamptz not null default now()
);

create index chats_user_id_created_at_idx on public.chats (user_id, created_at desc);
create index messages_chat_id_id_idx on public.messages (chat_id, id);

alter table public.chats enable row level security;
alter table public.messages enable row level security;

revoke all on public.chats, public.messages from anon, authenticated;
grant select on public.chats, public.messages to authenticated;
grant insert (category, title, education_level, learning_styles) on public.chats to authenticated;
grant update (education_level, learning_styles) on public.chats to authenticated;
grant insert (chat_id, role, content) on public.messages to authenticated;

create policy "Users can read their own chats"
  on public.chats for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own chats"
  on public.chats for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own chats"
  on public.chats for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can read messages in their own chats"
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.chats
      where chats.id = messages.chat_id and chats.user_id = (select auth.uid())
    )
  );

-- People can add questions only; answers are not theirs to write.
create policy "Users can add questions to their own chats"
  on public.messages for insert to authenticated
  with check (
    role = 'user'
    and char_length(content) <= 2000
    and exists (
      select 1 from public.chats
      where chats.id = messages.chat_id and chats.user_id = (select auth.uid())
    )
  );

-- Create a chat and its first question together, so neither exists alone.
-- Runs as the caller, so the policies above still apply.
create function public.start_chat(
  p_category text,
  p_question text,
  p_education_level text,
  p_learning_styles text[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_chat_id uuid;
begin
  insert into public.chats (category, title, education_level, learning_styles)
  values (
    p_category,
    left(regexp_replace(p_question, '\s+', ' ', 'g'), 80),
    p_education_level,
    p_learning_styles
  )
  returning id into new_chat_id;

  insert into public.messages (chat_id, role, content)
  values (new_chat_id, 'user', p_question);

  return new_chat_id;
end;
$$;

revoke execute on function public.start_chat(text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.start_chat(text, text, text, text[]) to authenticated;
