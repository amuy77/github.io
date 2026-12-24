-- ログインしていない人（anon）の権限を、本当に使うものだけにする（二重のかぎ）。
--   いま: Supabase は新しい表に、anon のぜんぶの権限を自動で付ける。中身は RLS が守っているので、見えてはいない。
--   ただ、この先どれかの表で RLS の書き忘れがあると、そこだけ外から丸見えになる。もともとの権限を外しておけば、書き忘れても見えない。
--   ログインしていない人が使うのは、公開メニューを読むことだけ。
-- 何度流しても同じ結果になる。お店の人（authenticated）・お客さん（club_member）・裏方（service_role）の権限は変えない。
-- 戻し方: grant all on all tables in schema public to anon;（RLS はそのままなので、戻しても中身は見えない）

-- ===== 1) いまある表・連番・関数 =====
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
-- 関数は「だれでも（public）」にも付いているので、そちらも外す。お店の人と裏方が使うものは、先に名指しで残す
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure::text as sig,
           has_function_privilege('authenticated', p.oid, 'execute') as staff,
           has_function_privilege('service_role', p.oid, 'execute') as service
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')
      -- 拡張が入れた関数にはさわらない
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    if f.staff then execute format('grant execute on function %s to authenticated', f.sig); end if;
    if f.service then execute format('grant execute on function %s to service_role', f.sig); end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;

-- 公開メニュー: 見せる列だけ読める（20261221010000_public_menu.sql と同じ。どの品が見えるかは RLS が決める）
grant select (id, shop_id, name, blurb, price, section, allergens, photo, sort, updated_at) on public.menu_items to anon;

-- ===== 2) これから作る表・連番 =====
-- 自動では付けない。ログインしていない人に見せるものは、そのマイグレーションで名指しで許す
-- （関数は、Postgres が「だれでも」に付けるので、これでは止まらない。今まで通り、作るときに revoke する。忘れたら supabase/tests/anon_access.sql が落ちて気づける）
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;
