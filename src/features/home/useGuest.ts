import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { ShopScene } from './shop3d/shopScene'
import { readFishBook } from './fishing'
import { earn, isForSale, readShells, receive, writeShells, type ShopItem } from './shells'
import { ownedRoomItems, readRoom, roomShown } from './room'
import { GUEST_SPOTS, GUEST_THANKS, askReady, emptyGuests, grant, guestById, hear, openToday, readGuests, writeGuests, type AskCtx, type Guest, type GuestBook } from './guests'

/** 指で押せる大きさ（44px）の半分。立つ場所のまわりも空いているかを見る */
const HALF = 22
/** 「お客さんが来てるよ」と教えるまで待つ時間（あいさつ・浜辺のたからもののひとことが先） */
const HINT_AFTER_MS = 16_000

export interface GuestOptions {
  /** お客さんとのなかよし度を覚えておく場所（お店側と LaRa Club の会員ごとで別）。まだ分からない間は null（お客さんは来ない） */
  storeKey: string | null
  /** 貝がら・持ちもの（お礼の貝がらと品は、ここへ） */
  shellKey: string | null
  /** つり図鑑（「この魚を見せて」がかなったか） */
  fishKey: string | null
  /** 模様替えの置き方（「これをお店に置いて」がかなったか） */
  roomKey: string | null
  day: string
  /** 今日の浜辺のたからものを、もう拾った（「光るもの見せて」がかなう） */
  foundToday: boolean
  /** 3D の世界を作り直すきっかけ（作り直したら、置き直す） */
  remake: unknown
  /** 「今日はもう教えた」を覚えておく場所（お店側と LaRa Club で別） */
  hintKey: string
  /** いまは言わない方がいいとき（あいさつの前・吹き出しが出ている・話しかけている・寝ている・釣りや模様替えの間 など） */
  busy: () => boolean
  /** 今日はまだ話しかけていない: LaRa に「〇〇さんが来てるよ」と言ってもらう（1 日 1 回） */
  onHint: (scene: ShopScene, guest: Guest) => void
}

/** いまの持ちものとつり図鑑と置き方から、お願いを決めるための様子 */
function askCtx(o: Pick<GuestOptions, 'shellKey' | 'fishKey' | 'roomKey' | 'day'>): AskCtx {
  const owned = o.shellKey ? readShells(o.shellKey).owned : {}
  const room = o.roomKey ? roomShown(readRoom(o.roomKey), owned) : null
  const things = ownedRoomItems(owned).filter((i) => (i.kind === 'furn' || i.kind === 'art') && isForSale(i)).map((i) => i.id)
  return {
    month: +o.day.slice(5, 7),
    fish: o.fishKey ? readFishBook(o.fishKey) : { caught: {}, day: null, used: 0, more: 0, taught: false },
    owned: things,
    placed: room ? Object.values(room.spots).filter((id) => things.includes(id)) : [],
  }
}

/**
 * 島のお客さん（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。決まりは guests.ts、画面は GuestUI.tsx、3D の姿は shop3d/guestFigures.ts。
 * その日の子を、お店の前の草地の、いま画面に見えていてボタンの下になっていない場所に立たせる。まだ話しかけていない日は、LaRa の手があいたときに 1 回だけ教える。
 * この hook は、3D の世界を作る useEffect より**あと**に呼ぶこと
 */
export function useGuest(sceneRef: RefObject<ShopScene | null>, boxRef: RefObject<HTMLElement | null>, opts: GuestOptions) {
  const { storeKey, day, remake, foundToday } = opts
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const [book, setBook] = useState<GuestBook>(() => (storeKey ? readGuests(storeKey) : emptyGuests()))
  const [bookKey, setBookKey] = useState(storeKey)
  if (bookKey !== storeKey) { setBookKey(storeKey); setBook(storeKey ? readGuests(storeKey) : emptyGuests()) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readGuests(storeKey))
    window.addEventListener('lara-guests', on)
    return () => window.removeEventListener('lara-guests', on)
  }, [storeKey])

  // 今日のお客さんとお願いを決める（日が変わったら作り直す）
  useEffect(() => {
    if (!storeKey) return
    const was = readGuests(storeKey), next = openToday(was, day, askCtx(optsRef.current))
    if (next !== was) writeGuests(storeKey, next)
  }, [storeKey, day])
  const today = book.today?.day === day ? book.today : null
  const guest = today ? guestById(today.guest) ?? null : null

  // 3D の草地に立たせる（画面の並びとカメラが落ち着いてから、見えている場所を選ぶ）
  const guestId = guest?.id ?? null
  const [spot, setSpot] = useState<[number, number] | null>(null)
  useEffect(() => {
    if (!guestId) { sceneRef.current?.setGuest(null, null); return }
    let hint = 0
    const id = window.setTimeout(() => {
      const scene = sceneRef.current, el = boxRef.current
      if (!scene || !el) return
      // 3D の絵（canvas）がいちばん上に出ている所だけ。ボタンや吹き出しの下は数えない
      const free = (x: number, y: number) => { const hit = document.elementFromPoint(x, y); return !!hit && hit.tagName === 'CANVAS' && el.contains(hit) }
      const at = GUEST_SPOTS.find(([x, z]) => {
        const p = scene.groundScreenPos(x, z)
        return free(p.x, p.y) && free(p.x - HALF, p.y) && free(p.x + HALF, p.y) && free(p.x, p.y - HALF * 3) && free(p.x, p.y + HALF)
      }) ?? GUEST_SPOTS[0]
      scene.setGuest(guestId, at)
      setSpot(at)
      // まだ話しかけていない日は、1 日 1 回、LaRa が教える（ひと呼吸おいてから）
      const o = optsRef.current
      let said: string | null = null
      try { said = localStorage.getItem(o.hintKey) } catch { /* 覚えていなければ、もう一度言うだけ */ }
      if (said === o.day) return
      const from = Date.now() + HINT_AFTER_MS
      hint = window.setInterval(() => {
        const s = sceneRef.current, oo = optsRef.current
        if (!s || s !== scene || !oo.storeKey) { window.clearInterval(hint); return }
        const t = readGuests(oo.storeKey).today
        if (!t || t.day !== oo.day || t.heard) { window.clearInterval(hint); return }
        if (Date.now() < from || document.hidden || oo.busy()) return
        window.clearInterval(hint)
        try { localStorage.setItem(oo.hintKey, oo.day) } catch { /* noop */ }
        const g = guestById(t.guest)
        if (g) oo.onHint(s, g)
      }, 1000)
    }, 900)
    return () => { window.clearTimeout(id); window.clearInterval(hint) }
  }, [guestId, remake, sceneRef, boxRef])

  // かなったか（図鑑・持ちもの・置き方・拾ったもの が変わったら見直す）
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const on = () => setTick((n) => n + 1)
    for (const e of ['lara-fish', 'lara-shells', 'lara-room']) window.addEventListener(e, on)
    return () => { for (const e of ['lara-fish', 'lara-shells', 'lara-room']) window.removeEventListener(e, on) }
  }, [])
  const { shellKey, fishKey, roomKey } = opts
  const ready = useMemo(() => {
    void tick
    if (!today || today.done) return false
    const ctx = askCtx({ shellKey, fishKey, roomKey, day })
    return askReady(today.ask, { fish: ctx.fish, foundToday, placed: ctx.placed })
  }, [tick, today, foundToday, shellKey, fishKey, roomKey, day])

  const write = useCallback((fn: (b: GuestBook) => GuestBook) => {
    const key = optsRef.current.storeKey
    if (!key) return
    const was = readGuests(key), next = fn(was)
    if (next !== was) writeGuests(key, next)
  }, [])

  return {
    /** まだ出せない（会員を読み込み中 など） */
    ready: !!storeKey && !!guest,
    book,
    /** 今日のお客さん（来ていない日は null） */
    guest,
    /** 今日のお願い */
    today,
    /** 立っている場所（3D の草地。まだ置いていない間は null） */
    spot,
    /** 今日のお願いが、いま、かなえられる */
    canGrant: ready,
    /** 頼まれている魚（釣りで出やすくする。かなえたあとは null） */
    wish: useCallback((): string | null => {
      const key = optsRef.current.storeKey
      const t = key ? readGuests(key).today : null
      return t && t.day === optsRef.current.day && !t.done && t.ask.kind === 'fish' ? t.ask.fish : null
    }, []),
    /** 話しかけた（今日のお願いを聞いた。LaRa は、もう教えなくていい） */
    heard: useCallback(() => write((b) => hear(b, optsRef.current.day)), [write]),
    /**
     * お願いをかなえる: ハートが 1 つ、貝がらが GUEST_THANKS こ。ハートがたまったら、お礼の品（持ちものに入る。置くのは呼び出し側）。
     * できなかったら null
     */
    grant: useCallback((): { hearts: number; shells: number; gift: ShopItem | null } | null => {
      const o = optsRef.current
      if (!o.storeKey || !o.shellKey) return null
      const g = grant(readGuests(o.storeKey), o.day)
      if (!g) return null
      writeGuests(o.storeKey, g.book)
      let sb = earn(readShells(o.shellKey), GUEST_THANKS)
      if (g.gift) sb = receive(sb, g.gift.id, o.day)
      writeShells(o.shellKey, sb)
      return { hearts: g.hearts, shells: GUEST_THANKS, gift: g.gift }
    }, []),
  }
}
export type Guests = ReturnType<typeof useGuest>
