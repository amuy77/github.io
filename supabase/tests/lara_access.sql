-- LaRa がおぼえたこと（lara_memories）・使った分（lara_chat_usage）・相談のときに見るお店のノート（shop_*）の
-- 「だれが何にさわれるか」を、本物の Postgres で確かめる。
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
-- ためておいた返事: 長さ・時間・季節・始めることの決まり。直せるのは「聞いた」印だけ。よそのお店には書けない
delete from public.lara_replies; -- はじめの分は、いったん外して数える
insert into public.lara_replies (shop_id, topic, say, part, act) values (:'shop', 'おはよう', 'おはよう。', 'morning', null), (:'shop', 'おはよう', 'おはよ。', 'any', null), (:'shop', 'あそぼう', 'つりしよう。', 'any', 'fish');
select t.fails(format($$insert into public.lara_replies (shop_id, topic, say) values (%L, 'おはよう', 'おはよう。')$$, :'shop'), '23505');
select t.fails(format($$insert into public.lara_replies (shop_id, topic, say) values (%L, 'x', repeat('あ', 81))$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_replies (shop_id, topic, say, part) values (%L, 'x', 'x', 'noon')$$, :'shop'), '23514');
select t.fails(format($$insert into public.lara_replies (shop_id, topic, say, act) values (%L, 'x', 'x', 'fly')$$, :'shop'), '23514');
select t.fails($$insert into public.lara_replies (shop_id, topic, say) values ('99999999-9999-4999-8999-999999999998', 'x', 'x')$$, '42501');
select t.fails($$update public.lara_replies set say = 'x'$$, '42501');
update public.lara_replies set heard_at = now() where say = 'おはよ。';
select t.eq('topics with replies', (select string_agg(x, ',') from public.lara_reply_topics() x), 'あそぼう,おはよう');
select public.lara_topic_asked('おはよう'); select public.lara_topic_asked('おはよう'); select public.lara_topic_asked('にらめっこ');
select t.eq('asked is counted', (select string_agg(topic || asked, ',' order by topic) from public.lara_topics), 'おはよう2,にらめっこ1');
select t.fails($$select public.lara_topic_asked('  ')$$, '23514');
-- だれの・どのお店の、は変えられない
select t.fails($$update public.lara_memories set user_id = 'b0000000-0000-4000-8000-000000000002'$$, '42501');
select t.fails($$update public.lara_memories set shop_id = '99999999-9999-4999-8999-999999999998'$$, '42501');
-- 使った分は、直せない・消せない
select t.fails($$update public.lara_chat_usage set cost_usd = 0$$, '42501');
select t.fails($$delete from public.lara_chat_usage$$, '42501');
-- レシピとネタ: 1 件ずつは、ふつうのもの。もう 1 件ずつは、ほかの人には見せないもの
insert into public.genres (id, name) values ('d0000000-0000-4000-8000-000000000001', 'テスト用のジャンル');
insert into public.recipes (id, title, genre_id, notes) values
  ('d0000000-0000-4000-8000-000000000011', '秘密のソースのサンド', 'd0000000-0000-4000-8000-000000000001', '黒胡椒が合う'),
  ('d0000000-0000-4000-8000-000000000012', '誕生日のケーキ', null, '2 人目には、ないしょ');
insert into public.clips (id, type, title, note) values
  ('d0000000-0000-4000-8000-000000000021', 'photo', '日向夏のタルト', ''),
  ('d0000000-0000-4000-8000-000000000022', 'photo', '開店のサプライズ', '');
insert into public.menu_logs (id, log_date) values ('d0000000-0000-4000-8000-000000000031', '2026-12-01'), ('d0000000-0000-4000-8000-000000000032', '2026-12-20');
insert into public.menu_log_items (menu_log_id, recipe_id) values
  ('d0000000-0000-4000-8000-000000000031', 'd0000000-0000-4000-8000-000000000011'), ('d0000000-0000-4000-8000-000000000032', 'd0000000-0000-4000-8000-000000000011');
select t.eq('the writer sees their own secrets', (select count(*) from public.shop_recipes()) + (select count(*) from public.shop_clips()), 4::bigint);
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
select t.eq('stored replies are shared', (select count(*) from public.lara_replies where heard_at is not null), 1::bigint);
delete from public.lara_replies where topic = 'あそぼう';
select t.eq('a stored reply can be forgotten by either', (select string_agg(x, ',') from public.lara_reply_topics() x), 'おはよう');
select t.eq('topic counts are shared', (select sum(asked) from public.lara_topics), 3::bigint);
-- 相談のとき: 1 人目のレシピとネタが読める（ないしょ・サプライズは読めない）。だれのものかも分かる
select t.eq('LaRa reads the other owner''s recipes', (select string_agg(title, ',') from public.shop_recipes()), '秘密のソースのサンド');
select t.eq('and clips', (select string_agg(title, ',') from public.shop_clips()), '日向夏のタルト');
select t.eq('and whose they are', (select user_id from public.shop_recipes()), 'b0000000-0000-4000-8000-000000000001'::uuid);
select t.eq('and the genre name', (select g.name from public.shop_recipes() r join public.shop_genres() g on g.id = r.genre_id), 'テスト用のジャンル');
select t.eq('and the last day it was served', (select last_date from public.shop_last_served('2026-11-01')), '2026-12-20'::date);
select t.eq('but not older than asked', (select count(*) from public.shop_last_served('2026-12-21')), 0::bigint);
-- 図鑑・ネタ帳は、今まで通り自分の分だけ。人のものは直せない・消せない
select t.eq('lists stay personal', (select count(*) from public.recipes) + (select count(*) from public.clips), 0::bigint);
with u as (update public.recipes set title = 'x' returning 1), d as (delete from public.clips returning 1)
select t.eq('nothing of the other owner can be changed', (select count(*) from u) + (select count(*) from d), 0::bigint);
reset role;

-- ===== よそのお店の人には、何も見えない =====
select t.as_user('authenticated', 'b0000000-0000-4000-8000-000000000003');
select t.eq('another shop sees no memories', (select count(*) from public.lara_memories), 0::bigint);
select t.eq('another shop sees no usage', (select count(*) from public.lara_chat_usage), 0::bigint);
select t.eq('another shop sees no words', (select count(*) from public.lara_lines), 0::bigint);
select t.eq('another shop sees no replies of ours', (select count(*) from public.lara_replies where topic = 'おはよう' and source = 'daily'), 0::bigint);
select t.eq('another shop sees no topics', (select count(*) from public.lara_topics), 0::bigint);
select t.eq('another shop reads no recipes', (select count(*) from public.shop_recipes()) + (select count(*) from public.shop_clips()) + (select count(*) from public.shop_last_served('2026-01-01')), 0::bigint);
select t.eq('another shop reads no genres of ours', (select count(*) from public.shop_genres() where name = 'テスト用のジャンル'), 0::bigint);
reset role;

-- ===== お客さん・ログインしていない人は、表にさわれない =====
select t.as_user('club_member', 'b0000000-0000-4000-8000-000000000001');
select t.fails($$select 1 from public.lara_memories$$, '42501');
select t.fails($$select 1 from public.lara_chat_usage$$, '42501');
select t.fails($$select 1 from public.lara_lines$$, '42501');
select t.fails($$select 1 from public.lara_replies$$, '42501');
select t.fails($$select 1 from public.lara_topics$$, '42501');
select t.fails($$select 1 from public.lara_reply_topics()$$, '42501');
select t.fails($$select public.lara_topic_asked('x')$$, '42501');
select t.fails($$select 1 from public.shop_recipes()$$, '42501');
select t.fails($$select 1 from public.shop_clips()$$, '42501');
select t.fails($$select 1 from public.shop_genres()$$, '42501');
select t.fails($$select 1 from public.shop_last_served('2026-01-01')$$, '42501');
reset role;
select t.as_user('anon', null);
select t.fails($$select 1 from public.lara_memories$$, '42501');
select t.fails($$select 1 from public.lara_chat_usage$$, '42501');
select t.fails($$select 1 from public.lara_lines$$, '42501');
select t.fails($$select 1 from public.lara_replies$$, '42501');
select t.fails($$select 1 from public.lara_topics$$, '42501');
select t.fails($$select 1 from public.lara_reply_topics()$$, '42501');
select t.fails($$select public.lara_topic_asked('x')$$, '42501');
select t.fails($$select 1 from public.shop_recipes()$$, '42501');
select t.fails($$select 1 from public.shop_clips()$$, '42501');
select t.fails($$select 1 from public.shop_genres()$$, '42501');
select t.fails($$select 1 from public.shop_last_served('2026-01-01')$$, '42501');
reset role;

rollback;
\o
select 'LARA ACCESS: ALL PASSED';
