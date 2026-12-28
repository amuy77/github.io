-- LaRa Club の「だれが何にさわれるか」を、本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（手元の Postgres に Supabase のふりをさせて、マイグレーションを全部当ててから、これを流す）
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "CLUB ACCESS: ALL PASSED"。
\set ON_ERROR_STOP on
\set QUIET on
\pset tuples_only on
\o /dev/null
begin;

create schema t;
grant usage on schema t to public;
-- q を実行して、決まったエラー（code）で失敗することを確かめる。成功したら、または別のエラーなら、テスト失敗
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
-- PostgREST と同じように、役割と JWT の中身を切り替える
create function t.as_user(r text, uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', r)::text, false);
  execute format('set role %I', r);
end $$;

-- Planner の表のかわり（本番では別のセッションが planner スキーマを持っている。authenticated にだけ許可がある）
create schema planner;
create table planner.events (id uuid primary key default gen_random_uuid(), user_id uuid, title text);
alter table planner.events enable row level security;
create policy "events_own" on planner.events for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant usage on schema planner to authenticated, service_role;
grant all on planner.events to authenticated, service_role;
-- 写真置き場（本番と同じ決まり）は、マイグレーションが作っている

-- ===== 登録の門 =====
insert into public.allowed_emails (email, note) values ('staff@example.com', 'スタッフ');
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000001', 'staff@example.com');
select t.eq('allow-listed person becomes a shop member', (select count(*) from public.shop_members where user_id = 'a0000000-0000-4000-8000-000000000001'), 1::bigint);
select t.fails($$insert into auth.users (email) values ('stranger@example.com')$$, 'P0001');
select t.fails($$insert into auth.users (email) values (null)$$, 'P0001');
select t.fails($$insert into auth.users (email) values ('line-u1@club.example')$$, 'P0001');
-- 入場券があれば通る（受け口の関数がやること）。お客さんは、お店のメンバーにはならない
insert into public.club_signup_tickets (email) values ('line-u1@club.example'), ('line-u2@club.example');
insert into auth.users (id, email, role) values ('c0000000-0000-4000-8000-000000000001', 'line-u1@club.example', 'club_member');
insert into auth.users (id, email, role) values ('c0000000-0000-4000-8000-000000000002', 'line-u2@club.example', 'club_member');
select t.eq('customers are not shop members', (select count(*) from public.shop_members where user_id::text like 'c0000000%'), 0::bigint);

insert into public.club_members (user_id, shop_id, display_name) select 'c0000000-0000-4000-8000-000000000001', id, 'みか' from public.shops limit 1;
insert into public.club_members (user_id, shop_id, display_name) select 'c0000000-0000-4000-8000-000000000002', id, 'けん' from public.shops limit 1;
insert into public.club_member_secrets (user_id, line_sub, qr_secret) values
  ('c0000000-0000-4000-8000-000000000001', 'U00000000000000000000000000000001', repeat('ab', 32)),
  ('c0000000-0000-4000-8000-000000000002', 'U00000000000000000000000000000002', repeat('cd', 32));
select member_no as no1 from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000001' \gset
select member_no as no2 from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000002' \gset
select t.eq('member numbers start at 1001', :no1 >= 1001, true);
-- スタッフのデータ（お客さんから見えてはいけないもの）
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'ひみつのサンド');
insert into planner.events (user_id, title) values ('a0000000-0000-4000-8000-000000000001', '仕入れ');
insert into storage.objects (bucket_id, name, owner) values ('photos', 'a0000000-0000-4000-8000-000000000001/x.jpg', 'a0000000-0000-4000-8000-000000000001');
-- 6 けた: 標準（RFC 6238・SHA-256）の見本と同じ答え
select t.eq('code @59s', public.club_code(encode('12345678901234567890123456789012'::bytea, 'hex'), 1), '119246');
select t.eq('code @1111111109s', public.club_code(encode('12345678901234567890123456789012'::bytea, 'hex'), 37037036), '084774');
select public.club_code(repeat('ab', 32), floor(extract(epoch from now()) / 30)::bigint) as code1 \gset
select public.club_code(repeat('ab', 32), floor(extract(epoch from now()) / 30)::bigint - 2) as code1_old \gset
select public.club_code(repeat('ab', 32), floor(extract(epoch from now()) / 30)::bigint - 40) as code1_stale \gset

-- ===== お客さん（club_member）として =====
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
-- お店の表は、どれも読めない・書けない・消せない（表ごとの決まりではなく、役割に許可が無い）
do $$ declare r record; n int := 0; begin
  -- 公開メニュー（menu_items）とお店のカレンダー（shop_hours・shop_days）は、見せる列だけ読める（くわしくは menu_access.sql・shop_calendar_access.sql）
  for r in select tablename from pg_tables where schemaname = 'public' and tablename not in ('club_members', 'club_member_secrets', 'club_visits', 'club_play', 'club_family_play', 'club_kids', 'club_trees', 'club_rewards', 'club_taste_share', 'menu_items', 'shop_hours', 'shop_days') loop
    perform t.fails(format('select 1 from public.%I limit 1', r.tablename), '42501');
    perform t.fails(format('insert into public.%I default values', r.tablename), '42501');
    perform t.fails(format('delete from public.%I', r.tablename), '42501');
    n := n + 1;
  end loop;
  if n < 17 then raise exception 'TEST FAILED: only % shop tables were checked', n using errcode = 'TF001'; end if;
end $$;
-- 公開メニューは読むだけ（足す・消すはできない）
select t.fails($$insert into public.menu_items (shop_id, recipe_id, name) select id, gen_random_uuid(), 'x' from public.shops limit 1$$, '42501');
select t.fails('delete from public.menu_items', '42501');
-- Planner・写真置き場・登録まわりにも入れない
select t.fails('select 1 from planner.events', '42501');
select t.fails('select 1 from storage.objects', '42501');
select t.fails($$insert into storage.objects (bucket_id, name) values ('photos', 'c0000000-0000-4000-8000-000000000001/x.jpg')$$, '42501');
select t.fails('select 1 from auth.users', '42501');
-- お店の関数も呼べない
select t.fails($$select public.club_checkin(1001, '000000')$$, '42501');
select t.fails('select public.club_checkin_undo(1001)', '42501');
select t.fails('select public.club_reward_give(1001, 1)', '42501');
select t.fails('select public.club_reward_undo(1001, 1)', '42501');
select t.fails('select public.club_reward_state(gen_random_uuid())', '42501');
select t.fails('select public.my_shop_ids()', '42501');
select t.fails($$select public.club_code('00', 1)$$, '42501');
select t.fails($$select public.save_menu_log(current_date, null, '[]'::jsonb)$$, '42501');
-- 自分の会員証だけ見える。ほかの人のは見えない
select t.eq('sees own member row only', (select count(*) from public.club_members), 1::bigint);
select t.eq('own name', (select display_name from public.club_members), 'みか');
select t.eq('sees own secret only', (select count(*) from public.club_member_secrets), 1::bigint);
select t.eq('own secret', (select qr_secret from public.club_member_secrets), repeat('ab', 32));
select t.eq('no visits yet', (select count(*) from public.club_visits), 0::bigint);
-- 変えられるのは自分の呼び名だけ
update public.club_members set display_name = 'みかん';
select t.eq('renamed self only', (select display_name from public.club_members), 'みかん');
select t.fails('update public.club_members set member_no = 1', '42501');
select t.fails($$update public.club_members set shop_id = gen_random_uuid()$$, '42501');
select t.fails($$update public.club_member_secrets set qr_secret = repeat('00', 32)$$, '42501');
select t.fails('delete from public.club_members', '42501');
-- スタンプは自分では押せない
select t.fails($$insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, current_date from public.club_members$$, '42501');
-- 遊んだ記録: 自分の 1 行だけ、足せて、書きかえられる。rev は書くたびに 1 ふえる（アプリからは決められない）
insert into public.club_play (user_id, data) values ('c0000000-0000-4000-8000-000000000001', '{"v":1,"shells":{"n":5}}');
select t.eq('play starts at rev 1', (select rev from public.club_play), 1);
update public.club_play set data = '{"v":1,"shells":{"n":8}}' where rev = 1;
select t.eq('play rev goes up', (select rev from public.club_play), 2);
update public.club_play set data = '{"v":1,"shells":{"n":0}}' where rev = 1;
select t.eq('a save based on an old rev changes nothing', (select data #>> '{shells,n}' from public.club_play), '8');
select t.fails($$insert into public.club_play (user_id, data) values ('c0000000-0000-4000-8000-000000000001', '{}')$$, '23505');
select t.fails($$insert into public.club_play (user_id, data) values ('c0000000-0000-4000-8000-000000000002', '{}')$$, '42501');
select t.fails('update public.club_play set rev = 99', '42501');
select t.fails($$update public.club_play set user_id = 'c0000000-0000-4000-8000-000000000002'$$, '42501');
select t.fails('delete from public.club_play', '42501');
select t.fails($$update public.club_play set data = '[]'$$, '23514');
select t.fails($$update public.club_play set data = jsonb_build_object('x', repeat('a', 60001))$$, '23514');
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the other member sees no play', (select count(*) from public.club_play), 0::bigint);
update public.club_play set data = '{}';
reset role;
select t.eq('the other member could not change it', (select data #>> '{shells,n}' from public.club_play), '8');
select t.eq('the other member was not renamed', (select display_name from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000002'), 'けん');

-- ===== ログインしていない人（anon）として =====
select t.as_user('anon', null);
select t.fails('select 1 from public.club_members', '42501');
select t.fails('select 1 from public.club_visits', '42501');
select t.fails('select 1 from public.club_member_secrets', '42501');
select t.fails('select 1 from public.club_play', '42501');
select t.fails('select grown from public.club_trees', '42501');
select t.fails($$select public.club_checkin(1001, '000000')$$, '42501');
select t.fails('select public.club_checkin_undo(1001)', '42501');
select t.fails('select 1 from public.club_rewards', '42501');
select t.fails('select public.club_reward_give(1001, 1)', '42501');
select t.fails('select public.club_reward_undo(1001, 1)', '42501');
reset role;

-- ===== スタッフ（authenticated）として =====
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('staff sees the shop''s members', (select count(*) from public.club_members), 2::bigint);
select t.fails('select 1 from public.club_member_secrets', '42501');
select t.fails('select 1 from public.club_play', '42501');
select t.fails($$insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, current_date from public.club_members limit 1$$, '42501');
select t.fails($$update public.club_members set display_name = 'x'$$, '42501');
select t.fails('select 1 from public.club_signup_tickets', '42501');
-- スタンプを押す
select t.eq('bad shape', public.club_checkin(:no1, 'abc') ->> 'reason', 'bad_code');
select t.eq('unknown member', public.club_checkin(9999, :'code1') ->> 'reason', 'no_member');
select t.eq('stale code', public.club_checkin(:no1, :'code1_stale') ->> 'reason', 'expired');
select t.eq('another member''s code', public.club_checkin(:no2, :'code1') ->> 'reason', 'expired');
select t.eq('nothing stamped by the failed tries', (select count(*) from public.club_visits), 0::bigint);
select public.club_checkin(:no1, :'code1') as first \gset
select t.eq('first stamp ok', (:'first'::jsonb ->> 'ok')::boolean, true);
select t.eq('first stamp is new', (:'first'::jsonb ->> 'already')::boolean, false);
select t.eq('first stamp count', (:'first'::jsonb ->> 'stamps')::int, 1);
select t.eq('first stamp name', :'first'::jsonb ->> 'name', 'みかん');
-- 同じ日にもう一度（1 分前の 6 けたでも読める）: 増えない
select public.club_checkin(:no1, :'code1_old') as second \gset
select t.eq('second scan the same day does not add', (:'second'::jsonb ->> 'already')::boolean, true);
select t.eq('still one stamp', (:'second'::jsonb ->> 'stamps')::int, 1);
select t.eq('staff sees the visit', (select count(*) from public.club_visits), 1::bigint);
-- LaRa の木: スタンプ 1 個で 1 のびる（同じ日の 2 回目・はじかれた合言葉では、のびない）
select t.eq('the first stamp is the sprout of the tree', (select visits from public.club_trees), 1);
select t.fails('update public.club_trees set visits = 9', '42501');
select t.eq('the visit is today in Japan', (select day from public.club_visits), (now() at time zone 'Asia/Tokyo')::date);
-- 押しまちがえたら取り消せる。消えるのは今日の 1 個だけ（前の日のスタンプは残る）
reset role;
insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, (now() at time zone 'Asia/Tokyo')::date - 1 from public.club_members where member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('undo: unknown member', public.club_checkin_undo(9999) ->> 'reason', 'no_member');
select public.club_checkin_undo(:no1) as undone \gset
select t.eq('undo takes today''s stamp away', (:'undone'::jsonb ->> 'removed')::boolean, true);
select t.eq('undo keeps the day before', (:'undone'::jsonb ->> 'stamps')::int, 1);
select t.eq('undo: a second press takes nothing', (public.club_checkin_undo(:no1) ->> 'removed')::boolean, false);
select t.eq('after undo, the card can be stamped again', (public.club_checkin(:no1, :'code1') ->> 'already')::boolean, false);
-- 取り消しても、木は小さくならない（前の日の 1・取り消して押し直した 1 が足されて 3）
select t.eq('undo never makes the tree smaller', (select visits from public.club_trees), 3);
reset role;
delete from public.club_visits where day < (now() at time zone 'Asia/Tokyo')::date;
select t.eq('a removed visit never makes the tree smaller', (select visits from public.club_trees), 3);
-- お客さんに見せる数は、きざみで切り捨てる。段が上がる数（src/features/home/tree.ts の TREE_AT）は、ぴったり見える
do $$ declare n integer; g integer; was integer := -1; sid uuid := (select shop_id from public.club_trees); begin
  for n in 0..1600 loop
    update public.club_trees set visits = n where shop_id = sid returning grown into g;
    if g > n or n - g > n / 20 or g < was then raise exception 'TEST FAILED: grown % for %', g, n using errcode = 'TF001'; end if;
    if n in (0, 1, 100, 300, 700, 1500) and g <> n then raise exception 'TEST FAILED: the step % is hidden (%)', n, g using errcode = 'TF001'; end if;
    was := g;
  end loop;
  update public.club_trees set visits = 319 where shop_id = sid;
end $$;

-- ===== スタンプのごほうび: 10 個で 1 つ。渡した印は、スタッフだけがつけられる =====
-- いま会員 1 のスタンプは、今日の 1 個。前の日の分を足して 9 個 → 今日の分で 10 個
insert into public.club_visits (user_id, shop_id, day) select m.user_id, m.shop_id, (now() at time zone 'Asia/Tokyo')::date - n from public.club_members m, generate_series(1, 8) n where m.member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('nine stamps: nothing to hand over', public.club_checkin(:no1, :'code1') - 'name' - 'member_no' - 'family', '{"ok":true,"already":true,"stamps":9,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('nine stamps: too early', public.club_reward_give(:no1, 1) ->> 'reason', 'not_yet');
reset role;
insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, (now() at time zone 'Asia/Tokyo')::date - 9 from public.club_members where member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('ten stamps: one reward, for card 1', public.club_checkin(:no1, :'code1') - 'name' - 'member_no' - 'family', '{"ok":true,"already":true,"stamps":10,"rewards":1,"reward_card":1}'::jsonb);
select t.eq('a later card cannot be handed over first', public.club_reward_give(:no1, 2) ->> 'reason', 'not_yet');
select t.eq('unknown member', public.club_reward_give(9999, 1) ->> 'reason', 'no_member');
select t.eq('handed over', public.club_reward_give(:no1, 1) - 'name' - 'member_no' - 'family', '{"ok":true,"changed":true,"stamps":10,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('pressing twice does not hand over two', (public.club_reward_give(:no1, 1) ->> 'changed')::boolean, false);
select t.eq('one row', (select count(*) from public.club_rewards), 1::bigint);
select t.fails('delete from public.club_rewards', '42501');
select t.fails('insert into public.club_rewards (user_id, shop_id, card_no) select user_id, shop_id, 2 from public.club_members limit 1', '42501');
-- 押しまちがい: 取り消せて、また渡せる
select t.eq('undo: another card is left alone', (public.club_reward_undo(:no1, 2) ->> 'changed')::boolean, false);
select t.eq('undo gives it back', public.club_reward_undo(:no1, 1) - 'name' - 'member_no' - 'family', '{"ok":true,"changed":true,"stamps":10,"rewards":1,"reward_card":1}'::jsonb);
select t.eq('hand over again', (public.club_reward_give(:no1, 1) ->> 'changed')::boolean, true);
-- 渡したあとに 10 個目のスタンプを取り消しても、押し直しても、もう 1 つはもらえない
select t.eq('taking back the tenth stamp', public.club_checkin_undo(:no1) - 'name' - 'member_no' - 'family', '{"ok":true,"removed":true,"stamps":9,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('stamped again: no second reward for the same card', public.club_checkin(:no1, :'code1') - 'name' - 'member_no' - 'family', '{"ok":true,"already":false,"stamps":10,"rewards":0,"reward_card":null}'::jsonb);
-- 前の日につけた印は、画面からは消えない
reset role;
update public.club_rewards set created_at = now() - interval '2 days';
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('undo: only today''s mark', (public.club_reward_undo(:no1, 1) ->> 'changed')::boolean, false);
reset role;
-- ためておける: 30 個で、のこり 2 つ。1 枚ずつ渡す
insert into public.club_visits (user_id, shop_id, day) select m.user_id, m.shop_id, (now() at time zone 'Asia/Tokyo')::date - n from public.club_members m, generate_series(10, 29) n where m.member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('two are waiting', public.club_reward_give(:no1, 2) - 'name' - 'member_no' - 'family', '{"ok":true,"changed":true,"stamps":30,"rewards":1,"reward_card":3}'::jsonb);
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('member sees the cards already handed over', (select string_agg(card_no::text, ',' order by card_no) from public.club_rewards), '1,2');
select t.fails('select staff_id from public.club_rewards', '42501');
select t.fails('delete from public.club_rewards', '42501');
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the other member sees no rewards', (select count(*) from public.club_rewards), 0::bigint);
reset role;
-- このあとのテストのために、今日の 1 個だけに戻す
delete from public.club_visits where day < (now() at time zone 'Asia/Tokyo')::date;
update public.club_trees set visits = 319;

-- スタッフではないログイン（お店のメンバーでない authenticated）は、スタンプを押せない・会員も見えない
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.fails(format('select public.club_checkin(%s, %L)', :no2, '000000'), '42501');
select t.fails(format('select public.club_checkin_undo(%s)', :no1), '42501');
select t.fails(format('select public.club_reward_give(%s, 3)', :no1), '42501');
select t.fails(format('select public.club_reward_undo(%s, 2)', :no1), '42501');
select t.eq('a non-member login sees no rewards', (select count(*) from public.club_rewards), 0::bigint);
select t.eq('a non-member login sees no members', (select count(*) from public.club_members), 0::bigint);
select t.eq('a non-member login sees no tree', (select count(*) from public.club_trees), 0::bigint);
reset role;

-- お客さんは、自分の来店だけ見える
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('member sees own stamp', (select count(*) from public.club_visits), 1::bigint);
-- みんなの木は、丸めた数だけ見える（ぴったりの数・どのお店か・いつ押されたかは見えない）
select t.eq('member sees how far the tree has grown', (select grown from public.club_trees), 315);
select t.fails('select visits from public.club_trees', '42501');
select t.fails('select updated_at from public.club_trees', '42501');
select t.fails('update public.club_trees set visits = 9', '42501');
select t.fails('delete from public.club_trees', '42501');
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the other member sees none', (select count(*) from public.club_visits), 0::bigint);
reset role;

-- ===== 家族で 1 枚のカード（20261231000000_club_family.sql） =====
-- 3 人目（家族ではない人）を足して、きれいなところから始める
insert into public.club_signup_tickets (email) values ('line-u3@club.example');
insert into auth.users (id, email, role) values ('c0000000-0000-4000-8000-000000000003', 'line-u3@club.example', 'club_member');
insert into public.club_members (user_id, shop_id, display_name) select 'c0000000-0000-4000-8000-000000000003', id, 'そら' from public.shops limit 1;
delete from public.club_rewards;
select public.club_code(repeat('cd', 32), floor(extract(epoch from now()) / 30)::bigint) as code2 \gset
-- 合言葉を作る・入る・ぬけるは、受け口（service_role）だけ
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails($$select public.club_family_code('c0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select public.club_family_join('c0000000-0000-4000-8000-000000000001', '000000')$$, '42501');
select t.fails($$select public.club_family_leave('c0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select public.club_household_of('c0000000-0000-4000-8000-000000000002')$$, '42501');
select t.fails($$select public.club_card_state('c0000000-0000-4000-8000-000000000002')$$, '42501');
select t.fails('update public.club_members set family_id = gen_random_uuid()', '42501');
select t.eq('alone: my household is me', (select count(*) from public.club_household()), 1::bigint);
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails($$select public.club_family_join('c0000000-0000-4000-8000-000000000001', '000000')$$, '42501');
select t.fails($$select public.club_household_of('c0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails('select 1 from public.club_family_codes', '42501');
reset role;
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') as fam \gset
select t.eq('a code is six digits', (:'fam'::jsonb ->> 'code') ~ '^[0-9]{6}$', true);
select :'fam'::jsonb ->> 'code' as famcode \gset
select t.eq('own code', public.club_family_join('c0000000-0000-4000-8000-000000000001', :'famcode') ->> 'reason', 'own_code');
select t.eq('unknown person', public.club_family_join('c0000000-0000-4000-8000-000000000009', :'famcode') ->> 'reason', 'no_member');
-- 当てずっぽうは 5 回まで。6 回目は、正しい合言葉でも、10 分たつまで入れない
do $$ declare c text := lpad((((select code from public.club_family_codes limit 1)::integer + 1) % 1000000)::text, 6, '0'); begin
  for i in 1..5 loop perform t.eq('wrong code', public.club_family_join('c0000000-0000-4000-8000-000000000003', c) ->> 'reason', 'bad_code'); end loop;
end $$;
select t.eq('too many tries', public.club_family_join('c0000000-0000-4000-8000-000000000003', :'famcode') ->> 'reason', 'wait');
reset role;
-- 家族になる前: それぞれの分だけ
insert into public.club_visits (user_id, shop_id, day) select m.user_id, m.shop_id, (now() at time zone 'Asia/Tokyo')::date - n from public.club_members m, generate_series(1, 4) n where m.member_no = :no1;
insert into public.club_visits (user_id, shop_id, day) select m.user_id, m.shop_id, (now() at time zone 'Asia/Tokyo')::date - n from public.club_members m, generate_series(3, 8) n where m.member_no = :no2;
select visits as tree_was from public.club_trees \gset
set role service_role;
select t.eq('joined', public.club_family_join('c0000000-0000-4000-8000-000000000002', :'famcode'), '{"ok":true}'::jsonb);
select t.eq('a code works once', public.club_family_join('c0000000-0000-4000-8000-000000000003', :'famcode') ->> 'ok', 'false');
reset role;
-- 家族どうしで見えるのは、呼び名とスタンプの日だけ
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('sees the family by name', (select string_agg(display_name, ',' order by member_no) from public.club_members), 'みかん,けん');
update public.club_members set display_name = 'x' where display_name = 'みかん';
select t.eq('cannot rename the other', (select string_agg(display_name, ',' order by member_no) from public.club_members), 'みかん,けん');
select t.eq('still only the own secret', (select string_agg(qr_secret, ',') from public.club_member_secrets), repeat('cd', 32));
select t.eq('still not the other''s play', (select count(*) from public.club_play), 0::bigint);
select t.eq('sees the days of the family card', (select count(distinct day) from public.club_visits), 9::bigint);
select t.fails('select user_id from public.club_visits', '42501');
select t.fails('select staff_id from public.club_visits', '42501');
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000003');
select t.eq('a stranger sees nobody of the family', (select string_agg(display_name, ',') from public.club_members), 'そら');
select t.eq('a stranger sees none of the days', (select count(*) from public.club_visits), 0::bigint);
reset role;
-- スタンプ: 家族のだれの会員証でも同じカード。今日の分はもう 1 人が押してもらったので、ふえない（木ものびない）
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('one stamp a day for the family', public.club_checkin(:no2, :'code2'), jsonb_build_object('ok', true, 'already', true, 'member_no', :no2, 'name', 'けん', 'stamps', 9, 'family', true, 'rewards', 0, 'reward_card', null));
reset role;
select t.eq('the tree does not grow twice for one family', (select visits from public.club_trees), :tree_was);
insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, (now() at time zone 'Asia/Tokyo')::date - 20 from public.club_members where member_no = :no2;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('ten days between them: one reward', public.club_checkin(:no1, :'code1') - 'name' - 'member_no', '{"ok":true,"already":true,"stamps":10,"family":true,"rewards":1,"reward_card":1}'::jsonb);
select t.eq('handed over on one card', (public.club_reward_give(:no2, 1) ->> 'changed')::boolean, true);
select t.eq('not again on the other', public.club_reward_give(:no1, 1) - 'name' - 'member_no', '{"ok":true,"changed":false,"stamps":10,"family":true,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('no second card yet', public.club_reward_give(:no1, 2) ->> 'reason', 'not_yet');
select t.eq('no card zero', public.club_reward_give(:no1, 0) ->> 'reason', 'not_yet');
select t.eq('the mark can be taken back from either card', (public.club_reward_undo(:no1, 1) ->> 'rewards')::integer, 1);
select t.eq('and given again', (public.club_reward_give(:no1, 1) ->> 'changed')::boolean, true);
-- 取り消しも、家族の今日の 1 個
select t.eq('undo from the other card', public.club_checkin_undo(:no2) - 'name' - 'member_no', '{"ok":true,"removed":true,"stamps":9,"family":true,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('stamped again on the other card', public.club_checkin(:no2, :'code2') - 'name' - 'member_no', '{"ok":true,"already":false,"stamps":10,"family":true,"rewards":0,"reward_card":null}'::jsonb);
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the family sees the reward', (select count(*) from public.club_rewards), 1::bigint);
reset role;
-- 家族は 8 人まで・もう家族のある人は、先にぬける
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000003') ->> 'code' as code3 \gset
select t.eq('already in a family', public.club_family_join('c0000000-0000-4000-8000-000000000001', :'code3') ->> 'reason', 'in_family');
select t.eq('a stranger cannot take someone out', public.club_family_leave('c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001') ->> 'reason', 'no_family');
select t.eq('a family member cannot take a stranger out', public.club_family_leave('c0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003') ->> 'reason', 'no_family');
reset role;
savepoint crowd;
do $$ declare sid uuid := (select id from public.shops limit 1); fid uuid := (select family_id from public.club_members where family_id is not null limit 1); u uuid; begin
  for i in 1..6 loop
    u := gen_random_uuid();
    insert into public.club_signup_tickets (email) values ('line-x' || i || '@club.example');
    insert into auth.users (id, email, role) values (u, 'line-x' || i || '@club.example', 'club_member');
    insert into public.club_members (user_id, shop_id, family_id) values (u, sid, fid);
  end loop;
end $$;
select t.eq('eight people is full', public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'reason', 'full');
rollback to crowd;
-- 古い合言葉は使えない
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as famcode \gset
reset role;
update public.club_family_codes set expires_at = now() - interval '1 second';
delete from public.club_family_tries;
set role service_role;
select t.eq('an old code is no good', public.club_family_join('c0000000-0000-4000-8000-000000000003', :'famcode') ->> 'reason', 'bad_code');
-- ぬけると、それぞれ自分の分に戻る。だれの分も消えない
select t.eq('left', public.club_family_leave('c0000000-0000-4000-8000-000000000002'), '{"ok":true}'::jsonb);
reset role;
select t.eq('a family of one is no family', (select count(*) from public.club_families), 0::bigint);
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('back to own days', (select count(*) from public.club_visits), 4::bigint);
select t.eq('back to seeing only oneself', (select count(*) from public.club_members), 1::bigint);
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the other keeps their days', (select count(*) from public.club_visits), 8::bigint);
reset role;
-- ===== 家族で 1 つの「LaRa のお店」（20261231010000_club_family_play.sql） =====
-- はな = 会員 1（持ち主になる）・けん = 会員 2・そら = 会員 3。それぞれ、自分のお店で遊んでいた
savepoint family_shop;
delete from public.club_play;
insert into public.club_play (user_id, data) values
  ('c0000000-0000-4000-8000-000000000001', '{"v":1,"by":{"hana":3},"shells":{"n":40},"menu":{"ate":{"m1":{"days":["2026-12-01"]}}}}'),
  ('c0000000-0000-4000-8000-000000000002', '{"v":1,"shells":{"n":7},"menu":{"ate":{"m2":{"days":["2026-12-02"]}}}}');
delete from public.club_family_tries;
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as famcode \gset
select t.eq('joined the shop', public.club_family_join('c0000000-0000-4000-8000-000000000002', :'famcode'), '{"ok":true}'::jsonb);
reset role;
select family_id as fam1 from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000001' \gset
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the shop of the one who made the code, without what they ate', (select data from public.club_family_play), '{"v":1,"by":{"hana":3},"shells":{"n":40}}'::jsonb);
select t.eq('my own shop is kept', (select data -> 'shells' ->> 'n' from public.club_play), '7');
update public.club_family_play set data = '{"v":1,"by":{"hana":3,"ken":1},"shells":{"n":52}}' where rev = 1;
select t.eq('written once', (select rev from public.club_family_play), 2);
with w as (update public.club_family_play set data = '{"v":1}' where rev = 1 returning 1) select t.eq('an old copy does not overwrite', (select count(*) from w), 0::bigint);
select t.fails($$update public.club_family_play set data = '{"v":1,"menu":{"ate":{}}}'$$, '23514');
-- 選んだ友だち（LaRa か LuRu）も、ひとりずつのものなので、家族のお店には入れない
select t.fails($$update public.club_family_play set data = '{"v":1,"buddy":{"id":"luru"}}'$$, '23514');
select t.fails('update public.club_family_play set rev = 1', '42501');
select t.fails('update public.club_family_play set family_id = gen_random_uuid()', '42501');
select t.fails('delete from public.club_family_play', '42501');
select t.fails($$insert into public.club_family_play (family_id, data) values (gen_random_uuid(), '{"v":1}')$$, '42501');
select t.fails('select public.club_shop_take((select family_id from public.club_members limit 1), public.club_uid())', '42501');
select t.fails('select 1 from public.club_families', '42501');
reset role;
-- 家族ではない人と、お店のスタッフには見えない
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000003');
select t.eq('a stranger does not see the shop', (select count(*) from public.club_family_play), 0::bigint);
with w as (update public.club_family_play set data = '{"v":1}' returning 1) select t.eq('a stranger cannot write it', (select count(*) from w), 0::bigint);
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_family_play', '42501');
reset role;
-- 3 人になってから、持ち主がぬける: 持ち主は続きを持って出て（食べたよは自分の分のまま）、残った 2 人のお店も続く
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000002') ->> 'code' as famcode \gset
select t.eq('a third one', public.club_family_join('c0000000-0000-4000-8000-000000000003', :'famcode'), '{"ok":true}'::jsonb);
select t.eq('the owner leaves', public.club_family_leave('c0000000-0000-4000-8000-000000000001'), '{"ok":true}'::jsonb);
reset role;
select t.eq('the owner takes the shop along', (select data from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000001'),
  '{"v":1,"by":{"hana":3,"ken":1},"shells":{"n":52},"menu":{"ate":{"m1":{"days":["2026-12-01"]}}}}'::jsonb);
select t.eq('how it was before is kept once', (select before -> 'shells' ->> 'n' from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000001'), '40');
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('and no longer sees the family shop', (select count(*) from public.club_family_play), 0::bigint);
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000003');
select t.eq('the others go on', (select data -> 'shells' ->> 'n' from public.club_family_play), '52');
reset role;
select t.eq('the longest member keeps it now', (select home from public.club_families where id = :'fam1'), 'c0000000-0000-4000-8000-000000000002'::uuid);
-- 持ち主ではない人がぬける: 自分のお店に戻る。残った 1 人（いまの持ち主）は、続きを自分のお店に
update public.club_family_play set data = data || '{"shells":{"n":60}}';
set role service_role;
select t.eq('the third one leaves', public.club_family_leave('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000003'), '{"ok":true}'::jsonb);
reset role;
select t.eq('back to a shop never opened', (select count(*) from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000003'), 0::bigint);
select t.eq('the last one has the shop, and what they ate', (select data - 'by' - 'v' from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000002'), '{"shells":{"n":60},"menu":{"ate":{"m2":{"days":["2026-12-02"]}}}}'::jsonb);
select t.eq('the family is over', (select count(*) from public.club_family_play), 0::bigint);
-- 2 人のうち、入ってきた人がぬける・持ち主がぬける: どちらでも、入ってきた人は前の自分のお店に戻る
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as famcode \gset
select t.eq('together again', public.club_family_join('c0000000-0000-4000-8000-000000000002', :'famcode'), '{"ok":true}'::jsonb);
select t.eq('the owner leaves a family of two', public.club_family_leave('c0000000-0000-4000-8000-000000000001'), '{"ok":true}'::jsonb);
reset role;
select t.eq('the one who came is back in their own shop', (select data -> 'shells' ->> 'n' from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000002'), '60');
-- 家族が退会して、ひとりになった: 家族はおしまい。残った人は、遊んだ続きを自分のお店として受け取る
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as famcode \gset
select t.eq('with the third one', public.club_family_join('c0000000-0000-4000-8000-000000000003', :'famcode'), '{"ok":true}'::jsonb);
reset role;
savepoint gone;
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000001';
select t.eq('no family of one is left', (select count(*) from public.club_families) + (select count(*) from public.club_family_play) + (select count(*) from public.club_members where family_id is not null), 0::bigint);
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000003');
select t.eq('the one left goes on from where the family played', (select data -> 'shells' ->> 'n' from public.club_play), '52');
select t.eq('alone on the card', (select count(*) from public.club_household()), 1::bigint);
reset role;
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000002') ->> 'code' as famcode \gset
select t.eq('moves to another family', public.club_family_join('c0000000-0000-4000-8000-000000000003', :'famcode'), '{"ok":true}'::jsonb);
reset role;
select t.eq('and still has their own shop to come back to', (select data -> 'shells' ->> 'n' from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000003'), '52');
select t.eq('one family', (select count(*) from public.club_families), 1::bigint);
rollback to gone;
-- 3 人の家族から、持ち主が退会: 残った 2 人のお店は続く（つぎの持ち主は、ぬけるときに決まる）
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as famcode \gset
select t.eq('three again', public.club_family_join('c0000000-0000-4000-8000-000000000002', :'famcode'), '{"ok":true}'::jsonb);
reset role;
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000001';
select t.eq('the two go on with the shop', (select data -> 'shells' ->> 'n' from public.club_family_play), '52');
select t.eq('still two on the card', (select count(*) from public.club_members where family_id is not null), 2::bigint);
set role service_role;
select t.eq('one of the two leaves', public.club_family_leave('c0000000-0000-4000-8000-000000000003'), '{"ok":true}'::jsonb);
reset role;
select t.eq('the longest member took the shop', (select data -> 'shells' ->> 'n' from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000002'), '52');
select t.eq('nothing is left of the family', (select count(*) from public.club_families) + (select count(*) from public.club_family_play), 0::bigint);
rollback to family_shop;
reset role;

-- ===== スマホのない子（20270101000000_club_kids.sql） =====
-- 会員 1（みかん）が、子どもの呼び名を入れる。会員 2（けん）は、まだ家族ではない
savepoint kids;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
insert into public.club_kids (user_id, name) values (public.club_uid(), 'そらちゃん');
select id as kid1 from public.club_kids \gset
select t.eq('a new kid starts empty', (select data from public.club_kids), '{"v":1}'::jsonb);
-- 入れられるのは、自分の子としてだけ。呼び名は 1〜12 文字・前後の空白なし
select t.fails($$insert into public.club_kids (user_id, name) values ('c0000000-0000-4000-8000-000000000002', 'よその子')$$, '42501');
select t.fails($$insert into public.club_kids (user_id, name) values (public.club_uid(), '')$$, '23514');
select t.fails($$insert into public.club_kids (user_id, name) values (public.club_uid(), ' そら')$$, '23514');
select t.fails($$insert into public.club_kids (user_id, name) values (public.club_uid(), 'あいうえおかきくけこさしす')$$, '23514');
select t.fails($$insert into public.club_kids (user_id, name, data) values (public.club_uid(), 'そら', '{"v":1}')$$, '42501');
-- 覚えるのは「食べたよ」と、選んだ友だちだけ。書きかえは、読んだときの版のままのときだけ
update public.club_kids set data = '{"v":1,"by":{"a":1},"menu":{"ate":{"m1":{"days":["2026-12-01"]}}},"buddy":{"id":"luru"}}' where rev = 1;
select t.eq('the kid''s friend is kept', (select data -> 'buddy' ->> 'id' from public.club_kids), 'luru');
select t.eq('written once', (select rev from public.club_kids), 2);
with w as (update public.club_kids set data = '{"v":1}' where rev = 1 returning 1) select t.eq('an old copy does not overwrite', (select count(*) from w), 0::bigint);
select t.fails($$update public.club_kids set data = '{"v":1,"shells":{"n":999}}'$$, '23514');
select t.fails($$update public.club_kids set data = '[]'$$, '23514');
select t.fails('update public.club_kids set rev = 1', '42501');
select t.fails($$update public.club_kids set user_id = 'c0000000-0000-4000-8000-000000000002'$$, '42501');
update public.club_kids set name = 'そら';
select t.eq('renamed', (select name from public.club_kids), 'そら');
-- 6 人まで
insert into public.club_kids (user_id, name) select public.club_uid(), 'こ' || n from generate_series(2, 6) n;
select t.fails($$insert into public.club_kids (user_id, name) values (public.club_uid(), 'ななにんめ')$$, 'P0001');
delete from public.club_kids where name like 'こ%';
select t.eq('back to one', (select count(*) from public.club_kids), 1::bigint);
reset role;
-- 家族ではない人と、お店のスタッフには見えない・さわれない
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('a stranger does not see the kid', (select count(*) from public.club_kids), 0::bigint);
with w as (update public.club_kids set name = 'x' returning 1) select t.eq('a stranger cannot rename', (select count(*) from w), 0::bigint);
with w as (delete from public.club_kids returning 1) select t.eq('a stranger cannot remove', (select count(*) from w), 0::bigint);
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_kids', '42501');
reset role;
-- 家族になると、家族みんなに見える・「食べたよ」を書ける・呼び名を直せる
set role service_role;
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as famcode \gset
select t.eq('the family joins', public.club_family_join('c0000000-0000-4000-8000-000000000002', :'famcode'), '{"ok":true}'::jsonb);
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('the family sees the kid', (select name from public.club_kids), 'そら');
update public.club_kids set data = jsonb_set(data, '{menu,ate,m2}', '{"days":["2026-12-03"]}') where rev = 3;
select t.eq('the family writes what the kid ate', (select data -> 'menu' -> 'ate' ? 'm2' from public.club_kids), true);
insert into public.club_kids (user_id, name) values (public.club_uid(), 'りく');
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('both kids on the family card', (select string_agg(name, ',' order by name collate "C") from public.club_kids), 'そら,りく');
reset role;
-- ぬけると、入れた人についていく
savepoint kids_leave;
set role service_role;
select t.eq('the other leaves', public.club_family_leave('c0000000-0000-4000-8000-000000000002'), '{"ok":true}'::jsonb);
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.eq('the kid stays with the one who put the name in', (select string_agg(name, ',') from public.club_kids), 'そら');
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('and the other keeps theirs', (select string_agg(name, ',') from public.club_kids), 'りく');
reset role;
rollback to kids_leave;
-- 入れた人が退会: その人が入れた子の分も、いっしょに消える（家族が残っていても）。ほかの人が入れた子は、そのまま
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000001';
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000002');
select t.eq('gone with the one who put the name in', (select string_agg(name, ',') from public.club_kids), 'りく');
reset role;
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000002';
select t.eq('nothing is left', (select count(*) from public.club_kids), 0::bigint);
rollback to kids;
reset role;

-- このあとのテストのために、元に戻す（会員 1 の今日の 1 個だけ）
delete from public.club_visits;
insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, (now() at time zone 'Asia/Tokyo')::date from public.club_members where member_no = :no1;
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000003';

-- ===== お客さんも LaRa と話せる（20270103000000_club_talk.sql） =====
-- 会員 1（みかん）は今日来店している。会員 2（けん）は、まだ家族ではない。表にも関数にも、さわれるのはサーバーだけ
savepoint talk;
select shop_id as tshop from public.club_members where member_no = :no1 \gset
delete from public.lara_replies;
insert into public.lara_replies (shop_id, topic, say) values (:'tshop', 'おはよう', 'おはよ。') returning id as reply1 \gset
insert into public.shops (id, name) values ('99999999-9999-4999-8999-999999999997', 'よその店');
insert into public.lara_replies (shop_id, topic, say) values ('99999999-9999-4999-8999-999999999997', 'よその話', 'よそ。') returning id as reply9 \gset
-- お客さん・ログインしていない人・スタッフは、表も、サーバー用の関数も、さわれない
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_talk_usage', '42501');
select t.fails('select 1 from public.club_reply_heard', '42501');
select t.fails($$insert into public.club_reply_heard (user_id, reply_id) select public.club_uid(), id from public.lara_replies$$, '42501');
select t.fails($$select public.club_talk_state('c0000000-0000-4000-8000-000000000001', 'm')$$, '42501');
select t.fails($$select * from public.club_talk_replies('c0000000-0000-4000-8000-000000000001', 'おはよう')$$, '42501');
select t.fails(format($$select public.club_talk_heard('c0000000-0000-4000-8000-000000000001', %L)$$, :'reply1'), '42501');
select t.fails($$select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'm', 1, 0, 0, 0, 0, 0)$$, '42501');
select t.fails('select public.club_talk_month()', '42501');
reset role;
select t.as_user('anon', null);
select t.fails('select 1 from public.club_talk_usage', '42501');
select t.fails($$select public.club_talk_state('c0000000-0000-4000-8000-000000000001', 'm')$$, '42501');
select t.fails('select public.club_talk_month()', '42501');
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_talk_usage', '42501');
select t.fails('select 1 from public.club_reply_heard', '42501');
select t.fails($$select public.club_talk_state('c0000000-0000-4000-8000-000000000001', 'm')$$, '42501');
select t.fails($$select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'm', 1, 0, 0, 0, 0, 0)$$, '42501');
reset role;

-- サーバーが読むもの: 話しはじめる前のようす
set role service_role;
select public.club_talk_state('c0000000-0000-4000-8000-000000000001', 'talk-model') as st \gset
select t.eq('a member who has not talked yet', (:'st')::jsonb - 'shop_id', '{"ok":true,"name":"みかん","kids":[],"talked":0,"calls":0,"visited":true,"month_usd":0,"topics":["おはよう"]}'::jsonb);
select t.eq('the shop is the member''s own', (:'st')::jsonb ->> 'shop_id', :'tshop');
select t.eq('no visit today: the usual number', (public.club_talk_state('c0000000-0000-4000-8000-000000000002', 'talk-model') ->> 'visited')::boolean, false);
select t.eq('not a member', public.club_talk_state('c0000000-0000-4000-8000-000000000009', 'talk-model'), '{"ok":false,"reason":"no-member"}'::jsonb);
-- 使った分: 回数に数えるのは、考えた返事（talk-model）だけ。呼んだ回数は、全部
select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'talk-model', 1, 100, 0, 0, 50, 0.01);
select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'talk-model', 2, 100, 0, 0, 50, 0.01);
select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'watch-model', 1, 100, 0, 0, 5, 0.00012);
select public.club_talk_used('c0000000-0000-4000-8000-000000000009', 'talk-model', 1, 1, 0, 0, 1, 9);
select t.eq('a stranger''s use is not written', (select count(*) from public.club_talk_usage), 3::bigint);
select t.fails($$select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'talk-model', 0, 0, 0, 0, 0, 0)$$, '23514');
select t.fails($$select public.club_talk_used('c0000000-0000-4000-8000-000000000001', 'talk-model', 1, 0, 0, 0, 0, -1)$$, '23514');
reset role;
-- 先月の分は、今日の回数にも、今月の合計にも入らない
insert into public.club_talk_usage (shop_id, user_id, day, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  values (:'tshop', 'c0000000-0000-4000-8000-000000000001', date_trunc('month', (now() at time zone 'Asia/Tokyo')::date)::date - 1, 'talk-model', 1, 0, 0, 0, 0, 99);
-- よそのお店の分も、入らない
insert into public.club_talk_usage (shop_id, user_id, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  values ('99999999-9999-4999-8999-999999999997', null, 'talk-model', 1, 0, 0, 0, 0, 50);
set role service_role;
select t.eq('counted after talking', public.club_talk_state('c0000000-0000-4000-8000-000000000001', 'talk-model') - 'shop_id', '{"ok":true,"name":"みかん","kids":[],"talked":2,"calls":3,"visited":true,"month_usd":0.02012,"topics":["おはよう"]}'::jsonb);
select t.eq('another member has their own count', (public.club_talk_state('c0000000-0000-4000-8000-000000000002', 'talk-model') ->> 'talked')::int, 0);
select t.eq('but the month is the whole shop''s', (public.club_talk_state('c0000000-0000-4000-8000-000000000002', 'talk-model') ->> 'month_usd')::numeric, 0.02012);

-- ためた返事: 自分のお店の分だけ。「聞いた」印は、ひとりずつ（家族になるまでは、ほかの人には付かない）
select t.eq('the shop''s reply, not yet heard', (select count(*) from public.club_talk_replies('c0000000-0000-4000-8000-000000000001', 'おはよう') where heard_at is null), 1::bigint);
select t.eq('another shop''s reply is not served', (select count(*) from public.club_talk_replies('c0000000-0000-4000-8000-000000000001', 'よその話')), 0::bigint);
select public.club_talk_heard('c0000000-0000-4000-8000-000000000001', :'reply1');
select public.club_talk_heard('c0000000-0000-4000-8000-000000000001', :'reply1');
select public.club_talk_heard('c0000000-0000-4000-8000-000000000001', :'reply9');
select public.club_talk_heard('c0000000-0000-4000-8000-000000000009', :'reply1');
select t.eq('one mark, only for the own shop''s reply', (select count(*) from public.club_reply_heard), 1::bigint);
select t.eq('heard by the one who heard it', (select count(*) from public.club_talk_replies('c0000000-0000-4000-8000-000000000001', 'おはよう') where heard_at is not null), 1::bigint);
select t.eq('not heard by another member', (select count(*) from public.club_talk_replies('c0000000-0000-4000-8000-000000000002', 'おはよう') where heard_at is null), 1::bigint);
-- お店の印（お店のふたりが聞いた印）は、お客さんの分では動かない
select t.eq('the shop''s own mark is untouched', (select count(*) from public.lara_replies where heard_at is not null), 0::bigint);

-- 家族になると: 回数も、来店した日も、「聞いた」印も、家族でひとつ。家族が入れた子の呼び名も渡る
select public.club_family_code('c0000000-0000-4000-8000-000000000001') ->> 'code' as talkcode \gset
select t.eq('the family joins', public.club_family_join('c0000000-0000-4000-8000-000000000002', :'talkcode'), '{"ok":true}'::jsonb);
reset role;
insert into public.club_kids (user_id, name) values ('c0000000-0000-4000-8000-000000000001', 'そら');
set role service_role;
select public.club_talk_state('c0000000-0000-4000-8000-000000000002', 'talk-model') as st2 \gset
select t.eq('the family shares the count and the visit', (:'st2')::jsonb - 'shop_id' - 'kids', '{"ok":true,"name":"けん","talked":2,"calls":3,"visited":true,"month_usd":0.02012,"topics":["おはよう"]}'::jsonb);
select t.eq('the family''s kid by name', (:'st2')::jsonb #>> '{kids,0,name}', 'そら');
select t.eq('heard by the family', (select count(*) from public.club_talk_replies('c0000000-0000-4000-8000-000000000002', 'おはよう') where heard_at is not null), 1::bigint);
select public.club_talk_used('c0000000-0000-4000-8000-000000000002', 'talk-model', 1, 100, 0, 0, 50, 0.01);
select t.eq('either one''s talk counts for both', (public.club_talk_state('c0000000-0000-4000-8000-000000000001', 'talk-model') ->> 'talked')::int, 3);
reset role;

-- お店のメンバーが見るのは、今月の合計だけ（だれが・何を、は出ない）
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('the month, for the shop''s people', public.club_talk_month(), '{"usd":0.03012,"replies":4,"people":2}'::jsonb);
reset role;
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.eq('nothing for someone outside the shop', public.club_talk_month(), '{"usd":0,"replies":0,"people":0}'::jsonb);
reset role;

-- ===== LuRu と話す（20270104000000_club_luru_talk.sql）: LuRu の返事は、LaRa の返事とは別の表。さわれるのはサーバーだけ =====
delete from public.luru_replies;
insert into public.luru_replies (shop_id, topic, say) values (:'tshop', 'おはよう', 'おはよ！') returning id as lreply1 \gset
insert into public.luru_replies (shop_id, topic, say) values (:'tshop', 'ララってだれ？', 'オレの友だちやとよ。');
insert into public.luru_replies (shop_id, topic, say) values ('99999999-9999-4999-8999-999999999997', 'よその話', 'よそやじ。') returning id as lreply9 \gset
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.luru_replies', '42501');
select t.fails('select 1 from public.club_luru_heard', '42501');
select t.fails($$select public.club_luru_topics('c0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select * from public.club_luru_replies('c0000000-0000-4000-8000-000000000001', 'おはよう')$$, '42501');
select t.fails(format($$select public.club_luru_heard_mark('c0000000-0000-4000-8000-000000000001', %L)$$, :'lreply1'), '42501');
reset role;
select t.as_user('anon', null);
select t.fails('select 1 from public.luru_replies', '42501');
select t.fails($$select public.club_luru_topics('c0000000-0000-4000-8000-000000000001')$$, '42501');
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.luru_replies', '42501');
select t.fails('select 1 from public.club_luru_heard', '42501');
select t.fails($$select public.club_luru_topics('c0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select * from public.club_luru_replies('c0000000-0000-4000-8000-000000000001', 'おはよう')$$, '42501');
reset role;
set role service_role;
select t.eq('LuRu''s topics: the own shop''s only', (select string_agg(x, ',' order by x) from jsonb_array_elements_text(public.club_luru_topics('c0000000-0000-4000-8000-000000000001')) x), 'おはよう,ララってだれ？');
select t.eq('no topics for someone who is not a member', public.club_luru_topics('c0000000-0000-4000-8000-000000000009'), '[]'::jsonb);
select t.eq('LuRu''s reply, not yet heard', (select string_agg(say, ',') from public.club_luru_replies('c0000000-0000-4000-8000-000000000001', 'おはよう') where heard_at is null), 'おはよ！');
select t.eq('another shop''s reply is not served', (select count(*) from public.club_luru_replies('c0000000-0000-4000-8000-000000000001', 'よその話')), 0::bigint);
select t.eq('LuRu''s words are not mixed into LaRa''s', (select string_agg(say, ',') from public.club_talk_replies('c0000000-0000-4000-8000-000000000001', 'おはよう')), 'おはよ。');
select count(*) as lara_marks from public.club_reply_heard \gset
select public.club_luru_heard_mark('c0000000-0000-4000-8000-000000000001', :'lreply1');
select public.club_luru_heard_mark('c0000000-0000-4000-8000-000000000001', :'lreply1');
select public.club_luru_heard_mark('c0000000-0000-4000-8000-000000000001', :'lreply9');
select public.club_luru_heard_mark('c0000000-0000-4000-8000-000000000001', :'reply1');
select public.club_luru_heard_mark('c0000000-0000-4000-8000-000000000009', :'lreply1');
select t.eq('one mark, only for the own shop''s LuRu reply', (select count(*) from public.club_luru_heard), 1::bigint);
select t.eq('heard by the family', (select count(*) from public.club_luru_replies('c0000000-0000-4000-8000-000000000002', 'おはよう') where heard_at is not null), 1::bigint);
select t.eq('LaRa''s marks are kept apart', (select count(*) from public.club_reply_heard), :lara_marks::bigint);
reset role;

-- 退会: 「聞いた」印は消える。使った分は、だれの分かだけが消えて、お店の合計は減らない
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000001';
select t.eq('leaving removes the heard marks', (select count(*) from public.club_reply_heard), 0::bigint);
select t.eq('leaving removes LuRu''s heard marks too', (select count(*) from public.club_luru_heard), 0::bigint);
select t.eq('leaving keeps the shop''s total', (select count(*) from public.club_talk_usage where shop_id = :'tshop' and user_id is null), 4::bigint);
set role service_role;
select t.eq('the month is unchanged', (public.club_talk_state('c0000000-0000-4000-8000-000000000002', 'talk-model') ->> 'month_usd')::numeric, 0.03012);
select t.eq('the one who stays keeps only their own count', (public.club_talk_state('c0000000-0000-4000-8000-000000000002', 'talk-model') ->> 'talked')::int, 1);
reset role;
rollback to talk;
reset role;

-- ===== 「お店の人に教えてもいいよ」（20270107000000_club_taste_share.sql）: えらんだ人の分だけ・会員証を読んだ日だけ・名前 3 つだけ =====
savepoint taste;
delete from public.club_visits;
delete from public.club_taste_share;
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'このみ1') returning id as tr1 \gset
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'このみ2') returning id as tr2 \gset
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'このみ3') returning id as tr3 \gset
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'このみ4') returning id as tr4 \gset
insert into public.menu_items (shop_id, recipe_id, name, section) values (:'tshop', :'tr1', 'プリン', 'sweets') returning id as tm1 \gset
insert into public.menu_items (shop_id, recipe_id, name, section) values (:'tshop', :'tr2', 'ホットサンド', 'sandwich') returning id as tm2 \gset
insert into public.menu_items (shop_id, recipe_id, name, section) values (:'tshop', :'tr3', 'ココア', 'drink') returning id as tm3 \gset
insert into public.menu_items (shop_id, recipe_id, name, section) values (:'tshop', :'tr4', 'クッキー', 'sweets') returning id as tm4 \gset
select to_char((now() at time zone 'Asia/Tokyo')::date - n, 'YYYY-MM-DD') as d from generate_series(0, 0) n \gset
select to_char((now() at time zone 'Asia/Tokyo')::date - 1, 'YYYY-MM-DD') as d1, to_char((now() at time zone 'Asia/Tokyo')::date - 2, 'YYYY-MM-DD') as d2,
       to_char((now() at time zone 'Asia/Tokyo')::date - 3, 'YYYY-MM-DD') as d3, to_char((now() at time zone 'Asia/Tokyo')::date - 200, 'YYYY-MM-DD') as dold \gset
-- 1 の人のノート: プリン 3 日・ココア 2 日・ホットサンド 1 日・クッキー 1 日（さいきん）・メニューに無い品 5 日・古い日ばかりの品
delete from public.club_play where user_id = 'c0000000-0000-4000-8000-000000000001';
insert into public.club_play (user_id, data) values ('c0000000-0000-4000-8000-000000000001', jsonb_build_object('v', 1, 'menu', jsonb_build_object('ate', jsonb_build_object(
  :'tm1', jsonb_build_object('name', 'ひみつ', 'section', 'sweets', 'days', jsonb_build_array(:'d1', :'d2', :'d3', :'dold')),
  :'tm3', jsonb_build_object('name', 'x', 'section', 'drink', 'days', jsonb_build_array(:'d2', :'d3')),
  :'tm2', jsonb_build_object('name', 'x', 'section', 'sandwich', 'days', jsonb_build_array(:'d3')),
  :'tm4', jsonb_build_object('name', 'x', 'section', 'sweets', 'days', jsonb_build_array(:'d1')),
  'ffffffff-ffff-4fff-8fff-ffffffffffff', jsonb_build_object('name', 'メニューに無い品', 'section', 'other', 'days', jsonb_build_array(:'d', :'d1', :'d2', :'d3', '2026-01-01'))))));
-- 1 の人の、スマホのない子が 2 人（ぽぽ・るる）。よその家族の人（e…01）を 1 人つくる
insert into public.club_signup_tickets (email) values ('line-taste@club.example');
insert into auth.users (id, email, role) values ('e0000000-0000-4000-8000-000000000001', 'line-taste@club.example', 'club_member');
insert into public.club_members (user_id, shop_id) select 'e0000000-0000-4000-8000-000000000001', shop_id from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000001';
update public.club_members set family_id = null where user_id = 'c0000000-0000-4000-8000-000000000001';
insert into public.club_kids (user_id, name, data) values ('c0000000-0000-4000-8000-000000000001', 'ぽぽ',
  jsonb_build_object('v', 1, 'menu', jsonb_build_object('ate', jsonb_build_object(:'tm3', jsonb_build_object('name', 'x', 'section', 'drink', 'days', jsonb_build_array(:'d1')))))) returning id as tkid1 \gset
insert into public.club_kids (user_id, name) values ('c0000000-0000-4000-8000-000000000001', 'るる') returning id as tkid2 \gset
insert into public.club_kids (user_id, name) values ('e0000000-0000-4000-8000-000000000001', 'よその子') returning id as tkid3 \gset
-- お客さん: 自分の分と、自分の家族の子の分だけ、付けたり消したりできる
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails('select public.club_taste(1)', '42501');
select t.fails($$select public.club_taste_top('{}'::jsonb, gen_random_uuid())$$, '42501');
select t.fails($$insert into public.club_taste_share (user_id) values ('e0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails(format($$insert into public.club_taste_share (user_id, kid_id) values ('c0000000-0000-4000-8000-000000000001', %L)$$, :'tkid3'), '42501');
insert into public.club_taste_share (user_id, kid_id) values ('c0000000-0000-4000-8000-000000000001', :'tkid1');
select t.fails(format($$insert into public.club_taste_share (user_id, kid_id) values ('c0000000-0000-4000-8000-000000000001', %L)$$, :'tkid1'), '23505');
select t.fails($$update public.club_taste_share set created_at = now()$$, '42501');
select t.eq('sees the marks of the family', (select count(*) from public.club_taste_share), 1::bigint);
reset role;
select t.as_user('club_member', 'e0000000-0000-4000-8000-000000000001');
select t.eq('another family sees no mark', (select count(*) from public.club_taste_share), 0::bigint);
delete from public.club_taste_share;
reset role;
select t.eq('another family cannot take a mark away', (select count(*) from public.club_taste_share), 1::bigint);
-- お店: 表は読めない。会員証を今日読んでいなければ、関数も答えない
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_taste_share', '42501');
select t.fails($$select public.club_taste_top('{}'::jsonb, gen_random_uuid())$$, '42501');
select t.eq('not read today: nothing', public.club_taste(:no1), '{"ok":false,"reason":"not_today"}'::jsonb);
select t.eq('no such card', public.club_taste(999999), '{"ok":false,"reason":"no_member"}'::jsonb);
reset role;
insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, (now() at time zone 'Asia/Tokyo')::date from public.club_members where member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
-- 本人は選んでいない → null。子は、選ばれた子（ぽぽ）だけ
select t.eq('the member did not choose: only the chosen child', public.club_taste(:no1), jsonb_build_object('ok', true, 'me', null, 'kids', jsonb_build_array(jsonb_build_object('name', 'ぽぽ', 'top', jsonb_build_array('ココア')))));
reset role;
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
insert into public.club_taste_share (user_id) values ('c0000000-0000-4000-8000-000000000001');
insert into public.club_taste_share (user_id, kid_id) values ('c0000000-0000-4000-8000-000000000001', :'tkid2');
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
-- 上位 3 つ・お店の名前・多い順（同じ数なら、さいきんのほう）。古い日・メニューに無い品は数えない。まだ何も食べていない子（るる）は出ない
select t.eq('top three by the shop''s names, and nothing else', public.club_taste(:no1), jsonb_build_object('ok', true, 'me', jsonb_build_array('プリン', 'ココア', 'クッキー'), 'kids', jsonb_build_array(jsonb_build_object('name', 'ぽぽ', 'top', jsonb_build_array('ココア')))));
select t.eq('no day, no count, no id comes out', public.club_taste(:no1)::text ~ '(\d{4}-\d{2}-\d{2}|ひみつ|メニューに無い|c0000000|"days"|\d 回)', false);
reset role;
-- よそのお店の人には、答えない
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.fails(format('select public.club_taste(%s)', :no1), '42501');
reset role;
-- やめる: 本人の分を消すと、すぐ見えなくなる。子を消すと、印も消える
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
delete from public.club_taste_share where kid_id is null;
delete from public.club_kids where id = :'tkid1';
reset role;
select t.eq('the child''s mark goes with the child', (select count(*) from public.club_taste_share), 1::bigint);
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('taken back: nothing of the member, nothing of the child', public.club_taste(:no1), '{"ok":true,"me":null,"kids":[]}'::jsonb);
reset role;
rollback to taste;

-- ===== 上限の知らせ（20270106000000_club_talk_alert.sql）: サーバーだけ。お店・月・段階ごとに 1 回だけ返る =====
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_talk_alerts', '42501');
select t.fails('select * from public.club_talk_alert_claim(1, 2)', '42501');
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_talk_alerts', '42501');
select t.fails('select * from public.club_talk_alert_claim(1, 2)', '42501');
reset role;
select t.as_user('anon', null);
select t.fails('select * from public.club_talk_alert_claim(1, 2)', '42501');
reset role;
savepoint alert;
delete from public.club_talk_alerts;
delete from public.club_talk_usage;
-- 今月 20 ドル・先月 100 ドル（先月の分は数えない）
insert into public.club_talk_usage (shop_id, user_id, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  values (:'tshop', 'c0000000-0000-4000-8000-000000000001', 'm', 1, 0, 0, 0, 0, 20);
insert into public.club_talk_usage (shop_id, user_id, day, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  values (:'tshop', 'c0000000-0000-4000-8000-000000000001', (date_trunc('month', (now() at time zone 'Asia/Tokyo')::date) - interval '1 day')::date, 'm', 1, 0, 0, 0, 0, 100);
set local role service_role;
select t.eq('under the warning line: nothing to tell', (select count(*) from public.club_talk_alert_claim(26.6, 33.3)), 0::bigint);
select t.eq('odd amounts tell nothing', (select count(*) from public.club_talk_alert_claim(0, 33.3)) + (select count(*) from public.club_talk_alert_claim(40, 33.3)) + (select count(*) from public.club_talk_alert_claim(null, 33.3)), 0::bigint);
reset role;
insert into public.club_talk_usage (shop_id, user_id, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  values (:'tshop', null, 'm', 1, 0, 0, 0, 0, 7);
set local role service_role;
select t.eq('past 80%: told once, as near', (select jsonb_agg(jsonb_build_object('shop', c.shop_id, 'level', c.level)) from public.club_talk_alert_claim(26.6, 33.3) c), jsonb_build_array(jsonb_build_object('shop', :'tshop', 'level', 'near')));
select t.eq('the same month is not told twice', (select count(*) from public.club_talk_alert_claim(26.6, 33.3)), 0::bigint);
reset role;
insert into public.club_talk_usage (shop_id, user_id, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
  values (:'tshop', null, 'm', 1, 0, 0, 0, 0, 7);
set local role service_role;
select t.eq('past the cap: told once more, as over', (select jsonb_agg(c.level) from public.club_talk_alert_claim(26.6, 33.3) c), '["over"]'::jsonb);
select t.eq('and then no more this month', (select count(*) from public.club_talk_alert_claim(26.6, 33.3)), 0::bigint);
reset role;
-- いきなり上限をこえた月: 「こえた」だけを知らせる。あとから「もうすぐ」は来ない
delete from public.club_talk_alerts;
set local role service_role;
select t.eq('straight past the cap: only over', (select jsonb_agg(c.level) from public.club_talk_alert_claim(26.6, 33.3) c), '["over"]'::jsonb);
select t.eq('near is marked too, so it never follows', (select count(*) from public.club_talk_alert_claim(26.6, 33.3)), 0::bigint);
reset role;
select t.eq('two marks for the month', (select count(*) from public.club_talk_alerts where shop_id = :'tshop'), 2::bigint);
rollback to alert;

-- ===== お店に見せる「名前なしの人気」（20270105000000_club_menu_popular.sql）: 出るのは家族の数だけ。5 家族から =====
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails('select public.club_menu_popular()', '42501');
reset role;
select t.as_user('anon', null);
select t.fails('select public.club_menu_popular()', '42501');
reset role;
savepoint popular;
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'にんき1') returning id as pr1 \gset
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'にんき2') returning id as pr2 \gset
insert into public.recipes (user_id, title) values ('a0000000-0000-4000-8000-000000000001', 'にんき3') returning id as pr3 \gset
insert into public.menu_items (shop_id, recipe_id, name, section) values (:'tshop', :'pr1', '日向夏タルト', 'sweets') returning id as pm1 \gset
insert into public.menu_items (shop_id, recipe_id, name, section) values (:'tshop', :'pr2', 'カフェラテ', 'drink') returning id as pm2 \gset
-- いまは出していない品（季節もの）も、数える
insert into public.menu_items (shop_id, recipe_id, name, section, visible) values (:'tshop', :'pr3', 'マンゴーパフェ', 'sweets', false) returning id as pm3 \gset
select to_char((now() at time zone 'Asia/Tokyo')::date, 'YYYY-MM-DD') as pday, to_char((now() at time zone 'Asia/Tokyo')::date - 1, 'YYYY-MM-DD') as pyest,
       to_char((now() at time zone 'Asia/Tokyo')::date - 90, 'YYYY-MM-DD') as pold \gset
-- 6 人。1〜4 と 6 は、ひとりずつ別の家族。5 は 4 と同じ家族
insert into public.club_families (shop_id) values (:'tshop') returning id as pfam \gset
do $$ declare sid uuid := (select shop_id from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000001'); u uuid; begin
  for i in 1..6 loop
    u := ('d0000000-0000-4000-8000-00000000000' || i)::uuid;
    insert into public.club_signup_tickets (email) values ('line-p' || i || '@club.example');
    insert into auth.users (id, email, role) values (u, 'line-p' || i || '@club.example', 'club_member');
    insert into public.club_members (user_id, shop_id) values (u, sid);
  end loop;
end $$;
update public.club_members set family_id = :'pfam' where user_id in ('d0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000005');
-- 1〜4 が、今日タルトを食べた。4 と同じ家族の 5 も食べた（家族は、まだ 4 つ）。1 の家のスマホのない子も食べた
insert into public.club_play (user_id, data)
  select ('d0000000-0000-4000-8000-00000000000' || i)::uuid,
    jsonb_build_object('v', 1, 'menu', jsonb_build_object('ate', jsonb_build_object(:'pm1', jsonb_build_object('name', 'ひみつの名前', 'section', 'sweets', 'days', jsonb_build_array(:'pday')))))
  from generate_series(1, 5) i;
insert into public.club_kids (user_id, name, data) values ('d0000000-0000-4000-8000-000000000001', 'ぽぽ',
  jsonb_build_object('v', 1, 'menu', jsonb_build_object('ate', jsonb_build_object(:'pm1', jsonb_build_object('name', 'x', 'section', 'sweets', 'days', jsonb_build_array(:'pday', :'pyest'))))));
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('four families are too few: nothing is shown, not even how many', public.club_menu_popular(), '{"families":0,"min":5,"days":90,"items":[],"pairs":[]}'::jsonb);
reset role;
-- 6 が食べると、5 家族。お客さんが書いた名前ではなく、お店の名前で出る。メニューに無い品・こわれた中身・古い日・先の日は、数えない
insert into public.club_play (user_id, data) values ('d0000000-0000-4000-8000-000000000006',
  jsonb_build_object('v', 1, 'menu', jsonb_build_object('ate', jsonb_build_object(
    :'pm1', jsonb_build_object('name', '<b>わるい名前</b>', 'section', 'sweets', 'days', jsonb_build_array(:'pday')),
    :'pm2', jsonb_build_object('name', 'x', 'section', 'drink', 'days', jsonb_build_array(:'pold', '2999-01-01', 'きょう', 7)),
    'ffffffff-ffff-4fff-8fff-ffffffffffff', jsonb_build_object('name', 'メニューに無い品', 'section', 'other', 'days', jsonb_build_array(:'pday')),
    'こわれた', 'x'))));
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('five families: the item, by the shop''s own name, with the number of families only', public.club_menu_popular(),
  jsonb_build_object('families', 5, 'min', 5, 'days', 90, 'pairs', '[]'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('id', :'pm1', 'name', '日向夏タルト', 'section', 'sweets', 'families', 5))));
select t.eq('no member, no name and no day comes out', public.club_menu_popular()::text ~ '(d0000000|c0000000|ひみつ|わるい|ぽぽ|\d{4}-\d{2}-\d{2})', false);
reset role;
-- いっしょに食べた 2 つ: 5 家族が、同じ日にタルトとパフェ（出していない品）。ラテは 4 家族だけなので、出ない
update public.club_play set data = jsonb_set(data, array['menu', 'ate', :'pm3'], jsonb_build_object('name', 'x', 'section', 'sweets', 'days', jsonb_build_array(:'pday')))
  where user_id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000006');
update public.club_play set data = jsonb_set(data, array['menu', 'ate', :'pm2'], jsonb_build_object('name', 'x', 'section', 'drink', 'days', jsonb_build_array(:'pday')))
  where user_id in ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000004');
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('items by how many families, the withdrawn one too; four families stay hidden', public.club_menu_popular() -> 'items',
  jsonb_build_array(jsonb_build_object('id', :'pm3', 'name', 'マンゴーパフェ', 'section', 'sweets', 'families', 5), jsonb_build_object('id', :'pm1', 'name', '日向夏タルト', 'section', 'sweets', 'families', 5)));
select t.eq('what is eaten together, from five families', public.club_menu_popular() -> 'pairs', jsonb_build_array(jsonb_build_object('a', (select name from public.menu_items where id = least(:'pm1'::uuid, :'pm3'::uuid)), 'b', (select name from public.menu_items where id = greatest(:'pm1'::uuid, :'pm3'::uuid)), 'families', 5)));
-- お客さんのノートそのものは、いままでどおり読めない
select t.fails('select 1 from public.club_play', '42501');
select t.fails('select 1 from public.club_kids', '42501');
reset role;
-- よそのお店の人には、何も出ない
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.eq('nothing for someone outside the shop', public.club_menu_popular(), '{"families":0,"min":5,"days":90,"items":[],"pairs":[]}'::jsonb);
reset role;

-- ===== 「お客さんのようす」（20270108000000_club_stats.sql）: 数だけ。家族で数える。「食べたよ」からの数は 5 家族から =====
-- 上の 6 人（家族は 5 つ: 1・2・3・4 と 5・6）を、そのまま使う。来店は、いったん空にしてから入れる
delete from public.club_visits;
select (now() at time zone 'Asia/Tokyo')::date as sday \gset
-- 1: 今日・きのう・7 日前（3 日）。2: 今日。4 と 5（同じ家族）: おととい（10 時と 15 時 → 家族で 1 回・早いほうの時刻）。3: 40 日前。6: 100 日前（数えない）
insert into public.club_visits (user_id, shop_id, day, created_at)
  select ('d0000000-0000-4000-8000-00000000000' || x.i)::uuid, :'tshop', :'sday'::date - x.ago, ((:'sday'::date - x.ago) + make_time(x.h, 30, 0)) at time zone 'Asia/Tokyo'
  from (values (1, 0, 14), (1, 1, 14), (1, 7, 14), (2, 0, 14), (4, 2, 10), (5, 2, 15), (3, 40, 14), (6, 100, 14)) as x(i, ago, h);
select t.as_user('club_member', 'c0000000-0000-4000-8000-000000000001');
select t.fails('select public.club_stats()', '42501');
reset role;
select t.as_user('anon', null);
select t.fails('select public.club_stats()', '42501');
reset role;
select count(distinct coalesce(family_id, user_id)) as sfam from public.club_members where shop_id = :'tshop' \gset
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('how many families, and how many joined lately', public.club_stats() -> 'families', to_jsonb(:sfam));
select t.eq('all of them joined in the last 30 days', public.club_stats() -> 'joined', to_jsonb(:sfam));
select t.eq('the last 30 days: five visits by three families (a family counts once a day)', public.club_stats() -> 'recent', '{"visits":5,"families":3}'::jsonb);
select t.eq('the 30 days before', public.club_stats() -> 'before', '{"visits":1,"families":1}'::jsonb);
select t.eq('came again: one family of four', public.club_stats() -> 'again', '{"families":4,"twice":1}'::jsonb);
select t.eq('seven weekdays, six visits in twelve weeks', (select jsonb_build_array(jsonb_array_length(public.club_stats() -> 'weekday'), (select sum(v::int) from jsonb_array_elements_text(public.club_stats() -> 'weekday') v))), '[7,6]'::jsonb);
select t.eq('today''s weekday has three (today twice, and a week ago)', (public.club_stats() -> 'weekday' ->> (extract(isodow from :'sday'::date)::int - 1))::int, 3);
select t.eq('by the hour in Japan: the family''s earlier stamp counts', (select jsonb_build_array(jsonb_array_length(public.club_stats() -> 'hours'), public.club_stats() -> 'hours' -> 10, public.club_stats() -> 'hours' -> 14, public.club_stats() -> 'hours' -> 15)), '[24,1,5,0]'::jsonb);
-- 「食べたよ」: スイーツは 5 家族。ドリンクは 4 家族なので、出ない
select t.eq('sections from five families only', public.club_stats() -> 'sections', '[{"section":"sweets","families":5}]'::jsonb);
select t.eq('families who marked something', public.club_stats() -> 'ate_families', '5'::jsonb);
select t.eq('what days it covers', public.club_stats() -> 'days', '{"recent":30,"week":84,"again":90,"ate":90}'::jsonb);
select t.eq('no member, no name and no day comes out', public.club_stats()::text ~ '(d0000000|c0000000|ひみつ|わるい|ぽぽ|\d{4}-\d{2}-\d{2})', false);
reset role;
-- よそのお店の人には、0 だけ
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.eq('nothing for someone outside the shop', public.club_stats(),
  jsonb_build_object('min', 5, 'days', '{"recent":30,"week":84,"again":90,"ate":90}'::jsonb, 'families', 0, 'joined', 0, 'recent', '{"visits":0,"families":0}'::jsonb, 'before', '{"visits":0,"families":0}'::jsonb,
    'weekday', '[0,0,0,0,0,0,0]'::jsonb, 'hours', (select jsonb_agg(0) from generate_series(1, 24)), 'again', '{"families":0,"twice":0}'::jsonb, 'ate_families', 0, 'sections', '[]'::jsonb));
reset role;
rollback to popular;

-- ===== お店でできた友だち ①（20270109000000_club_friends）: 合言葉で友だちになる =====
savepoint friends;
delete from public.club_visits;
-- よその 3 家族: g1（はな・子: ぽぽ）、g2（けん・子: るる）、g3（今日は来ていない）。g4 は g1 の家族
insert into public.club_signup_tickets (email) values ('line-f1@club.example'), ('line-f2@club.example'), ('line-f3@club.example'), ('line-f4@club.example');
insert into auth.users (id, email, role) values
  ('f0000000-0000-4000-8000-000000000001', 'line-f1@club.example', 'club_member'), ('f0000000-0000-4000-8000-000000000002', 'line-f2@club.example', 'club_member'),
  ('f0000000-0000-4000-8000-000000000003', 'line-f3@club.example', 'club_member'), ('f0000000-0000-4000-8000-000000000004', 'line-f4@club.example', 'club_member');
insert into public.club_members (user_id, shop_id, display_name) values
  ('f0000000-0000-4000-8000-000000000001', :'tshop', 'はな'), ('f0000000-0000-4000-8000-000000000002', :'tshop', 'けん'),
  ('f0000000-0000-4000-8000-000000000003', :'tshop', 'そと'), ('f0000000-0000-4000-8000-000000000004', :'tshop', 'パパ');
insert into public.club_families (shop_id) values (:'tshop') returning id as ffam \gset
update public.club_members set family_id = :'ffam' where user_id in ('f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000004');
insert into public.club_kids (user_id, name) values ('f0000000-0000-4000-8000-000000000001', 'ぽぽ') returning id as fk1 \gset
insert into public.club_kids (user_id, name) values ('f0000000-0000-4000-8000-000000000002', 'るる') returning id as fk2 \gset
insert into public.club_kids (user_id, name) values ('f0000000-0000-4000-8000-000000000003', 'よそ') returning id as fk3 \gset
-- お客さんも、お店のメンバーも、ログインしていない人も: 表は読めない・関数は呼べない
select t.as_user('club_member', 'f0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_friends', '42501');
select t.fails('select 1 from public.club_friend_codes', '42501');
select t.fails('select 1 from public.club_friend_tries', '42501');
select t.fails($$select public.club_friend_code('f0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select public.club_friend_join('f0000000-0000-4000-8000-000000000001', '000000')$$, '42501');
select t.fails($$select public.club_friend_list('f0000000-0000-4000-8000-000000000002')$$, '42501');
select t.fails($$select public.club_friend_remove('f0000000-0000-4000-8000-000000000001', gen_random_uuid())$$, '42501');
select t.fails($$select public.club_friend_here('f0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select public.club_friend_count('f0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails('select 1 from public.club_friend_notes', '42501');
select t.fails($$select public.club_friend_note('f0000000-0000-4000-8000-000000000001', gen_random_uuid(), '{"w":["hi"]}')$$, '42501');
select t.fails($$select public.club_friend_note_ok('{"w":["hi"]}')$$, '42501');
select t.fails('select 1 from public.club_friend_shows', '42501');
select t.fails('select 1 from public.club_friend_signs', '42501');
select t.fails($$select public.club_friend_show('f0000000-0000-4000-8000-000000000001', gen_random_uuid(), true)$$, '42501');
select t.fails($$select public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'here')$$, '42501');
select t.fails($$select public.club_friend_side('f0000000-0000-4000-8000-000000000001', gen_random_uuid())$$, '42501');
select t.eq('friends: a member may read their own list (empty at first)', public.club_friends(), '{"ok":true,"friends":[]}'::jsonb);
reset role;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.fails('select 1 from public.club_friends', '42501');
select t.fails('select 1 from public.club_friend_codes', '42501');
select t.fails($$select public.club_friend_list('f0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails($$select public.club_friend_code('f0000000-0000-4000-8000-000000000001')$$, '42501');
select t.fails('select public.club_friends()', '42501');
select t.fails('select 1 from public.club_friend_notes', '42501');
select t.fails($$select public.club_friend_note('f0000000-0000-4000-8000-000000000001', gen_random_uuid(), '{"w":["hi"]}')$$, '42501');
select t.fails('select 1 from public.club_friend_shows', '42501');
select t.fails('select 1 from public.club_friend_signs', '42501');
select t.fails($$select public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'here')$$, '42501');
reset role;
select t.as_user('anon', null);
select t.fails('select 1 from public.club_friend_signs', '42501');
select t.fails($$select public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'here')$$, '42501');
select t.fails($$select public.club_friend_show('f0000000-0000-4000-8000-000000000001', gen_random_uuid(), true)$$, '42501');
select t.fails('select 1 from public.club_friends', '42501');
select t.fails('select 1 from public.club_friend_notes', '42501');
select t.fails($$select public.club_friend_note('f0000000-0000-4000-8000-000000000001', gen_random_uuid(), '{"w":["hi"]}')$$, '42501');
select t.fails('select public.club_friends()', '42501');
select t.fails($$select public.club_friend_join('f0000000-0000-4000-8000-000000000001', '000000')$$, '42501');
reset role;
set role service_role;
-- 今日お店に来ていないうちは、合言葉を作れない
select t.eq('friends: no code before today''s stamp', public.club_friend_code('f0000000-0000-4000-8000-000000000001') ->> 'reason', 'not_today');
select t.eq('friends: a stranger gets nothing', public.club_friend_code('c0000000-0000-4000-8000-000000000009') ->> 'reason', 'no_member');
reset role;
-- g1 の家族は「パパ」の会員証で、g2 は本人の会員証で、今日スタンプをもらった（g3 は、きのう）
insert into public.club_visits (user_id, shop_id, day) values
  ('f0000000-0000-4000-8000-000000000004', :'tshop', (now() at time zone 'Asia/Tokyo')::date),
  ('f0000000-0000-4000-8000-000000000002', :'tshop', (now() at time zone 'Asia/Tokyo')::date),
  ('f0000000-0000-4000-8000-000000000003', :'tshop', (now() at time zone 'Asia/Tokyo')::date - 1);
set role service_role;
select public.club_friend_code('f0000000-0000-4000-8000-000000000001') as fc \gset
select t.eq('friends: the family''s stamp today is enough (whoever showed the card)', :'fc'::jsonb ->> 'ok', 'true');
select t.eq('friends: a code is six digits', (:'fc'::jsonb ->> 'code') ~ '^[0-9]{6}$', true);
select t.eq('friends: a code lasts ten minutes', (:'fc'::jsonb ->> 'expires_at')::timestamptz between now() + interval '9 minutes' and now() + interval '11 minutes', true);
select :'fc'::jsonb ->> 'code' as fcode \gset
select t.eq('friends: someone else''s kid cannot be used', public.club_friend_code('f0000000-0000-4000-8000-000000000001', :'fk2') ->> 'reason', 'no_kid');
select t.eq('friends: the maker''s own family cannot use the code', public.club_friend_join('f0000000-0000-4000-8000-000000000004', :'fcode') ->> 'reason', 'own_code');
select t.eq('friends: the maker cannot use the code', public.club_friend_join('f0000000-0000-4000-8000-000000000001', :'fcode') ->> 'reason', 'own_code');
select t.eq('friends: not from home — the one who types must have a stamp today too', public.club_friend_join('f0000000-0000-4000-8000-000000000003', :'fcode') ->> 'reason', 'not_today');
select t.eq('friends: a grown-up''s code is not for a child', public.club_friend_join('f0000000-0000-4000-8000-000000000002', :'fcode', :'fk2') ->> 'reason', 'mismatch');
select t.eq('friends: nor may the typist use another family''s kid', public.club_friend_join('f0000000-0000-4000-8000-000000000002', :'fcode', :'fk1') ->> 'reason', 'no_kid');
select t.eq('friends: nothing is made by a refusal', (select count(*) from public.club_friends), 0::bigint);
select public.club_friend_join('f0000000-0000-4000-8000-000000000002', :'fcode') as fj \gset
select t.eq('friends: grown-ups become friends, and the typist is told the maker''s name only', :'fj'::jsonb, '{"ok":true,"name":"はな","already":false}'::jsonb);
select t.eq('friends: a code works once', public.club_friend_join('f0000000-0000-4000-8000-000000000002', :'fcode') ->> 'reason', 'bad_code');
select t.eq('friends: one row', (select count(*) from public.club_friends), 1::bigint);
-- 子どもどうし: けん のスマホで るる の合言葉を作り、はな の家族の パパ のスマホで ぽぽ の分として入れる
select public.club_friend_code('f0000000-0000-4000-8000-000000000002', :'fk2') ->> 'code' as kcode \gset
select t.eq('friends: a child''s code is not for a grown-up', public.club_friend_join('f0000000-0000-4000-8000-000000000004', :'kcode') ->> 'reason', 'mismatch');
select t.eq('friends: children become friends through their grown-ups'' phones (any grown-up of the family card)',
  public.club_friend_join('f0000000-0000-4000-8000-000000000004', :'kcode', :'fk1'), '{"ok":true,"name":"るる","already":false}'::jsonb);
select t.eq('friends: the row keeps the child and the grown-up who looks after them',
  (select jsonb_build_array(a_user, a_kid, b_user, b_kid) from public.club_friends where a_kid is not null),
  jsonb_build_array('f0000000-0000-4000-8000-000000000002', :'fk2', 'f0000000-0000-4000-8000-000000000001', :'fk1'));
-- もう友だちの 2 人が、もう一度つないでも、増えない
select public.club_friend_code('f0000000-0000-4000-8000-000000000002') ->> 'code' as fcode2 \gset
select t.eq('friends: already friends', public.club_friend_join('f0000000-0000-4000-8000-000000000001', :'fcode2'), '{"ok":true,"name":"けん","already":true}'::jsonb);
select t.eq('friends: still two rows', (select count(*) from public.club_friends), 2::bigint);
select t.eq('friends: used codes are gone', (select count(*) from public.club_friend_codes), 0::bigint);
-- 見えるもの: 自分と、家族のカードにいる子の友だち。相手は、呼び名だけ
select t.eq('friends: はな sees her friend and her child''s friend — names only',
  (select jsonb_agg(jsonb_build_object('mine', x -> 'mine', 'name', x -> 'name') order by x ->> 'name') from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'friends') x),
  jsonb_build_array(jsonb_build_object('mine', null, 'name', 'けん'), jsonb_build_object('mine', :'fk1', 'name', 'るる')));
select t.eq('friends: パパ (same family card) sees the child''s friend, not はな''s own friend',
  (select jsonb_agg(jsonb_build_object('mine', x -> 'mine', 'name', x -> 'name')) from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000004') -> 'friends') x),
  jsonb_build_array(jsonb_build_object('mine', :'fk1', 'name', 'るる')));
select t.eq('friends: けん sees both from his side', jsonb_array_length(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends'), 2);
select t.eq('friends: a third family sees none', public.club_friend_list('f0000000-0000-4000-8000-000000000003'), '{"ok":true,"friends":[]}'::jsonb);
reset role;
-- お客さんが自分で読むと、同じものが返る（だれの分かは、ログインの証明で決まる。ほかの人の分は読めない）
select t.as_user('club_member', 'f0000000-0000-4000-8000-000000000004');
select t.eq('friends: read by the member — パパ gets パパ''s view',
  (select jsonb_agg(x -> 'name') from jsonb_array_elements(public.club_friends() -> 'friends') x), '["るる"]'::jsonb);
reset role;
select t.as_user('club_member', 'f0000000-0000-4000-8000-000000000003');
select t.eq('friends: read by the member — a third family gets none', public.club_friends(), '{"ok":true,"friends":[]}'::jsonb);
reset role;
set role service_role;
-- 日付は、年-月-日 の形で見る（「20〇〇-」だけだと、でたらめに作る番号が、たまに同じ形になる）
select t.eq('friends: the answer carries no number, date or id of the other side',
  public.club_friend_list('f0000000-0000-4000-8000-000000000001')::text ~ 'f0000000-0000-4000-8000-000000000002|member_no|20[0-9]{2}-[0-9]{2}-[0-9]{2}', false);
-- ===== お店でできた友だち ②: 伝言（20270110000000_club_friend_notes）=====
-- ここまでで: はな（H1）と けん（H2）が友だち。ぽぽ（はな の家族の子）と るる（けん の子）が友だち。はな の家族と けん は、今日スタンプをもらっている
select id as na from public.club_friends where a_kid is null \gset
select id as nk from public.club_friends where a_kid is not null \gset
-- 形: 言葉の番号が 1〜3 個（番号には、〇〇 に入るものの番号を付けられる）。文は入れられない
select t.eq('notes: only word numbers pass — no text, no extra field, one to three',
  (select jsonb_agg(public.club_friend_note_ok(x) order by i) from jsonb_array_elements('[{"w":["hi"]},{"w":["hi","ate:0a1b2c3d-0000-4000-8000-00000000000a","play"],"m":true},{"w":[]},{"w":["a","b","c","d"]},{"w":["こんにちは"]},{"w":["hi there"]},{"w":["Hi"]},{"w":["hi"],"text":"090"},{"w":"hi"},{"w":[1]},{"w":["hi"],"m":"yes"},"hi",null,[]]'::jsonb) with ordinality as e(x, i)),
  '[true,true,false,false,false,false,false,false,false,false,false,false,false,false]'::jsonb);
select t.eq('notes: nor a missing note', public.club_friend_note_ok(null), false);
-- 絵（20270112000000_club_friend_stamps）: 番号を 1 つだけ。絵だけでもいい。言葉も絵も無いもの・番号でないもの・2 つは、だめ
select t.eq('stamps: one picture number may ride along, or stand alone — never a text, never two',
  (select jsonb_agg(public.club_friend_note_ok(x) order by i) from jsonb_array_elements('[{"w":["hi"],"s":"smile"},{"w":[],"s":"banzai"},{"w":["a","b","c"],"m":true,"s":"bow"},{"w":[]},{"s":"smile"},{"w":[],"s":"にこにこ"},{"w":[],"s":"Smile"},{"w":[],"s":"smile now"},{"w":[],"s":"ate:1"},{"w":[],"s":["smile","bow"]},{"w":[],"s":1},{"w":[],"s":null},{"w":[],"s":""},{"w":["a","b","c","d"],"s":"smile"},{"w":["hi"],"s":"smile","text":"090"}]'::jsonb) with ordinality as e(x, i)),
  '[true,true,true,false,false,false,false,false,false,false,false,false,false,false,false]'::jsonb);
select t.eq('notes: a stranger cannot leave one', public.club_friend_note('c0000000-0000-4000-8000-000000000009', :'na', '{"w":["hi"]}') ->> 'reason', 'no_member');
select t.eq('notes: not on someone else''s friendship', public.club_friend_note('f0000000-0000-4000-8000-000000000003', :'na', '{"w":["hi"]}') ->> 'reason', 'no_friend');
select t.eq('notes: the other grown-up of the family cannot write as はな', public.club_friend_note('f0000000-0000-4000-8000-000000000004', :'na', '{"w":["hi"]}') ->> 'reason', 'no_friend');
select t.eq('notes: nor on a friendship that does not exist', public.club_friend_note('f0000000-0000-4000-8000-000000000001', gen_random_uuid(), '{"w":["hi"]}') ->> 'reason', 'no_friend');
select t.eq('notes: text is refused', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["hi"],"text":"でんわして"}') ->> 'reason', 'bad_note');
select t.eq('notes: four words are refused', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["a","b","c","d"]}') ->> 'reason', 'bad_note');
select t.eq('stamps: a picture that is not a number is refused', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":[],"s":"でんわして"}') ->> 'reason', 'bad_note');
select t.eq('stamps: an empty note is refused', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":[]}') ->> 'reason', 'bad_note');
select t.eq('notes: nothing is kept by a refusal', (select count(*) from public.club_friend_notes), 0::bigint);
-- はな が けん に残す
select t.eq('notes: left on a day at the shop', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["hi","play"],"m":true}'), '{"ok":true}'::jsonb);
select t.eq('notes: the one who left it sees what is kept for the friend',
  (select x -> 'sent' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'friends') x where x ->> 'id' = :'na'), '{"w":["hi","play"],"m":true}'::jsonb);
select t.eq('notes: … and nothing about whether it was read',
  (select (x - 'id' - 'mine' - 'name' - 'sent') from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'friends') x where x ->> 'id' = :'na'), '{}'::jsonb);
select t.eq('notes: パパ does not see はな''s note (a grown-up''s friend is their own)', public.club_friend_list('f0000000-0000-4000-8000-000000000004')::text ~ 'hi', false);
-- けん は、伝言より前にスタンプをもらっていた（同じ日に、先に来ていた）→ まだ、わたさない
select t.eq('notes: not handed over to someone who came before it was left',
  (select x ? 'got' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), false);
reset role;
-- 伝言が 1 時間前のものだったら = けん は、伝言のあとにスタンプをもらった
update public.club_friend_notes set created_at = now() - interval '1 hour';
set role service_role;
select t.eq('notes: handed over once the friend''s family gets a stamp after it',
  (select x -> 'got' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), '{"w":["hi","play"],"m":true}'::jsonb);
select t.eq('notes: the answer says nothing about when (the day would give a visit away)', public.club_friend_list('f0000000-0000-4000-8000-000000000002')::text ~ '20[0-9]{2}-[0-9]{2}-[0-9]{2}|created|seen', false);
reset role;
select t.as_user('club_member', 'f0000000-0000-4000-8000-000000000002');
select t.eq('notes: read by the member — けん gets the note',
  (select x -> 'got' -> 'w' from jsonb_array_elements(public.club_friends() -> 'friends') x where x ? 'got'), '["hi","play"]'::jsonb);
reset role;
set role service_role;
-- 出し直すと、入れかわる（たまらない）。新しいものは、また次に来た日まで待つ
select t.eq('notes: leaving again replaces', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["thanks"]}'), '{"ok":true}'::jsonb);
select t.eq('notes: one is kept per friend', (select jsonb_agg(note) from public.club_friend_notes), '[{"w":["thanks"]}]'::jsonb);
select t.eq('notes: the new one waits for the next visit',
  (select x ? 'got' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), false);
-- 絵だけの伝言（字の読めない子のため）。覚えるのは、番号だけ
select t.eq('stamps: a picture alone can be left', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":[],"s":"banzai"}'), '{"ok":true}'::jsonb);
select t.eq('stamps: kept as its number, in place of the note before', (select jsonb_agg(note) from public.club_friend_notes), '[{"w":[],"s":"banzai"}]'::jsonb);
select t.eq('stamps: words and a picture together', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["thanks"],"s":"bow"}'), '{"ok":true}'::jsonb);
select t.eq('stamps: the one who left it sees the picture number too',
  (select x -> 'sent' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'friends') x where x ->> 'id' = :'na'), '{"w":["thanks"],"s":"bow"}'::jsonb);
select t.eq('stamps: back to words only', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["thanks"]}'), '{"ok":true}'::jsonb);
-- けん からも 1 通（向きごとに 1 通）
select t.eq('notes: the friend can leave one back', public.club_friend_note('f0000000-0000-4000-8000-000000000002', :'na', '{"w":["metoo"]}'), '{"ok":true}'::jsonb);
select t.eq('notes: one each way', (select count(*) from public.club_friend_notes where friend_id = :'na'), 2::bigint);
-- 子どもの分: おうちの人のスマホで（家族のカードのだれでも）。同じ家族のおとなには、見える
select t.eq('notes: a child''s note goes through the family''s phones', public.club_friend_note('f0000000-0000-4000-8000-000000000004', :'nk', '{"w":["play","ate:0a1b2c3d-0000-4000-8000-00000000000a"]}'), '{"ok":true}'::jsonb);
select t.eq('notes: kept on the child''s side', (select from_a from public.club_friend_notes where friend_id = :'nk'), (select a_kid = :'fk1' from public.club_friends where id = :'nk'));
select t.eq('notes: はな (same family card) sees the child''s note as kept',
  (select x -> 'sent' -> 'w' -> 0 from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'friends') x where x ->> 'id' = :'nk'), '"play"'::jsonb);
select t.eq('notes: an outsider cannot write for the children', public.club_friend_note('f0000000-0000-4000-8000-000000000003', :'nk', '{"w":["hi"]}') ->> 'reason', 'no_friend');
-- 家からは、残せない（取り消すのは、いつでも）
reset role;
savepoint notes_home;
delete from public.club_visits where user_id = 'f0000000-0000-4000-8000-000000000004';
set role service_role;
select t.eq('notes: not from home', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na', '{"w":["hi"]}') ->> 'reason', 'not_today');
select t.eq('notes: … and the one kept stays as it was', (select note from public.club_friend_notes where friend_id = :'na' and from_a = (select a_user = 'f0000000-0000-4000-8000-000000000001' from public.club_friends where id = :'na')), '{"w":["thanks"]}'::jsonb);
select t.eq('notes: taking one back works from anywhere', public.club_friend_note('f0000000-0000-4000-8000-000000000001', :'na'), '{"ok":true}'::jsonb);
select t.eq('notes: only one''s own is taken back', (select jsonb_agg(note) from public.club_friend_notes where friend_id = :'na'), '[{"w":["metoo"]}]'::jsonb);
reset role;
rollback to notes_home;
-- 表の決まり: 形のちがうものは、じかに入れても入らない
select t.fails($$update public.club_friend_notes set note = '{"w":["hi"],"text":"x"}'$$, '23514');
-- 友だちをはずすと、伝言も消える
savepoint notes_gone;
set role service_role;
select public.club_friend_remove('f0000000-0000-4000-8000-000000000002', :'na');
reset role;
select t.eq('notes: ending the friendship removes its notes', (select count(*) from public.club_friend_notes where friend_id = :'na'), 0::bigint);
select t.eq('notes: … and leaves the others', (select count(*) from public.club_friend_notes), 1::bigint);
rollback to notes_gone;
set role service_role;
-- ===== お店でできた友だち ③: 「今いるよ」「行くよ」（20270111000000_club_friend_signs）=====
-- はじめは、だれにも見えない。見せる友だちを選んでから
select t.eq('signs: はな says she is here', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'here'), '{"ok":true}'::jsonb);
select t.eq('signs: she sees her own, with when it goes away (two hours, never past the day)',
  (select (x ->> 'here')::timestamptz from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'signs') x where x -> 'mine' = 'null'::jsonb),
  least(now() + interval '2 hours', ((now() at time zone 'Asia/Tokyo')::date + 1)::timestamp at time zone 'Asia/Tokyo'));
select t.eq('signs: not shown to a friend she has not chosen', (select x ? 'here' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), false);
select t.eq('signs: an outsider cannot choose for someone else''s friendship', public.club_friend_show('f0000000-0000-4000-8000-000000000003', :'na', true) ->> 'reason', 'no_friend');
select t.eq('signs: nor the other grown-up of the family', public.club_friend_show('f0000000-0000-4000-8000-000000000004', :'na', true) ->> 'reason', 'no_friend');
select t.eq('signs: choosing the friend', public.club_friend_show('f0000000-0000-4000-8000-000000000001', :'na', true), '{"ok":true}'::jsonb);
select t.eq('signs: choosing twice is fine', public.club_friend_show('f0000000-0000-4000-8000-000000000001', :'na', true), '{"ok":true}'::jsonb);
select t.eq('signs: now けん sees it', (select x -> 'here' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), 'true'::jsonb);
select t.eq('signs: はな sees that she shows hers to けん', (select x -> 'show' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'friends') x where x ->> 'id' = :'na'), 'true'::jsonb);
select t.eq('signs: … which does not make けん show his (each side chooses)', (select x ? 'show' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), false);
select t.eq('signs: what けん gets has no clock time in it', public.club_friend_list('f0000000-0000-4000-8000-000000000002')::text ~ 'until|T[0-9]{2}:', false);
-- 行くよ: 今日から 14 日先まで。日にちだけ
select t.eq('signs: a day too far', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'coming', true, (now() at time zone 'Asia/Tokyo')::date + 15) ->> 'reason', 'bad_day');
select t.eq('signs: a day gone by', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'coming', true, (now() at time zone 'Asia/Tokyo')::date - 1) ->> 'reason', 'bad_day');
select t.eq('signs: no day', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'coming') ->> 'reason', 'bad_day');
select t.eq('signs: no other kind', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'leaving') ->> 'reason', 'bad_sign');
select t.eq('signs: coming in three days', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'coming', true, (now() at time zone 'Asia/Tokyo')::date + 3), '{"ok":true}'::jsonb);
select t.eq('signs: saying another day replaces it', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'coming', true, (now() at time zone 'Asia/Tokyo')::date + 14), '{"ok":true}'::jsonb);
select t.eq('signs: けん sees the day', (select (x ->> 'coming')::date from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), (now() at time zone 'Asia/Tokyo')::date + 14);
select t.eq('signs: one of each kind per person', (select count(*) from public.club_friend_signs where person = 'f0000000-0000-4000-8000-000000000001'), 2::bigint);
select t.eq('signs: it lasts until that day is over', (select until from public.club_friend_signs where person = 'f0000000-0000-4000-8000-000000000001' and kind = 'coming'), ((now() at time zone 'Asia/Tokyo')::date + 15)::timestamp at time zone 'Asia/Tokyo');
-- 家からは「今いるよ」は言えない（「行くよ」は言える）
select t.eq('signs: here needs today''s stamp', public.club_friend_sign('f0000000-0000-4000-8000-000000000003', 'here') ->> 'reason', 'not_today');
select t.eq('signs: coming can be said from home', public.club_friend_sign('f0000000-0000-4000-8000-000000000003', 'coming', true, (now() at time zone 'Asia/Tokyo')::date) ->> 'ok', 'true');
select t.eq('signs: a stranger cannot', public.club_friend_sign('c0000000-0000-4000-8000-000000000009', 'coming', true, (now() at time zone 'Asia/Tokyo')::date) ->> 'reason', 'no_member');
-- 子どもの分: おうちの人のスマホで。見せる相手も、おうちの人が選ぶ
select t.eq('signs: not for someone else''s child', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'here', true, null, :'fk2') ->> 'reason', 'no_kid');
select t.eq('signs: a child''s, through the family''s phone', public.club_friend_sign('f0000000-0000-4000-8000-000000000004', 'here', true, null, :'fk1'), '{"ok":true}'::jsonb);
select t.eq('signs: the friend''s family does not see it until the child''s family chose them', (select x ? 'here' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'nk'), false);
select t.eq('signs: the family chooses', public.club_friend_show('f0000000-0000-4000-8000-000000000004', :'nk', true), '{"ok":true}'::jsonb);
select t.eq('signs: … then the friend''s family sees it', (select x -> 'here' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'nk'), 'true'::jsonb);
select t.eq('signs: はな sees her own and the child''s (same family card)',
  (select jsonb_agg(jsonb_build_array(x -> 'mine', x ? 'here', x ? 'coming')) from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000001') -> 'signs') x),
  jsonb_build_array(jsonb_build_array(null, true, true), jsonb_build_array(:'fk1', true, false)));
select t.eq('signs: パパ sees the child''s, not はな''s own', (select jsonb_agg(x -> 'mine') from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000004') -> 'signs') x), jsonb_build_array(:'fk1'));
select t.eq('signs: a third family sees nobody''s', public.club_friend_list('f0000000-0000-4000-8000-000000000003') -> 'friends', '[]'::jsonb);
reset role;
select t.as_user('club_member', 'f0000000-0000-4000-8000-000000000002');
select t.eq('signs: read by the member — けん gets what he is shown',
  (select jsonb_agg(jsonb_build_array(x ->> 'name', x ? 'here', x ? 'coming') order by x ->> 'name') from jsonb_array_elements(public.club_friends() -> 'friends') x),
  '[["はな",true,true],["ぽぽ",true,false]]'::jsonb);
reset role;
set role service_role;
-- 取り消す・見せるのをやめる
select t.eq('signs: taking back', public.club_friend_sign('f0000000-0000-4000-8000-000000000001', 'here', false), '{"ok":true}'::jsonb);
select t.eq('signs: gone for the friend', (select x ? 'here' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), false);
select t.eq('signs: no longer showing to the child''s friend', public.club_friend_show('f0000000-0000-4000-8000-000000000004', :'nk', false), '{"ok":true}'::jsonb);
select t.eq('signs: hidden again', (select x ? 'here' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'nk'), false);
-- 時間がすぎたら、見えない。読んだときに、データベースからも消える（記録を残さない）
reset role;
update public.club_friend_signs set until = now() - interval '1 second' where person = 'f0000000-0000-4000-8000-000000000001';
set role service_role;
select t.eq('signs: over when the day is over', (select x ? 'coming' from jsonb_array_elements(public.club_friend_list('f0000000-0000-4000-8000-000000000002') -> 'friends') x where x ->> 'id' = :'na'), false);
select t.eq('signs: … and wiped on that read', (select count(*) from public.club_friend_signs where person = 'f0000000-0000-4000-8000-000000000001'), 0::bigint);
select t.eq('signs: the others stay', (select count(*) from public.club_friend_signs), 2::bigint);
reset role;
-- 表の決まり・友だちをはずすと、見せる印も消える
select t.fails($$insert into public.club_friend_signs (person, user_id, kind, day, until) values (gen_random_uuid(), 'f0000000-0000-4000-8000-000000000001', 'here', current_date, now())$$, '23514');
select t.fails($$insert into public.club_friend_signs (person, user_id, kind, day, until) values ('f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'gone', current_date, now())$$, '23514');
savepoint signs_gone;
set role service_role;
select public.club_friend_remove('f0000000-0000-4000-8000-000000000002', :'na');
reset role;
select t.eq('signs: ending the friendship removes the choice to show', (select count(*) from public.club_friend_shows), 0::bigint);
rollback to signs_gone;
set role service_role;
-- 当てずっぽうは 5 回まで。6 回目は、正しい合言葉でも、10 分たつまで入れない
insert into public.club_visits (user_id, shop_id, day) values ('f0000000-0000-4000-8000-000000000003', :'tshop', (now() at time zone 'Asia/Tokyo')::date);
select public.club_friend_code('f0000000-0000-4000-8000-000000000001') ->> 'code' as fcode3 \gset
do $$ declare c text := lpad((((select code from public.club_friend_codes limit 1)::integer + 1) % 1000000)::text, 6, '0'); begin
  for i in 1..5 loop
    if public.club_friend_join('f0000000-0000-4000-8000-000000000003', c) ->> 'reason' <> 'bad_code' then raise exception 'a wrong code must be refused'; end if;
  end loop;
end $$;
select t.eq('friends: after five wrong guesses, even the right code waits', public.club_friend_join('f0000000-0000-4000-8000-000000000003', :'fcode3') ->> 'reason', 'wait');
update public.club_friend_tries set since = now() - interval '11 minutes';
select t.eq('friends: ten minutes later it works', public.club_friend_join('f0000000-0000-4000-8000-000000000003', :'fcode3') ->> 'ok', 'true');
-- 古い合言葉は、使えない
select public.club_friend_code('f0000000-0000-4000-8000-000000000002') ->> 'code' as fcode4 \gset
update public.club_friend_codes set expires_at = now() - interval '1 second';
select t.eq('friends: an old code is refused', public.club_friend_join('f0000000-0000-4000-8000-000000000003', :'fcode4') ->> 'reason', 'bad_code');
-- やめる: 自分の分と、家族のカードにいる子の分だけ。よその人のつながりは、消せない
select id as fadult from public.club_friends where a_kid is null and a_user = 'f0000000-0000-4000-8000-000000000001' and b_user = 'f0000000-0000-4000-8000-000000000002' \gset
select id as fkids from public.club_friends where a_kid is not null \gset
select public.club_friend_remove('f0000000-0000-4000-8000-000000000003', :'fadult');
select public.club_friend_remove('f0000000-0000-4000-8000-000000000003', :'fkids');
select public.club_friend_remove('f0000000-0000-4000-8000-000000000004', :'fadult');
select t.eq('friends: outsiders, and the other grown-up of the family, cannot end a grown-up''s friendship', (select count(*) from public.club_friends where id in (:'fadult', :'fkids')), 2::bigint);
select t.eq('friends: any grown-up of the family card can end the child''s', public.club_friend_remove('f0000000-0000-4000-8000-000000000004', :'fkids'), '{"ok":true}'::jsonb);
select t.eq('friends: the child''s is gone', (select count(*) from public.club_friends where id = :'fkids'), 0::bigint);
select t.eq('friends: either side can end it', public.club_friend_remove('f0000000-0000-4000-8000-000000000002', :'fadult'), '{"ok":true}'::jsonb);
select t.eq('friends: ending twice is fine', public.club_friend_remove('f0000000-0000-4000-8000-000000000002', :'fadult'), '{"ok":true}'::jsonb);
select t.eq('friends: one left (はな and そと)', (select count(*) from public.club_friends), 1::bigint);
reset role;
-- 表の決まり: おとなと子どもは、つなげない。自分とも、つなげない。同じ 2 人は、逆向きでも 1 つ
select t.fails($$insert into public.club_friends (shop_id, a_user, b_user, b_kid) select shop_id, 'f0000000-0000-4000-8000-000000000001', user_id, id from (select m.shop_id, k.user_id, k.id from public.club_kids k join public.club_members m on m.user_id = k.user_id where k.name = 'るる') x$$, '23514');
select t.fails($$insert into public.club_friends (shop_id, a_user, b_user) select shop_id, user_id, user_id from public.club_members where user_id = 'f0000000-0000-4000-8000-000000000002'$$, '23514');
select t.fails($$insert into public.club_friends (shop_id, a_user, b_user) select shop_id, 'f0000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001' from public.club_members where user_id = 'f0000000-0000-4000-8000-000000000001'$$, '23505');
-- 30 人まで
insert into public.club_signup_tickets (email) select 'line-many' || n || '@club.example' from generate_series(1, 30) n;
insert into auth.users (id, email, role) select ('f1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'line-many' || n || '@club.example', 'club_member' from generate_series(1, 30) n;
insert into public.club_members (user_id, shop_id) select ('f1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, :'tshop' from generate_series(1, 30) n;
insert into public.club_friends (shop_id, a_user, b_user) select :'tshop', 'f0000000-0000-4000-8000-000000000002', ('f1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 30) n;
set role service_role;
select t.eq('friends: thirty is the most', public.club_friend_code('f0000000-0000-4000-8000-000000000002') ->> 'reason', 'full');
select public.club_friend_code('f0000000-0000-4000-8000-000000000004') ->> 'code' as fcode5 \gset
select t.eq('friends: nor can a full person join one more', public.club_friend_join('f0000000-0000-4000-8000-000000000002', :'fcode5') ->> 'reason', 'full');
reset role;
-- 退会・子どもを消すと、つながりも合言葉も消える
set role service_role;
select public.club_friend_code('f0000000-0000-4000-8000-000000000003', :'fk3') ->> 'code' as fcode6 \gset
select t.eq('friends: るる and よそ', public.club_friend_join('f0000000-0000-4000-8000-000000000002', :'fcode6', :'fk2') ->> 'ok', 'true');
reset role;
delete from public.club_kids where id = :'fk3';
select t.eq('friends: removing the child removes their friendships', (select count(*) from public.club_friends where a_kid is not null), 0::bigint);
delete from auth.users where id = 'f0000000-0000-4000-8000-000000000003';
select t.eq('friends: leaving removes the friendships', (select count(*) from public.club_friends where 'f0000000-0000-4000-8000-000000000003' in (a_user, b_user)), 0::bigint);
select t.eq('friends: and leaves the others alone', (select count(*) from public.club_friends), 30::bigint);
rollback to friends;

-- ===== 全体の点検: お客さんの役割に許可されているものは、決めたものだけ =====
-- 列ごとの許可（公開メニューの「見せる列」）も数えるために、表ごとではなく「どれか 1 列でも読めるか」で見る
select t.eq('tables a member may read',
  (select string_agg(n.nspname || '.' || c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'v', 'm', 'p') and n.nspname not in ('pg_catalog', 'information_schema') and has_schema_privilege('club_member', n.oid, 'usage') and has_any_column_privilege('club_member', c.oid, 'select')),
  'public.club_family_play,public.club_kids,public.club_member_secrets,public.club_members,public.club_play,public.club_rewards,public.club_taste_share,public.club_trees,public.club_visits,public.menu_items,public.shop_days,public.shop_hours');
select t.eq('tables a member may write',
  (select string_agg(n.nspname || '.' || c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'v', 'm', 'p') and n.nspname not in ('pg_catalog', 'information_schema') and has_schema_privilege('club_member', n.oid, 'usage')
      and (has_table_privilege('club_member', c.oid, 'insert') or has_table_privilege('club_member', c.oid, 'delete') or has_table_privilege('club_member', c.oid, 'truncate') or has_any_column_privilege('club_member', c.oid, 'update') or has_any_column_privilege('club_member', c.oid, 'insert'))),
  'public.club_family_play,public.club_kids,public.club_members,public.club_play,public.club_taste_share');
select t.eq('columns a member may change',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid = 'public.club_members'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'update')),
  'display_name');
select t.eq('play columns a member may change',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid in ('public.club_play'::regclass, 'public.club_family_play'::regclass) and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'update')),
  'data,data');
select t.eq('kid columns a member may change',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid = 'public.club_kids'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'update')),
  'data,name');
select t.eq('taste-share columns a member may change (none: a mark is put or taken away, never edited)',
  (select count(*) from pg_attribute a where a.attrelid = 'public.club_taste_share'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'update')),
  0::bigint);
select t.eq('taste-share columns a member may fill in',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid = 'public.club_taste_share'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'insert')),
  'kid_id,user_id');
select t.eq('kid columns a member may fill in',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid = 'public.club_kids'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'insert')),
  'name,user_id');
-- 持ち主の権限で動く関数（security definer）で、お客さんが呼べるのは 2 つだけ（自分の家族の id を返すものと、自分の友だちを返すもの。どちらも、受け取るものは無い）
select t.eq('security definer functions a member may call',
  (select string_agg(n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname not in ('pg_catalog', 'information_schema') and p.prosecdef and has_schema_privilege('club_member', n.oid, 'usage') and has_function_privilege('club_member', p.oid, 'execute')),
  'public.club_friends(),public.club_household()');
-- お客さんが呼べる関数は、名指しで許したものだけ（「だれでも呼べる」のまま残っているお店側の関数が無いこと）
select t.eq('functions a member may call',
  (select string_agg(n.nspname || '.' || p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    -- t は、このテストの道具（本番には無い）
    where n.nspname not in ('pg_catalog', 'information_schema', 't') and has_schema_privilege('club_member', n.oid, 'usage') and has_function_privilege('club_member', p.oid, 'execute')),
  'public.club_friends,public.club_household,public.club_uid');
-- お店のメンバーは、今まで通りお店側の関数を呼べる（「だれでも」を外しても）
select t.eq('functions staff may still call',
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('activity_days', 'save_menu_log', 'set_main_recipe', 'delete_recipe', 'delete_clip_category', 'reorder_genres', 'reorder_clip_categories', 'my_shop_ids', 'club_checkin', 'club_checkin_undo', 'club_reward_give', 'club_reward_undo', 'club_taste', 'club_stats')
    and has_function_privilege('authenticated', p.oid, 'execute')),
  14::bigint);

-- ===== 退会: アカウントを消すと、会員・ひみつ・来店も消える =====
delete from auth.users where id = 'c0000000-0000-4000-8000-000000000001';
select t.eq('leaving removes the member', (select count(*) from public.club_members where user_id = 'c0000000-0000-4000-8000-000000000001'), 0::bigint);
select t.eq('leaving removes the play record', (select count(*) from public.club_play), 0::bigint);
select t.eq('leaving removes the secret', (select count(*) from public.club_member_secrets), 1::bigint);
select t.eq('leaving removes the visits', (select count(*) from public.club_visits), 0::bigint);
select t.eq('leaving removes the rewards', (select count(*) from public.club_rewards), 0::bigint);

rollback;
\o
\echo CLUB ACCESS: ALL PASSED
