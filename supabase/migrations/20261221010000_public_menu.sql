-- 公開メニュー: お店が選んだ品だけを、お客さん（LaRa Club）に見せる。ログインしていない人（anon）も見られる（会員になる前の入口）。
--
-- いちばん大事な決まり: レシピ（recipes）そのものは見せない（材料・作り方・原価・メモ・試作の名前が入っているから）。
--   お客さんに見せる名前・ひとこと・値段・アレルギー・写真は、この表（menu_items）に、お店の人が選んで書いたものだけ。
--   お客さん（anon・club_member）が読めるのは、この表の「見せる列」の「見せている行（visible）」だけ。書くことはできない。
-- 写真は、レシピの写真と同じ置き場所（photos バケット。もともと URL を知っていれば見られる）を指すだけ。お店の人が「出す」と決めたときだけ入る。
-- LaRa Club のマイグレーション（20261221000000）より前に本番へ当てても動くように、club_member の役割が無ければ作る（あちらと同じ作り方）。
-- 何度流しても同じ結果になる。DELETE はしない。

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;
grant usage on schema public to club_member;

-- ===== 1) 表 =====
create table if not exists public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- もとのレシピ（1 つのレシピから 1 品）。レシピを消すと、メニューからも消える
  recipe_id   uuid not null unique references public.recipes(id) on delete cascade,
  -- お客さんに見える名前（試作の名前のままにしないように、レシピの名前とは別に持つ）
  name        text not null check (length(btrim(name)) between 1 and 30),
  blurb       text not null default '' check (length(blurb) <= 80),
  -- 税込・円。レシピの値段が変わったら、下の 3) でこちらも変わる。null は「お店で」
  price       integer check (price is null or price between 0 and 100000),
  section     text not null default 'sandwich' check (section in ('sandwich', 'drink', 'sweets', 'other')),
  -- 特定原材料 8 品目のうち、使っているもの。null は「まだ確かめていない」（お客さんには「お店の人に聞いてね」と出す）。空は「どれも使っていない」
  allergens   text[] check (allergens is null or allergens <@ array['egg', 'milk', 'wheat', 'shrimp', 'crab', 'walnut', 'buckwheat', 'peanut']::text[]),
  -- 写真 {path, thumb_path, w, h, bytes}（レシピの写真と同じもの）。null は写真なし
  photo       jsonb check (photo is null or (jsonb_typeof(photo) = 'object' and photo ? 'path')),
  -- false は「いまは出さない」（季節もの・売り切れの続く品など）。お客さんには見えない
  visible     boolean not null default true,
  sort        integer not null default 0,
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists menu_items_shop_idx on public.menu_items(shop_id, section, sort);
drop trigger if exists menu_items_updated on public.menu_items;
create trigger menu_items_updated before update on public.menu_items for each row execute function public.set_updated_at();

-- ===== 2) だれが何にさわれるか =====
alter table public.menu_items enable row level security;
-- Supabase は新しい表を anon・authenticated にそのまま許可するので、いったん全部外してから、決めたものだけ許す
revoke all on public.menu_items from anon, authenticated, club_member;
-- お店のメンバー: 自分のお店の品を、読む・足す・直す・外す
grant select, insert, update, delete on public.menu_items to authenticated;
-- お客さん・ログインしていない人: 見せる列だけ読める（もとのレシピ・書いた人は見えない）
grant select (id, shop_id, name, blurb, price, section, allergens, photo, sort, updated_at) on public.menu_items to anon, club_member;

drop policy if exists "menu_items_select_staff" on public.menu_items;
drop policy if exists "menu_items_insert_staff" on public.menu_items;
drop policy if exists "menu_items_update_staff" on public.menu_items;
drop policy if exists "menu_items_delete_staff" on public.menu_items;
drop policy if exists "menu_items_select_public" on public.menu_items;
create policy "menu_items_select_staff" on public.menu_items for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "menu_items_insert_staff" on public.menu_items for insert to authenticated with check (shop_id in (select public.my_shop_ids()));
create policy "menu_items_update_staff" on public.menu_items for update to authenticated
  using (shop_id in (select public.my_shop_ids())) with check (shop_id in (select public.my_shop_ids()));
create policy "menu_items_delete_staff" on public.menu_items for delete to authenticated using (shop_id in (select public.my_shop_ids()));
-- 見せている品だけ
create policy "menu_items_select_public" on public.menu_items for select to anon, club_member using (visible);

-- ===== 3) レシピの値段・写真が変わったら、メニューもそろえる =====
-- 値段はいつでもそろえる（原価率に使うレシピの値段と、お客さんに見せる値段がずれないように）。
-- 写真は「出す」にしている品だけ（出していない品に、勝手に写真を出さない）。レシピの写真を外したら、メニューも写真なしに
create or replace function public.menu_items_follow_recipe() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.price is distinct from old.price then
    update public.menu_items set price = new.price where recipe_id = new.id;
  end if;
  if new.hero_image is distinct from old.hero_image then
    update public.menu_items set photo = new.hero_image where recipe_id = new.id and photo is not null;
  end if;
  return new;
end $$;
revoke execute on function public.menu_items_follow_recipe() from public, anon, authenticated;
drop trigger if exists recipes_menu_items on public.recipes;
create trigger recipes_menu_items after update of price, hero_image on public.recipes for each row execute function public.menu_items_follow_recipe();

notify pgrst, 'reload schema';
