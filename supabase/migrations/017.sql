-- Hosted deployment only. 01:00 UTC = 08:00 in Vietnam.
create extension if not exists pg_cron;
select cron.schedule('teehee-eligible-vouchers','0 1 * * *','select teehee.run_campaigns()');
