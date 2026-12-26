#!/usr/bin/env node
/**
 * アプリの「データを保存する」で残したファイル（lara-backup-….json）から、無くなったデータを戻す SQL を作る。
 * ここではデータベースにさわらない（SQL を書き出すだけ）。使い方と注意は docs/restore.md
 *
 *   node scripts/restore-backup.mjs 1人目.json 2人目.json > restore.sql        … ためし（何が何件戻るかだけ分かる。何も変わらない）
 *   node scripts/restore-backup.mjs --go 1人目.json 2人目.json > restore.sql   … 本当に戻す
 *   アカウントやお店を作り直して番号が変わったとき: --user 前の番号=いまの番号 / --shop 前の番号=いまの番号（いくつでも）
 *
 * きまり: いま残っているものは、書きかえない・消さない（無くなったものだけを足す）。途中で 1 つでも失敗したら、何も変わらない。
 * 写真そのものと、お客さんの情報（club_*）は、もともとファイルに入っていない。
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * 戻す順番（先に無いと困るものから）。
 * optional: つながる先が無ければ、つながりだけ外す / needs: つながる先が無ければ、その行はあきらめる
 * same: 番号がちがっても、同じものとみなす列（作り直したアカウントには、はじめのジャンルがもう入っている）/ family: 同じ表の中の「もと」
 */
export const TABLES = {
  genres: { same: ['user_id', 'name'] },
  clip_categories: {},
  clips: { optional: { genre_id: 'genres' } },
  recipes: { optional: { genre_id: 'genres', source_clip_id: 'clips' }, family: 'family_id' },
  ingredient_prices: {},
  menu_logs: { same: ['user_id', 'log_date'] },
  menu_log_items: { needs: { menu_log_id: 'menu_logs', recipe_id: 'recipes' } },
  day_weather: {},
  ai_insights: {},
  ai_preferences: { optional: { source_job_id: 'ai_jobs' } },
  places: {},
  lara_memories: {},
  lara_lines: {},
  lara_replies: {},
  menu_items: { needs: { recipe_id: 'recipes' } },
  shop_hours: {},
  shop_days: {},
}
/** アカウント・お店の番号が入っている列と、その先 */
const OWNERS = [['user_id', 'auth.users', 'アカウント', '--user'], ['created_by', 'auth.users', 'アカウント', '--user'], ['shop_id', 'public.shops', 'お店', '--shop']]
const COLUMN = /^[a-z_][a-z0-9_]*$/

/** 中身に囲みと同じ文字があっても、そこで切れない */
const quote = (text) => { let tag = 'lara'; while (text.includes(`$${tag}$`)) tag += 'x'; return `$${tag}$${text}$${tag}$` }

export function restoreSql(files, { go = false, users = {}, shops = {} } = {}) {
  for (const f of files) {
    if (f?.app !== 'LaRa 店主ノート' || f.version !== 1) throw new Error('「データを保存する」で残したファイルではないみたい')
    const strange = Object.keys(f).filter((k) => Array.isArray(f[k]) && f[k].length && !TABLES[k])
    if (strange.length) throw new Error(`戻し方が決まっていない表があるよ: ${strange.join('・')}（scripts/restore-backup.mjs の TABLES に足してね）`)
  }
  const swap = (row) => {
    const o = { ...row }
    for (const [c] of OWNERS) { const map = c === 'shop_id' ? shops : users; if (map[o[c]]) o[c] = map[o[c]] }
    return o
  }
  const rows = Object.fromEntries(Object.keys(TABLES).map((t) => [t, files.flatMap((f) => f[t] ?? []).map(swap)]))
  const used = Object.keys(TABLES).filter((t) => rows[t].length)
  const columns = Object.fromEntries(used.map((t) => [t, [...new Set(rows[t].flatMap(Object.keys))]]))
  for (const c of Object.values(columns).flat()) if (!COLUMN.test(c)) throw new Error(`列の名前がおかしいよ: ${c}`)

  const out = [
    '-- アプリの「データを保存する」から戻す（scripts/restore-backup.mjs が作ったもの）', 'begin;',
    'create temp table restored (n serial, name text, in_file int, put_back int) on commit preserve rows;',
  ]
  for (const t of used) out.push(`create temp table b_${t} as select * from json_populate_recordset(null::public.${t}, ${quote(JSON.stringify(rows[t]))});`)

  // アカウントやお店が無いと、1 行も入らない。先に、分かる言葉で止める
  for (const t of used) for (const [col, target, what, flag] of OWNERS) if (columns[t].includes(col)) {
    out.push(`do $check$ declare x uuid; begin select b.${col} into x from b_${t} b where b.${col} is not null and not exists (select 1 from ${target} o where o.id = b.${col}) limit 1; if x is not null then raise exception 'この${what}が、いまのデータベースに無いよ: %（作り直したなら、${flag} %=いまの番号 を付けて、SQL を作り直してね）', x, x; end if; end $check$;`)
  }

  for (const t of used) {
    const { optional = {}, needs = {}, same, family } = TABLES[t]
    for (const [c, target] of Object.entries({ ...optional, ...needs })) if (columns[t].includes(c)) {
      const moved = TABLES[target]?.same && used.includes(target) ? `(select m.now_id from m_${target} m where m.old_id = b.${c}), ` : ''
      out.push(`update b_${t} b set ${c} = coalesce(${moved}(select x.id from public.${target} x where x.id = b.${c})) where b.${c} is not null;`)
    }
    const whole = Object.keys(needs).map((c) => ` and b.${c} is not null`).join('')
    if (family) out.push(`update b_${t} b set ${family} = null where b.${family} is not null and not exists (select 1 from b_${t} x where x.id = b.${family}) and not exists (select 1 from public.${t} x where x.id = b.${family});`)
    // 版のもとになったものを先に（あとの版は、もとがいないと入らない）
    const order = family ? ` order by (b.${family} is not null and b.${family} <> b.id), b.created_at` : ''
    const cols = columns[t].join(', ')
    out.push(`with r as (insert into public.${t} (${cols}) select ${cols} from b_${t} b where true${whole}${order} on conflict do nothing returning 1) insert into restored (name, in_file, put_back) select '${t}', ${rows[t].length}, count(*) from r;`)
    if (same) out.push(`create temp table m_${t} as select b.id as old_id, (select x.id from public.${t} x where x.id = b.id or (${same.map((c) => `x.${c} = b.${c}`).join(' and ')}) order by (x.id = b.id) desc limit 1) as now_id from b_${t} b;`)
  }

  if (go) out.push('commit;', 'select name as "表", in_file as "ファイルの件数", put_back as "戻した件数" from restored order by n;')
  else out.push(`do $check$ begin raise exception 'ためしただけで、何も変えていないよ。戻せる件数 → %', (select string_agg(name || ' ' || put_back || '/' || in_file, '、' order by n) from restored); end $check$;`, 'rollback;')
  return out.join('\n') + '\n'
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
function main(args) {
  const files = [], opt = { go: false, users: {}, shops: {} }
  while (args.length) {
    const a = args.shift()
    if (a === '--go') opt.go = true
    else if (a === '--user' || a === '--shop') {
      const pair = args.shift() ?? '', [from, to = ''] = pair.split('=')
      if (!UUID.test(from) || !UUID.test(to)) throw new Error(`番号の書き方がちがうよ（前の番号=いまの番号）: ${pair}`)
      opt[a === '--user' ? 'users' : 'shops'][from] = to
    } else files.push(JSON.parse(readFileSync(a, 'utf8')))
  }
  if (!files.length) throw new Error('使い方: node scripts/restore-backup.mjs [--go] [--user 前=いま] [--shop 前=いま] ファイル…')
  process.stdout.write(restoreSql(files, opt))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exit(1) }
}
