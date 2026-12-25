-- お客さんが、いちばんの友だちに LuRu を選んだときの会話: LuRu のためた返事と、「もう聞いた」印。
--
-- LaRa の返事（lara_replies）には混ぜない: お店の LaRa（lara-chat）が、同じ表から返事を選んでいるので、LuRu の言葉が LaRa の口から出てしまう。
-- 回数・費用・月の上限は、LaRa と同じ表・同じ関数で数える（20270103000000_club_talk.sql。どちらと話しても、家族で 1 日の回数はひとつ）。
-- 表は、どちらもサーバーだけがさわる（お客さんも、お店のメンバーも、ログインしていない人も、読めない・書けない）。
-- 返事の中身は、次の 20270104000100_club_luru_replies_seed.sql（下書きの 240 個。店主の確認のあとで直す）。
-- 前提: 20270103000000_club_talk.sql を先に当てること。何度流しても同じ結果になる。DELETE はしない。

-- ===== 1) LuRu のためた返事 =====
create table if not exists public.luru_replies (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- どの話しかけへの返事か。LaRa の返事（lara_replies）と同じ名前を使う
  topic       text not null check (length(btrim(topic)) between 1 and 20),
  say         text not null check (length(btrim(say)) between 1 and 80),
  part        text not null default 'any' check (part in ('any', 'morning', 'day', 'evening', 'night')),
  season      text not null default 'any' check (season in ('any', 'spring', 'summer', 'autumn', 'winter')),
  -- 返事といっしょに、アプリの LuRu が始めること（_shared/laraActs.ts の名前）
  act         text check (act in ('outside', 'inside', 'fish', 'sky', 'treasure', 'friend', 'dance', 'ball')),
  created_at  timestamptz not null default now(),
  unique (shop_id, topic, say)
);
alter table public.luru_replies enable row level security;
revoke all on public.luru_replies from public, anon, authenticated, club_member;

-- ===== 2) もう聞いた、LuRu の返事（お客さんひとりずつ。家族のだれかが聞いていれば、聞いたことにする） =====
create table if not exists public.club_luru_heard (
  user_id    uuid not null references public.club_members(user_id) on delete cascade,
  reply_id   uuid not null references public.luru_replies(id) on delete cascade,
  heard_at   timestamptz not null default now(),
  primary key (user_id, reply_id)
);
alter table public.club_luru_heard enable row level security;
revoke all on public.club_luru_heard from public, anon, authenticated, club_member;

-- ===== 3) ためた返事がある話しかけ（その人のお店の分） =====
create or replace function public.club_luru_topics(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(distinct r.topic), '[]'::jsonb)
  from public.luru_replies r join public.club_members me on me.shop_id = r.shop_id
  where me.user_id = p_user
$$;

-- ===== 4) ためた返事（その話しかけの分）。「聞いた」印は、家族のだれかが聞いた、いちばん新しい時刻 =====
create or replace function public.club_luru_replies(p_user uuid, p_topic text)
returns table (id uuid, topic text, say text, part text, season text, act text, heard_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.topic, r.say, r.part, r.season, r.act,
    (select max(h.heard_at) from public.club_luru_heard h where h.reply_id = r.id and h.user_id in (select public.club_household_of(p_user)))
  from public.luru_replies r join public.club_members me on me.shop_id = r.shop_id
  where me.user_id = p_user and r.topic = p_topic
$$;

-- 聞いた印を付ける。ほかのお店の返事には付けられない
create or replace function public.club_luru_heard_mark(p_user uuid, p_reply uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.club_luru_heard (user_id, reply_id)
  select me.user_id, r.id from public.club_members me join public.luru_replies r on r.shop_id = me.shop_id
  where me.user_id = p_user and r.id = p_reply
  on conflict (user_id, reply_id) do update set heard_at = now()
$$;

revoke execute on function public.club_luru_topics(uuid), public.club_luru_replies(uuid, text), public.club_luru_heard_mark(uuid, uuid) from public, anon, authenticated, club_member;
grant execute on function public.club_luru_topics(uuid), public.club_luru_replies(uuid, text), public.club_luru_heard_mark(uuid, uuid) to service_role;
