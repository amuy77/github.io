import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabase, publicPhotoUrl } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { today } from '@/lib/dates'
import { isMissingTable } from '@/features/publicMenu/api'

/**
 * バックアップに入れる表。順番が決まる列で並べる（1000 行ずつ読むので、同じ時刻の行が、読みとばされたり 2 回入ったりしないように）。
 * 新しい表を足したら、ここにも足す（足し忘れは backup.test.ts が見つける）
 */
export const BACKUP_TABLES = {
  genres: ['sort_order', 'id'], clip_categories: ['sort_order', 'id'], clips: ['created_at', 'id'], recipes: ['created_at', 'id'], ingredient_prices: ['name', 'id'],
  menu_items: ['section', 'sort', 'id'], shop_hours: ['shop_id'], shop_days: ['day', 'id'], menu_logs: ['log_date', 'id'], menu_log_items: ['created_at', 'id'], day_weather: ['day', 'user_id'], ai_insights: ['week_start', 'id'],
  ai_preferences: ['created_at', 'id'], lara_memories: ['created_at', 'id'], lara_lines: ['created_at', 'id'], lara_replies: ['created_at', 'id'], places: ['created_at', 'id'],
} as const
/** わざと入れない表と、そのわけ */
export const NOT_IN_BACKUP: Record<string, string> = {
  shop_play: 'LaRa の島で遊んだ記録（スマホにも同じものがあって、つながると合わさる）', allowed_emails: 'ログインできる人の一覧（管理の表）', shops: 'お店の名前だけ', shop_members: 'だれがお店の人か（管理の表）',
  ai_jobs: '読み取りの順番待ち（終わったものは、ネタ帳やレシピに入っている）', ai_worker_wakes: '裏方の記録', push_subscriptions: 'お知らせの宛先（端末ごと）', push_log: 'お知らせの記録',
  lara_chat_usage: '話した分の費用の記録', lara_topics: '返事の題名の一覧（SQL で入れたもの）',
  club_signup_tickets: '登録の通行証（数分で消える）', club_members: 'お客さんの情報（スマホに書き出さない）', club_member_secrets: 'お客さんの情報（スマホに書き出さない）',
  club_visits: 'お客さんの情報（スマホに書き出さない）', club_play: 'お客さんの情報（スマホに書き出さない）', club_trees: 'スタンプの合計だけの表（LaRa の木。お客さんの来店とひとまとまり）',
  club_rewards: 'お客さんの情報（スマホに書き出さない）', club_families: 'お客さんの情報（スマホに書き出さない）', club_family_play: 'お客さんの遊びの記録（スマホに書き出さない）', club_kids: 'お客さんの情報（スマホに書き出さない）', club_family_codes: '家族の合言葉（10 分で消える）', club_family_tries: '合言葉をまちがえた回数',
  club_talk_usage: 'お客さんが話した分の費用の記録（スマホに書き出さない）', club_reply_heard: 'お客さんが、もう聞いた返事の印（スマホに書き出さない）', club_talk_alerts: '上限の知らせを、もう送ったかの印（スマホに書き出さない）', club_taste_share: 'お客さんが「お店の人に教える」を選んだ印（スマホに書き出さない）',
  club_friends: 'お客さんどうしの友だちのつながり（お店の人にも見せない。スマホに書き出さない）', club_friend_codes: '友だちの合言葉（10 分で消える）', club_friend_tries: '合言葉をまちがえた回数', club_friend_notes: '友だちにあずけた伝言（言葉の番号だけ。お店の人にも見せない）', club_friend_shows: '「今いるよ」「行くよ」を見せる友だちの印', club_friend_signs: '出している「今いるよ」「行くよ」（時間がたつと消える）',
  luru_replies: 'LuRu のためた返事（もとは migrations にある。スマホに書き出さない）', club_luru_heard: 'お客さんが、もう聞いた LuRu の返事の印（スマホに書き出さない）',
}

/** 1 つの表を全部。まだ無い表（SQL を流す前）は空で入れる。読めなかったときは、足りないまま保存せずに止める */
async function readAll(table: keyof typeof BACKUP_TABLES): Promise<unknown[]> {
  // 列の型は表ごとに違うので、名前だけで読む
  let q = (getSupabase() as unknown as SupabaseClient).from(table).select('*')
  for (const col of BACKUP_TABLES[table]) q = q.order(col)
  try { return await fetchAll(q) } catch (e) { if (isMissingTable(e as { code?: string })) return []; throw e }
}

/**
 * お店のデータを 1 つの JSON にまとめる（ネタ帳・レシピ・仕入れ値・お客さんのメニュー・お店のカレンダー・記録と天気・ふりかえり・LaRa が覚えたこと・お気に入りのお店 など）。
 * 写真そのものは入れない（公開 URL を添える）。Supabase に何かあっても手元に残るように
 */
export async function buildBackup(): Promise<{ filename: string; json: string }> {
  const tables = Object.keys(BACKUP_TABLES) as (keyof typeof BACKUP_TABLES)[]
  const rows = await Promise.all(tables.map(readAll))
  const data = {
    app: 'LaRa 店主ノート', version: 1, exported_at: new Date().toISOString(),
    photo_base_url: publicPhotoUrl(''),
    ...Object.fromEntries(tables.map((t, i) => [t, rows[i]])),
  }
  return { filename: `lara-backup-${today()}.json`, json: JSON.stringify(data, null, 1) }
}

const LAST = 'lara.backup'
/** この端末で前に保存した日（YYYY-MM-DD）。まだなら null */
export function lastBackup(): string | null {
  try { const v = localStorage.getItem(LAST); return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null } catch { return null }
}
/** 今日保存した、と覚える */
export function rememberBackup(): string {
  const d = today()
  try { localStorage.setItem(LAST, d) } catch { /* 覚えられない端末では、出ないだけ */ }
  return d
}
