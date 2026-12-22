-- 相談のとき、LaRa が同じお店のみんなのレシピとネタを見て答えられるようにする（読むだけの関数を 4 つ足す）。
--
-- 今ある表・行・決まり（RLS）は変えない。図鑑やネタ帳は、今まで通り人ごと（自分の分だけが並び、直せるのも本人だけ）。
-- 使うのは 3 か所: 会話の受け口 lara-chat、アプリの「LaRa に聞く」と話しかけ、見るだけの画面。
-- ほかの人には見せないもの: 名前かメモに「ないしょ」「内緒」「サプライズ」「言わないで」と書いてあるレシピとネタ
--   （「秘密」は「秘密のソース」のような料理名によく使うので、ここでは止めない）。
-- お客さん（club_member）とログインしていない人（anon）は呼べない。何度流しても同じ結果になる。

create or replace function public.shop_recipes() returns setof public.recipes
language sql stable security definer set search_path = '' as $$
  select r.* from public.recipes r
  where r.user_id = (select auth.uid())
     or (r.user_id in (select m.user_id from public.shop_members m where m.shop_id in (select public.my_shop_ids()))
         and (r.title || ' ' || r.notes) !~ '(ないしょ|内緒|サプライズ|言わないで|いわないで)')
$$;

create or replace function public.shop_clips() returns setof public.clips
language sql stable security definer set search_path = '' as $$
  select c.* from public.clips c
  where c.user_id = (select auth.uid())
     or (c.user_id in (select m.user_id from public.shop_members m where m.shop_id in (select public.my_shop_ids()))
         and (c.title || ' ' || c.note) !~ '(ないしょ|内緒|サプライズ|言わないで|いわないで)')
$$;

-- ジャンルは人ごとにあるので、ほかの人のレシピのジャンルの名前を引くために
create or replace function public.shop_genres() returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name from public.genres g
  where g.user_id = (select auth.uid())
     or g.user_id in (select m.user_id from public.shop_members m where m.shop_id in (select public.my_shop_ids()))
$$;

-- それぞれのレシピを、お店で最後に出した日（p_since から後だけ）
create or replace function public.shop_last_served(p_since date) returns table (recipe_id uuid, last_date date)
language sql stable security definer set search_path = '' as $$
  select i.recipe_id, max(l.log_date) from public.menu_logs l
  join public.menu_log_items i on i.menu_log_id = l.id
  where l.log_date >= p_since
    and (l.user_id = (select auth.uid())
         or l.user_id in (select m.user_id from public.shop_members m where m.shop_id in (select public.my_shop_ids())))
  group by i.recipe_id
$$;

revoke execute on function public.shop_recipes(), public.shop_clips(), public.shop_genres(), public.shop_last_served(date) from public, anon;
grant execute on function public.shop_recipes(), public.shop_clips(), public.shop_genres(), public.shop_last_served(date) to authenticated;

notify pgrst, 'reload schema';
