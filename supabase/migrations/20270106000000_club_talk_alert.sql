-- お客さんとの会話: 今月の上限に近づいたら、お店の人のスマホに知らせる（そのための「もう知らせた」しるし）。
--
-- いままで: 設定の「お客さんの会話」の行に「もうすぐ上限」「こえた」と出るだけ（開かないと気づかない）。
-- これから: 定期のお知らせ（lara-push）が確かめて、8 割をこえたとき・上限をこえたときに、月に 1 回ずつ、お店の人の端末に送る。
--
-- 入れるもの:
--  - 表 club_talk_alerts … お店・月・段階（near = もうすぐ / over = こえた）ごとに 1 行。「もう知らせた」のしるし
--  - 関数 club_talk_alert_claim(もうすぐの金額, 上限の金額) … いま知らせるお店と段階を返して、同時にしるしを付ける
--    （しるしを付けられた 1 回だけが返る。同時に 2 回動いても、知らせは 1 通）
--
-- だれがさわれるか: 表も関数も、サーバー（受け口 lara-push）だけ。お客さんにも、お店のメンバーにも、見せない。
-- 金額（ドル）は、受け口が渡す（決まりは supabase/functions/_shared/laraRules.ts の 1 か所。ここに数字を書かない）。
--
-- 前提: 20270103000000_club_talk.sql を先に当てること。
-- 何度流しても同じ結果になる。いまある表は、変えない。

create table if not exists public.club_talk_alerts (
  shop_id  uuid not null references public.shops(id) on delete cascade,
  -- 日本時間の、その月の 1 日
  month    date not null,
  level    text not null check (level in ('near', 'over')),
  sent_at  timestamptz not null default now(),
  primary key (shop_id, month, level)
);
-- ポリシーを 1 つも作らない = アプリからは読めも書けもしない
alter table public.club_talk_alerts enable row level security;
revoke all on public.club_talk_alerts from public, anon, authenticated, club_member;

-- いま知らせるものを返して、しるしを付ける。
--  - 上限をこえたお店: 'over'（「もうすぐ」をまだ知らせていなくても、あとから「もうすぐ」は送らない）
--  - 8 割をこえて、上限はまだのお店: 'near'
-- 1 つのお店に返るのは、多くても 1 行。金額がおかしいとき（0 以下・もうすぐ > 上限）は、何も返さない。
create or replace function public.club_talk_alert_claim(p_near_usd numeric, p_over_usd numeric)
returns table (shop_id uuid, level text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  this_month date := date_trunc('month', (now() at time zone 'Asia/Tokyo')::date)::date;
begin
  if p_near_usd is null or p_over_usd is null or p_near_usd <= 0 or p_over_usd < p_near_usd then return; end if;
  return query
  with total as (
    select u.shop_id, sum(u.cost_usd) as usd
    from public.club_talk_usage u
    where u.day >= this_month
    group by u.shop_id
    having sum(u.cost_usd) >= p_near_usd
  ),
  want as (
    select t.shop_id, case when t.usd >= p_over_usd then 'over' else 'near' end as level from total t
  ),
  -- 「こえた」を知らせるお店には、「もうすぐ」のしるしも付ける（あとから送らないように）。返すのは、下の marked だけ
  also as (
    insert into public.club_talk_alerts as a (shop_id, month, level)
    select w.shop_id, this_month, 'near' from want w where w.level = 'over'
    on conflict do nothing
  ),
  marked as (
    insert into public.club_talk_alerts as a (shop_id, month, level)
    select w.shop_id, this_month, w.level from want w
    on conflict do nothing
    returning a.shop_id, a.level
  )
  select m.shop_id, m.level from marked m;
end $$;
revoke execute on function public.club_talk_alert_claim(numeric, numeric) from public, anon, authenticated, club_member;
grant execute on function public.club_talk_alert_claim(numeric, numeric) to service_role;
