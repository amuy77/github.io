import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { getCharacter, markVisited, type CharacterDef, type CharacterId } from '@/characters'
import { today } from '@/lib/dates'
import type { FriendEvent, ShopScene } from './shop3d/shopScene'
import { bubbleMs } from './shop3d/bubbleLines'
import { sound } from './sound'

/** 友達の声の高さ（決めていない友達は、LaRa より低め） */
const FRIEND_VOICE = 380
const pickLine = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

/** 頭の上の吹き出し（画面の中の座標） */
export interface Speech { text: string; x: number; y: number }

/** 友達が遊びに来るのは昼間だけ（LaRa が寝ている夜・朝早くは来ない） */
export const friendHours = (h: number) => h >= 10 && h < 20

export interface FriendOptions {
  /** 吹き出しの最大の幅（px） */
  max: number
  /** 「今日はもう来た」を覚えておく場所（お店側と LaRa Club で別） */
  visitKey?: string
  /** いま雨が降っているか（外でのひとりごとが変わる） */
  wet: () => boolean
  /** LaRa と会話している間（友達のひとりごとは出さない。LaRa の返しは、会話のほうを先に） */
  talking?: () => boolean
  /** 夜空・模様替え・シートなど、画面がほかのことを見せている間（友達はしゃべらない） */
  quiet?: () => boolean
  /** LaRa のほうの吹き出し（掛け合いのとき、ゆずりあう） */
  lara: {
    /** LaRa がひとりでしゃべり終わるまでの残り（ミリ秒。しゃべっていなければ 0） */
    left: () => number
    /** LaRa のひとりごとを切り上げる */
    cut: () => void
    /** 掛け合いの LaRa のひとこと（null で消す） */
    show: (speech: Speech | null) => void
    /** お店にいる主役の声の高さ（LuRu が主役のとき。無ければ LaRa の高さ） */
    pitch?: () => number | undefined
  }
}

/** 掛け合いのひとつ: だれが・何を（並びを 1 つずつ） */
interface Part { who: 'friend' | 'lara'; say: string[] }

/**
 * 遊びに来た友達（LuRu など）の、画面側の部品（お店側のホームと LaRa Club の「LaRa のお店」で同じ）。
 * 歩く・遊ぶ・いっしょに出かける のは 3D の世界（ShopScene）がする。ここは、来てもらう・しゃべらせる・LaRa と掛け合いをする。
 * - visit: 来てもらう（もう来ていれば何もしない）
 * - onEvent: 3D の世界の onFriend に渡す / tap: 友達がタップされた
 * - saying: 友達（と掛け合いの LaRa）がしゃべっている途中か。吹き出しが 2 つ重ならないように、LaRa のひとりごとは待つ
 * - hush: しゃべるのを切り上げる / forget: 3D の世界を作り直した（友達はもういない）
 */
export function useFriend(sceneRef: RefObject<ShopScene | null>, boxRef: RefObject<HTMLElement | null>, opts: FriendOptions) {
  const [bubble, setBubble] = useState<(Speech & { name: string }) | null>(null)
  const optsRef = useRef(opts)
  useEffect(() => { optsRef.current = opts })
  const friendRef = useRef<CharacterDef | null>(null)
  const timers = useRef<number[]>([])
  /** 友達（と掛け合いの LaRa）がしゃべり終わる時刻 */
  const until = useRef(0)
  /** 掛け合いの LaRa のひとことが、いま出ているか */
  const laraUp = useRef(false)

  const clear = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current = []
    // 消すはずのタイマーも止めたので、出ていたらここで消す（掛け合いの途中で友達をタップすると、LaRa の吹き出しが出たままになる）
    if (laraUp.current) { laraUp.current = false; optsRef.current.lara.show(null) }
  }, [])
  const hush = useCallback(() => { clear(); until.current = 0; setBubble(null) }, [clear])
  const forget = useCallback(() => { friendRef.current = null; hush() }, [hush])
  const saying = useCallback(() => Date.now() < until.current, [])
  const here = useCallback(() => !!friendRef.current, [])

  /** 画面の中の座標に直し、画面の端で切れないよう左右を寄せる。友達は、外では画面のはしの方から呼ぶことがあるので、上下も中へ寄せる */
  const place = useCallback((pos: { x: number; y: number } | null, text: string, friend: boolean): Speech | null => {
    const box = boxRef.current?.getBoundingClientRect()
    if (!pos || !box) return null
    const half = Math.min(optsRef.current.max / 2 + 16, box.width / 2), y = pos.y - box.top
    return { text, x: Math.min(Math.max(pos.x - box.left, half), box.width - half), y: friend ? Math.min(Math.max(y, 130), Math.max(130, box.height - 110)) : y }
  }, [boxRef])

  /**
   * 友達と LaRa の掛け合い。順番に、それぞれの頭の上に吹き出しを出す（友達のセリフは並びを 1 つずつ）。
   * LaRa がひとりでしゃべっている途中のとき: cut = 切り上げて始める / wait = 言い終わるのを待つ / skip = 今回は言わない
   */
  const duet = useCallback((scene: ShopScene, parts: Part[], busy: 'cut' | 'wait' | 'skip' = 'cut') => {
    const talking = () => !!optsRef.current.talking?.()
    const { lara } = optsRef.current
    const left = talking() ? 0 : lara.left()
    if (left && busy === 'skip') return
    clear()
    if (left && busy === 'cut') lara.cut()
    let at = left && busy === 'wait' ? left + 150 : 0, laraUntil = 0
    for (const { who, say } of parts) for (const text of say) {
      timers.current.push(window.setTimeout(() => {
        if (who === 'friend') {
          const speech = place(scene.friendScreenPos(), text, true)
          setBubble(speech && { ...speech, name: friendRef.current?.name ?? '友達' })
          sound.voice(text, friendRef.current?.pitch ?? FRIEND_VOICE)
        } else if (!talking()) { laraUp.current = true; optsRef.current.lara.show(place(scene.residentScreenPos(), text, false)); sound.voice(text, optsRef.current.lara.pitch?.()) }
      }, at))
      at += bubbleMs(text)
      if (who === 'lara') laraUntil = at
      timers.current.push(window.setTimeout(() => { if (who === 'friend') { setBubble(null); return } laraUp.current = false; if (!talking()) optsRef.current.lara.show(null) }, at))
    }
    until.current = Date.now() + at
    if (laraUntil) scene.holdResident(laraUntil / 1000 + 0.5)
  }, [clear, place])

  const onEvent = useCallback((scene: ShopScene, e: FriendEvent) => {
    const l = friendRef.current?.lines, o = optsRef.current
    if (e === 'gone') { friendRef.current = null; setBubble(null); return }
    // LaRa と話している間は、友達のひとりごとは出さない（吹き出しが重なるので）
    if (!l || o.quiet?.() || (e === 'idle' && o.talking?.())) return
    const out = scene.friendStatus()?.area === 'outside'
    if (e === 'arrive') duet(scene, [{ who: 'friend', say: pickLine(out ? l.outside.arrive : l.arrive) }])
    else if (e === 'prank') duet(scene, [{ who: 'friend', say: pickLine(l.prank) }, { who: 'lara', say: pickLine(l.prankReply) }])
    else if (e === 'oops') duet(scene, [{ who: 'friend', say: pickLine(l.oops) }, { who: 'lara', say: pickLine(l.oopsReply) }])
    else if (e === 'idle') duet(scene, [{ who: 'friend', say: pickLine(!out ? l.idle : o.wet() ? l.outside.rain : l.outside.idle) }], 'skip')
    else if (e === 'invite') duet(scene, [{ who: 'friend', say: pickLine(l.outside.invite) }, { who: 'lara', say: pickLine(l.outside.inviteReply) }])
    else if (e === 'follow') duet(scene, [{ who: 'friend', say: pickLine(l.outside.follow) }], 'wait')
    else if (e === 'comeIn') duet(scene, [{ who: 'friend', say: pickLine(l.outside.comeIn) }], 'wait')
    else if (e === 'leave') duet(scene, [{ who: 'friend', say: pickLine(l.leave) }, { who: 'lara', say: pickLine(l.leaveReply) }])
  }, [duet])

  /** 友達がタップされた: 宮崎弁でひとこと */
  const tap = useCallback((scene: ShopScene) => {
    const l = friendRef.current?.lines
    if (l && !optsRef.current.talking?.()) duet(scene, [{ who: 'friend', say: pickLine(l.tap) }])
  }, [duet])

  /** 友達を呼ぶ（もう誰か来ていれば何もしない） */
  const visit = useCallback((id: CharacterId) => {
    const scene = sceneRef.current, c = getCharacter(id)
    if (!scene || friendRef.current || !c.lines) return
    friendRef.current = c
    scene.visitFriend(c.figure)
    if (!scene.friendStatus()) friendRef.current = null
    else markVisited(id, today(), optsRef.current.visitKey)
  }, [sceneRef])

  /** かくれんぼに来た友達（3D の世界が呼んだ）を、セリフの係も覚える。その日に「遊びに来た」とは数えない */
  const join = useCallback((id: CharacterId) => { const c = getCharacter(id); if (!friendRef.current && c.lines) friendRef.current = c; hush() }, [hush])

  useEffect(() => clear, [clear])
  return { bubble, visit, join, onEvent, tap, saying, here, hush, forget }
}
