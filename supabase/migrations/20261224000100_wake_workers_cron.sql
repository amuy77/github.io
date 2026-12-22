-- 1 分ごとに、待っている仕事があるかを見る（pg_cron）。見るだけなので、仕事が無ければ何も起きない。
-- 先に 20261224000000_wake_workers.sql を流し、Edge Function wake-worker を置いておくこと。
-- 止めたいとき: select cron.unschedule('lara-wake');
-- 何度流しても同じ結果になる。
select cron.unschedule('lara-wake') where exists (select 1 from cron.job where jobname = 'lara-wake');
select cron.schedule('lara-wake', '* * * * *', $job$ select public.wake_ai_workers(); $job$);

-- 実行の記録が 1 日 1440 行たまるので、LaRa の分だけ、7 日より前を片づける（ほかのアプリの記録にはさわらない）
select cron.unschedule('lara-cron-tidy') where exists (select 1 from cron.job where jobname = 'lara-cron-tidy');
select cron.schedule('lara-cron-tidy', '17 19 * * *', $job$
  delete from cron.job_run_details
  where jobid in (select jobid from cron.job where jobname in ('lara-wake', 'lara-push', 'lara-cron-tidy')) and end_time < now() - interval '7 days';
$job$);
