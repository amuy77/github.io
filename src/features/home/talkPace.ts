/**
 * LaRa が、**自分から**言い出すことの間合い（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * はじめて開いた人には、教えたいことも知らせも、いっぺんに重なる。続けて言うと、何も頭に残らないので、間をあける。
 * - 知らせ（花壇・浜辺・テラス・木・畑・行事と夜空）: どれかを言ったら、次まで TOPIC_GAP_MS あける
 * - 案内（はじめの 1 回だけ教えること）: 知らせとの間に加えて、案内どうしは LESSON_GAP_MS あける。1 日に LESSONS_A_DAY 個まで。
 *   残りは、また来た日に（毎日ひとつずつ、できることを知っていく）。先に自分で見つけた人には、言わない
 * - 待っている案内がいくつかあるときは、LESSONS の順（はじめに知っていると楽しいものから）
 * 押したときの返事・ひとりごと・友だちとのおしゃべりは、ここでは数えない
 */
export const TOPIC_GAP_MS = 18_000, LESSON_GAP_MS = 45_000, LESSONS_A_DAY = 3
/** 案内の順番: 話す・おさんぽ・（まわせる日の）ガチャ・見まわす・つり・カタログ・はたけ・見はらし台・小島・かくれんぼ・おかしづくり・すなのお城 */
export const LESSONS = ['talk', 'out', 'gacha', 'look', 'fish', 'shell', 'farm', 'scope', 'isle', 'hide', 'sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'latte', 'clothes'] as const
export type Lesson = (typeof LESSONS)[number]

/** 言いたがっている案内は、1 秒ごとに聞いてくる。これより前に聞いたきりのものは、もう待っていない（ほかのことを始めた など） */
const WAITING_MS = 2_500
/** だれかがしゃべっていた間は、だれも聞いてこない。静かになったら、みんなが 1 回ずつ聞いてくるまで待ってから、順番を決める */
const ROUND_MS = 1_200
/** 今日いくつ教えたか（この端末で） */
export const LESSONS_KEY = 'lara.lessons'

/** 決まり（時計と記録を外から渡せるので、テストできる） */
export class TalkPace {
  private topicAt = -Infinity
  private lessonAt = -Infinity
  private waiting = new Map<Lesson, number>()
  /** 案内がさいごに聞いてきた時刻と、とぎれずに聞いてくるようになった時刻 */
  private askedAt = -Infinity
  private quietFrom = 0
  private readonly count: { read: (day: string) => number; write: (day: string, n: number) => void }
  constructor(count: { read: (day: string) => number; write: (day: string, n: number) => void }) { this.count = count }
  /** ついさっき、何か言い出したばかり（次の知らせは、まだ） */
  soon(now: number) { return now - this.topicAt < TOPIC_GAP_MS }
  /** 何かを言い出した */
  note(now: number) { this.topicAt = now }
  /** この案内を、いま言っていい？（true なら、もう言ったものとして数える） */
  lesson(l: Lesson, now: number, day: string): boolean {
    if (now - this.askedAt > ROUND_MS) this.quietFrom = now
    this.askedAt = now
    this.waiting.set(l, now)
    if (now - this.quietFrom < ROUND_MS || this.soon(now) || now - this.lessonAt < LESSON_GAP_MS) return false
    const n = this.count.read(day)
    if (n >= LESSONS_A_DAY) return false
    for (const [other, at] of this.waiting) if (now - at < WAITING_MS && LESSONS.indexOf(other) < LESSONS.indexOf(l)) return false
    this.waiting.delete(l)
    this.topicAt = this.lessonAt = now
    this.count.write(day, n + 1)
    return true
  }
}

/** その日に教えた数（この端末に覚える。読めなければ 0） */
export function readLessons(day: string): number {
  try {
    const v = JSON.parse(localStorage.getItem(LESSONS_KEY) ?? 'null') as { day?: unknown; n?: unknown } | null
    return v && v.day === day && typeof v.n === 'number' && v.n > 0 ? v.n : 0
  } catch { return 0 }
}
function writeLessons(day: string, n: number) {
  try { localStorage.setItem(LESSONS_KEY, JSON.stringify({ day, n })) } catch { /* 覚えられなければ、間をあけるだけ */ }
}

/** 画面で使うもの（開いている間ずっと 1 つ。会員証へもどって、また来ても、間は続く） */
const pace = new TalkPace({ read: readLessons, write: writeLessons })
export const topicSoon = () => pace.soon(performance.now())
export const noteTopic = () => pace.note(performance.now())
export const lessonNow = (l: Lesson, day: string) => pace.lesson(l, performance.now(), day)
