-- お店側（店主と彩加さんのホーム）の LaRa の島を、お店で 1 つにする。
-- いまは、スマホ 1 台ごとに別々の島になっている（つり図鑑・貝がら・持ちもの・模様替え・原っぱ・はたけ…）。
-- LaRa Club の「遊んだ記録」（club_play）と同じしくみで、お店の人みんなで 1 行を使う。
--
-- 決まり:
--  - お店 1 つに 1 行。同じお店の人だけが読める・書ける。お客さん（club_member）とログインしていない人（anon）は、さわれない
--  - 中身はアプリが作る（遊びの記録）。LaRa が言ったこと（語録）は、その人の予定から作った言葉がまじることがあるので、**送らない**（スマホごと）
--  - rev は書くたびに 1 ふえる。アプリは「読んだときの rev のままなら書く」ので、2 台で同時に遊んでも、片方の記録を消さない（合わせ方は src/features/play/playBook.ts）
--  - この SQL を流す前は、アプリは今まで通り、スマホごとの島で動く
-- 何度流しても同じ結果になる。DELETE はしない。
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;

create table if not exists public.shop_play (
  shop_id     uuid primary key references public.shops(id) on delete cascade,
  data        jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000),
  rev         integer not null default 1,
  updated_at  timestamptz not null default now()
);
alter table public.shop_play enable row level security;

-- rev と時刻は、アプリからは決められない
create or replace function public.shop_play_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rev := case when tg_op = 'INSERT' then 1 else old.rev + 1 end;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.shop_play_touch() from public, anon, authenticated;
drop trigger if exists shop_play_touch on public.shop_play;
create trigger shop_play_touch before insert or update on public.shop_play for each row execute function public.shop_play_touch();

-- Supabase は新しい表を anon・authenticated にそのまま許可するので、いったん全部外してから、決めたものだけ許す（消すのは、だれにも許さない）
revoke all on public.shop_play from public, anon, authenticated, club_member;
grant select, insert (shop_id, data), update (data) on public.shop_play to authenticated;

drop policy if exists "shop_play_select" on public.shop_play;
drop policy if exists "shop_play_insert" on public.shop_play;
drop policy if exists "shop_play_update" on public.shop_play;
create policy "shop_play_select" on public.shop_play for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "shop_play_insert" on public.shop_play for insert to authenticated with check (shop_id in (select public.my_shop_ids()));
create policy "shop_play_update" on public.shop_play for update to authenticated
  using (shop_id in (select public.my_shop_ids())) with check (shop_id in (select public.my_shop_ids()));

-- 花壇・テラス・ガチャが育つ「記録した日」も、お店のみんなの分を合わせて数える（島がひとつなら、育ち方もひとつ）。
-- 返すのは日付だけ（だれが・何を記録したかは返さない）。数え方は activity_days と同じ
create or replace function public.shop_activity_days(since date) returns setof date
language sql stable security definer set search_path = '' as $$
  with us as (select m.user_id from public.shop_members m where m.shop_id in (select public.my_shop_ids()))
  select distinct d from (
    select (c.created_at at time zone 'Asia/Tokyo')::date as d from public.clips c where c.user_id in (select user_id from us)
    union all select (r.created_at at time zone 'Asia/Tokyo')::date from public.recipes r where r.user_id in (select user_id from us) and r.status = 'published'
    union all select l.log_date from public.menu_logs l where l.user_id in (select user_id from us)
  ) x where d >= since order by 1
$$;
revoke execute on function public.shop_activity_days(date) from public, anon, authenticated, club_member;
grant execute on function public.shop_activity_days(date) to authenticated;

notify pgrst, 'reload schema';
