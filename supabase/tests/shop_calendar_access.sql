-- お店のカレンダー（shop_hours・shop_days）の「だれが何にさわれるか」を、本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（マイグレーションを全部当ててから、これを流す）
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "SHOP CALENDAR ACCESS: ALL PASSED"。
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

-- ===== 用意: お店の人 2 人・よそのお店 =====
insert into public.allowed_emails (email, note) values ('owner1@example.com', 'オーナー'), ('owner2@example.com', 'オーナー');
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000001', 'owner1@example.com'), ('a0000000-0000-4000-8000-000000000002', 'owner2@example.com');
select id as shop from public.shops order by created_at limit 1 \gset
insert into public.shops (id, name) values ('99999999-9999-4999-8999-999999999999', 'よそ');
insert into public.shop_hours (shop_id, week) values ('99999999-9999-4999-8999-999999999999', '[null,null,null,null,null,null,null]');
insert into public.shop_days (shop_id, kind, day, last_day) values ('99999999-9999-4999-8999-999999999999', 'closed', '2027-04-01', '2027-04-01');

-- ===== お店の人: 書く・直す・消す =====
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000001');
insert into public.shop_hours (shop_id, week, since, note) values (:'shop', '[{"o":"10:00","c":"18:00"},{"o":"10:00","c":"18:00"},null,{"o":"10:00","c":"18:00"},{"o":"10:00","c":"18:00"},{"o":"10:00","c":"19:30"},{"o":"09:00","c":"19:30"}]', '2027-04-10', 'ラストオーダーは 17:30');
insert into public.shop_days (shop_id, kind, day, last_day, title) values (:'shop', 'closed', '2027-05-06', '2027-05-07', '連休のお休み') returning id as d1 \gset
insert into public.shop_days (shop_id, kind, day, last_day, opens, closes) values (:'shop', 'hours', '2027-05-05', '2027-05-05', '09:00', '20:00');
insert into public.shop_days (shop_id, kind, day, last_day, opens, title, note) values (:'shop', 'event', '2027-05-05', '2027-05-05', '14:00', 'こどもの日', 'クッキーにお絵かき');
reset role;
-- もう 1 人のお店の人も、同じものが見える・直せる・消せる。よそのお店の分は見えない
select t.as_user('authenticated', 'a0000000-0000-4000-8000-000000000002');
select t.eq('the other owner sees the same hours', (select note from public.shop_hours), 'ラストオーダーは 17:30');
select t.eq('the other owner sees only this shop', (select count(*) from public.shop_days), 3::bigint);
update public.shop_hours set note = '';
update public.shop_days set last_day = '2027-05-08' where id = :'d1';
select t.eq('the other owner can fix a day', (select last_day from public.shop_days where id = :'d1'), '2027-05-08'::date);
delete from public.shop_days where kind = 'hours';
select t.eq('and take one away', (select count(*) from public.shop_days), 2::bigint);
-- よそのお店には書けない・持っていけない
select t.fails($$insert into public.shop_days (shop_id, kind, day, last_day) values ('99999999-9999-4999-8999-999999999999', 'closed', '2027-04-02', '2027-04-02')$$, '42501');
select t.fails($$update public.shop_days set shop_id = '99999999-9999-4999-8999-999999999999'$$, '42501');
select t.fails($$update public.shop_hours set shop_id = '99999999-9999-4999-8999-999999999998'$$, '42501');
-- いつもの時間は、消せない（直すだけ）
select t.fails('delete from public.shop_hours', '42501');
-- 中身の決まり: 7 日分・時刻の形・あける時間が先
select t.fails($$update public.shop_hours set week = '[]'$$, '23514');
select t.fails($$update public.shop_hours set week = '{}'$$, '23514');
select t.fails($$update public.shop_hours set week = '[null,null,null,null,null,null,"x"]'$$, '23514');
select t.fails($$update public.shop_hours set week = '[null,null,null,null,null,null,{"o":"10:00"}]'$$, '23514');
select t.fails($$update public.shop_hours set week = '[null,null,null,null,null,null,{"o":"18:00","c":"10:00"}]'$$, '23514');
select t.fails($$update public.shop_hours set week = '[null,null,null,null,null,null,{"o":"10:00","c":"25:00"}]'$$, '23514');
select t.fails($$update public.shop_hours set week = '[null,null,null,null,null,null,{"o":"10:00","c":"18:00","memo":"x"}]'$$, '23514');
select t.fails($$update public.shop_hours set note = repeat('あ', 61)$$, '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day) values (%L, 'party', '2027-04-02', '2027-04-02')$$, :'shop'), '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day) values (%L, 'closed', '2027-04-02', '2027-04-01')$$, :'shop'), '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day) values (%L, 'closed', '2027-04-02', '2027-08-02')$$, :'shop'), '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day, opens) values (%L, 'hours', '2027-04-02', '2027-04-02', '10:00')$$, :'shop'), '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day, opens, closes) values (%L, 'hours', '2027-04-02', '2027-04-02', '18:00', '10:00')$$, :'shop'), '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day, opens, closes) values (%L, 'closed', '2027-04-02', '2027-04-02', '10:00', '18:00')$$, :'shop'), '23514');
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day, title) values (%L, 'event', '2027-04-02', '2027-04-02', ' ')$$, :'shop'), '23514');
reset role;

-- お店の人でないログインは、何も見えない・書けない
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000009');
select t.eq('a non-member login sees no hours', (select count(*) from public.shop_hours), 0::bigint);
select t.eq('a non-member login sees no days', (select count(*) from public.shop_days), 0::bigint);
select t.fails(format($$insert into public.shop_days (shop_id, kind, day, last_day) values (%L, 'closed', '2027-04-02', '2027-04-02')$$, :'shop'), '42501');
reset role;

-- ===== ログインしていない人・お客さん: 読むだけ =====
do $$ declare r text; s uuid := (select id from public.shops where id <> '99999999-9999-4999-8999-999999999999' order by created_at limit 1); begin
  foreach r in array array['anon', 'club_member'] loop
    perform t.as_user(r, 'c0000000-0000-4000-8000-000000000001');
    perform t.eq(r || ' reads the usual hours', (select week -> 6 ->> 'o' from public.shop_hours where shop_id = s), '09:00');
    perform t.eq(r || ' reads the opening day', (select since from public.shop_hours where shop_id = s), '2027-04-10'::date);
    perform t.eq(r || ' reads the event', (select title || ' ' || opens || ' ' || note from public.shop_days where shop_id = s and kind = 'event'), 'こどもの日 14:00 クッキーにお絵かき');
    perform t.fails('select created_at from public.shop_days', '42501');
    perform t.fails('select created_at from public.shop_hours', '42501');
    perform t.fails(format($q$insert into public.shop_days (shop_id, kind, day, last_day) values (%L, 'closed', '2027-04-02', '2027-04-02')$q$, s), '42501');
    perform t.fails($q$update public.shop_days set title = 'x'$q$, '42501');
    perform t.fails('delete from public.shop_days', '42501');
    perform t.fails($q$update public.shop_hours set note = 'x'$q$, '42501');
    perform t.fails('delete from public.shop_hours', '42501');
    perform t.fails($q$select public.shop_week_ok('[]')$q$, '42501');
    reset role;
  end loop;
end $$;

rollback;
\o
\echo SHOP CALENDAR ACCESS: ALL PASSED
