-- Topic names typed for an exam plan have passed the safety check. The server has no direct
-- access to tables, so it needs a function to say so.
create function public.mark_topics_screened(p_user_id uuid, p_topic_ids bigint[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.topics set screened = true
  where user_id = p_user_id and id = any (p_topic_ids) and not screened;
$$;

revoke execute on function public.mark_topics_screened(uuid, bigint[])
from public, anon, authenticated;
grant execute on function public.mark_topics_screened(uuid, bigint[]) to service_role;
