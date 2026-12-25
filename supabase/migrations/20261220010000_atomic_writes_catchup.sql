-- ===== 本番にまだ入っていなかった 20261005000000_atomic_writes.sql の分を、足りないところだけ入れる =====
-- 2026-12-26 に、手順どおりに作ったデータベースと本番を見くらべて見つかった（表・列・守りのルール・権限は、ほかは全部同じだった）。
-- 会員証の SQL（20261221000000_club.sql）は、ここの関数を名指しで使う。**会員証の SQL より先に流す**（先に無いと、そこで止まる）。
-- 古いファイルをそのまま流し直してはいけない: check_same_user_refs() は 20261006000000_clip_genres.sql で新しくなっているので、昔に戻ってしまう。
-- 何度流しても同じ結果。手順どおりに全部入れてあるデータベースでは、何も変わらない。

-- 日別のメニュー記録を保存（無ければ作る）。items は全置き換え: [{recipe_id, sold_count}]
create or replace function public.save_menu_log(p_date date, p_note text, p_items jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.menu_logs (user_id, log_date, note) values ((select auth.uid()), p_date, coalesce(p_note, ''))
  on conflict (user_id, log_date) do update set note = excluded.note
  returning id into v_id;
  delete from public.menu_log_items i
  where i.menu_log_id = v_id and not exists (select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e where (e->>'recipe_id')::uuid = i.recipe_id);
  insert into public.menu_log_items (user_id, menu_log_id, recipe_id, sold_count)
  select (select auth.uid()), v_id, (e->>'recipe_id')::uuid, nullif(e->>'sold_count', '')::int
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
  on conflict (menu_log_id, recipe_id) do update set sold_count = excluded.sold_count;
  return v_id;
end $$;
grant execute on function public.save_menu_log(date, text, jsonb) to authenticated;

-- グループの「採用中」を 1 件にする（p_main が null なら全部外す）
create or replace function public.set_main_recipe(p_ids uuid[], p_main uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.recipes set is_main = (id = p_main) where id = any(p_ids) and user_id = (select auth.uid());
$$;
grant execute on function public.set_main_recipe(uuid[], uuid) to authenticated;

-- レシピを消す。グループの先頭を消すときは、次に古い版を新しい先頭にしてグループを保つ
create or replace function public.delete_recipe(p_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_head uuid;
begin
  select id into v_head from public.recipes where family_id = p_id and user_id = (select auth.uid()) order by created_at limit 1;
  if v_head is not null then
    update public.recipes set family_id = null where id = v_head;
    update public.recipes set family_id = v_head where family_id = p_id and id <> v_head and user_id = (select auth.uid());
  end if;
  delete from public.recipes where id = p_id and user_id = (select auth.uid());
end $$;
grant execute on function public.delete_recipe(uuid) to authenticated;

-- ネタ帳のカテゴリを消す。そのカテゴリのネタは「その他」へ
create or replace function public.delete_clip_category(p_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_key text;
begin
  select key into v_key from public.clip_categories where id = p_id and user_id = (select auth.uid());
  if v_key is null then return; end if;
  if v_key = 'other' then raise exception 'cannot delete the fallback category' using errcode = 'P0001'; end if;
  update public.clips set category = 'other' where category = v_key and user_id = (select auth.uid());
  delete from public.clip_categories where id = p_id and user_id = (select auth.uid());
end $$;
grant execute on function public.delete_clip_category(uuid) to authenticated;

-- 並び替え（渡した順に sort_order 1, 2, 3…）
create or replace function public.reorder_genres(p_ids uuid[]) returns void
language sql security invoker set search_path = '' as $$
  update public.genres g set sort_order = o.n from unnest(p_ids) with ordinality as o(id, n) where g.id = o.id and g.user_id = (select auth.uid());
$$;
grant execute on function public.reorder_genres(uuid[]) to authenticated;

create or replace function public.reorder_clip_categories(p_ids uuid[]) returns void
language sql security invoker set search_path = '' as $$
  update public.clip_categories c set sort_order = o.n from unnest(p_ids) with ordinality as o(id, n) where c.id = o.id and c.user_id = (select auth.uid());
$$;
grant execute on function public.reorder_clip_categories(uuid[]) to authenticated;

-- ===== ほかの人の行を指せないように（関数 check_same_user_refs は入っている。見張りの印だけ足す） =====
drop trigger if exists menu_log_items_same_user on public.menu_log_items;
create trigger menu_log_items_same_user before insert or update on public.menu_log_items for each row execute function public.check_same_user_refs();
drop trigger if exists recipes_same_user on public.recipes;
create trigger recipes_same_user before insert or update on public.recipes for each row execute function public.check_same_user_refs();
drop trigger if exists ai_preferences_same_user on public.ai_preferences;
create trigger ai_preferences_same_user before insert or update on public.ai_preferences for each row execute function public.check_same_user_refs();

-- ===== activity_days: 「since 以降」の比較も日本時間の日付で（UTC の深夜 0〜9 時がずれていた） =====
create or replace function public.activity_days(since date) returns setof date
language sql stable security invoker set search_path = '' as $$
  select distinct d from (
    select (created_at at time zone 'Asia/Tokyo')::date as d from public.clips where (created_at at time zone 'Asia/Tokyo')::date >= since
    union all select (created_at at time zone 'Asia/Tokyo')::date from public.recipes where (created_at at time zone 'Asia/Tokyo')::date >= since and status = 'published'
    union all select log_date from public.menu_logs where log_date >= since
  ) x order by 1
$$;

-- ===== お店の人だけが呼べるように（本番では 20261227000000_lock_anon.sql のあとに流すことになるので、ここでも「だれでも」を外す） =====
revoke execute on function
  public.save_menu_log(date, text, jsonb), public.set_main_recipe(uuid[], uuid), public.delete_recipe(uuid), public.delete_clip_category(uuid),
  public.reorder_genres(uuid[]), public.reorder_clip_categories(uuid[]), public.activity_days(date)
  from public, anon;

notify pgrst, 'reload schema';
