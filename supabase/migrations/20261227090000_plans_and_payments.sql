-- Unit 5: paid plans (Plus and Pro), paid by card through Flutterwave.
-- Card details never reach us: Flutterwave's own page takes them. We keep only
-- the plan, dates, amounts and Flutterwave's reference numbers.
-- Learners can read their own rows. Only the server (secret key) writes, and
-- only after it has verified the payment with Flutterwave.

create table public.subscriptions (
  user_id uuid primary key references auth.users on delete cascade,
  plan text not null check (plan in ('plus', 'pro')),
  paid_until timestamptz not null,
  -- False once the learner cancels renewal; the plan lasts until paid_until.
  auto_renew boolean not null default true,
  -- Flutterwave's customer number, which ties monthly renewals to the account.
  flw_customer_id bigint,
  updated_at timestamptz not null default now()
);

create index subscriptions_flw_customer_id_idx on public.subscriptions (flw_customer_id);

create table public.payments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  plan text not null check (plan in ('plus', 'pro')),
  -- Our reference for a checkout, or Flutterwave's for a renewal.
  tx_ref text not null unique check (char_length(tx_ref) between 1 and 100),
  flw_transaction_id bigint unique,
  amount numeric(10, 2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending' check (status in ('pending', 'successful')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index payments_user_id_idx on public.payments (user_id, created_at desc);

alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;

revoke all on public.subscriptions, public.payments from public, anon, authenticated;
grant select on public.subscriptions, public.payments to authenticated;

create policy "Users can read their own plan"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own payments"
  on public.payments for select to authenticated
  using ((select auth.uid()) = user_id);

-- Records a payment that the server has verified with Flutterwave, and extends
-- the plan by a month. Safe to call twice for the same payment. Returns:
--   ok    the plan was extended
--   done  this payment was already recorded
--
-- p_tx_ref is our checkout reference for a first payment, or Flutterwave's
-- reference for a renewal. Moving from Plus to Pro turns the unused Plus time
-- into Pro time at p_upgrade_ratio (Plus price / Pro price).
create function public.record_payment(
  p_user_id uuid,
  p_plan text,
  p_tx_ref text,
  p_flw_transaction_id bigint,
  p_amount numeric,
  p_currency text,
  p_flw_customer_id bigint,
  p_upgrade_ratio numeric
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_plan public.subscriptions;
  starts timestamptz := now();
begin
  -- One payment at a time per account.
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));

  if exists (select 1 from public.payments where flw_transaction_id = p_flw_transaction_id) then
    return 'done';
  end if;

  update public.payments
  set status = 'successful', flw_transaction_id = p_flw_transaction_id,
      amount = p_amount, currency = p_currency, paid_at = now()
  where tx_ref = p_tx_ref and user_id = p_user_id and plan = p_plan and status = 'pending';
  if not found then
    insert into public.payments
      (user_id, plan, tx_ref, flw_transaction_id, amount, currency, status, paid_at)
    values
      (p_user_id, p_plan, p_tx_ref, p_flw_transaction_id, p_amount, p_currency, 'successful', now());
  end if;

  select * into current_plan from public.subscriptions where user_id = p_user_id for update;
  if found and current_plan.paid_until > now() then
    if current_plan.plan = p_plan then
      starts := current_plan.paid_until;
    elsif current_plan.plan = 'plus' and p_plan = 'pro' then
      starts := now() + (current_plan.paid_until - now()) * p_upgrade_ratio;
    end if;
  end if;

  insert into public.subscriptions as s (user_id, plan, paid_until, auto_renew, flw_customer_id)
  values (p_user_id, p_plan, starts + interval '1 month', true, p_flw_customer_id)
  on conflict (user_id) do update
    set plan = excluded.plan, paid_until = excluded.paid_until, auto_renew = true,
        flw_customer_id = coalesce(excluded.flw_customer_id, s.flw_customer_id),
        updated_at = now();
  return 'ok';
end;
$$;

-- Stops or restarts renewal. The plan stays until paid_until either way.
create function public.set_auto_renew(p_user_id uuid, p_auto_renew boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.subscriptions set auto_renew = p_auto_renew, updated_at = now()
  where user_id = p_user_id;
$$;

revoke execute on function
  public.record_payment(uuid, text, text, bigint, numeric, text, bigint, numeric),
  public.set_auto_renew(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.record_payment(uuid, text, text, bigint, numeric, text, bigint, numeric),
  public.set_auto_renew(uuid, boolean)
to service_role;

-- Pending checkouts are added by the server too.
grant select, insert on public.payments to service_role;
grant select on public.subscriptions to service_role;

-- For the team, in the Supabase dashboard (US-25): each account's plan and its
-- latest payment. No card details exist to show.
create view public.plan_status
with (security_invoker = true)
as
select
  u.email,
  s.plan,
  s.paid_until > now() as active,
  s.paid_until,
  s.auto_renew,
  p.last_payment_at,
  p.last_payment_status,
  p.payments
from public.subscriptions s
join auth.users u on u.id = s.user_id
left join lateral (
  select
    max(paid_at) as last_payment_at,
    (array_agg(status order by created_at desc))[1] as last_payment_status,
    count(*) filter (where status = 'successful') as payments
  from public.payments
  where user_id = s.user_id
) p on true;

revoke all on public.plan_status from public, anon, authenticated;
