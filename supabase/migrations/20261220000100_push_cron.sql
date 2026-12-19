-- LaRa からのお知らせを、15 分ごとに送りに行く（pg_cron → pg_net → Edge Function lara-push）。
-- 朝の時刻になった端末にだけ送るのは関数の側。ここは「15 分ごとに関数を呼ぶ」だけ。
-- 合言葉（x-lara-cron）は Vault の lara_push_cron から読む。ここには書かない（scripts/push-setup.mjs が入れる）。
-- 何度流しても同じ結果になる。
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('lara-push') where exists (select 1 from cron.job where jobname = 'lara-push');
select cron.schedule('lara-push', '*/15 * * * *', $job$
  select net.http_post(
    url := 'https://bzwwprtctvwinkesdfks.supabase.co/functions/v1/lara-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-lara-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'lara_push_cron')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$job$);
