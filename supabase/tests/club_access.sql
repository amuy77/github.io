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
  -- 公開メニュー（menu_items）は、見せる列だけ読める（くわしくは menu_access.sql）
  for r in select tablename from pg_tables where schemaname = 'public' and tablename not in ('club_members', 'club_member_secrets', 'club_visits', 'club_play', 'club_trees', 'club_rewards', 'menu_items') loop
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
select t.eq('nine stamps: nothing to hand over', public.club_checkin(:no1, :'code1') - 'name' - 'member_no', '{"ok":true,"already":true,"stamps":9,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('nine stamps: too early', public.club_reward_give(:no1, 1) ->> 'reason', 'not_yet');
reset role;
insert into public.club_visits (user_id, shop_id, day) select user_id, shop_id, (now() at time zone 'Asia/Tokyo')::date - 9 from public.club_members where member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('ten stamps: one reward, for card 1', public.club_checkin(:no1, :'code1') - 'name' - 'member_no', '{"ok":true,"already":true,"stamps":10,"rewards":1,"reward_card":1}'::jsonb);
select t.eq('a later card cannot be handed over first', public.club_reward_give(:no1, 2) ->> 'reason', 'not_yet');
select t.eq('unknown member', public.club_reward_give(9999, 1) ->> 'reason', 'no_member');
select t.eq('handed over', public.club_reward_give(:no1, 1) - 'name' - 'member_no', '{"ok":true,"changed":true,"stamps":10,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('pressing twice does not hand over two', (public.club_reward_give(:no1, 1) ->> 'changed')::boolean, false);
select t.eq('one row', (select count(*) from public.club_rewards), 1::bigint);
select t.fails('delete from public.club_rewards', '42501');
select t.fails('insert into public.club_rewards (user_id, shop_id, card_no) select user_id, shop_id, 2 from public.club_members limit 1', '42501');
-- 押しまちがい: 取り消せて、また渡せる
select t.eq('undo: another card is left alone', (public.club_reward_undo(:no1, 2) ->> 'changed')::boolean, false);
select t.eq('undo gives it back', public.club_reward_undo(:no1, 1) - 'name' - 'member_no', '{"ok":true,"changed":true,"stamps":10,"rewards":1,"reward_card":1}'::jsonb);
select t.eq('hand over again', (public.club_reward_give(:no1, 1) ->> 'changed')::boolean, true);
-- 渡したあとに 10 個目のスタンプを取り消しても、押し直しても、もう 1 つはもらえない
select t.eq('taking back the tenth stamp', public.club_checkin_undo(:no1) - 'name' - 'member_no', '{"ok":true,"removed":true,"stamps":9,"rewards":0,"reward_card":null}'::jsonb);
select t.eq('stamped again: no second reward for the same card', public.club_checkin(:no1, :'code1') - 'name' - 'member_no', '{"ok":true,"already":false,"stamps":10,"rewards":0,"reward_card":null}'::jsonb);
-- 前の日につけた印は、画面からは消えない
reset role;
update public.club_rewards set created_at = now() - interval '2 days';
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('undo: only today''s mark', (public.club_reward_undo(:no1, 1) ->> 'changed')::boolean, false);
reset role;
-- ためておける: 30 個で、のこり 2 つ。1 枚ずつ渡す
insert into public.club_visits (user_id, shop_id, day) select m.user_id, m.shop_id, (now() at time zone 'Asia/Tokyo')::date - n from public.club_members m, generate_series(10, 29) n where m.member_no = :no1;
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
select t.eq('two are waiting', public.club_reward_give(:no1, 2) - 'name' - 'member_no', '{"ok":true,"changed":true,"stamps":30,"rewards":1,"reward_card":3}'::jsonb);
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

-- ===== 全体の点検: お客さんの役割に許可されているものは、決めたものだけ =====
-- 列ごとの許可（公開メニューの「見せる列」）も数えるために、表ごとではなく「どれか 1 列でも読めるか」で見る
select t.eq('tables a member may read',
  (select string_agg(n.nspname || '.' || c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'v', 'm', 'p') and n.nspname not in ('pg_catalog', 'information_schema') and has_schema_privilege('club_member', n.oid, 'usage') and has_any_column_privilege('club_member', c.oid, 'select')),
  'public.club_member_secrets,public.club_members,public.club_play,public.club_rewards,public.club_trees,public.club_visits,public.menu_items');
select t.eq('tables a member may write',
  (select string_agg(n.nspname || '.' || c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'v', 'm', 'p') and n.nspname not in ('pg_catalog', 'information_schema') and has_schema_privilege('club_member', n.oid, 'usage')
      and (has_table_privilege('club_member', c.oid, 'insert') or has_table_privilege('club_member', c.oid, 'delete') or has_table_privilege('club_member', c.oid, 'truncate') or has_any_column_privilege('club_member', c.oid, 'update') or has_any_column_privilege('club_member', c.oid, 'insert'))),
  'public.club_members,public.club_play');
select t.eq('columns a member may change',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid = 'public.club_members'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'update')),
  'display_name');
select t.eq('play columns a member may change',
  (select string_agg(a.attname, ',' order by a.attname) from pg_attribute a where a.attrelid = 'public.club_play'::regclass and a.attnum > 0 and not a.attisdropped and has_column_privilege('club_member', a.attrelid, a.attnum, 'update')),
  'data');
-- 持ち主の権限で動く関数（security definer）を、お客さんは 1 つも呼べない
select t.eq('security definer functions a member may call',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname not in ('pg_catalog', 'information_schema') and p.prosecdef and has_schema_privilege('club_member', n.oid, 'usage') and has_function_privilege('club_member', p.oid, 'execute')),
  0::bigint);
-- お客さんが呼べる関数は、名指しで許したものだけ（「だれでも呼べる」のまま残っているお店側の関数が無いこと）
select t.eq('functions a member may call',
  (select string_agg(n.nspname || '.' || p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    -- t は、このテストの道具（本番には無い）
    where n.nspname not in ('pg_catalog', 'information_schema', 't') and has_schema_privilege('club_member', n.oid, 'usage') and has_function_privilege('club_member', p.oid, 'execute')),
  'public.club_uid');
-- お店のメンバーは、今まで通りお店側の関数を呼べる（「だれでも」を外しても）
select t.eq('functions staff may still call',
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('activity_days', 'save_menu_log', 'set_main_recipe', 'delete_recipe', 'delete_clip_category', 'reorder_genres', 'reorder_clip_categories', 'my_shop_ids', 'club_checkin', 'club_checkin_undo', 'club_reward_give', 'club_reward_undo')
    and has_function_privilege('authenticated', p.oid, 'execute')),
  12::bigint);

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
