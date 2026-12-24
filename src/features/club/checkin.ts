import { getSupabase } from '@/lib/supabase/client'
import type { ClubCheckinResult, ClubRewardResult, ClubUndoResult } from '@/lib/supabase/database.types'
import { CARD_SIZE } from '@/club/stamps'

/** 読んだ会員のいまのようす。rewards: まだ渡していないごほうびの数 / rewardCard: つぎに渡すのは、何枚目のカードの分か / family: 家族で 1 枚のカード */
export type Member = { name: string; memberNo: number; stamps: number; rewards: number; rewardCard: number | null; family?: true }

/** スタンプを押そうとした・ごほうびを渡した結果（画面に出す形）。card: 渡した（取り消した）のは、何枚目のカードの分か */
export type CheckinOutcome =
  | ({ kind: 'stamped' | 'already' | 'undone' | 'nothing' } & Member)
  | ({ kind: 'given' | 'taken_back' | 'not_given'; card: number } & Member)
  | { kind: 'not_yet' | 'expired' | 'no_member' | 'bad_code' | 'not_card' | 'not_ready' | 'not_staff' | 'offline' | 'failed' }

type Reply = { member_no: number; name: string | null; stamps: number; rewards?: number; reward_card?: number | null; family?: boolean }
const memberOf = (r: Reply): Member => ({ name: r.name ?? '', memberNo: r.member_no, stamps: r.stamps, rewards: r.rewards ?? 0, rewardCard: r.reward_card ?? null, ...(r.family ? { family: true as const } : {}) })

/** データベースの返事（club_checkin）を、画面に出す形に */
export function outcomeOfResult(r: ClubCheckinResult | null | undefined): CheckinOutcome {
  if (!r || typeof r !== 'object') return { kind: 'failed' }
  if (r.ok) return { kind: r.already ? 'already' : 'stamped', ...memberOf(r) }
  return r.reason === 'expired' || r.reason === 'no_member' || r.reason === 'bad_code' ? { kind: r.reason } : { kind: 'failed' }
}

/** データベースの返事（club_checkin_undo）を、画面に出す形に。今日の分が無かったとき（もう消えていた・日付が変わった）は nothing */
export function outcomeOfUndo(r: ClubUndoResult | null | undefined): CheckinOutcome {
  if (!r || typeof r !== 'object') return { kind: 'failed' }
  if (r.ok) return { kind: r.removed ? 'undone' : 'nothing', ...memberOf(r) }
  return r.reason === 'no_member' ? { kind: 'no_member' } : { kind: 'failed' }
}

/** データベースの返事（club_reward_give）を、画面に出す形に。もう印がついていたとき（電波が切れて 2 回押した など）も「渡した」 */
export function outcomeOfGive(card: number, r: ClubRewardResult | null | undefined): CheckinOutcome {
  if (!r || typeof r !== 'object') return { kind: 'failed' }
  if (r.ok) return { kind: 'given', card, ...memberOf(r) }
  return r.reason === 'no_member' || r.reason === 'not_yet' ? { kind: r.reason } : { kind: 'failed' }
}

/** データベースの返事（club_reward_undo）を、画面に出す形に。今日つけた印が無かったときは not_given */
export function outcomeOfTakeBack(card: number, r: ClubRewardResult | null | undefined): CheckinOutcome {
  if (!r || typeof r !== 'object') return { kind: 'failed' }
  if (r.ok) return { kind: r.changed ? 'taken_back' : 'not_given', card, ...memberOf(r) }
  return r.reason === 'no_member' ? { kind: 'no_member' } : { kind: 'failed' }
}

/** うまくいかなかったわけを、画面に出す形に */
export function outcomeOfError(e: { code?: string; message?: string } | null | undefined, online = true): CheckinOutcome {
  const code = e?.code ?? ''
  const msg = e?.message ?? ''
  if (!online || /fetch|network|load failed|timeout/i.test(msg)) return { kind: 'offline' }
  // 関数がまだ無い（データベースの用意がまだ）
  if (code === 'PGRST202' || code === '42883' || /could not find the function/i.test(msg)) return { kind: 'not_ready' }
  // お店のメンバーではない
  if (code === '42501' || /staff only|permission denied/i.test(msg)) return { kind: 'not_staff' }
  return { kind: 'failed' }
}

const who = (o: { name: string; memberNo: number }) => (o.name ? `${o.name} さん` : `No. ${o.memberNo} の会員さん`)

/** 結果を LaRa の言葉に。good = 押せた、info = 押さなくてよかった、warn = 押せなかった */
export function outcomeText(o: CheckinOutcome): { tone: 'good' | 'info' | 'warn'; title: string; body: string } {
  switch (o.kind) {
    case 'stamped': return { tone: 'good', title: `${who(o)}に、スタンプを押したよ`, body: `${o.family ? '家族のカードだよ。' : ''}${o.stamps % CARD_SIZE === 0 ? `これで ${o.stamps} 個。カードがいっぱいになったよ！` : `これで ${o.stamps} 個だよ。`}` }
    // 家族のだれかが、先に押してもらっていることがある
    case 'already': return o.family ? { tone: 'info', title: `${who(o)}の家族のカードは、今日はもう押してあるよ`, body: `スタンプは、家族で 1 日 1 個。いま ${o.stamps} 個だよ。` } : { tone: 'info', title: `${who(o)}は、今日はもう押してあるよ`, body: `スタンプは 1 日 1 個。いま ${o.stamps} 個だよ。` }
    case 'undone': return { tone: 'info', title: '今日のスタンプを取り消したよ', body: `${who(o)}は、いま ${o.stamps} 個だよ。押しなおすときは、もう一度読んでね。` }
    case 'nothing': return { tone: 'info', title: '今日のスタンプは、もう無いみたい', body: `${who(o)}は、いま ${o.stamps} 個だよ。取り消せるのは、今日押した分だけなんだ。` }
    case 'given': return { tone: 'good', title: `${who(o)}に、ごほうびを渡したよ`, body: o.rewards > 0 ? `あと ${o.rewards} つ、残ってるよ。` : 'カード 1 枚分、おめでとうだね。' }
    case 'taken_back': return { tone: 'info', title: '渡した印を取り消したよ', body: `${who(o)}のごほうびは、いま ${o.rewards} つ残ってるよ。` }
    case 'not_given': return { tone: 'info', title: '渡した印は、もう無いみたい', body: '取り消せるのは、今日つけた印だけなんだ。' }
    case 'not_yet': return { tone: 'warn', title: 'ごほうびは、まだみたい', body: '会員証を、もう一度読んでみてね。' }
    case 'expired': return { tone: 'warn', title: '数字が古いか、ちがうみたい', body: '会員証の数字は 30 秒ごとに変わるよ。いまの画面を、もう一度見せてもらってね。' }
    case 'no_member': return { tone: 'warn', title: 'この会員番号は見つからなかったよ', body: '会員番号を、もう一度たしかめてね。' }
    case 'bad_code': return { tone: 'warn', title: '会員番号と 6 けたの数字を入れてね', body: '会員証の QR の下に出ている数字だよ（例: 1001-123 456）。' }
    case 'not_card': return { tone: 'warn', title: 'LaRa Club の会員証じゃないみたい', body: 'お客さんに、LaRa Club の会員証の画面を出してもらってね。' }
    case 'not_ready': return { tone: 'warn', title: 'まだ準備中だよ', body: 'データベースの用意（SQL の実行）がまだみたい。' }
    case 'not_staff': return { tone: 'warn', title: 'お店のメンバーだけが押せるよ', body: 'お店のメンバーのアカウントでログインしてね。' }
    case 'offline': return { tone: 'warn', title: 'つながらないみたい', body: '電波のいいところで、もう一度ためしてね。' }
    default: return { tone: 'warn', title: 'うまくいかなかったみたい', body: 'もう一度ためしてね。' }
  }
}

const online = () => typeof navigator === 'undefined' || navigator.onLine
/** データベースの関数を呼んで、画面に出す形にする */
async function call(run: () => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>, read: (data: unknown) => CheckinOutcome): Promise<CheckinOutcome> {
  try {
    const { data, error } = await run()
    return error ? outcomeOfError(error, online()) : read(data)
  } catch (e) {
    return outcomeOfError({ message: e instanceof Error ? e.message : '' }, online())
  }
}

/** スタンプを押す（データベースが会員証の数字を確かめて、今日の分を 1 個だけ足す） */
export const checkin = (memberNo: number, code: string) =>
  call(async () => getSupabase().rpc('club_checkin', { p_member_no: memberNo, p_code: code }), (d) => outcomeOfResult(d as ClubCheckinResult))

/** 押しまちがえたスタンプを取り消す（今日の 1 個だけ。前の日までの分は消えない） */
export const undoCheckin = (memberNo: number) =>
  call(async () => getSupabase().rpc('club_checkin_undo', { p_member_no: memberNo }), (d) => outcomeOfUndo(d as ClubUndoResult))

/** ごほうびを渡した印をつける（card: 何枚目のカードの分か。同じカードの分は、2 回押しても 1 つ） */
export const giveReward = (memberNo: number, card: number) =>
  call(async () => getSupabase().rpc('club_reward_give', { p_member_no: memberNo, p_card_no: card }), (d) => outcomeOfGive(card, d as ClubRewardResult))

/** 渡した印を取り消す（今日つけた分だけ） */
export const takeBackReward = (memberNo: number, card: number) =>
  call(async () => getSupabase().rpc('club_reward_undo', { p_member_no: memberNo, p_card_no: card }), (d) => outcomeOfTakeBack(card, d as ClubRewardResult))
