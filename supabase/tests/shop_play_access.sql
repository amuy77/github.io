-- お店の LaRa の島（shop_play）と、お店のみんなの「記録した日」（shop_activity_days）に、「だれが何にさわれるか」を本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（マイグレーションを全部当ててから、これを流す）
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "SHOP PLAY ACCESS: ALL PASSED"。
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

-- ===== 用意: 同じお店の 2 人と、よそのお店の 1 人 =====
insert into public.allowed_emails (email, note) values ('play1@example.com', ''), ('play2@example.com', ''), ('play3@example.com', '');
insert into auth.users (id, email) values ('e0000000-0000-4000-8000-000000000001', 'play1@example.com'), ('e0000000-0000-4000-8000-000000000002', 'play2@example.com'), ('e0000000-0000-4000-8000-000000000003', 'play3@example.com');
select id as shop from public.shops order by created_at limit 1 \gset
insert into public.shops (id, name) values ('99999999-9999-4999-8999-999999999997', 'よそ');
update public.shop_members set shop_id = '99999999-9999-4999-8999-999999999997' where user_id = 'e0000000-0000-4000-8000-000000000003';

-- ===== 1 人目が島を作る =====
select t.as_user('authenticated', 'e0000000-0000-4000-8000-000000000001');
insert into public.shop_play (shop_id, data) values (:'shop', '{"v":1,"shells":{"n":3}}');
select t.eq('starts at 1', (select rev from public.shop_play), 1);
select t.fails(format($$insert into public.shop_play (shop_id, data) values (%L, '{"v":1}')$$, :'shop'), '23505');
select t.fails($$insert into public.shop_play (shop_id, data) values ('99999999-9999-4999-8999-999999999997', '{"v":1}')$$, '42501');
select t.fails($$insert into public.shop_play (shop_id, data, rev) values ('99999999-9999-4999-8999-999999999997', '{"v":1}', 9)$$, '42501');
-- 番号・時刻・お店は変えられない。消せない。大きすぎるもの・形のちがうものは入らない
select t.fails($$update public.shop_play set rev = 99$$, '42501');
select t.fails($$update public.shop_play set shop_id = '99999999-9999-4999-8999-999999999997'$$, '42501');
select t.fails($$delete from public.shop_play$$, '42501');
select t.fails($$update public.shop_play set data = '[]'$$, '23514');
select t.fails($$update public.shop_play set data = jsonb_build_object('v', 1, 'x', repeat('a', 60000))$$, '23514');
insert into public.menu_logs (log_date) values ('2026-12-01'), ('2026-12-20');
insert into public.clips (type, title, created_at) values ('photo', 'x', '2026-12-22T15:30:00Z');
reset role;

-- ===== 2 人目（同じお店）: 同じ島。読んだときの番号のままなら書ける =====
select t.as_user('authenticated', 'e0000000-0000-4000-8000-000000000002');
select t.eq('the same island', (select data -> 'shells' ->> 'n' from public.shop_play), '3');
with u as (update public.shop_play set data = '{"v":1,"shells":{"n":8}}' where rev = 1 returning rev)
select t.eq('counts up', (select rev from u), 2);
with u as (update public.shop_play set data = '{"v":1}' where rev = 1 returning 1)
select t.eq('someone was first', (select count(*) from u), 0::bigint);
-- 記録した日は、2 人の分を合わせて（日付だけ・日本の日付で・同じ日は 1 回）。自分だけの数え方（activity_days）は、今まで通り
insert into public.menu_logs (log_date) values ('2026-12-20'), ('2026-12-21');
select t.eq('the days of both', (select string_agg(d::text, ',' order by d) from public.shop_activity_days('2026-12-20') d), '2026-12-20,2026-12-21,2026-12-23');
select t.eq('my own days', (select string_agg(d::text, ',' order by d) from public.activity_days('2026-12-20') d), '2026-12-20,2026-12-21');
reset role;

-- ===== よそのお店の人には、見えない・書けない =====
select t.as_user('authenticated', 'e0000000-0000-4000-8000-000000000003');
select t.eq('another shop sees nothing', (select count(*) from public.shop_play), 0::bigint);
with u as (update public.shop_play set data = '{"v":1}' returning 1)
select t.eq('and writes nothing', (select count(*) from u), 0::bigint);
select t.fails(format($$insert into public.shop_play (shop_id, data) values (%L, '{"v":1}')$$, :'shop'), '42501');
select t.eq('nor our days', (select count(*) from public.shop_activity_days('2026-01-01')), 0::bigint);
reset role;

-- ===== お客さん・ログインしていない人は、さわれない =====
select t.as_user('club_member', 'e0000000-0000-4000-8000-000000000001');
select t.fails($$select 1 from public.shop_play$$, '42501');
select t.fails($$update public.shop_play set data = '{"v":1}'$$, '42501');
select t.fails($$select 1 from public.shop_activity_days('2026-01-01')$$, '42501');
reset role;
select t.as_user('anon', null);
select t.fails($$select 1 from public.shop_play$$, '42501');
select t.fails($$select 1 from public.shop_activity_days('2026-01-01')$$, '42501');
reset role;
select t.eq('the island is as the second person left it', (select data -> 'shells' ->> 'n' from public.shop_play where shop_id = :'shop'), '8');

rollback;
\o
select 'SHOP PLAY ACCESS: ALL PASSED';
