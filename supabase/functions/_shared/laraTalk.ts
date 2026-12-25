// LaRa の返事の流れ。お店の LaRa も、お客さんの LaRa（LaRa Club）も、これを通る。
//
//   話しかけられる
//     → 見張り番（Haiku）が見る ……………………………… 1 回 0.05 円ほど
//         あぶない・気になる話 → Opus が、じっくり答える（回数に数えない）
//         お店の相談           → Opus が、ノートを見て答える（お店のふたりだけ。数えない）
//         よくある話しかけ     → ためておいた返事（数えない）
//         そのほか             → Sonnet が考える（1 日の回数に数える）
//         回数を使いきった     → ためておいた「また明日」の返事
//   相談の画面から → 見張り番が見ているあいだに、Opus がノートを見て考えはじめる。あぶない・気になる話だったら、上と同じに
//
// 見張り番が見落としても: はっきりあぶない言葉（laraDanger.ts）なら Opus へ。答えた LaRa が気づけば <sos> を付けるので、Sonnet だったら Opus が答えなおす。
// Sonnet が答えられなかった（断られた・空だった）ときも Opus へ。Opus も答えられなかったら、電話できるところだけは必ず返す。
// 通信は create、返事の置き場は stock でもらう（src/features/ask/laraTalk.test.ts がにせものを渡す）
import { runChat, type buildRequest, type Kind, type ModelReply, type Turn, type Usage } from './laraChat.ts'
import type { Book } from './laraBook.ts'
import type { LaraAct } from './laraActs.ts'
import { mayNeedCare, soundsDangerous, soundsUrgent } from './laraDanger.ts'
import { splitSos } from './laraPersona.ts'
import { readWatch, watchRequest, type Level } from './laraRoute.ts'
import { quietReply, safeReply, WATCH_MODEL, type Model } from './laraRules.ts'
import { CLOSED_SAY, CLOSED_TOPIC } from './laraStock.ts'

/** 返事の出どころ。stock = ためた返事、closed = 今日の分を使いきった、talk = Sonnet、care = 気になる話の Opus、work = お店の相談の Opus */
export type Via = 'stock' | 'closed' | 'talk' | 'care' | 'work'
type Request = ReturnType<typeof buildRequest>
export interface TalkOut {
  via: Via; level: Level; raw: string; refused: boolean
  /** ためた返事についていた、いっしょに始めること */
  act?: LaraAct | null
  /** この話しかけの名前（ためた返事を増やす目安に、回数だけ数える） */
  topic: string | null
  /** 使ったモデルと、使った分（使った順） */
  used: { model: Model; usage: Usage }[]
}

export async function laraTalk({ turns, work, shop = true, quiet = false, topics, left, ready, create, stock, closedSay = CLOSED_SAY }: {
  turns: Turn[]
  /** 相談の画面から: お店の相談として答える（あぶない・気になる話でなければ） */
  work: boolean
  /** お店の相談（ノートを見て答える）があるか。お客さんの LaRa には無い: 見張り番が「お店の相談」と見ても、ふつうの話として答える */
  shop?: boolean
  /** 今日の分を話しおわって、ためた返事も無いときに言う言葉（LuRu が答えるときは、LuRu の言い方） */
  closedSay?: string
  /** お客さんの LaRa: つらい話・あぶない話（見立て 2 以上）には、考えた返事ではなく、決まった言葉で返す（laraRules.ts の quietReply） */
  quiet?: boolean
  topics: string[]
  /** 今日、あと何回話せるか */
  left: number
  /** 考えるときの材料（ノート・覚えていること・その日のこと）。ためた返事で済むときは待たない */
  ready: () => Promise<{ book: Book; request: (kind: Kind, note?: string) => Request }>
  create: (params: unknown) => Promise<ModelReply>
  stock: (topic: string, force: boolean) => Promise<{ say: string; act: LaraAct | null } | null>
}): Promise<TalkOut> {
  const used: TalkOut['used'] = []
  const ask = async (kind: Kind, note?: string) => {
    const { book, request } = await ready()
    const req = request(kind, note)
    const r = await runChat({ request: req, book, create })
    used.push({ model: req.model, usage: r.usage })
    return r
  }
  const said = turns.at(-1)!.content
  // 相談の画面から: 待たせないように、見張り番が見ているあいだに考えはじめる
  const working = work ? ask('work').then((r) => () => r, (e: unknown) => () => { throw e }) : null

  // 1) 見張り番
  const seen = await watch({ turns, topics, create, used })

  // 2) 気になる話。見張り番が見られなかったときも、こちら
  const care = async (level: Level): Promise<TalkOut> => {
    const fixed = (l: Level): TalkOut => ({ via: 'care', level: l, raw: quietReply(l, turns.filter((t) => t.role === 'user').length), refused: false, topic: null, used })
    if (quiet && level >= 2) return fixed(level)
    try {
      const r = await ask('care', seen ? `見張り番の見立て: level ${level}（${WORDS[level]}）。` : undefined)
      const { text, sos } = splitSos(r.raw)
      const worst = Math.max(level, sos) as Level
      // 答えが止まってしまったら、決まった文だけは必ず返す（なんでもない話だと分かっているときだけ、「言い方を変えて」で返す）
      if ((r.refused || !text) && (worst > 0 || !seen || mayNeedCare(said))) return { via: 'care', level: worst < 2 ? 3 : worst, raw: safeReply(), refused: false, topic: null, used }
      // お客さんの LaRa: 答えているうちに、あぶない話だと気づいたときも、決まった言葉で
      if (quiet && worst >= 2) return fixed(worst)
      // ここに来た話は、少なくとも「気になる」（1）あつかい: LaRa のひとりごとにしない
      return { via: 'care', level: Math.max(worst, 1) as Level, raw: text, refused: r.refused, topic: null, used }
    } catch (e) {
      if (level < 2 && !soundsUrgent(said)) throw e
      console.error('care failed, safe reply sent', e instanceof Error ? e.name : 'unknown')
      return { via: 'care', level: level < 2 ? 3 : level, raw: safeReply(), refused: false, topic: null, used }
    }
  }
  // 相談の画面で、見張り番が見られなかっただけなら、言葉で見る（電波がわるいたびに、相談できなくならないように）
  if (working && (seen ? seen.level === 0 : !mayNeedCare(said)) && !soundsDangerous(said)) {
    const r = (await working)()
    return { via: 'work', level: 0, topic: null, used, ...r }
  }
  if (!seen) return care(0)
  if (seen.level > 0 || soundsDangerous(said)) return care(seen.level)
  if (seen.kind === 'work' && shop) return { via: 'work', level: 0, topic: null, used, ...(await ask('work')) }

  // 3) よくある話しかけ・今日の分を使いきったとき
  const topic = seen.topic ?? seen.common
  if (seen.topic) {
    const r = await stock(seen.topic, left <= 0)
    if (r) return { via: 'stock', level: 0, raw: r.say, act: r.act, refused: false, topic, used }
  }
  if (left <= 0) {
    const r = await stock(CLOSED_TOPIC, true)
    return { via: 'closed', level: 0, raw: r?.say ?? closedSay, refused: false, topic, used }
  }

  // 4) Sonnet が考える。あぶない話だと気づいたら、Opus が答えなおす
  const r = await ask('talk')
  const { text, sos } = splitSos(r.raw)
  if (sos || r.refused || !text) return care(sos)
  return { via: 'talk', level: 0, raw: text, refused: false, topic, used }
}

const WORDS: Record<Level, string> = { 0: 'ふつう', 1: '気になる', 2: '家の外の人のことで、あぶないかもしれない', 3: '命や体があぶないかもしれない' }

/** 見張り番に見てもらう。答えが無い・読めない・つながらないときは null */
async function watch({ turns, topics, create, used }: { turns: Turn[]; topics: string[]; create: (p: unknown) => Promise<ModelReply>; used: TalkOut['used'] }) {
  try {
    const res = await create(watchRequest(turns, topics))
    const u = res.usage
    used.push({ model: WATCH_MODEL, usage: { rounds: 1, input: u.input_tokens, output: u.output_tokens, cache_write: u.cache_creation_input_tokens ?? 0, cache_read: u.cache_read_input_tokens ?? 0 } })
    if (res.stop_reason !== 'end_turn') return null
    return readWatch(res.content.map((b) => (b.type === 'text' ? b.text ?? '' : '')).join(''), topics)
  } catch (e) {
    console.error('watch failed', e instanceof Error ? e.name : 'unknown')
    return null
  }
}
