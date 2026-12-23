-- 公開メニュー: レシピに新しい材料が入ったら、アレルギーの「確かめた」をはずす（お客さんには「お店の人に聞いてね」と出る）。
--   いままで: 一度「確かめた」にすると、あとでレシピに牛乳やナッツを足しても、お客さんには古いアレルギーのまま見えていた。
--   これから: 材料の名前が 1 つでも増えたら、確かめ直すまで言い切らない。前に付けた印は allergens_before に残して、シートの初めの印に使う。
--   量・並び・メモを変えただけ、材料を減らしただけのときは、そのまま（減っても、使っていないものを「使っていない」と言うことにはならない）。
-- 何度流しても同じ結果になる。いま入っている品は変えない。DELETE はしない。
alter table public.menu_items add column if not exists allergens_before text[];
comment on column public.menu_items.allergens_before is '材料が増えて「確かめた」がはずれる前の印。allergens が null で、これが入っているときは「見直し待ち」。お客さんには読めない列';

create or replace function public.menu_items_recheck_allergens() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(new.ingredients) = 'array' and jsonb_typeof(old.ingredients) = 'array' and exists (
    select btrim(n ->> 'name') from jsonb_array_elements(new.ingredients) n where btrim(coalesce(n ->> 'name', '')) <> ''
    except
    select btrim(o ->> 'name') from jsonb_array_elements(old.ingredients) o
  ) then
    update public.menu_items set allergens_before = allergens, allergens = null where recipe_id = new.id and allergens is not null;
  end if;
  return new;
end $$;
revoke execute on function public.menu_items_recheck_allergens() from public, anon, authenticated;
drop trigger if exists recipes_menu_allergens on public.recipes;
create trigger recipes_menu_allergens after update of ingredients on public.recipes for each row
  when (old.ingredients is distinct from new.ingredients) execute function public.menu_items_recheck_allergens();

-- 確かめ直したら、前の印はもう要らない
create or replace function public.menu_items_allergens_done() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.allergens_before := null;
  return new;
end $$;
revoke execute on function public.menu_items_allergens_done() from public, anon, authenticated;
drop trigger if exists menu_items_allergens_done on public.menu_items;
create trigger menu_items_allergens_done before update of allergens on public.menu_items for each row
  when (new.allergens is not null) execute function public.menu_items_allergens_done();

notify pgrst, 'reload schema';
