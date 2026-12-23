-- 公開メニュー（menu_items）の「だれが何にさわれるか」を、本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（マイグレーションを全部当ててから、これを流す）
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "MENU ACCESS: ALL PASSED"。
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

-- ===== 用意: お店のメンバー 2 人（侑磨・彩加のかわり）・よそのお店・レシピ =====
insert into public.allowed_emails (email, note) values ('owner1@example.com', 'オーナー'), ('owner2@example.com', 'オーナー');
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000001', 'owner1@example.com'), ('a0000000-0000-4000-8000-000000000002', 'owner2@example.com');
select id as shop from public.shops order by created_at limit 1 \gset
insert into public.shops (id, name) values ('99999999-9999-4999-8999-999999999999', 'よそ');
insert into public.recipes (id, user_id, title, price, hero_image, notes) values
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'BLT（試作3）', 680, '{"path":"a0000000-0000-4000-8000-000000000001/blt.jpg","thumb_path":"a0000000-0000-4000-8000-000000000001/blt_t.jpg","w":800,"h":600,"bytes":1}', '原価 210 円'),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', '冬のスープ', 500, '{"path":"a0000000-0000-4000-8000-000000000001/soup.jpg","thumb_path":"","w":1,"h":1,"bytes":1}', ''),
  ('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', '日向夏レモネード', 550, null, '');

-- ===== お店のメンバー（authenticated）として: 出す・直す =====
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
insert into public.menu_items (shop_id, recipe_id, name, blurb, price, section, allergens, photo, sort) values
  (:'shop', 'd0000000-0000-4000-8000-000000000001', 'BLT サンド', 'カリカリのベーコン', 680, 'sandwich', array['wheat', 'egg'], '{"path":"a0000000-0000-4000-8000-000000000001/blt.jpg","thumb_path":"a0000000-0000-4000-8000-000000000001/blt_t.jpg","w":800,"h":600,"bytes":1}', 0);
insert into public.menu_items (shop_id, recipe_id, name, price, section, visible) values
  (:'shop', 'd0000000-0000-4000-8000-000000000002', '冬のスープ', 500, 'other', false);
select t.eq('who wrote it is kept', (select created_by from public.menu_items where name = 'BLT サンド'), 'a0000000-0000-4000-8000-000000000001'::uuid);
reset role;
-- もう 1 人のオーナーも、同じお店の品を出せる・見える・直せる（自分のレシピから）
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000002');
insert into public.menu_items (shop_id, recipe_id, name, price, section, allergens) values
  (:'shop', 'd0000000-0000-4000-8000-000000000003', '日向夏レモネード', 550, 'drink', '{}');
select t.eq('the other owner sees the whole shop menu', (select count(*) from public.menu_items), 3::bigint);
update public.menu_items set blurb = 'カリカリのベーコンと、たっぷりのレタス' where name = 'BLT サンド';
select t.eq('the other owner can fix the words', (select blurb from public.menu_items where name = 'BLT サンド'), 'カリカリのベーコンと、たっぷりのレタス');
-- よそのお店には出せない
select t.fails($$insert into public.menu_items (shop_id, recipe_id, name) values ('99999999-9999-4999-8999-999999999999', 'd0000000-0000-4000-8000-000000000003', 'x')$$, '42501');
select t.fails($$update public.menu_items set shop_id = '99999999-9999-4999-8999-999999999999'$$, '42501');
-- 1 つのレシピから 1 品
select t.fails(format($$insert into public.menu_items (shop_id, recipe_id, name) values (%L, 'd0000000-0000-4000-8000-000000000003', 'もう1つ')$$, :'shop'), '23505');
-- 中身の決まり
select t.fails(format($$insert into public.menu_items (shop_id, recipe_id, name) values (%L, 'd0000000-0000-4000-8000-000000000004', '  ')$$, :'shop'), '23514');
select t.fails($$update public.menu_items set name = repeat('あ', 31) where name = 'BLT サンド'$$, '23514');
select t.fails($$update public.menu_items set blurb = repeat('あ', 81) where name = 'BLT サンド'$$, '23514');
select t.fails($$update public.menu_items set allergens = array['soy'] where name = 'BLT サンド'$$, '23514');
-- 2026-04-01 に特定原材料へ加わったカシューナッツも入れられる（確かめたら、もとに戻す）
update public.menu_items set allergens = array['cashew', 'wheat', 'egg'] where name = 'BLT サンド';
select t.eq('cashew is one of the mandatory items', (select allergens from public.menu_items where name = 'BLT サンド'), array['cashew', 'wheat', 'egg']);
update public.menu_items set allergens = array['wheat', 'egg'] where name = 'BLT サンド';
select t.fails($$update public.menu_items set section = 'lunch' where name = 'BLT サンド'$$, '23514');
select t.fails($$update public.menu_items set price = -1 where name = 'BLT サンド'$$, '23514');
select t.fails($$update public.menu_items set photo = '"x"' where name = 'BLT サンド'$$, '23514');
reset role;

-- お店のメンバーでないログインは、何も見えない・出せない
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.eq('a non-member login sees no menu', (select count(*) from public.menu_items), 0::bigint);
select t.fails(format($$insert into public.menu_items (shop_id, recipe_id, name) values (%L, 'd0000000-0000-4000-8000-000000000003', 'x')$$, :'shop'), '42501');
reset role;

-- ===== ログインしていない人（anon）として: 見せている品の、見せる列だけ =====
select t.as_user('anon', null);
select t.eq('anon sees only the shown items', (select string_agg(name, ',' order by name) from public.menu_items), 'BLT サンド,日向夏レモネード');
select t.eq('anon reads the price and words', (select price || ' ' || blurb from public.menu_items where name = 'BLT サンド'), '680 カリカリのベーコンと、たっぷりのレタス');
select t.eq('anon reads the allergens', (select allergens from public.menu_items where name = 'BLT サンド'), array['wheat', 'egg']);
select t.eq('none used is an empty list', (select allergens from public.menu_items where name = '日向夏レモネード'), '{}'::text[]);
select t.eq('anon reads the photo', (select photo ->> 'path' from public.menu_items where name = 'BLT サンド'), 'a0000000-0000-4000-8000-000000000001/blt.jpg');
-- もとのレシピ・書いた人・見せていないかどうかは読めない（列ごとに断られる）
select t.fails('select recipe_id from public.menu_items', '42501');
select t.fails('select created_by from public.menu_items', '42501');
select t.fails('select visible from public.menu_items', '42501');
select t.fails('select allergens_before from public.menu_items', '42501');
select t.fails('select * from public.menu_items', '42501');
-- 書けない
select t.fails($$insert into public.menu_items (shop_id, recipe_id, name) values ('99999999-9999-4999-8999-999999999999', 'd0000000-0000-4000-8000-000000000001', 'x')$$, '42501');
select t.fails($$update public.menu_items set price = 1$$, '42501');
select t.fails('delete from public.menu_items', '42501');
-- レシピそのもの（材料・作り方・原価のメモ・試作の名前）は 1 行も見えない
select t.eq('anon sees no recipes', (select count(*) from public.recipes), 0::bigint);
reset role;

-- ===== お客さん（club_member）として: anon と同じ =====
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('a member sees only the shown items', (select count(*) from public.menu_items), 2::bigint);
select t.fails('select recipe_id from public.menu_items', '42501');
select t.fails($$update public.menu_items set price = 1$$, '42501');
select t.fails('delete from public.menu_items', '42501');
select t.fails('select 1 from public.recipes', '42501');
reset role;

-- ===== レシピの値段・写真が変わったら、メニューもそろう =====
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
update public.recipes set price = 700 where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('price follows the recipe', (select price from public.menu_items where name = 'BLT サンド'), 700);
update public.recipes set hero_image = '{"path":"a0000000-0000-4000-8000-000000000001/blt2.jpg","thumb_path":"","w":1,"h":1,"bytes":1}' where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('a shown photo follows the recipe', (select photo ->> 'path' from public.menu_items where name = 'BLT サンド'), 'a0000000-0000-4000-8000-000000000001/blt2.jpg');
update public.recipes set hero_image = '{"path":"a0000000-0000-4000-8000-000000000001/soup2.jpg","thumb_path":"","w":1,"h":1,"bytes":1}' where id = 'd0000000-0000-4000-8000-000000000002';
select t.eq('a photo not chosen stays off', (select photo from public.menu_items where name = '冬のスープ'), null::jsonb);
update public.recipes set hero_image = null where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('removing the recipe photo removes the menu photo', (select photo from public.menu_items where name = 'BLT サンド'), null::jsonb);
-- ===== 新しい材料が入ったら、アレルギーは確かめ直すまで言い切らない =====
update public.recipes set ingredients = '[{"name":"食パン","amount":"2枚"},{"name":"マヨネーズ","amount":"大さじ1"}]' where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('new ingredients: not checked any more', (select allergens from public.menu_items where name = 'BLT サンド'), null::text[]);
select t.eq('the old marks are kept for the recheck', (select allergens_before from public.menu_items where name = 'BLT サンド'), array['wheat', 'egg']);
select t.eq('another dish is not touched', (select allergens from public.menu_items where name = '日向夏レモネード'), '{}'::text[]);
update public.menu_items set allergens = array['wheat', 'egg'] where name = 'BLT サンド';
select t.eq('checked again: the old marks go away', (select allergens_before from public.menu_items where name = 'BLT サンド'), null::text[]);
-- 量・並びを変えた、減らした: そのまま
update public.recipes set ingredients = '[{"name":"マヨネーズ","amount":"大さじ2"},{"name":" 食パン ","amount":"3枚"}]' where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('amounts and order do not matter', (select allergens from public.menu_items where name = 'BLT サンド'), array['wheat', 'egg']);
update public.recipes set ingredients = '[{"name":"食パン","amount":"3枚"}]' where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('taking one away does not matter', (select allergens from public.menu_items where name = 'BLT サンド'), array['wheat', 'egg']);
update public.recipes set ingredients = '[{"name":"食パン","amount":"3枚"},{"name":"","amount":""}]' where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('an empty row does not matter', (select allergens from public.menu_items where name = 'BLT サンド'), array['wheat', 'egg']);
update public.recipes set title = 'BLT（試作4）' where id = 'd0000000-0000-4000-8000-000000000001';
select t.eq('the menu name is not the recipe name', (select name from public.menu_items where recipe_id = 'd0000000-0000-4000-8000-000000000001'), 'BLT サンド');
-- レシピを消すと、メニューからも消える
select public.delete_recipe('d0000000-0000-4000-8000-000000000001');
select t.eq('deleting the recipe removes the menu item', (select count(*) from public.menu_items where name = 'BLT サンド'), 0::bigint);
reset role;

-- 関数を足しても、お客さん・ログインしていない人が呼べる関数は増えていない
select t.eq('menu functions are not callable from outside',
  (select count(*) from pg_proc p where p.proname = 'menu_items_follow_recipe' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('club_member', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0::bigint);

rollback;
\o
\echo MENU ACCESS: ALL PASSED
