-- Remove network hashes from earlier days even when no guest visits.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'delete-old-guest-usage',
  '5 0 * * *',
  $$delete from public.guest_daily_usage where day < (now() at time zone 'utc')::date$$
);
