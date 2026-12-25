-- Learners' notes: their own, and copies of answers. They are private, stay when a chat is
-- deleted, and go with the account.

create table public.note_folders (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  -- For the reference from notes, which keeps a note in a folder of its own subject and owner.
  unique (id, user_id, category)
);
create unique index note_folders_one_name_per_subject_idx
  on public.note_folders (user_id, category, lower(name));

create table public.notes (
  -- Chosen by the browser, so that saving a new note twice makes one.
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category ~ '^[a-z_]{1,40}$'),
  folder_id bigint,
  title text not null check (char_length(title) between 1 and 120),
  -- Markdown, like answers.
  content text not null check (char_length(content) <= 20000),
  -- The answer it is a copy of, and that answer's trusted links.
  message_id bigint references public.messages (id) on delete set null,
  links text[] not null default '{}',
  -- Changes with every save, so that an old copy on another screen cannot replace newer text.
  version uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, message_id),
  -- Deleting a folder keeps its notes.
  foreign key (folder_id, user_id, category)
    references public.note_folders (id, user_id, category) on delete set null (folder_id)
);
create index notes_user_id_idx on public.notes (user_id, updated_at desc);
create index notes_folder_id_idx on public.notes (folder_id);
create index notes_message_id_idx on public.notes (message_id);

alter table public.note_folders enable row level security;
alter table public.notes enable row level security;
revoke all on public.note_folders, public.notes from anon, authenticated;
grant select, delete on public.note_folders, public.notes to authenticated;
grant update (name) on public.note_folders to authenticated;

create policy "Users can read their own note folders"
  on public.note_folders for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can rename their own note folders"
  on public.note_folders for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own note folders"
  on public.note_folders for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own notes"
  on public.notes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can delete their own notes"
  on public.notes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- The caller's notes, the last changed first. With a query, every note that has all its words in
-- the title, the text or the folder's name. With a subject, that subject's notes in the folder,
-- or outside any folder. Runs as the caller, so the policies above apply.
create function public.list_notes(
  p_query text,
  p_category text,
  p_folder_id bigint,
  p_limit integer
)
returns table (
  id uuid,
  title text,
  category text,
  folder text,
  updated_at timestamptz,
  snippet text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with words as (
    select word, place
    from unnest((regexp_split_to_array(trim(p_query), '\s+'))[1:10]) with ordinality as list (word, place)
    where word <> ''
  )
  select
    n.id, n.title, n.category, f.name, n.updated_at,
    substr(
      n.content,
      greatest(1, coalesce((
        select strpos(lower(n.content), lower(w.word)) from words w
        where strpos(lower(n.content), lower(w.word)) > 0
        order by w.place limit 1
      ), 1) - 60),
      200
    )
  from public.notes n
  left join public.note_folders f on f.id = n.folder_id
  where n.user_id = (select auth.uid())
    and (p_category is null or (n.category = p_category and n.folder_id is not distinct from p_folder_id))
    and not exists (
      select 1 from words w
      where strpos(lower(concat_ws(' ', n.title, f.name, n.content)), lower(w.word)) = 0
    )
  order by n.updated_at desc, n.id
  limit least(greatest(p_limit, 1), 501);
$$;

-- How many notes the caller has in each folder, or outside any folder, by subject.
create function public.note_counts()
returns table (category text, folder_id bigint, notes bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select n.category, n.folder_id, count(*)
  from public.notes n
  where n.user_id = (select auth.uid())
  group by n.category, n.folder_id;
$$;

-- Makes counting and adding one step, so that the limits hold.
create function public.lock_notes(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('notes'), hashtext(p_user_id::text));
$$;

-- Returns {"status", "id"}: ok, exists (with the folder of that name) or limit.
create function public.add_note_folder(
  p_user_id uuid,
  p_category text,
  p_name text,
  p_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  folder bigint;
begin
  perform public.lock_notes(p_user_id);
  select id into folder from public.note_folders
  where user_id = p_user_id and category = p_category and lower(name) = lower(p_name);
  if found then
    return jsonb_build_object('status', 'exists', 'id', folder);
  end if;
  if (select count(*) from public.note_folders where user_id = p_user_id) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.note_folders (user_id, category, name)
  values (p_user_id, p_category, p_name)
  returning id into folder;
  return jsonb_build_object('status', 'ok', 'id', folder);
end;
$$;

-- Adds or changes a note. p_version is the new version, and p_known are the versions that this
-- screen knows: the last one it read or saved, and any it sent without hearing back. Returns:
--   ok       saved, or saved already
--   changed  another screen saved something newer
--   gone     it was deleted, or is not the user's
--   limit    there is no room for a new note
create function public.save_note(
  p_user_id uuid,
  p_note_id uuid,
  p_is_new boolean,
  p_known uuid[],
  p_version uuid,
  p_category text,
  p_folder_id bigint,
  p_title text,
  p_content text,
  p_limit integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  note public.notes%rowtype;
  folder bigint;
begin
  -- A folder that was deleted in the meantime.
  select id into folder from public.note_folders
  where id = p_folder_id and user_id = p_user_id and category = p_category;

  select * into note from public.notes where id = p_note_id and user_id = p_user_id for update;
  if found then
    if note.version = p_version then
      return 'ok';
    end if;
    if note.version <> all (p_known) then
      return 'changed';
    end if;
    update public.notes
    set category = p_category, folder_id = folder, title = p_title, content = p_content,
        version = p_version, updated_at = now()
    where id = p_note_id;
    return 'ok';
  end if;
  if not p_is_new then
    return 'gone';
  end if;

  perform public.lock_notes(p_user_id);
  if (select count(*) from public.notes where user_id = p_user_id) >= p_limit then
    return 'limit';
  end if;
  insert into public.notes (id, user_id, category, folder_id, title, content, version)
  values (p_note_id, p_user_id, p_category, folder, p_title, p_content, p_version)
  on conflict do nothing;
  if found then
    return 'ok';
  end if;
  -- A second request for the same note arrived first.
  return case
    when exists (select 1 from public.notes where id = p_note_id and user_id = p_user_id)
    then 'changed' else 'gone'
  end;
end;
$$;

-- Copies one of the user's answers into a note. Refusals and hints have no links and cannot be
-- copied. Returns {"status", "id"}: ok (also when it was copied earlier), limit or none.
create function public.save_answer_note(
  p_user_id uuid,
  p_message_id bigint,
  p_title text,
  p_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  answer record;
  note uuid;
begin
  select m.content, m.links, c.category into answer
  from public.messages m join public.chats c on c.id = m.chat_id
  where m.id = p_message_id
    and c.user_id = p_user_id
    and m.role = 'assistant'
    and cardinality(m.links) > 0;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  perform public.lock_notes(p_user_id);
  select id into note from public.notes
  where user_id = p_user_id and message_id = p_message_id;
  if found then
    return jsonb_build_object('status', 'ok', 'id', note);
  end if;
  if (select count(*) from public.notes where user_id = p_user_id) >= p_limit then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.notes (id, user_id, category, title, content, message_id, links)
  values (
    gen_random_uuid(), p_user_id, answer.category, p_title, answer.content, p_message_id,
    answer.links
  )
  returning id into note;
  return jsonb_build_object('status', 'ok', 'id', note);
end;
$$;

-- Quizzes and flashcards from a note. The hash is that of the text they were made from: while
-- it stays the same they are free to open again, and after a change new ones can be made.
alter table public.quizzes
  add column note_id uuid references public.notes (id) on delete set null,
  add column note_hash text;
create unique index quizzes_one_per_note_text_idx on public.quizzes (note_id, note_hash);

alter table public.card_sets
  add column note_id uuid references public.notes (id) on delete set null,
  add column note_hash text,
  drop constraint card_sets_source_check,
  add constraint card_sets_source_check
    check (num_nonnulls(last_message_id, upload_id, note_hash) = 1);
create index card_sets_note_id_idx on public.card_sets (note_id);

-- Reserve a quiz for a note and count it as a question. The statuses are those of begin_quiz().
create function public.begin_note_quiz(p_user_id uuid, p_note_id uuid, p_question_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  hash text;
  quiz public.quizzes%rowtype;
begin
  -- The lock makes a second tap wait for the first.
  select md5(content) into hash from public.notes
  where id = p_note_id and user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  select * into quiz from public.quizzes where note_id = p_note_id and note_hash = hash;
  if quiz.questions is not null then
    return jsonb_build_object('status', 'ready', 'id', quiz.id);
  end if;
  if quiz.id is not null then
    -- One that never finished can be taken over. It was counted the first time.
    if quiz.started_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'busy');
    end if;
    update public.quizzes set started_at = now() where id = quiz.id;
    return jsonb_build_object('status', 'ok', 'id', quiz.id);
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set questions = questions + 1
  where user_id = p_user_id and day = public.utc_today() and questions < p_question_limit;
  if not found then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.quizzes (user_id, note_id, note_hash, counted_on)
  values (p_user_id, p_note_id, hash, public.utc_today())
  returning * into quiz;
  return jsonb_build_object('status', 'ok', 'id', quiz.id);
end;
$$;

-- The same for a set of flashcards. "ready" also gives its topic. A set whose cards were all
-- deleted can be made again.
create function public.begin_note_card_set(
  p_user_id uuid,
  p_note_id uuid,
  p_question_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  hash text;
  cards public.card_sets%rowtype;
begin
  select md5(content) into hash from public.notes
  where id = p_note_id and user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  select * into cards from public.card_sets s
  where s.note_id = p_note_id and s.note_hash = hash
    and (not s.ready or exists (select 1 from public.flashcards f where f.set_id = s.id))
  order by s.ready desc limit 1;
  if cards.ready then
    return jsonb_build_object('status', 'ready', 'id', cards.id, 'topic', cards.topic_id);
  end if;
  if cards.id is not null then
    if cards.started_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'busy');
    end if;
    update public.card_sets set started_at = now() where id = cards.id;
    return jsonb_build_object('status', 'ok', 'id', cards.id);
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set questions = questions + 1
  where user_id = p_user_id and day = public.utc_today() and questions < p_question_limit;
  if not found then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.card_sets (user_id, note_id, note_hash, counted_on)
  values (p_user_id, p_note_id, hash, public.utc_today())
  returning * into cards;
  return jsonb_build_object('status', 'ok', 'id', cards.id);
end;
$$;

-- Drop a quiz or a card set whose note was refused or had nothing to learn from. It stays
-- counted, like drop_file_study().
create function public.drop_note_study(p_user_id uuid, p_note_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.quizzes
  where note_id = p_note_id and user_id = p_user_id and questions is null;
  delete from public.card_sets
  where note_id = p_note_id and user_id = p_user_id and not ready;
$$;

revoke execute on function
  public.list_notes(text, text, bigint, integer),
  public.note_counts(),
  public.lock_notes(uuid),
  public.add_note_folder(uuid, text, text, integer),
  public.save_note(uuid, uuid, boolean, uuid[], uuid, text, bigint, text, text, integer),
  public.save_answer_note(uuid, bigint, text, integer),
  public.begin_note_quiz(uuid, uuid, integer),
  public.begin_note_card_set(uuid, uuid, integer),
  public.drop_note_study(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.list_notes(text, text, bigint, integer),
  public.note_counts()
to authenticated;
-- Only the server calls these, with the secret key.
grant execute on function
  public.add_note_folder(uuid, text, text, integer),
  public.save_note(uuid, uuid, boolean, uuid[], uuid, text, bigint, text, text, integer),
  public.save_answer_note(uuid, bigint, text, integer),
  public.begin_note_quiz(uuid, uuid, integer),
  public.begin_note_card_set(uuid, uuid, integer),
  public.drop_note_study(uuid, uuid)
to service_role;
