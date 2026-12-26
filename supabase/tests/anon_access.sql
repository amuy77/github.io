-- ログインしていない人（anon）が、公開メニューのほかには何にもさわれないことを、本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（マイグレーションを全部当ててから、これを流す）
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "ANON ACCESS: ALL PASSED"。
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create schema t;
grant usage on schema t to public;
create function t.fails(q text, code text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlstate = code then return; end if;
    raise exception 'TEST FAILED: [%] expected error %, got % (%)', q, code, sqlstate, sqlerrm using errcode = 'TF001';
  end;
  raise exception 'TEST FAILED: [%] expected error %, but it succeeded', q, code using errcode = 'TF001';
end $$;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'TEST FAILED: % → got %, want %', label, got, want using errcode = 'TF001'; end if;
end $$;
create function t.as_user(r text, uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', r)::text, false);
  execute format('set role %I', r);
end $$;

-- ===== 1) 表: 公開メニューと、お店のカレンダーのほかは、どの権限も無い =====
select t.eq('公開メニューとカレンダーのほかに、さわれる表', (
  select coalesce(string_agg(c.relname, ',' order by c.relname), '') from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p') and c.relname not in ('menu_items', 'shop_hours', 'shop_days')
    and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger') or has_any_column_privilege('anon', c.oid, 'select,insert,update,references'))
), '');
select t.eq('公開メニューに、書ける', has_table_privilege('anon', 'public.menu_items', 'insert,update,delete,truncate') or has_any_column_privilege('anon', 'public.menu_items', 'insert,update'), false);
select t.eq('公開メニューの、読める列', (
  select string_agg(a.attname, ',' order by a.attname) from pg_attribute a
  where a.attrelid = 'public.menu_items'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('anon', a.attrelid, a.attnum, 'select')
), 'allergens,blurb,id,name,photo,price,section,shop_id,sort,updated_at');
select t.eq('カレンダーに、書ける', (
  select coalesce(string_agg(x, ','), '') from unnest(array['public.shop_hours', 'public.shop_days']) x
  where has_table_privilege('anon', x, 'insert,update,delete,truncate') or has_any_column_privilege('anon', x, 'insert,update')
), '');

-- ===== 2) 連番・関数 =====
select t.eq('使える連番', (
  select coalesce(string_agg(c.relname, ','), '') from pg_class c
  where c.relnamespace = 'public'::regnamespace and case when c.relkind = 'S' then has_sequence_privilege('anon', c.oid, 'usage,select,update') else false end
), '');
select t.eq('呼べる関数', (
  select coalesce(string_agg(p.proname, ',' order by p.proname), '') from pg_proc p
  where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
), '');

-- ===== 3) 本当に試す =====
select t.as_user('anon', null);
select t.fails('select 1 from public.recipes', '42501');
select t.fails('select 1 from public.clips', '42501');
select t.fails('insert into public.shops default values', '42501');
select t.fails('select recipe_id from public.menu_items', '42501');
select t.fails('select public.activity_days(current_date)', '42501');
select id, name, price from public.menu_items;
reset role;

-- ===== 4) お店の人は、今まで通り =====
select t.eq('お店の人が呼べる（あゆみ）', has_function_privilege('authenticated', 'public.activity_days(date)', 'execute'), true);
select t.eq('お店の人が呼べる（自分のお店）', has_function_privilege('authenticated', 'public.my_shop_ids()', 'execute'), true);
select t.eq('お店の人が読める（レシピ）', has_table_privilege('authenticated', 'public.recipes', 'select'), true);
select t.eq('裏方が書ける（レシピ）', has_table_privilege('service_role', 'public.recipes', 'update'), true);

-- ===== 5) これから作る表は、はじめから見えない =====
create table public.t_next (id int);
select t.eq('新しい表', has_table_privilege('anon', 'public.t_next', 'select,insert,update,delete'), false);
select t.eq('新しい表（お店の人は今まで通り）', has_table_privilege('authenticated', 'public.t_next', 'select'), true);

rollback;
\o
\echo 'ANON ACCESS: ALL PASSED'
