-- The progress map: how well each topic is known, badges, and points towards a daily goal.
-- Everything comes from quizzes, flashcards and questions; no AI is used. Days are UTC.

alter table public.profiles
  add column daily_goal smallint not null default 10 check (daily_goal in (5, 10, 20, 30));
grant update (daily_goal) on public.profiles to authenticated;

-- Points for practice: one for each card reviewed and each quiz question answered. Kept apart
-- from those tables, so deleting cards does not take days away. Questions asked are counted in
-- daily_usage already.
create table public.study_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  practice integer not null default 0,
  primary key (user_id, day)
);

-- One for each topic that has been Strong. It stays if the topic slips later.
create table public.topic_badges (
  topic_id bigint primary key references public.topics (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  earned_on date not null
);
create index topic_badges_user_id_idx on public.topic_badges (user_id);

alter table public.study_days enable row level security;
alter table public.topic_badges enable row level security;
revoke all on public.study_days, public.topic_badges from anon, authenticated;
grant select on public.study_days, public.topic_badges to authenticated;

create policy "Users can read their own study days"
  on public.study_days for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read their own badges"
  on public.topic_badges for select to authenticated
  using ((select auth.uid()) = user_id);

-- A learner's topics, or one of them, with a level:
--   new       nothing practised yet
--   learning  practised
--   strong    good results on at least two different days, and either
--             80% or more on average in the latest go at each quiz, with few cards forgotten, or
--             no quiz taken, and 80% of the cards known (remembered, with a wait of 5 days or more)
-- So making or starting cards never lowers a topic that quizzes show is known.
-- Runs as the caller, so row level security applies when a learner calls it.
create function public.topic_progress(p_user_id uuid, p_topic_id bigint default null)
returns table (
  topic_id bigint,
  name text,
  category text,
  level text,
  quiz_score integer,
  cards integer,
  cards_known integer,
  cards_due integer,
  good_days integer,
  last_studied date,
  -- The quiz to take next: one never taken, or else the weakest.
  quiz_id uuid,
  quiz_taken_on date
)
language sql
stable
security invoker
set search_path = ''
as $$
  with mine as (
    select t.id, t.name, t.category from public.topics t
    where t.user_id = p_user_id and (p_topic_id is null or t.id = p_topic_id)
  ),
  attempts as (
    select
      q.topic_id, a.quiz_id, a.finished_at, a.score::numeric / a.total as ratio,
      (a.finished_at at time zone 'utc')::date as day
    from public.quiz_attempts a
    join public.quizzes q on q.id = a.quiz_id
    join mine on mine.id = q.topic_id
    where a.finished_at is not null and a.total > 0
  ),
  latest as (
    select distinct on (quiz_id) * from attempts order by quiz_id, finished_at desc
  ),
  quiz as (
    select l.topic_id, avg(l.ratio) as score from latest l group by l.topic_id
  ),
  next_quiz as (
    select distinct on (q.topic_id) q.topic_id, q.id, l.day
    from public.quizzes q
    join mine on mine.id = q.topic_id
    left join latest l on l.quiz_id = q.id
    where q.questions is not null
    order by q.topic_id, l.ratio nulls first, l.finished_at, q.created_at
  ),
  card as (
    select
      f.topic_id, count(*) as total,
      count(*) filter (where f.interval_days >= 5) as known,
      count(*) filter (where f.due_on <= (now() at time zone 'utc')::date) as due,
      count(*) filter (where f.reviews > 0 and f.interval_days = 0) as forgotten
    from public.flashcards f join mine on mine.id = f.topic_id
    group by f.topic_id
  ),
  study as (
    select a.topic_id, a.day, a.ratio >= 0.8 as good from attempts a
    union all
    -- With cards, a good day needs three remembered.
    select
      f.topic_id, (r.created_at at time zone 'utc')::date,
      count(distinct f.id) filter (where r.rating in ('good', 'easy')) >= 3
    from public.card_reviews r
    join public.flashcards f on f.id = r.card_id
    join mine on mine.id = f.topic_id
    group by 1, 2
  ),
  days as (
    select s.topic_id, count(distinct s.day) filter (where s.good) as good, max(s.day) as latest
    from study s group by s.topic_id
  )
  select
    m.id, m.name, m.category,
    case
      when days.latest is null then 'new'
      when days.good >= 2
        and case
          when quiz.score is null then card.known >= 0.8 * card.total
          else quiz.score >= 0.8 and coalesce(card.forgotten <= 0.2 * card.total, true)
        end
      then 'strong'
      else 'learning'
    end,
    round(quiz.score * 100)::integer,
    coalesce(card.total, 0)::integer,
    coalesce(card.known, 0)::integer,
    coalesce(card.due, 0)::integer,
    coalesce(days.good, 0)::integer,
    days.latest,
    next_quiz.id,
    next_quiz.day
  from mine m
  left join quiz on quiz.topic_id = m.id
  left join card on card.topic_id = m.id
  left join days on days.topic_id = m.id
  left join next_quiz on next_quiz.topic_id = m.id
  -- A topic is left behind when its cards are deleted and it has no quiz.
  where card.total > 0 or next_quiz.id is not null or days.latest is not null;
$$;

-- Points for each day with any: practice, and questions asked.
create function public.study_history()
returns table (day date, points integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select d.day, sum(d.points)::integer
  from (
    select s.day, s.practice as points from public.study_days s
    where s.user_id = (select auth.uid())
    union all
    select u.day, u.questions from public.daily_usage u
    where u.user_id = (select auth.uid())
  ) d
  where d.day > (now() at time zone 'utc')::date - 400
  group by d.day
  having sum(d.points) > 0
  order by d.day desc;
$$;

-- Add points, and a badge if the topic is Strong now.
create function public.record_practice(p_user_id uuid, p_topic_id bigint, p_points integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.study_days as days (user_id, day, practice)
  values (p_user_id, public.utc_today(), p_points)
  on conflict (user_id, day) do update set practice = days.practice + excluded.practice;

  if p_topic_id is not null and not exists (
    select 1 from public.topic_badges where topic_id = p_topic_id
  ) then
    insert into public.topic_badges (topic_id, user_id, earned_on)
    select t.topic_id, p_user_id, public.utc_today()
    from public.topic_progress(p_user_id, p_topic_id) t
    where t.level = 'strong'
    on conflict do nothing;
  end if;
end;
$$;

create function public.on_quiz_finished()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.record_practice(
    new.user_id,
    (select topic_id from public.quizzes where id = new.quiz_id),
    jsonb_array_length(new.answers)
  );
  return null;
end;
$$;

create trigger quiz_finished
  after update of finished_at on public.quiz_attempts
  for each row when (old.finished_at is null and new.finished_at is not null)
  execute function public.on_quiz_finished();

create function public.on_card_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.record_practice(
    new.user_id, (select topic_id from public.flashcards where id = new.card_id), 1
  );
  return null;
end;
$$;

create trigger card_reviewed
  after insert on public.card_reviews
  for each row execute function public.on_card_reviewed();

revoke execute on function
  public.topic_progress(uuid, bigint),
  public.study_history(),
  public.record_practice(uuid, bigint, integer),
  public.on_quiz_finished(),
  public.on_card_reviewed()
from public, anon, authenticated;
grant execute on function public.topic_progress(uuid, bigint), public.study_history()
to authenticated;

-- Points for practice before this migration.
insert into public.study_days (user_id, day, practice)
select user_id, day, sum(points)
from (
  select user_id, (finished_at at time zone 'utc')::date as day, jsonb_array_length(answers) as points
  from public.quiz_attempts where finished_at is not null
  union all
  select user_id, (created_at at time zone 'utc')::date, 1 from public.card_reviews
) earlier
group by user_id, day;
