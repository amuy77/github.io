-- 送ったらすぐ、裏方（AI ワーカー）を起こす。
--
-- ai_jobs に待っている仕事があるときだけ、Edge Function wake-worker を呼ぶ（wake-worker が Claude の定期処理を 1 回動かす）。
-- 1 分ごとに呼ばれるのは次のファイル（20261224000100_wake_workers_cron.sql）。待っている仕事が無ければ、ここで終わり（Claude は動かない）。
-- 写真を送ったとき・「もう一度」を押したとき・一次から精読へ回ったとき、のどれでも、待っている仕事が増えたら同じように起こす。
-- 何度流しても同じ結果になる。DELETE はしない。

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;

-- 裏方 2 人（first = 一次、deep = 精読）を、最後にいつ起こして、うまくいったか
create table if not exists public.ai_worker_wakes (
  worker   text primary key check (worker in ('first', 'deep')),
  woke_at  timestamptz,
  -- 待っている仕事が片づかないまま、続けて何回起こしたか（間をあけるため）
  tries    int not null default 0,
  -- 最後に起こしたとき、Claude が受け付けたか。アプリはこれを見て「数分で」か「○時ごろ」かを言い分ける
  ok       boolean not null default false,
  status   text not null default 'NEVER'
);
insert into public.ai_worker_wakes (worker) values ('first'), ('deep') on conflict (worker) do nothing;

alter table public.ai_worker_wakes enable row level security;
revoke all on public.ai_worker_wakes from anon, authenticated, club_member;
grant select on public.ai_worker_wakes to authenticated;
drop policy if exists "ai_worker_wakes_select" on public.ai_worker_wakes;
create policy "ai_worker_wakes_select" on public.ai_worker_wakes for select to authenticated using (true);

-- 待っている仕事がある裏方を起こす。返すのは、起こした人数。
-- どの仕事をだれが取るかは routines/ai-worker.md の SQL と同じにしておくこと。
create or replace function public.wake_ai_workers() returns int
language plpgsql security definer set search_path = '' as $$
declare
  w public.ai_worker_wakes;
  waiting int;
  newest timestamptz;
  fresh boolean;
  gap interval;
  woke int := 0;
begin
  for w in select * from public.ai_worker_wakes order by worker for update skip locked loop
    if w.worker = 'deep' then
      select count(*), max(created_at) into waiting, newest from public.ai_jobs where status = 'pending' and payload ? 'escalate' and attempts < 4;
    else
      select count(*), max(created_at) into waiting, newest from public.ai_jobs where status = 'pending' and not (payload ? 'escalate') and attempts < 3;
    end if;
    if waiting = 0 then
      if w.tries <> 0 then update public.ai_worker_wakes set tries = 0 where worker = w.worker; end if;
      continue;
    end if;
    -- 新しい仕事なら 3 分あければ起こす（Claude 側の決まりは 1 時間に 30 回まで）。
    -- 起こしたのに片づかない仕事は、10 分・30 分・60 分と間をあける（起こしすぎて使用量を減らさない）
    fresh := w.tries = 0 or newest > w.woke_at;
    gap := case when fresh then interval '3 minutes' when w.tries = 1 then interval '10 minutes' when w.tries = 2 then interval '30 minutes' else interval '60 minutes' end;
    if w.woke_at is not null and w.woke_at > now() - gap then continue; end if;
    begin
      perform net.http_post(
        url := 'https://bzwwprtctvwinkesdfks.supabase.co/functions/v1/wake-worker',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          -- 合言葉は、お知らせ（lara-push）と同じもの。「うちのデータベースから呼んだ」しるし
          'x-lara-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'lara_push_cron')
        ),
        body := jsonb_build_object('worker', w.worker),
        timeout_milliseconds := 20000
      );
      update public.ai_worker_wakes set woke_at = now(), tries = case when fresh then 1 else w.tries + 1 end where worker = w.worker;
      woke := woke + 1;
    exception when others then
      -- 呼べなくても、もう 1 人のほうは続ける。定期の回があるので仕事は残らない
      update public.ai_worker_wakes set woke_at = now(), tries = w.tries + 1, ok = false, status = 'CALL_FAILED' where worker = w.worker;
    end;
  end loop;
  return woke;
end $$;
-- 呼べるのはデータベースの定期実行だけ（アプリからは呼べない）
revoke all on function public.wake_ai_workers() from public, anon, authenticated, service_role, club_member;

notify pgrst, 'reload schema';
