-- Unit 4: past chats (rename, delete, search) and answer feedback, with a
-- metrics view for the team.

-- Past chats are listed by when they were last used.
alter table public.chats add column last_used_at timestamptz not null default now();

update public.chats c
set last_used_at = coalesce(
  (select max(m.created_at) from public.messages m where m.chat_id = c.id),
  c.created_at
);

create index chats_user_id_last_used_at_idx on public.chats (user_id, last_used_at desc, id);

-- Runs as the owner, because users may not change last_used_at themselves.
create function public.touch_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chats set last_used_at = now() where id = new.chat_id;
  return new;
end;
$$;

revoke execute on function public.touch_chat() from public, anon, authenticated;

create trigger messages_touch_chat
  after insert on public.messages
  for each row when (new.role = 'user')
  execute function public.touch_chat();

-- Users can rename and delete their own chats. Deleting removes the messages,
-- answers and feedback with it. Daily usage is kept apart, so it is not reset.
grant update (title) on public.chats to authenticated;
grant delete on public.chats to authenticated;

create policy "Users can delete their own chats"
  on public.chats for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Finds the user's chats whose title or messages contain the text, ignoring
-- capitals. Runs as the caller, so only their own chats are searched.
create function public.search_chats(p_query text, p_limit integer)
returns table (
  id uuid,
  title text,
  category text,
  last_used_at timestamptz,
  snippet text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with pattern as (
    -- % and _ are wildcards in LIKE, so search for them literally.
    select '%' || replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' as value
  )
  select c.id, c.title, c.category, c.last_used_at, m.snippet
  from public.chats c
  cross join pattern
  left join lateral (
    select substr(
      m.content,
      greatest(strpos(lower(m.content), lower(p_query)) - 60, 1),
      160
    ) as snippet
    from public.messages m
    where m.chat_id = c.id and m.content ilike pattern.value
    order by m.id
    limit 1
  ) m on true
  where c.user_id = (select auth.uid())
    and (c.title ilike pattern.value or m.snippet is not null)
  order by c.last_used_at desc, c.id
  limit least(greatest(p_limit, 1), 200);
$$;

revoke execute on function public.search_chats(text, integer) from public, anon, authenticated;
grant execute on function public.search_chats(text, integer) to authenticated;

-- One "usable?" mark per answer. Refusals have no links and cannot be marked.
create table public.answer_feedback (
  message_id bigint primary key references public.messages (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  usable boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.answer_feedback enable row level security;
revoke all on public.answer_feedback from anon, authenticated;
grant select on public.answer_feedback to authenticated;
grant insert (message_id, usable) on public.answer_feedback to authenticated;
grant update (usable, updated_at) on public.answer_feedback to authenticated;

create policy "Users can read their own feedback"
  on public.answer_feedback for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can mark answers in their own chats"
  on public.answer_feedback for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.messages m join public.chats c on c.id = m.chat_id
      where m.id = message_id
        and m.role = 'assistant'
        and cardinality(m.links) > 0
        and c.user_id = (select auth.uid())
    )
  );

create policy "Users can change their own feedback"
  on public.answer_feedback for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Saves or changes a mark. Runs as the caller, so the policies above apply.
create function public.set_answer_feedback(p_message_id bigint, p_usable boolean)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.answer_feedback (message_id, usable)
  values (p_message_id, p_usable)
  on conflict (message_id) do update
    set usable = excluded.usable, updated_at = now();
$$;

revoke execute on function public.set_answer_feedback(bigint, boolean)
  from public, anon, authenticated;
grant execute on function public.set_answer_feedback(bigint, boolean) to authenticated;

-- For the team, in the Supabase dashboard. Totals only: no people or text.
-- A question's first answer is the one without a quick fix. Its follow-ups
-- are the quick fixes asked up to its first answer that was marked usable.
create view public.answer_metrics
with (security_invoker = true)
as
with recursive answer_root as (
  -- Every answer, with the question it ultimately answers.
  select m.id, m.source_id as question_id, m.quick_fix, m.created_at, m.links
  from public.messages m
  where m.role = 'assistant' and m.quick_fix is null
  union all
  select m.id, r.question_id, m.quick_fix, m.created_at, m.links
  from public.messages m
  join answer_root r on m.source_id = r.id
  where m.role = 'assistant' and m.quick_fix is not null
),
per_question as (
  select
    r.question_id,
    min(r.created_at) filter (where r.quick_fix is null) as asked_at,
    bool_or(r.quick_fix is null and cardinality(r.links) > 0) as answered,
    (array_agg(f.usable) filter (where r.quick_fix is null))[1] as first_usable,
    min(r.created_at) filter (where f.usable) as usable_at
  from answer_root r
  left join public.answer_feedback f on f.message_id = r.id
  group by r.question_id
),
follow_ups as (
  select p.question_id, count(r.id) as count
  from per_question p
  join answer_root r
    on r.question_id = p.question_id
    and r.quick_fix is not null
    and r.created_at <= p.usable_at
  group by p.question_id
)
select
  date_trunc('week', p.asked_at at time zone 'utc')::date as week,
  c.category,
  count(*) as first_answers,
  count(p.first_usable) as first_answers_marked,
  round(100.0 * count(p.first_usable) / nullif(count(*), 0), 1) as percent_marked,
  round(
    100.0 * count(*) filter (where p.first_usable) / nullif(count(p.first_usable), 0),
    1
  ) as first_try_success_percent,
  count(p.usable_at) as questions_with_a_usable_answer,
  round(avg(coalesce(f.count, 0)) filter (where p.usable_at is not null), 2)
    as average_follow_ups
from per_question p
join public.messages q on q.id = p.question_id
join public.chats c on c.id = q.chat_id
left join follow_ups f on f.question_id = p.question_id
where p.answered
group by 1, 2;

revoke all on public.answer_metrics from public, anon, authenticated;
