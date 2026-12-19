-- LaRa からのお知らせ（プッシュ通知）。
--   push_subscriptions: お知らせを受け取る端末（1 台 1 行）と、その端末の設定。データは人ごと。
--   push_log:           送った記録（同じお知らせを 2 回送らないため）。アプリからは見えない（サーバーだけが使う）。
-- 何度流しても同じ結果になる。DELETE はしない。
create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade default auth.uid(),
  -- ブラウザがくれる宛先（プッシュのサービスの URL）と、暗号化の鍵
  endpoint      text not null check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh        text not null check (length(p256dh) between 80 and 100),
  auth          text not null check (length(auth) between 16 and 40),
  -- どの端末か（一覧で見分ける用。例: iPhone）
  device        text not null default '' check (length(device) <= 60),
  -- 朝の天気と仕込みのヒント（毎朝）と、その時刻（日本時間。5:00〜11:30 の 30 分きざみ）
  morning       boolean not null default true,
  morning_time  text not null default '07:30' check (morning_time ~ '^(0[5-9]|1[01]):(00|30)$'),
  -- 週のはじめの手紙（月曜の朝）
  weekly        boolean not null default true,
  -- 続けて届かなかった回数（多くなったら送るのをやめる）と、最後に届いた時刻
  fail_count    integer not null default 0 check (fail_count >= 0),
  last_ok_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, endpoint)
);
drop trigger if exists push_subscriptions_updated on public.push_subscriptions;
create trigger push_subscriptions_updated before update on public.push_subscriptions for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions_select" on public.push_subscriptions;
drop policy if exists "push_subscriptions_insert" on public.push_subscriptions;
drop policy if exists "push_subscriptions_update" on public.push_subscriptions;
drop policy if exists "push_subscriptions_delete" on public.push_subscriptions;
create policy "push_subscriptions_select" on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_subscriptions_insert" on public.push_subscriptions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "push_subscriptions_update" on public.push_subscriptions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "push_subscriptions_delete" on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.push_log (
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  -- morning = 朝のお知らせ（key は日付 YYYY-MM-DD）
  kind            text not null check (kind in ('morning')),
  key             text not null check (length(key) <= 40),
  sent_at         timestamptz not null default now(),
  primary key (subscription_id, kind, key)
);
-- ポリシーを 1 つも作らない = アプリ（ログインした人）からは読めも書けもしない。サーバー（Edge Function）だけが使う
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;
