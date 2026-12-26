/**
 * 「データを保存する」のファイルから、本当に元どおりに戻せるかを、本物の Postgres で通しで確かめる（本番にはさわらない）。
 *   使い方: scripts/db-check.sh の最後に流れる（検証用のデータベース lara_test に、マイグレーションを全部当てたあと）
 * 入れる → 2 人それぞれが保存する（アプリと同じ役割・同じ見える範囲で読む）→ 全部消す → 戻す → くらべる
 */
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { restoreSql, TABLES } from '../../scripts/restore-backup.mjs'

const args = ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', 'lara_test']
function psql(sql) {
  const r = process.env.PGHOST ? spawnSync('psql', args, { input: sql, encoding: 'utf8' }) : spawnSync('su', ['postgres', '-c', `psql ${args.join(' ')}`], { input: sql, encoding: 'utf8' })
  return { ok: r.status === 0, out: r.stdout, err: r.stderr }
}
const must = (sql) => { const r = psql(sql); assert.ok(r.ok, r.err); return r.out }

const A = 'c0000000-0000-4000-8000-000000000001', B = 'c0000000-0000-4000-8000-000000000002', B2 = 'c0000000-0000-4000-8000-000000000003'
const names = Object.keys(TABLES)
/** アプリの「データを保存する」と同じ見え方で読む */
function save(uid) {
  const json = must(`begin; select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true) \\g /dev/null
set local role authenticated;
select json_build_object('app', 'LaRa 店主ノート', 'version', 1, ${names.map((t) => `'${t}', (select coalesce(json_agg(x order by x.created_at, x::text), '[]') from public.${t} x)`).join(', ')});
rollback;`)
  return JSON.parse(json.trim())
}
const count = (f) => Object.fromEntries(names.map((t) => [t, f[t].length]))
const byText = (rows) => rows.map((r) => JSON.stringify(r)).sort()

// ===== 用意: 同じお店の 2 人。どの表にも 1 行以上入れる =====
must(`
insert into public.allowed_emails (email, note) values ('back1@example.com', ''), ('back2@example.com', '');
insert into auth.users (id, email) values ('${A}', 'back1@example.com'), ('${B}', 'back2@example.com');
`)
const shop = must(`select shop_id from public.shop_members where user_id = '${A}';`).trim()
for (const [n, u] of [[1, A], [2, B]]) must(`
insert into public.genres (user_id, name, sort_order, emoji) values ('${u}', 'ためしの棚', 99, '🍰');
insert into public.clips (id, user_id, type, title, note, images, tags, genre_id, rating, created_at, updated_at)
  select 'c1000000-0000-4000-8000-00000000000${n}', '${u}', 'note', '「"$lara$" と '' と \\ 」', E'1 行目\\n2 行目', '{}', '{レモン,"カンマ, 入り"}', g.id, 2, '2026-10-01 00:00+09', '2026-10-02 00:00+09' from public.genres g where g.user_id = '${u}' and g.name = 'ためしの棚';
insert into public.recipes (id, user_id, title, genre_id, ingredients, steps, notes, source_clip_id, status, created_at, updated_at, price)
  select 'c2000000-0000-4000-8000-00000000000${n}', '${u}', 'レモンケーキ', g.id, '[{"name":"バター","amount":"100","unit":"g"}]', '[{"text":"まぜる"}]', 'ひみつ', 'c1000000-0000-4000-8000-00000000000${n}', 'published', '2026-10-05 00:00+09', '2026-10-06 00:00+09', 480 from public.genres g where g.user_id = '${u}' and g.name = 'ためしの棚';
-- もとより前の日付の版（ならびが逆でも、もとが先に入ること）
insert into public.recipes (id, user_id, title, ingredients, steps, status, created_at, family_id, variant_label)
  values ('c2000000-0000-4000-8000-00000000001${n}', '${u}', 'レモンケーキ', '[]', '[]', 'draft', '2026-10-01 00:00+09', 'c2000000-0000-4000-8000-00000000000${n}', '2 回目');
insert into public.clip_categories (user_id, key, name) values ('${u}', 'tameshi', 'ためし');
insert into public.ingredient_prices (user_id, name, buy_amount, buy_unit, buy_price) values ('${u}', 'バター', 450, 'g', 980);
insert into public.menu_logs (id, user_id, log_date, note) values ('c3000000-0000-4000-8000-00000000000${n}', '${u}', '2026-11-01', '晴れ');
insert into public.menu_log_items (user_id, menu_log_id, recipe_id, sold_count) values ('${u}', 'c3000000-0000-4000-8000-00000000000${n}', 'c2000000-0000-4000-8000-00000000000${n}', 7);
insert into public.places (user_id, name) values ('${u}', 'よそのケーキ屋さん');
insert into public.lara_memories (shop_id, user_id, kind, text) select '${shop}', '${u}', k, 'おぼえたこと' from (select 'shop' as k) k;
`)
// 列の決まりが細かい表は、いまある列だけで 1 行ずつ
must(`
insert into public.day_weather (user_id, day, place, sky, summary) values ('${A}', '2026-11-01', '宮崎市', 'clear', '晴れ');
insert into public.ai_insights (user_id, week_start, insights) values ('${A}', '2026-10-26', '[]');
insert into public.ai_preferences (user_id, rule) values ('${A}', '分量は g で');
insert into public.lara_lines (shop_id, say, scene, source) values ('${shop}', '{きょうは,なみがしずか}', 'any', 'daily');
insert into public.menu_items (shop_id, recipe_id, name, blurb, price, section, allergens, visible, sort, created_by) values ('${shop}', 'c2000000-0000-4000-8000-000000000001', 'レモンケーキ', 'さわやか', 480, 'sweets', '{milk,egg}', true, 1, '${A}');
insert into public.shop_hours (shop_id, week, since, note) values ('${shop}', '[null,{"o":"10:00","c":"18:00"},null,null,null,null,null]', '2027-04-10', 'ラストオーダーは 17:30');
insert into public.shop_days (shop_id, kind, day, last_day, title) values ('${shop}', 'closed', '2027-05-06', '2027-05-07', '連休のお休み');
`)
const a = save(A), b = save(B)
for (const t of names) assert.ok(a[t].length + b[t].length > 0, `${t} に、ためしの行が入っていない`)

// ===== 全部消えた =====
const wipe = `begin; ${[...names].reverse().map((t) => `delete from public.${t};`).join(' ')} commit;`
must(wipe)
assert.equal(Object.values(count(save(A))).reduce((x, y) => x + y), 0)

// ためし: 件数だけ分かって、何も入らない
const dry = psql(restoreSql([a, b]))
assert.ok(!dry.ok); assert.match(dry.err, /ためしただけで、何も変えていないよ.*recipes 4\/4/)
assert.equal(save(A).recipes.length, 0)

// 本当に戻す: 1 行も、1 文字もちがわない（作った日・直した日も）
must(restoreSql([a, b], { go: true }))
for (const [was, now] of [[a, save(A)], [b, save(B)]]) for (const t of names) assert.deepEqual(byText(now[t]), byText(was[t]), `${t} が、元どおりではない`)

// ===== もう一度流しても増えない・いまの中身を書きかえない =====
must(`update public.recipes set title = 'あとで直した名前' where id = 'c2000000-0000-4000-8000-000000000001';`)
const again = must(restoreSql([a, b], { go: true }))
for (const line of again.trim().split('\n')) assert.match(line, /\|0$/, `もう一度流したら増えた: ${line}`)
assert.ok(save(A).recipes.some((r) => r.title === 'あとで直した名前'))
assert.deepEqual(count(save(A)), count(a))

// ===== 1 人のアカウントごと消えて、作り直した（番号が変わり、はじめのジャンルはもう入っている）=====
must(`delete from auth.users where id = '${B}'; insert into auth.users (id, email) values ('${B2}', 'back2@example.com'); insert into public.genres (user_id, name) values ('${B2}', 'ためしの棚');`)
const lost = psql(restoreSql([b], { go: true }))
assert.ok(!lost.ok); assert.match(lost.err, new RegExp(`このアカウントが、いまのデータベースに無いよ: ${B}`))
assert.equal(save(B2).recipes.length, 0)
must(restoreSql([b], { go: true, users: { [B]: B2 } }))
const moved = save(B2)
assert.deepEqual(count(moved), count(b))
assert.ok(moved.recipes.every((r) => r.user_id === B2))
const shelf = moved.genres.find((g) => g.name === 'ためしの棚')
assert.equal(moved.recipes.find((r) => r.id === 'c2000000-0000-4000-8000-000000000002').genre_id, shelf.id)   // いまの棚につながる
assert.equal(moved.menu_log_items.length, 1)

console.log('RESTORE: ALL PASSED')
