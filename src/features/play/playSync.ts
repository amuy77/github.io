import { isPlay, joinBase, mergePlay, newMark, PARTS, same, samePlay, settle, stampBy, type PlayData, type PlayMark, type PlayPart } from './playBook'

/** サーバーの 1 行。save は「rev が読んだときのままなら書く」。先にだれかが書いていたら false */
export interface PlayStore {
  load(): Promise<{ data: unknown; rev: number } | null>
  save(data: PlayData, rev: number): Promise<boolean>
}
/** この端末に覚えているもの */
export interface PlayLocal {
  read(): Omit<PlayData, 'v'>
  /** 変わった部分だけ書く */
  write(next: PlayData, was: Omit<PlayData, 'v'>): void
  mark(): PlayMark
  setMark(m: PlayMark): void
  /** はじめて合わせるときの「前の姿」。無ければ、空っぽからここまで遊んだものとして足す */
  joinBase?(mine: Omit<PlayData, 'v'>, remote: PlayData): PlayData
}

/** 書きかえが重なったときに、読み直してやり直す回数 */
const TRIES = 4
/** 'newer': サーバーの記録は、この版より新しいアプリが作ったもの（読めないので、さわらない） */
export type SyncResult = 'ok' | 'newer'

/**
 * この端末とサーバーを合わせる。
 * pull: サーバーを読みに行く（開いたとき・戻ってきたとき）。false なら、前に合わせた姿のままだと思って書いてみて、ちがっていたら読み直す
 */
export async function syncPlay(local: PlayLocal, store: PlayStore, pull = true): Promise<SyncResult> {
  const first = local.mark()
  let row = pull || !first.base ? await store.load() : { data: first.base as unknown, rev: first.rev }
  for (let i = 0; i < TRIES; i++) {
    if (row && !isPlay(row.data)) return 'newer'
    const remote = row ? (row.data as PlayData) : null, rev = row?.rev ?? 0
    const mark = settle(local.mark(), remote), mine = local.read()
    // サーバーに 1 行も無いときは、前に合わせた姿も無かったことにする（この端末の分を、まるごと送る）
    const merged = mergePlay(mine, remote ? mark.base ?? local.joinBase?.(mine, remote) ?? null : null, remote)
    // ここから setMark までは、とちゅうで待たない（合わせた中身と「前に合わせた姿」が、ずれないように）
    local.write(merged, mine)
    if (samePlay(merged, remote ?? { v: 1 })) { local.setMark({ ...mark, base: remote, rev, sent: [] }); return 'ok' }
    const n = mark.n + 1, data: PlayData = { ...merged, by: stampBy(remote, mark.dev, n) }
    local.setMark({ ...mark, n, base: remote, rev, sent: [...mark.sent, { n, data }].slice(-3) })
    if (await store.save(data, rev)) { local.setMark({ ...local.mark(), base: data, rev: rev + 1, sent: [] }); return 'ok' }
    row = await store.load()
  }
  throw new Error('play sync: too many conflicts')
}

/** 変わったら知らせてくる合図（それぞれの持ち主が、書いたときに出す） */
const EVENTS: Record<PlayPart | 'ball', string> = { finds: 'lara-finds', fish: 'lara-fish', shells: 'lara-shells', room: 'lara-room', guests: 'lara-guests', events: 'lara-events', gacha: 'lara-gacha', menu: 'lara-menu', buddy: 'lara-buddy', yard: 'lara-yard', farm: 'lara-farm', scope: 'lara-scope', isle: 'lara-isle', hide: 'lara-hide', sweets: 'lara-sweets', castle: 'lara-castle', stars: 'lara-stars', tunes: 'lara-tunes', kites: 'lara-kites', rolls: 'lara-rolls', lattes: 'lara-lattes', clothes: 'lara-clothes', ball: 'lara-ball' }
export const PLAY_EVENTS = Object.values(EVENTS)

/**
 * 家族でいっしょのお店の分。みんなで 1 つなのに、つりの「今日のえさ」だけは、スマホ 1 台ごとに数える（だれかが先に使いきって、つれなくならないように）。
 * だから、えさの数はサーバーに送らない・サーバーの数もこのスマホに入れない。「食べたよ」と、選んだ友だちは、ひとりずつの記録なので、家族のお店には入れない
 */
export function sharedLocal(local: PlayLocal): PlayLocal {
  const DAILY = ['day', 'used', 'more'] as const
  const drop = <T extends Omit<PlayData, 'v'>>(d: T): T => {
    const { menu: _menu, buddy: _buddy, ...rest } = d
    return (rest.fish ? { ...rest, fish: Object.fromEntries(Object.entries(rest.fish).filter(([k]) => !DAILY.includes(k as never))) } : rest) as T
  }
  return {
    ...local,
    read: () => drop(local.read()),
    write(next, was) {
      const mine = local.read().fish ?? {}, own = Object.fromEntries(DAILY.filter((k) => mine[k] !== undefined).map((k) => [k, mine[k]]))
      const bare = drop(next)
      local.write(bare.fish ? { ...bare, fish: { ...bare.fish, ...own } } : bare, was.fish ? { ...was, fish: { ...was.fish, ...own } } : was)
    },
  }
}

/**
 * お店側のホーム（お店の人みんなで 1 つの島）。えさの数を 1 台ごとに数えるのは、家族のお店と同じ。
 * LaRa が言ったこと（アルバムの語録）は、送らない・サーバーから来ても入れない: その人の予定から作った言葉がまじることがあるので、スマホごとのまま
 */
export function shopLocal(base: PlayLocal): PlayLocal {
  const local = sharedLocal(base)
  const quiet = <T extends Omit<PlayData, 'v'>>(d: T): T => {
    if (!d.finds || !('sayings' in d.finds)) return d
    const { sayings: _sayings, ...finds } = d.finds
    return { ...d, finds }
  }
  return {
    ...local,
    joinBase,
    read: () => quiet(local.read()),
    write(next, was) {
      const sayings = base.read().finds?.sayings, bare = quiet(next)
      const keep = <T extends Omit<PlayData, 'v'>>(d: T): T => (d.finds && sayings !== undefined ? { ...d, finds: { ...d.finds, sayings } } : d)
      local.write(keep(bare), keep(was))
    },
  }
}

/** 決めた部分だけを合わせる（スマホのない子の分は「食べたよ」と、選んだ友だちだけ。ほかの部分は、読まない・書かない・送らない） */
export function onlyParts(local: PlayLocal, parts: readonly PlayPart[]): PlayLocal {
  const pick = <T extends Omit<PlayData, 'v'>>(d: T): T => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(d)) if (k === 'v' || k === 'by' || parts.includes(k as PlayPart)) out[k] = v
    return out as T
  }
  return { ...local, read: () => pick(local.read()), write: (next, was) => local.write(pick(next), pick(was)) }
}

export type PlayKeys = Record<PlayPart | 'ball' | 'mark', string>
/** localStorage に覚えているもの。alive が false になったら（ログアウト・退会）、もう何も書かない */
export function playLocal(keys: PlayKeys, alive: () => boolean = () => true): PlayLocal {
  const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } }
  const put = (k: string, v: unknown) => { if (alive()) try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* 覚えられなくても遊べる */ } }
  return {
    read() {
      const out: Omit<PlayData, 'v'> = {}
      for (const p of PARTS) { const v = read(keys[p]); if (v && typeof v === 'object' && !Array.isArray(v)) out[p] = v as Record<string, unknown> }
      const ball = Number(read(keys.ball)) || 0
      return ball > 0 ? { ...out, ball } : out
    },
    write(next, was) {
      for (const p of [...PARTS, 'ball'] as const) {
        if (next[p] === undefined || same(next[p], was[p])) continue
        put(keys[p], next[p])
        if (alive()) window.dispatchEvent(new CustomEvent(EVENTS[p], { detail: { quiet: true } }))
      }
    },
    mark() {
      const m = read(keys.mark) as Partial<PlayMark> | null
      if (!m || typeof m.dev !== 'string' || !m.dev) return newMark(Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join(''))
      return { dev: m.dev, n: Number(m.n) || 0, base: isPlay(m.base) ? m.base : null, rev: Number(m.rev) || 0, sent: Array.isArray(m.sent) ? m.sent.filter((s) => s && typeof s.n === 'number' && isPlay(s.data)) : [] }
    },
    setMark(m) { put(keys.mark, m) },
  }
}
