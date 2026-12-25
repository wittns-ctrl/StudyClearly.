-- Quizzes and flashcards made from a file, instead of an answer in a chat. Each one counts as a
-- question. The file is deleted once it has been used; only its upload id stays, so that a
-- repeated request finds what was made instead of making it again.

alter table public.quizzes add column upload_id uuid unique;

alter table public.card_sets
  add column upload_id uuid unique,
  alter column last_message_id drop not null,
  add constraint card_sets_source_check
    check (num_nonnulls(last_message_id, upload_id) = 1);

-- Whether the user has a file that can be used now, locked so that a second tap waits.
create function public.lock_upload(p_user_id uuid, p_upload_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.uploads
  where id = p_upload_id
    and user_id = p_user_id
    and message_id is null
    and created_at > now() - interval '1 hour'
  for update;
  return found;
end;
$$;

-- Reserve a quiz for a file and count it as a question. The statuses are those of begin_quiz();
-- "none" means that the file is gone, used, or not the user's.
create function public.begin_file_quiz(
  p_user_id uuid,
  p_upload_id uuid,
  p_question_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  has_file boolean := public.lock_upload(p_user_id, p_upload_id);
  quiz public.quizzes%rowtype;
begin
  select * into quiz from public.quizzes
  where upload_id = p_upload_id and user_id = p_user_id;
  if quiz.questions is not null then
    return jsonb_build_object('status', 'ready', 'id', quiz.id);
  end if;
  if not has_file then
    return jsonb_build_object('status', 'none');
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

  insert into public.quizzes (user_id, upload_id, counted_on)
  values (p_user_id, p_upload_id, public.utc_today())
  returning * into quiz;
  return jsonb_build_object('status', 'ok', 'id', quiz.id);
end;
$$;

-- The same for a set of flashcards. "ready" also gives its topic.
create function public.begin_file_card_set(
  p_user_id uuid,
  p_upload_id uuid,
  p_question_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  has_file boolean := public.lock_upload(p_user_id, p_upload_id);
  cards public.card_sets%rowtype;
begin
  select * into cards from public.card_sets
  where upload_id = p_upload_id and user_id = p_user_id;
  if cards.ready then
    return jsonb_build_object('status', 'ready', 'id', cards.id, 'topic', cards.topic_id);
  end if;
  if not has_file then
    return jsonb_build_object('status', 'none');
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

  insert into public.card_sets (user_id, upload_id, counted_on)
  values (p_user_id, p_upload_id, public.utc_today())
  returning * into cards;
  return jsonb_build_object('status', 'ok', 'id', cards.id);
end;
$$;

-- Drop a quiz or a card set whose file was refused or had nothing to learn from. Like a refused
-- question, it stays counted: cancel_quiz() and cancel_card_set() are for failures of ours.
create function public.drop_file_study(p_user_id uuid, p_upload_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.quizzes
  where upload_id = p_upload_id and user_id = p_user_id and questions is null;
  delete from public.card_sets
  where upload_id = p_upload_id and user_id = p_user_id and not ready;
$$;

revoke execute on function
  public.lock_upload(uuid, uuid),
  public.begin_file_quiz(uuid, uuid, integer),
  public.begin_file_card_set(uuid, uuid, integer),
  public.drop_file_study(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.begin_file_quiz(uuid, uuid, integer),
  public.begin_file_card_set(uuid, uuid, integer),
  public.drop_file_study(uuid, uuid)
to service_role;
