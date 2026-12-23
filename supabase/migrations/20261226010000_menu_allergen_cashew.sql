-- 公開メニューのアレルギー: 特定原材料に「カシューナッツ」を足す（8 → 9 品目）。
-- 食品表示基準の改正で、2026-04-01 からカシューナッツが特定原材料（必ず書くもの）に加わった。
-- 何度実行しても同じ結果になる。入っている品は変えない（ゆるめるだけ）。
-- 注意: 8 品目のころに「確かめた」にした品があるときは、カシューナッツをもう一度確かめること（2026-12-24 の時点では、本番の品は 0 件）。
alter table public.menu_items drop constraint if exists menu_items_allergens_check;
alter table public.menu_items add constraint menu_items_allergens_check
  check (allergens is null or allergens <@ array['shrimp', 'cashew', 'crab', 'walnut', 'wheat', 'buckwheat', 'egg', 'milk', 'peanut']::text[]);
