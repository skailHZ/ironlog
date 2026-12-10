-- IronLog: напоминания. Выполнить в SQL Editor ПОСЛЕ развёртывания функции remind.
-- Готовая версия с подставленным секретом создаётся локально: supabase/notify.local.sql (в репозиторий не попадает).

-- Серверная функция читает и пишет таблицу от имени сервиса
grant select, insert, update, delete on table public.docs to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Каждые 5 минут вызывать функцию remind
select cron.unschedule('ironlog-remind') where exists (select 1 from cron.job where jobname = 'ironlog-remind');
select cron.schedule('ironlog-remind', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://zyagwphebikuntpratlt.supabase.co/functions/v1/remind',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '__CRON_SECRET__'),
    body := '{}'::jsonb
  );
$job$);
