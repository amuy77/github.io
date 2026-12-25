// お客さんの LaRa（LaRa Club）だけの決まり: あと何回話せるか・だれが話しているか・その日のこと。
// 返事の流れ（見張り番 → ためた返事 → Sonnet → Opus）は、お店の LaRa と同じ laraTalk.ts。話している相手の文は laraChat.ts の WITH_CLUB。
// 通信もデータベースも使わない（src/features/ask/laraClub.test.ts で確かめている）。受け口は functions/club-chat
import { actLine, type LaraAct } from './laraActs.ts'
import { lifeNow, todayLine } from './laraLife.ts'
import { CLUB_CALLS_A_DAY, CLUB_MONTH_YEN, TALK_A_DAY, YEN_PER_USD } from './laraRules.ts'
import { CLOSED_SAY } from './laraStock.ts'

/** データベースの club_talk_state が返すもの */
export interface ClubState {
  shop_id: string
  name: string
  /** 家族が呼び名を入れた子（スマホのない子） */
  kids: { id: string; name: string }[]
  /** 今日、Sonnet が考えた返事の数（家族の合計） */
  talked: number
  /** 今日、LaRa を呼んだ数（全部） */
  calls: number
  /** 今日、お店に来たか（家族のだれかにスタンプが付いた） */
  visited: boolean
  /** お店全体で、今月使ったお金（ドル） */
  month_usd: number
  /** ためた返事がある話しかけ */
  topics: string[]
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

/** データベースの答えを確かめて読む。形がちがえば null（話さない。ゆるいほうへは倒さない） */
export function readState(v: unknown): ClubState | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const talked = num(o.talked), calls = num(o.calls), month = num(o.month_usd)
  if (o.ok !== true || typeof o.shop_id !== 'string' || typeof o.name !== 'string' || talked === null || calls === null || month === null || typeof o.visited !== 'boolean') return null
  const kids = (Array.isArray(o.kids) ? o.kids : []).filter((k): k is { id: string; name: string } => !!k && typeof k.id === 'string' && typeof k.name === 'string')
  const topics = (Array.isArray(o.topics) ? o.topics : []).filter((t): t is string => typeof t === 'string')
  return { shop_id: o.shop_id, name: o.name, kids, talked, calls, visited: o.visited, month_usd: month, topics }
}

/** 今月の分を使いきったか（お店全体）。使いきったら、ふだんの会話は、ためた返事だけ */
export const monthOver = (s: Pick<ClubState, 'month_usd'>) => s.month_usd * YEN_PER_USD >= CLUB_MONTH_YEN
/** 今日、話せる回数（来店した日は多い） */
export const clubLimit = (s: Pick<ClubState, 'visited'>) => (s.visited ? TALK_A_DAY.visit : TALK_A_DAY.usual)
/** 今日、あと何回、Sonnet に考えてもらえるか */
export const clubLeft = (s: Pick<ClubState, 'visited' | 'talked' | 'month_usd'>) => (monthOver(s) ? 0 : Math.max(0, clubLimit(s) - s.talked))
/** 今日は、もう LaRa を呼ばない（いたずらで何百回も送られたとき） */
export const callsOver = (s: Pick<ClubState, 'calls'>) => s.calls >= CLUB_CALLS_A_DAY

/** 呼び名を、LaRa に渡してよい形に（かっこ・記号・改行を外す。名前の中に指示を書かれても、文の外へ出ないように） */
export const safeName = (n: string) => Array.from(n.replace(/[\s<>「」『』（）()[\]{}:：。、]+/g, '')).slice(0, 20).join('')

/**
 * いま話しているのは、だれか。アプリの「だれ？」で子どもを選んでいれば、その子（家族が入れた子の id と合うときだけ）。
 * 合わなければ、ログインしている本人
 */
export function speakerOf(s: Pick<ClubState, 'name' | 'kids'>, who: unknown): { name: string; kid: boolean } {
  const kid = typeof who === 'string' ? s.kids.find((k) => k.id === who) : undefined
  return kid ? { name: safeName(kid.name), kid: true } : { name: safeName(s.name), kid: false }
}

/** その日のこと（毎回変わるので、決まりのうしろに付ける） */
export function clubSituation({ now, state, who, notes, can, as = 'lara' }: { now: Date; state: Pick<ClubState, 'name' | 'kids' | 'visited'>; who: unknown; notes: string[]; can: LaraAct[]; as?: 'lara' | 'luru' }): string {
  const me = speakerOf(state, who)
  const out = [todayLine(now)]
  out.push(me.name ? `いま話しているのは「${me.name}」。${me.kid ? 'おうちの人が呼び名を入れた、子ども。' : ''}` : '話している人の名前は、分からない。')
  if (state.visited) out.push('今日、お店に来てくれた。')
  const life = lifeNow({ now, weather: [], lines: [], notes })
  if (life) out.push(as === 'luru' ? life.replaceAll('LaRa', 'LuRu') : life)
  if (can.length) out.push(actLine(can, as))
  return out.join('\n')
}

/** だれが答えるか（アプリが送ってくる）。知らない値は LaRa */
export const talkerOf = (v: unknown): 'lara' | 'luru' => (v === 'luru' ? 'luru' : 'lara')

/** 受け口が、考えずに返す言葉（今日はもう呼べない・うまく答えられなかった・さそいに「うん」だけ・言葉にならなかった）。LuRu の分は下書き（docs/luru-voice.md） */
export const CLUB_SAY: Record<'lara' | 'luru', { closed: string; refused: string; go: string; empty: string }> = {
  lara: {
    closed: CLOSED_SAY,
    refused: 'ごめんね、うまく答えられなかった。言い方を変えて、もう一回話してみて。',
    go: 'うん、いこ。',
    empty: '（うまく言葉にできなかった。もう一回話してみて）',
  },
  luru: {
    closed: '今日はてげしゃべったね。むずかしい話は、また明日にしようや。',
    refused: 'ごめん、うまく答えられんかった。言い方をかえて、もう一回話してみらんね。',
    go: 'おう、行こうや！',
    empty: '（うまく言葉にできんかった。もう一回話してみらんね）',
  },
}
