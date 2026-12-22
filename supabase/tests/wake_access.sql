-- 裏方を起こす仕組み（wake_ai_workers・ai_worker_wakes）を、本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（マイグレーションを全部当ててから、これを流す）。外への通信は 00_stub.sql の net.sent に残るだけ。
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "WAKE ACCESS: ALL PASSED"。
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
-- いま起こした相手（起こすたびに空にする）
create function t.woken() returns text language plpgsql as $$
declare r text;
begin
  select coalesce(string_agg(body ->> 'worker', ',' order by id), '') into r from net.sent;
  delete from net.sent;
  return r;
end $$;
-- 「○分たった」のかわりに、起こした時刻のほうを昔にする
create function t.wait(m int) returns void language sql as $$
  update public.ai_worker_wakes set woke_at = woke_at - make_interval(mins => m);
  update public.ai_jobs set created_at = created_at - make_interval(mins => m);
$$;

insert into public.allowed_emails (email, note) values ('wake1@example.com', 'オーナー');
insert into auth.users (id, email) values ('d0000000-0000-4000-8000-000000000001', 'wake1@example.com');
delete from net.sent;
create function t.job(k text, p jsonb default '{}') returns uuid language sql as $$
  insert into public.ai_jobs (user_id, kind, payload) values ('d0000000-0000-4000-8000-000000000001', k, p) returning id
$$;

-- ===== 仕事が無ければ、だれも起こさない =====
select t.eq('nothing to do', public.wake_ai_workers(), 0);
select t.eq('nobody is woken', t.woken(), '');

-- ===== 写真が届いたら、一次だけを起こす =====
select t.job('auto_from_image') as j1 \gset
select t.eq('one worker', public.wake_ai_workers(), 1);
select t.eq('the call goes to our function', (select url from net.sent), 'https://bzwwprtctvwinkesdfks.supabase.co/functions/v1/wake-worker');
select t.eq('with the pass phrase', (select headers ->> 'x-lara-cron' from net.sent), 'stub-secret');
select t.eq('first reads photos', t.woken(), 'first');
-- 1 分後にまた見ても、もう起こさない
select t.wait(1);
select t.eq('not again after a minute', public.wake_ai_workers(), 0);
-- すぐ次の写真: 3 分あけてから、もう一度
select t.job('auto_from_image') as j2 \gset
select t.eq('too soon', public.wake_ai_workers(), 0);
select t.wait(2);
select t.eq('a newer photo after 3 minutes', public.wake_ai_workers(), 1);
select t.eq('first again', t.woken(), 'first');

-- ===== 片づかない仕事は、だんだん間をあける（10 分 → 30 分 → 60 分） =====
select t.wait(9);  select t.eq('9 min', public.wake_ai_workers(), 0);
select t.wait(1);  select t.eq('10 min', public.wake_ai_workers(), 1);
select t.wait(29); select t.eq('29 min', public.wake_ai_workers(), 0);
select t.wait(1);  select t.eq('30 min', public.wake_ai_workers(), 1);
select t.wait(59); select t.eq('59 min', public.wake_ai_workers(), 0);
select t.wait(1);  select t.eq('60 min', public.wake_ai_workers(), 1);
delete from net.sent;
-- 裏方が取ったら（読み取り中）、待っている仕事は無い → 数え直し
update public.ai_jobs set status = 'processing', started_at = now(), attempts = 1;
select t.eq('taken', public.wake_ai_workers(), 0);
select t.eq('counted from zero again', (select tries from public.ai_worker_wakes where worker = 'first'), 0);

-- ===== 一次から精読へ回したら（作られたのは昔でも）、精読をすぐ起こす =====
update public.ai_jobs set status = 'pending', started_at = null, payload = payload || '{"escalate":"opus"}' where id = :'j1';
select t.eq('handed over', public.wake_ai_workers(), 1);
select t.eq('deep reads it', t.woken(), 'deep');
update public.ai_jobs set status = 'done';
-- 「直してもらう」と写真がいっしょに届いたら、2 人とも
select t.wait(5);
select t.job('redo', '{"escalate":"opus"}'); select t.job('auto_from_image') as j3 \gset
select t.eq('both', public.wake_ai_workers(), 2);
select t.eq('deep and first', t.woken(), 'deep,first');

-- ===== 何度も失敗した仕事・やめた仕事では起こさない =====
update public.ai_jobs set status = 'pending', attempts = 4; select t.wait(100);
select t.eq('given up', public.wake_ai_workers(), 0);
update public.ai_jobs set status = 'cancelled', attempts = 0;
select t.eq('cancelled', public.wake_ai_workers(), 0);
select t.eq('still nobody', t.woken(), '');

-- ===== 呼べなかったときも、止まらずに残す =====
alter function net.http_post(text, jsonb, jsonb, jsonb, int) rename to http_post_off;
update public.ai_worker_wakes set ok = true;
select t.job('auto_from_image');
select t.eq('could not call', public.wake_ai_workers(), 0);
select t.eq('it says so', (select status || ' ' || ok::text || ' ' || tries::text from public.ai_worker_wakes where worker = 'first'), 'CALL_FAILED false 1');
alter function net.http_post_off(text, jsonb, jsonb, jsonb, int) rename to http_post;

-- ===== だれが何にさわれるか =====
select t.as_user('authenticated', 'd0000000-0000-4000-8000-000000000001');
select t.eq('staff can see how it is going', (select count(*)::int from public.ai_worker_wakes), 2);
select t.fails('update public.ai_worker_wakes set ok = true', '42501');
select t.fails('select public.wake_ai_workers()', '42501');
reset role;
select t.as_user('club_member', 'd0000000-0000-4000-8000-000000000001');
select t.fails('select * from public.ai_worker_wakes', '42501');
select t.fails('select public.wake_ai_workers()', '42501');
reset role;
set role anon;
select t.fails('select * from public.ai_worker_wakes', '42501');
select t.fails('select public.wake_ai_workers()', '42501');
reset role;
set role service_role;
select t.fails('select public.wake_ai_workers()', '42501');
-- 結果を書くのは受け口（service_role）
update public.ai_worker_wakes set ok = true, status = 'OK' where worker = 'first';
reset role;

rollback;
\o
\echo 'WAKE ACCESS: ALL PASSED'
