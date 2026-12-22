-- Payments move from Flutterwave to Dodo Payments, before any payment was taken.
-- Dodo's own record of a subscription is the truth: the server reads it from Dodo's
-- API and copies the plan here, so there is no month or upgrade sum to work out.
-- Card details never reach us. Learners read their own rows; only the server writes.

do $$
begin
  if exists (select 1 from public.payments) or exists (select 1 from public.subscriptions) then
    raise exception 'There are saved payments or plans. Move them before running this.';
  end if;
end;
$$;

drop view public.plan_status;
drop function public.record_payment(uuid, text, text, bigint, numeric, text, bigint, numeric);
drop function public.set_auto_renew(uuid, boolean);
drop table public.payments;
drop table public.subscriptions;

create table public.subscriptions (
  user_id uuid primary key references auth.users on delete cascade,
  plan text not null check (plan in ('plus', 'pro')),
  paid_until timestamptz not null,
  -- False once renewal is cancelled; the plan lasts until paid_until.
  auto_renew boolean not null,
  -- Dodo's word for the subscription, for the team: active, on_hold, cancelled...
  status text not null check (char_length(status) between 1 and 40),
  dodo_subscription_id text not null unique check (char_length(dodo_subscription_id) <= 100),
  updated_at timestamptz not null default now()
);

create table public.payments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  dodo_payment_id text not null unique check (char_length(dodo_payment_id) <= 100),
  amount numeric(10, 2) not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  paid_at timestamptz not null
);

create index payments_user_id_idx on public.payments (user_id, paid_at desc);

alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;

revoke all on public.subscriptions, public.payments from public, anon, authenticated, service_role;
grant select on public.subscriptions, public.payments to authenticated;
grant select, insert, update on public.subscriptions to service_role;
grant select, insert on public.payments to service_role;

create policy "Users can read their own plan"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own payments"
  on public.payments for select to authenticated
  using ((select auth.uid()) = user_id);

-- For the team, in the Supabase dashboard (US-25). No card details exist to show.
create view public.plan_status
with (security_invoker = true)
as
select
  u.email,
  s.plan,
  s.paid_until > now() as active,
  s.paid_until,
  s.auto_renew,
  s.status,
  p.last_payment_at,
  p.payments
from public.subscriptions s
join auth.users u on u.id = s.user_id
left join lateral (
  select max(paid_at) as last_payment_at, count(*) as payments
  from public.payments
  where user_id = s.user_id
) p on true;

revoke all on public.plan_status from public, anon, authenticated;
