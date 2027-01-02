import type { LaraAct } from './acts'

// LaRa のほうから「つり、しない？」とさそう。吹き出しに「いいよ！」「あとでね」が付いて、ひと押しで本当に始まる。
// 義務にしない: たまにだけ・断られたらしばらく言わない・返事をしなくても何も減らない（吹き出しが消えるだけ）

/** 1 日にさそう回数・さそったあと / 「あとでね」のあとに、次にさそうまであける時間 */
export const ASK_PER_DAY = 4
export const ASK_GAP = 8 * 60_000
export const ASK_REST = 60 * 60_000
/** さそいの吹き出しを出しておく時間（返事のボタンを押せるように、ふつうのひとことより長く） */
export const ASK_MS = 12_000

/** さそった記録（この端末だけ）。rest: この時刻までは、さそわない */
export interface AskBook { day: string; n: number; rest: number; last: LaraAct | null }

const ACTS: LaraAct[] = ['outside', 'inside', 'fish', 'sky', 'treasure', 'friend', 'dance', 'ball', 'farm', 'lookout', 'isle', 'hide', 'sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'latte', 'clothes']
export function readAsk(key: string): AskBook {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<AskBook> | null
    return { day: typeof v?.day === 'string' ? v.day : '', n: Number(v?.n) || 0, rest: Number(v?.rest) || 0, last: ACTS.find((a) => a === v?.last) ?? null }
  } catch { return { day: '', n: 0, rest: 0, last: null } }
}
const write = (key: string, b: AskBook) => { try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* private mode */ } }

/** いま、さそっていいか */
export const mayAsk = (b: AskBook, day: string, now: number) => (b.day === day ? b.n < ASK_PER_DAY : true) && now >= b.rest
/** さそった */
export function noteAsk(key: string, act: LaraAct, day: string, now: number) {
  const b = readAsk(key)
  write(key, { day, n: (b.day === day ? b.n : 0) + 1, rest: now + ASK_GAP, last: act })
}
/** 「あとでね」と言われた: しばらくそっとしておく */
export function noteAskNo(key: string, now: number) { write(key, { ...readAsk(key), rest: now + ASK_REST }) }

/**
 * 何にさそうか。いまできること（can）の中から、時間と天気に合うものを選びやすく。前と同じことは続けてさそわない。
 * 雨・雪の日は外のことにさそわず（中でボール）、夜は星、暗くなったら「おうち入ろっか」
 */
export function pickAsk(can: readonly LaraAct[], at: { hour: number; wet: boolean; last: LaraAct | null }, r: () => number = Math.random): LaraAct | null {
  const { hour, wet, last } = at, dark = hour >= 19 || hour < 6
  const w: Record<LaraAct, number> = {
    sky: wet ? 0 : 5, treasure: wet || dark ? 0 : 3, fish: wet ? 0 : 3, outside: wet || dark ? 0 : 3, friend: 1.5, dance: 1.5, farm: wet || dark ? 0 : 1.5, lookout: wet || dark ? 0 : 1.5, isle: wet || dark ? 0 : 2, hide: wet || dark ? 0 : 2, sweets: wet ? 3 : 2, castle: wet || dark ? 0 : 2, stars: wet ? 0 : 2, tunes: wet || dark ? 0 : 2, kites: wet || dark ? 0 : 2, rolls: wet || dark ? 0 : 2, latte: wet ? 3 : 2, clothes: wet || dark ? 0 : 2, ball: wet ? 4 : 2.5, inside: wet ? 4 : dark ? 2 : 0,
  }
  const list = can.filter((a) => w[a] > 0 && a !== last)
  let x = r() * list.reduce((s, a) => s + w[a], 0)
  for (const a of list) { x -= w[a]; if (x < 0) return a }
  return list.at(-1) ?? null
}

/** LaRa のさそいへの、文字での返事。はっきりしない言葉は null（いつもの返事へ） */
export function answerOf(input: string): boolean | null {
  const t = input.trim().toLowerCase().normalize('NFKC').replace(/[\s\p{P}\p{S}ー〜]+/gu, '')
  if (/^(うん|うんうん|いいよ|いいね|いいねえ|いいよお|おっけ|おけ|ok|okay|はい|もちろん|ぜひ|やろ|やろう|しよ|しよう|いこ|いこう|行こ|行こう|見よ|見よう|みよう|いく|行く|やる|する|見る|みる|見たい|みたい|したい|やりたい|行きたい|いきたい|呼ぼう|よぼう|呼んで|よんで|さがそう|探そう)(うん|いいよ|いいね|やろう|しよう|いこう|行こう|見よう|見せて|よ|ね)?$/.test(t)) return true
  if (/^(ううん|いや|いやだ|やだ|あとで|後で|またあとで|また今度|またこんど|今度|こんど|今はいい|いまはいい|今は無理|いまはむり|むり|無理|やめとく|やめておく|だめ|ごめん)(ね|ねえ|な|かな|ごめん|にして|にしよう|あとで|また今度|またこんど)*$/.test(t)) return false
  return null
}
