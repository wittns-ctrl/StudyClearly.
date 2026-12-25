-- Flashcards made from a chat, and their reviews. Cards are kept when their chat is deleted,
-- because they feed the learner's progress. All of it goes with the account.

-- One go at making cards from a chat. A later set covers only the newer answers.
create table public.card_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  chat_id uuid references public.chats (id) on delete set null,
  topic_id bigint references public.topics (id) on delete cascade,
  -- The last answer it covers.
  last_message_id bigint not null,
  ready boolean not null default false,
  -- The day it was counted, to give the question back if writing fails.
  counted_on date not null,
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index card_sets_chat_id_idx on public.card_sets (chat_id);
create index card_sets_user_id_idx on public.card_sets (user_id);
create index card_sets_topic_id_idx on public.card_sets (topic_id);

create table public.flashcards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  set_id uuid not null references public.card_sets (id) on delete cascade,
  topic_id bigint not null references public.topics (id) on delete cascade,
  front text not null check (char_length(front) between 1 and 500),
  back text not null check (char_length(back) between 1 and 1000),
  -- When to review it next; see src/lib/flashcards.ts. Days are UTC, like the daily limits.
  due_on date not null default (now() at time zone 'utc')::date,
  interval_days integer not null default 0 check (interval_days between 0 and 365),
  ease numeric(4, 2) not null default 2.5 check (ease between 1.3 and 5),
  reviews integer not null default 0,
  created_at timestamptz not null default now()
);
create index flashcards_user_id_due_on_idx on public.flashcards (user_id, due_on);
create index flashcards_topic_id_idx on public.flashcards (topic_id);
create index flashcards_set_id_idx on public.flashcards (set_id);

create table public.card_reviews (
  id bigint generated always as identity primary key,
  card_id bigint not null references public.flashcards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating text not null check (rating in ('again', 'hard', 'good', 'easy')),
  created_at timestamptz not null default now()
);
create index card_reviews_card_id_idx on public.card_reviews (card_id);
create index card_reviews_user_id_idx on public.card_reviews (user_id, created_at desc);

alter table public.card_sets enable row level security;
alter table public.flashcards enable row level security;
alter table public.card_reviews enable row level security;
revoke all on public.card_sets, public.flashcards, public.card_reviews from anon, authenticated;
grant select on public.card_sets, public.flashcards, public.card_reviews to authenticated;
-- Learners may correct and delete their cards. Only the server sets the review dates.
grant update (front, back), delete on public.flashcards to authenticated;

create policy "Users can read their own card sets"
  on public.card_sets for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own flashcards"
  on public.flashcards for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can change their own flashcards"
  on public.flashcards for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own flashcards"
  on public.flashcards for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own card reviews"
  on public.card_reviews for select to authenticated
  using ((select auth.uid()) = user_id);

-- The caller's cards by topic. Runs as the caller, so the policies above apply.
create function public.card_decks()
returns table (topic_id bigint, name text, category text, cards bigint, due bigint, next_due date)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    t.id, t.name, t.category, count(*),
    count(*) filter (where f.due_on <= (now() at time zone 'utc')::date),
    min(f.due_on)
  from public.flashcards f join public.topics t on t.id = f.topic_id
  group by t.id
  order by min(f.due_on), t.name, t.id;
$$;

-- Reserve a card set for a chat and count it as a question. Returns
-- {"status", "id", "after", "topic"}:
--   ok     the caller should write cards now, about the answers after message "after"
--   ready  the newest answers already have cards, under "topic"
--   busy   it is being written by another request
--   limit  the user has no questions left today
--   none   the chat does not exist, is not the user's, or has no answers to use
create function public.begin_card_set(p_user_id uuid, p_chat_id uuid, p_question_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest bigint;
  unfinished public.card_sets%rowtype;
  done public.card_sets%rowtype;
  new_id uuid;
begin
  -- The lock makes a second tap wait for the first.
  perform 1 from public.chats where id = p_chat_id and user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'none');
  end if;
  select max(id) into latest from public.messages
  where chat_id = p_chat_id and role = 'assistant' and cardinality(links) > 0;
  if latest is null then
    return jsonb_build_object('status', 'none');
  end if;

  -- A set whose cards were all deleted no longer covers anything.
  select * into done from public.card_sets s
  where s.chat_id = p_chat_id and s.ready
    and exists (select 1 from public.flashcards f where f.set_id = s.id)
  order by s.last_message_id desc limit 1;
  if done.last_message_id >= latest then
    return jsonb_build_object('status', 'ready', 'id', done.id, 'topic', done.topic_id);
  end if;

  select * into unfinished from public.card_sets where chat_id = p_chat_id and not ready limit 1;
  if found then
    -- One that never finished can be taken over. It was counted the first time.
    if unfinished.started_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'busy');
    end if;
    update public.card_sets set started_at = now(), last_message_id = latest
    where id = unfinished.id;
    return jsonb_build_object(
      'status', 'ok', 'id', unfinished.id, 'after', coalesce(done.last_message_id, 0)
    );
  end if;

  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set questions = questions + 1
  where user_id = p_user_id and day = public.utc_today() and questions < p_question_limit;
  if not found then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.card_sets (user_id, chat_id, last_message_id, counted_on)
  values (p_user_id, p_chat_id, latest, public.utc_today())
  returning id into new_id;
  return jsonb_build_object('status', 'ok', 'id', new_id, 'after', coalesce(done.last_message_id, 0));
end;
$$;

-- Safe to repeat: a set that is already written stays as it is. Returns its topic.
create function public.save_card_set(
  p_set_id uuid,
  p_category text,
  p_topic text,
  p_cards jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  topic bigint;
begin
  select user_id into owner from public.card_sets where id = p_set_id and not ready for update;
  if not found then
    return (select topic_id from public.card_sets where id = p_set_id);
  end if;

  insert into public.topics (user_id, category, name) values (owner, p_category, p_topic)
  on conflict do nothing;
  select id into topic from public.topics
  where user_id = owner and category = p_category and lower(name) = lower(p_topic);

  insert into public.flashcards (user_id, set_id, topic_id, front, back)
  select owner, p_set_id, topic, card ->> 'front', card ->> 'back'
  from jsonb_array_elements(p_cards) with ordinality as list (card, place)
  order by place;
  update public.card_sets set ready = true, topic_id = topic where id = p_set_id;
  return topic;
end;
$$;

-- Drop a set that could not be written, and give the question back.
create function public.cancel_card_set(p_set_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with dropped as (
    delete from public.card_sets where id = p_set_id and not ready
    returning user_id, counted_on
  )
  update public.daily_usage usage set questions = usage.questions - 1
  from dropped
  where usage.user_id = dropped.user_id
    and usage.day = dropped.counted_on
    and usage.questions > 0;
$$;

-- Save one review. p_reviews is how many the card had before, so a repeated request changes
-- nothing. False if the card does not exist or is not the user's.
create function public.review_card(
  p_user_id uuid,
  p_card_id bigint,
  p_reviews integer,
  p_rating text,
  p_interval_days integer,
  p_ease numeric
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.flashcards
  set reviews = reviews + 1, interval_days = p_interval_days, ease = p_ease,
      due_on = public.utc_today() + p_interval_days
  where id = p_card_id and user_id = p_user_id and reviews = p_reviews;
  if found then
    insert into public.card_reviews (card_id, user_id, rating)
    values (p_card_id, p_user_id, p_rating);
    return true;
  end if;
  return exists (
    select 1 from public.flashcards
    where id = p_card_id and user_id = p_user_id and reviews > p_reviews
  );
end;
$$;

revoke execute on function
  public.card_decks(),
  public.begin_card_set(uuid, uuid, integer),
  public.save_card_set(uuid, text, text, jsonb),
  public.cancel_card_set(uuid),
  public.review_card(uuid, bigint, integer, text, integer, numeric)
from public, anon, authenticated;

grant execute on function public.card_decks() to authenticated;
-- Only the server calls these, with the secret key.
grant execute on function
  public.begin_card_set(uuid, uuid, integer),
  public.save_card_set(uuid, text, text, jsonb),
  public.cancel_card_set(uuid),
  public.review_card(uuid, bigint, integer, text, integer, numeric)
to service_role;
