-- ためておいた返事（lara_replies）と、よくある話しかけの回数（lara_topics）。
--
-- 「おはよう」「何さい？」のような、だれでも言う話しかけには、ためておいた返事を使う（Claude を毎回呼ばないので、お金がかからない）。
-- まだ聞いたことのない返事から出して、毎日の定期処理が新しい返事を足していく（マンネリにしない）。
-- 書くのは 2 つ: はじめの分（source = seed。20261226000100）と、定期処理の AI ワーカー（source = daily）。
-- lara_topics は、話しかけの名前と回数だけ。だれが・いつ・何と話したかは残さない。
-- 同じお店の人は、みんな見える・忘れさせられる。お客さん（club_member）とログインしていない人（anon）は、さわれない。
-- 何度流しても同じ結果になる。DELETE はしない。

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;

-- ===== 1) ためておいた返事 =====
create table if not exists public.lara_replies (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- どの話しかけへの返事か（「おはよう」「何さい？」など。また明日 = 今日の分を話しおわったとき）
  topic       text not null check (length(btrim(topic)) between 1 and 20),
  say         text not null check (length(btrim(say)) between 1 and 80),
  -- いつの返事か（朝 6〜10 時・昼 〜17 時・夕方 〜20 時・夜）と、季節
  part        text not null default 'any' check (part in ('any', 'morning', 'day', 'evening', 'night')),
  season      text not null default 'any' check (season in ('any', 'spring', 'summer', 'autumn', 'winter')),
  -- 返事といっしょに、アプリの LaRa が始めること（_shared/laraActs.ts の名前）
  act         text check (act in ('outside', 'inside', 'fish', 'sky', 'treasure', 'friend', 'dance', 'ball')),
  source      text not null default 'daily' check (source in ('seed', 'daily')),
  -- 最後に使った時刻。まだなら null（まだのものから使う）
  heard_at    timestamptz,
  created_at  timestamptz not null default now(),
  unique (shop_id, topic, say)
);

alter table public.lara_replies enable row level security;
revoke all on public.lara_replies from anon, authenticated, club_member;
grant select, insert, delete on public.lara_replies to authenticated;
-- 直せるのは「聞いた」印だけ（中身を変えたいときは、忘れさせて、新しく足す）
grant update (heard_at) on public.lara_replies to authenticated;
drop policy if exists "lara_replies_select" on public.lara_replies;
drop policy if exists "lara_replies_insert" on public.lara_replies;
drop policy if exists "lara_replies_update" on public.lara_replies;
drop policy if exists "lara_replies_delete" on public.lara_replies;
create policy "lara_replies_select" on public.lara_replies for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "lara_replies_insert" on public.lara_replies for insert to authenticated with check (shop_id in (select public.my_shop_ids()));
create policy "lara_replies_update" on public.lara_replies for update to authenticated
  using (shop_id in (select public.my_shop_ids())) with check (shop_id in (select public.my_shop_ids()));
create policy "lara_replies_delete" on public.lara_replies for delete to authenticated using (shop_id in (select public.my_shop_ids()));

-- 返事がたまっている話しかけの一覧（見張り番に見せる。並びを決めておくと、キャッシュが効く）
create or replace function public.lara_reply_topics() returns setof text
language sql stable security invoker set search_path = '' as $$
  select distinct topic from public.lara_replies order by topic
$$;
revoke execute on function public.lara_reply_topics() from public, anon, club_member;
grant execute on function public.lara_reply_topics() to authenticated;

-- ===== 2) よくある話しかけの回数（よく聞かれるものから、返事を増やす） =====
create table if not exists public.lara_topics (
  shop_id        uuid not null references public.shops(id) on delete cascade,
  topic          text not null check (length(btrim(topic)) between 1 and 20),
  asked          integer not null default 1 check (asked >= 0),
  last_asked_at  timestamptz not null default now(),
  primary key (shop_id, topic)
);
alter table public.lara_topics enable row level security;
revoke all on public.lara_topics from anon, authenticated, club_member;
grant select, insert, delete on public.lara_topics to authenticated;
grant update (asked, last_asked_at) on public.lara_topics to authenticated;
drop policy if exists "lara_topics_select" on public.lara_topics;
drop policy if exists "lara_topics_insert" on public.lara_topics;
drop policy if exists "lara_topics_update" on public.lara_topics;
drop policy if exists "lara_topics_delete" on public.lara_topics;
create policy "lara_topics_select" on public.lara_topics for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "lara_topics_insert" on public.lara_topics for insert to authenticated with check (shop_id in (select public.my_shop_ids()));
create policy "lara_topics_update" on public.lara_topics for update to authenticated
  using (shop_id in (select public.my_shop_ids())) with check (shop_id in (select public.my_shop_ids()));
create policy "lara_topics_delete" on public.lara_topics for delete to authenticated using (shop_id in (select public.my_shop_ids()));

create or replace function public.lara_topic_asked(p_topic text) returns void
language sql security invoker set search_path = '' as $$
  insert into public.lara_topics as t (shop_id, topic)
  select s, btrim(p_topic) from public.my_shop_ids() s
  on conflict (shop_id, topic) do update set asked = t.asked + 1, last_asked_at = now()
$$;
revoke execute on function public.lara_topic_asked(text) from public, anon, club_member;
grant execute on function public.lara_topic_asked(text) to authenticated;

notify pgrst, 'reload schema';
