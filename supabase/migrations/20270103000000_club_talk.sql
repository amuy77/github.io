-- LaRa Club: お客さんも LaRa と話せる — 土台（docs/lara-village.md「お客さんも、LaRa と自由に話せる」）
--
-- 残すもの・残さないもの:
--  - **話の中身は、このデータベースには残さない。** 残すのは「使った分（回数とお金）」と「その人がもう聞いた、ためた返事」だけ
--  - 回数は、同じカードを使う人（家族）で数える: ふだんは 1 日 10 往復・来店した日は 30 往復（数字は _shared/laraRules.ts の TALK_A_DAY）
--  - お金は、お店全体の 1 か月で見る（月 5,000 円から。こえたら、ふだんの会話は、ためた返事だけになる。気になる話の返事は止めない）
--
-- だれがさわれるか:
--  - 表も関数も、サーバー（受け口 club-chat）だけ。お客さんにも、お店のメンバーにも、表は見せない
--  - お店のメンバーが読めるのは、今月の合計だけ（club_talk_month。だれが・何を話したかは、出ない）
--
-- 前提: 20261221000000_club.sql・20261226000000_lara_replies.sql・20261231000000_club_family.sql・20270101000000_club_kids.sql を先に当てること。
-- 何度流しても同じ結果になる。

-- ===== 1) 使った分 =====
create table if not exists public.club_talk_usage (
  id                  uuid primary key default gen_random_uuid(),
  shop_id             uuid not null references public.shops(id) on delete cascade,
  -- 退会しても、お店の「今月の合計」が減らないように、行は残す（だれの分かは消える）
  user_id             uuid references public.club_members(user_id) on delete set null,
  -- 日本時間の日付（1 日の回数と、月の合計を、これで数える）
  day                 date not null default ((now() at time zone 'Asia/Tokyo')::date),
  model               text not null check (length(model) <= 60),
  rounds              integer not null check (rounds between 1 and 20),
  input_tokens        integer not null check (input_tokens >= 0),
  cache_write_tokens  integer not null check (cache_write_tokens >= 0),
  cache_read_tokens   integer not null check (cache_read_tokens >= 0),
  output_tokens       integer not null check (output_tokens >= 0),
  cost_usd            numeric(10, 5) not null check (cost_usd >= 0),
  created_at          timestamptz not null default now()
);
create index if not exists club_talk_usage_shop_day_idx on public.club_talk_usage(shop_id, day);
create index if not exists club_talk_usage_user_day_idx on public.club_talk_usage(user_id, day) where user_id is not null;
alter table public.club_talk_usage enable row level security;
revoke all on public.club_talk_usage from public, anon, authenticated, club_member;

-- ===== 2) もう聞いた、ためた返事（お店の印 lara_replies.heard_at とは別に、お客さんの分は、ひとりずつ持つ） =====
create table if not exists public.club_reply_heard (
  user_id    uuid not null references public.club_members(user_id) on delete cascade,
  reply_id   uuid not null references public.lara_replies(id) on delete cascade,
  heard_at   timestamptz not null default now(),
  primary key (user_id, reply_id)
);
alter table public.club_reply_heard enable row level security;
revoke all on public.club_reply_heard from public, anon, authenticated, club_member;

-- ===== 3) 話しはじめる前に、受け口が読むもの =====
-- その人の呼び名・家族が入れた子の呼び名・今日話した回数と呼んだ回数（家族の合計）・今日来店したか・お店の今月の合計・ためた返事がある話しかけ。
-- p_model は「1 日の回数に数える返事」のモデル（_shared/laraRules.ts の TALK_MODEL。数え方を 1 か所にするために、受け口から渡す）
create or replace function public.club_talk_state(p_user uuid, p_model text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.club_members;
  today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  select * into me from public.club_members where user_id = p_user;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no-member'); end if;
  return jsonb_build_object(
    'ok', true,
    'shop_id', me.shop_id,
    'name', me.display_name,
    'kids', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name) order by k.created_at, k.id)
      from public.club_kids k where k.user_id in (select public.club_household_of(p_user))), '[]'::jsonb),
    'talked', (select count(*) from public.club_talk_usage u
      where u.user_id in (select public.club_household_of(p_user)) and u.day = today and u.model = p_model),
    -- 今日 LaRa を呼んだ回数（全部。いたずらで何百回も送られたときに止めるため）
    'calls', (select count(*) from public.club_talk_usage u
      where u.user_id in (select public.club_household_of(p_user)) and u.day = today),
    'visited', exists (select 1 from public.club_visits v
      where v.user_id in (select public.club_household_of(p_user)) and v.shop_id = me.shop_id and v.day = today),
    'month_usd', coalesce((select sum(u.cost_usd) from public.club_talk_usage u
      where u.shop_id = me.shop_id and u.day >= date_trunc('month', today)::date), 0),
    'topics', coalesce((select jsonb_agg(distinct r.topic) from public.lara_replies r where r.shop_id = me.shop_id), '[]'::jsonb));
end $$;

-- ===== 4) ためた返事（その話しかけの分）。「聞いた」印は、家族のだれかが聞いた、いちばん新しい時刻 =====
create or replace function public.club_talk_replies(p_user uuid, p_topic text)
returns table (id uuid, topic text, say text, part text, season text, act text, heard_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.topic, r.say, r.part, r.season, r.act,
    (select max(h.heard_at) from public.club_reply_heard h where h.reply_id = r.id and h.user_id in (select public.club_household_of(p_user)))
  from public.lara_replies r join public.club_members me on me.shop_id = r.shop_id
  where me.user_id = p_user and r.topic = p_topic
$$;

-- 聞いた印を付ける。ほかのお店の返事には付けられない
create or replace function public.club_talk_heard(p_user uuid, p_reply uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.club_reply_heard (user_id, reply_id)
  select me.user_id, r.id from public.club_members me join public.lara_replies r on r.shop_id = me.shop_id
  where me.user_id = p_user and r.id = p_reply
  on conflict (user_id, reply_id) do update set heard_at = now()
$$;

-- ===== 5) 使った分を書きとめる（数だけ） =====
create or replace function public.club_talk_used(p_user uuid, p_model text, p_rounds integer, p_input integer, p_cache_write integer, p_cache_read integer, p_output integer, p_cost numeric)
returns void language sql security definer set search_path = '' as $$
  insert into public.club_talk_usage (shop_id, user_id, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  select me.shop_id, me.user_id, p_model, p_rounds, p_input, p_cache_write, p_cache_read, p_output, p_cost
  from public.club_members me where me.user_id = p_user
$$;

revoke execute on function public.club_talk_state(uuid, text), public.club_talk_replies(uuid, text), public.club_talk_heard(uuid, uuid),
  public.club_talk_used(uuid, text, integer, integer, integer, integer, integer, numeric) from public, anon, authenticated, club_member;
grant execute on function public.club_talk_state(uuid, text), public.club_talk_replies(uuid, text), public.club_talk_heard(uuid, uuid),
  public.club_talk_used(uuid, text, integer, integer, integer, integer, integer, numeric) to service_role;

-- ===== 6) お店のメンバーが見るもの: 今月の合計だけ =====
-- 出すのは、合計のお金・返事の数・話した人の数。だれが話したか・何を話したかは、出ない（話の中身は、そもそも残していない）
create or replace function public.club_talk_month() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'usd', coalesce(sum(u.cost_usd), 0),
    'replies', count(*),
    'people', count(distinct u.user_id))
  from public.club_talk_usage u
  where u.shop_id in (select public.my_shop_ids())
    and u.day >= date_trunc('month', (now() at time zone 'Asia/Tokyo')::date)::date
$$;
revoke execute on function public.club_talk_month() from public, anon, club_member;
grant execute on function public.club_talk_month() to authenticated;
