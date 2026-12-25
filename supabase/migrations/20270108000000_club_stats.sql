-- 「お客さんのようす」: 来店と「食べたよ」を、名前なしの数にまとめて、お店に見せる（店主 2026-12-25「統計データとか取って分析とかできたらなおいい」）。
--
-- 守ること:
--  - 返すのは、数だけ。会員の id も、呼び名も、会員番号も、ひとりひとりの日付も、返さない
--  - 数えるのは家族ごと（同じカードの人は、何人いても 1 つ）
--  - 来店の数（曜日・時間帯・また来てくれた割合）は、お店の人がスタンプを押した記録から数える。
--    お店の人は、来た日を、もともと見られる（club_visits）。ここで新しく見えるようになるものは、無い
--  - 「食べたよ」から数えるもの（分け方ごとの家族の数）は、お客さんのノートが元なので、
--    名前なしの人気（20270105000000）と同じく、5 家族より少ないものは出さない
--  - お客さんが書いた文字は、返さない（分け方は、お店のメニューの分け方）
-- 足すだけ: 表も、いまある関数も、変えない。新しく集めるものも、無い。お客さんの役割・ログインしていない人には、呼べない。
--
-- 前提: 20261221000000_club.sql・20261225000000_club_play.sql・20261231000000_club_family.sql・20270101000000_club_kids.sql・公開メニューを先に当てること。

create or replace function public.club_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'Asia/Tokyo')::date as d),
  fam as (
    -- お店の家族と、入った日（家族のうち、いちばん早く入った人の日）
    select coalesce(m.family_id, m.user_id) as family, min((m.created_at at time zone 'Asia/Tokyo')::date) as joined
    from public.club_members m
    where m.shop_id in (select public.my_shop_ids())
    group by 1
  ),
  v as (
    -- 来店: 家族ごと・日ごとに 1 つ。時刻は、その日にスタンプを押した時刻（日本時間の「時」）
    select coalesce(m.family_id, m.user_id) as family, x.day,
           extract(hour from min(x.created_at) at time zone 'Asia/Tokyo')::int as hour
    from public.club_visits x join public.club_members m on m.user_id = x.user_id
    where x.shop_id in (select public.my_shop_ids())
      and x.day > (select d from today) - 90 and x.day <= (select d from today)
    group by 1, 2
  ),
  per as (
    -- さいきん 90 日に、家族ごとに何日来たか
    select family, count(*) as days from v group by family
  ),
  book as (
    select m.shop_id, coalesce(m.family_id, m.user_id) as family, p.data
    from public.club_members m join public.club_play p on p.user_id = m.user_id
    where m.shop_id in (select public.my_shop_ids())
    union all
    select m.shop_id, coalesce(m.family_id, m.user_id), k.data
    from public.club_members m join public.club_kids k on k.user_id = m.user_id
    where m.shop_id in (select public.my_shop_ids())
  ),
  ate as (
    -- さいきん 90 日に「食べたよ」を押した品の、分け方。そのお店のメニューにある品だけ
    select distinct b.family, i.section
    from book b
    cross join lateral jsonb_each(case when jsonb_typeof(b.data #> '{menu,ate}') = 'object' then b.data #> '{menu,ate}' else '{}'::jsonb end) as e(id, val)
    join public.menu_items i on i.id::text = e.id and i.shop_id = b.shop_id
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.val -> 'days') = 'array' then e.val -> 'days' else '[]'::jsonb end) as d(day)
    where d.day ~ '^\d{4}-\d{2}-\d{2}$'
      and d.day > to_char((select d from today) - 90, 'YYYY-MM-DD')
      and d.day <= to_char((select d from today), 'YYYY-MM-DD')
  )
  select jsonb_build_object(
    'min', 5,
    -- 何日の分か: くらべる 30 日・曜日と時間帯の 12 週（84 日。どの曜日も同じ回数だけ入る）・また来てくれた割合と「食べたよ」の 90 日
    'days', jsonb_build_object('recent', 30, 'week', 84, 'again', 90, 'ate', 90),
    'families', (select count(*) from fam),
    'joined', (select count(*) from fam where joined > (select d from today) - 30),
    -- さいきん 30 日と、その前の 30 日（来店の数と、来た家族の数）
    'recent', (select jsonb_build_object('visits', count(*), 'families', count(distinct family)) from v where day > (select d from today) - 30),
    'before', (select jsonb_build_object('visits', count(*), 'families', count(distinct family)) from v where day > (select d from today) - 60 and day <= (select d from today) - 30),
    -- 曜日ごとの来店（月〜日の 7 つ）と、時間ごとの来店（0〜23 時の 24 こ）。さいきん 12 週
    'weekday', (select jsonb_agg(coalesce(c.n, 0) order by g.dow) from generate_series(1, 7) g(dow)
      left join (select extract(isodow from day)::int as dow, count(*) as n from v where day > (select d from today) - 84 group by 1) c on c.dow = g.dow),
    'hours', (select jsonb_agg(coalesce(c.n, 0) order by g.h) from generate_series(0, 23) g(h)
      left join (select hour, count(*) as n from v where day > (select d from today) - 84 group by 1) c on c.hour = g.h),
    -- さいきん 90 日に来た家族のうち、2 日以上来た家族
    'again', (select jsonb_build_object('families', count(*), 'twice', count(*) filter (where days >= 2)) from per),
    -- 「食べたよ」を押した家族の数（5 より少ないときは 0）と、分け方ごとの家族の数（5 家族から）
    'ate_families', (select case when count(distinct family) >= 5 then count(distinct family) else 0 end from ate),
    'sections', coalesce((select jsonb_agg(jsonb_build_object('section', t.section, 'families', t.families) order by t.families desc, t.section)
      from (select section, count(distinct family) as families from ate group by section having count(distinct family) >= 5) t), '[]'::jsonb)
  )
$$;
revoke execute on function public.club_stats() from public, anon, club_member;
grant execute on function public.club_stats() to authenticated;
