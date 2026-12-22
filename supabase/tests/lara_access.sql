-- LaRa がおぼえたこと（lara_memories）と使った分（lara_chat_usage）の「だれが何にさわれるか」を、本物の Postgres で確かめる。
--   使い方: scripts/db-check.sh（マイグレーションを全部当ててから、これを流す）
-- 1 つでも期待とちがえば、そこでエラーになって止まる。最後まで行けば "LARA ACCESS: ALL PASSED"。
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
insert into public.allowed_emails (email, note) values ('lara1@example.com', 'オーナー'), ('lara2@example.com', 'オーナー'), ('lara3@example.com', '');
insert into auth.users (id, email) values ('b0000000-0000-4000-8000-000000000001', 'lara1@example.com'), ('b0000000-0000-4000-8000-000000000002', 'lara2@example.com'), ('b0000000-0000-4000-8000-000000000003', 'lara3@example.com');
select id as shop from public.shops order by created_at limit 1 \gset
insert into public.shops (id, name) values ('99999999-9999-4999-8999-999999999998', 'よそ');
update public.shop_members set shop_id = '99999999-9999-4999-8999-999999999998' where user_id = 'b0000000-0000-4000-8000-000000000003';

-- ===== 1 人目がおぼえさせる =====
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000001');
insert into public.lara_memories (id, shop_id, kind, text) values
  ('c0000000-0000-4000-8000-000000000001', :'shop', 'shop', '開店は 2027 年 3 月'),
  ('c0000000-0000-4000-8000-000000000002', :'shop', 'person', '深煎りが好き'),
  ('c0000000-0000-4000-8000-000000000003', :'shop', 'plan', '1 月にタルトを試作する');
select t.eq('who said it is kept', (select user_id from public.lara_memories where kind = 'shop'), 'b0000000-0000-4000-8000-000000000001'::uuid);
insert into public.lara_chat_usage (shop_id, model, rounds, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd) values (:'shop', 'm', 2, 10, 20, 30, 40, 0.123);
-- ほかの人になりすませない・よそのお店に書けない・種類と長さの決まり
select t.fails(format($$insert into public.lara_memories (shop_id, user_id, kind, text) values (%L, 'b0000000-0000-4000-8000-000000000002', 'shop', 'x')$$, :'shop'), '42501');
select t.fails($$insert into public.lara_memories (shop_id, kind, text) values ('99999999-9999-4999-8999-999999999998', 'shop', 'x')$$, '42501');
select t.fails(format($$insert into public.lara_memories (shop_id, kind, text) values (%L, 'secret', 'x')$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_memories (shop_id, kind, text) values (%L, 'shop', '  ')$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_memories (shop_id, kind, text) values (%L, 'shop', repeat('あ', 201))$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_memories (shop_id, kind, text) values (%L, 'taste', 'x')$$, :'shop'), '23514');
-- 新しいことば: 吹き出しは 1〜3 個、場面は決まったものだけ、よそのお店には書けない
insert into public.lara_lines (shop_id, say, scene) values (:'shop', array['タルト', '…まだかな'], 'evening');
select t.fails(format($$insert into public.lara_lines (shop_id, say) values (%L, array['a', 'b', 'c', 'd'])$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_lines (shop_id, say) values (%L, '{}')$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_lines (shop_id, say, scene) values (%L, array['a'], 'club')$$, :'shop'), '23514');
select t.fails($$insert into public.lara_lines (shop_id, say) values ('99999999-9999-4999-8999-999999999998', array['a'])$$, '42501');
select t.fails($$update public.lara_lines set scene = 'any'$$, '42501');
-- だれの・どのお店の、は変えられない
select t.fails($$update public.lara_memories set user_id = 'b0000000-0000-4000-8000-000000000002'$$, '42501');
select t.fails($$update public.lara_memories set shop_id = '99999999-9999-4999-8999-999999999998'$$, '42501');
-- 使った分は、直せない・消せない
select t.fails($$update public.lara_chat_usage set cost_usd = 0$$, '42501');
select t.fails($$delete from public.lara_chat_usage$$, '42501');
reset role;

-- ===== 2 人目（同じお店）: LaRa は共通なので、全部見える・直せる・忘れさせられる =====
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000002');
select t.eq('the other owner sees everything', (select string_agg(kind, ',' order by kind) from public.lara_memories), 'person,plan,shop');
select t.eq('and who said it', (select user_id from public.lara_memories where kind = 'person'), 'b0000000-0000-4000-8000-000000000001'::uuid);
update public.lara_memories set text = '開店は 2027 年 3 月 20 日' where kind = 'shop';
select t.eq('the other owner can fix a memory', (select text from public.lara_memories where kind = 'shop'), '開店は 2027 年 3 月 20 日');
delete from public.lara_memories where id = 'c0000000-0000-4000-8000-000000000003';
select t.eq('a memory can be forgotten by either', (select count(*) from public.lara_memories where kind = 'plan'), 0::bigint);
select t.eq('usage is shared in the shop', (select sum(cost_usd) from public.lara_chat_usage), 0.123::numeric);
select t.eq('new words are shared', (select say from public.lara_lines), array['タルト', '…まだかな']);
delete from public.lara_lines;
select t.eq('new words can be forgotten by either', (select count(*) from public.lara_lines), 0::bigint);
insert into public.lara_lines (shop_id, say) values (:'shop', array['ひるね日和']);
reset role;

-- ===== よそのお店の人には、何も見えない =====
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000003');
select t.eq('another shop sees no memories', (select count(*) from public.lara_memories), 0::bigint);
select t.eq('another shop sees no usage', (select count(*) from public.lara_chat_usage), 0::bigint);
select t.eq('another shop sees no words', (select count(*) from public.lara_lines), 0::bigint);
reset role;

-- ===== お客さん・ログインしていない人は、表にさわれない =====
select t.as_user('club_member', 'b0000000-0000-4000-8000-000000000001');
select t.fails($$select 1 from public.lara_memories$$, '42501');
select t.fails($$select 1 from public.lara_chat_usage$$, '42501');
select t.fails($$select 1 from public.lara_lines$$, '42501');
reset role;
select t.as_user('anon', null);
select t.fails($$select 1 from public.lara_memories$$, '42501');
select t.fails($$select 1 from public.lara_chat_usage$$, '42501');
select t.fails($$select 1 from public.lara_lines$$, '42501');
reset role;

rollback;
\o
select 'LARA ACCESS: ALL PASSED';
