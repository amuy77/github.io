-- お客さんの「食べたよ」を、お店に「名前なしの人気」として見せる（2026-12-24 に決まった。docs/lara-village.md「メニュー図鑑」）
--
-- 守ること:
--  - 出すのは「何家族が食べたか」の数だけ。だれが・いつ・何回、は出さない（返す中に、会員の id も、呼び名も、日付も無い）
--  - 数えるのは家族ごと（同じカードの人は、何人いても 1 つ。スマホのない子の分も、その家族に入る）
--  - 5 家族より少ない品・組み合わせは出さない（人数が少ないと、だれのことか分かってしまうので）
--  - お客さんが書いた名前は使わない。お店のメニュー（menu_items）にある品だけを、お店が付けた名前で出す
--    （お客さんのノートは、お客さんが書きこめる jsonb。ここに書いた文字を、お店の画面に出さない）
--  - さいきん 90 日の分だけ（いまの人気が分かるように）
-- お客さんのノート（club_play・club_kids）は、いままでどおり、お店のメンバーには読めない。読めるのは、この関数が返す数だけ。
-- 足すだけ: 表も、いまある関数も、変えない。お客さんの役割・ログインしていない人には、呼べない。

create or replace function public.club_menu_popular() returns jsonb
language sql stable security definer set search_path = '' as $$
  with book as (
    -- 会員本人のノートと、スマホのない子のノート。family: 同じカードの人は 1 つ
    select m.shop_id, coalesce(m.family_id, m.user_id) as family, p.data
    from public.club_members m join public.club_play p on p.user_id = m.user_id
    where m.shop_id in (select public.my_shop_ids())
    union all
    select m.shop_id, coalesce(m.family_id, m.user_id), k.data
    from public.club_members m join public.club_kids k on k.user_id = m.user_id
    where m.shop_id in (select public.my_shop_ids())
  ),
  ate as (
    -- 品ごとの「食べた日」。そのお店のメニューにある品だけ。形のおかしい中身は、読まない
    select distinct b.family, i.id as item, d.day
    from book b
    cross join lateral jsonb_each(case when jsonb_typeof(b.data #> '{menu,ate}') = 'object' then b.data #> '{menu,ate}' else '{}'::jsonb end) as e(id, v)
    join public.menu_items i on i.id::text = e.id and i.shop_id = b.shop_id
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.v -> 'days') = 'array' then e.v -> 'days' else '[]'::jsonb end) as d(day)
    where d.day ~ '^\d{4}-\d{2}-\d{2}$'
      and d.day > to_char((now() at time zone 'Asia/Tokyo')::date - 90, 'YYYY-MM-DD')
      and d.day <= to_char((now() at time zone 'Asia/Tokyo')::date, 'YYYY-MM-DD')
  ),
  items as (
    select a.item, count(distinct a.family) as families from ate a group by a.item having count(distinct a.family) >= 5
  ),
  pairs as (
    -- 同じ日に、同じ家族が食べた 2 つ
    select x.item as a, y.item as b, count(distinct x.family) as families
    from ate x join ate y on y.family = x.family and y.day = x.day and x.item < y.item
    group by x.item, y.item having count(distinct x.family) >= 5
  )
  select jsonb_build_object(
    -- 押したことのある家族の数。5 より少ないときは、数そのものも出さない（0 と同じに見せる）
    'families', (select case when count(distinct family) >= 5 then count(distinct family) else 0 end from ate),
    'min', 5,
    'days', 90,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'section', t.section, 'families', t.families) order by t.families desc, t.name)
      from (select i.id, i.name, i.section, s.families from items s join public.menu_items i on i.id = s.item order by s.families desc, i.name limit 30) t), '[]'::jsonb),
    'pairs', coalesce((select jsonb_agg(jsonb_build_object('a', t.a, 'b', t.b, 'families', t.families) order by t.families desc, t.a, t.b)
      from (select ia.name as a, ib.name as b, p.families from pairs p join public.menu_items ia on ia.id = p.a join public.menu_items ib on ib.id = p.b order by p.families desc, ia.name, ib.name limit 10) t), '[]'::jsonb))
$$;
revoke execute on function public.club_menu_popular() from public, anon, club_member;
grant execute on function public.club_menu_popular() to authenticated;
