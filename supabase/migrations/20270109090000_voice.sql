-- Asking by voice: a recording becomes text in the question box. Recordings are never stored,
-- here or in a bucket; only how many a learner made today is counted.
alter table public.daily_usage add column recordings integer not null default 0;

-- Count a recording. False if the learner has none left today.
create function public.use_recording(p_user_id uuid, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.daily_usage (user_id, day)
  values (p_user_id, public.utc_today())
  on conflict do nothing;
  update public.daily_usage set recordings = recordings + 1
  where user_id = p_user_id and day = public.utc_today() and recordings < p_limit;
  return found;
end;
$$;

-- Give it back when the AI failed.
create function public.refund_recording(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.daily_usage set recordings = recordings - 1
  where user_id = p_user_id and day = public.utc_today() and recordings > 0;
$$;

revoke execute on function
  public.use_recording(uuid, integer),
  public.refund_recording(uuid)
from public, anon, authenticated;
grant execute on function
  public.use_recording(uuid, integer),
  public.refund_recording(uuid)
to service_role;
