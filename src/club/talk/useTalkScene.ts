import { useEffect, useRef, useState, type RefObject } from 'react'
import type { LaraAct } from '@/features/home/chat/acts'
import { bubbleMs } from '@/features/home/shop3d/bubbleLines'
import type { ShopScene } from '@/features/home/shop3d/shopScene'
import type { ClubTalk } from './useClubTalk'

/** タップしただけの会話は、何もしなければ、これだけたったら LaRa が自分のことに戻る（お店側と同じ） */
const CASUAL_MS = 15_000

/** x・y: 吹き出しを置く所（LaRa の頭の上）。w: 吹き出しの幅の上限。hx: しっぽの位置。h: 画面の高さ */
export type TalkHead = { x: number; y: number; w: number; hx: number; h: number }

/**
 * 会話と 3D のお店をつなぐ: 話している間、LaRa はこっちを向いて立ち止まり、頭の上の吹き出しで答える。
 * さそいにのったら、返事を読めるだけ待ってから、本当に始める。お店側（ShopHome.tsx）と同じ動き。
 * doAct: さそいにのって始めること。onOpen: 話し始めるとき（ひとりごとを切り上げる など）。voice: 返事に声を付ける
 */
export function useTalkScene({ talk, sceneRef, boxRef, doAct, onOpen, voice }: {
  talk: ClubTalk
  sceneRef: RefObject<ShopScene | null>
  boxRef: RefObject<HTMLElement | null>
  doAct: (a: LaraAct) => void
  onOpen: () => void
  voice: (text: string) => void
}) {
  const [talking, setTalking] = useState(false)
  /** タップして始まった会話で、まだ何も送っていない・入力欄にもさわっていない */
  const [casual, setCasual] = useState(false)
  const [head, setHead] = useState<TalkHead | null>(null)
  const talkingRef = useRef(false)
  const draft = useRef('')
  const nextAct = useRef<LaraAct | null>(null)

  function open(said?: string) {
    onOpen()
    draft.current = ''; nextAct.current = null
    setCasual(said !== undefined); setTalking(true)
    talkingRef.current = true
    sceneRef.current?.setListening(true)
    talk.start(said)
  }
  function end() {
    draft.current = ''; nextAct.current = null
    talkingRef.current = false
    setTalking(false)
    sceneRef.current?.setListening(false)
  }
  const leave = () => { if (!talkingRef.current) return; end(); talk.leave() }
  const stop = () => { end(); talk.stop() }
  // 3D の側（作ったときの関数を持ちつづける）から、いつも「いまの」を呼べるように
  const api = useRef({ tap: (_: string) => {}, leave: () => {}, away: () => {}, act: (_: LaraAct) => {} })
  useEffect(() => {
    api.current = {
      tap: (words) => { if (!talkingRef.current) open(words); else talk.chatter(words) },
      leave,
      // ほかの所をタップ: 書きかけの文がある・考えているところなら、しまわない
      away: () => { if (draft.current.trim() || talk.busy) return; const a = nextAct.current; leave(); if (a) doAct(a) },
      act: (a) => { leave(); doAct(a) },
    }
  })

  // さそいにのったら、返事を読めるだけ待ってから、本当に始める（続けて何か送ったときは、その返事のあとで）
  const lineAct = talk.line?.act, lineQ = talk.line?.q ?? '', lineNow = talk.line?.text ?? '', thinking = talk.thinking
  useEffect(() => {
    if (!talking) return
    if (lineAct) nextAct.current = lineAct
    else if (/やめ|待って|まって|あとで/.test(lineQ)) nextAct.current = null   // 「やっぱりやめとく」
    if (!nextAct.current || thinking) return
    let id = 0
    const go = () => {
      const a = nextAct.current
      if (!a) return
      if (draft.current.trim()) { id = window.setTimeout(go, 800); return }
      api.current.act(a)
    }
    id = window.setTimeout(go, Math.min(5000, bubbleMs(lineNow)))
    return () => window.clearTimeout(id)
  }, [talking, lineAct, lineQ, lineNow, thinking])

  // タップしただけの会話は、何もしなければ、少しして LaRa が自分のことに戻る
  const idle = talking && casual && !!talk.line && !thinking && !talk.line.q
  useEffect(() => {
    if (!idle) return
    const id = window.setTimeout(() => api.current.leave(), CASUAL_MS + lineNow.length * 90)
    return () => window.clearTimeout(id)
  }, [idle, lineNow])

  // 返事が変わるたびに、小さな仕草と声
  const mood = talk.line?.mood
  const voiceRef = useRef(voice)
  useEffect(() => { voiceRef.current = voice })
  useEffect(() => { if (talking && mood) sceneRef.current?.residentReply(mood) }, [talking, mood, lineNow, sceneRef])
  useEffect(() => { if (talking && lineNow) voiceRef.current(lineNow) }, [talking, lineNow])

  // 吹き出しは LaRa の頭の上に。見まわしたときにもついていくよう、話している間はときどき位置を見直す
  useEffect(() => {
    if (!talking) return
    const place = () => {
      const pos = sceneRef.current?.residentScreenPos(), box = boxRef.current?.getBoundingClientRect()
      if (!pos || !box) return
      const w = Math.min(300, box.width - 24)
      const x = Math.round(Math.min(Math.max(pos.x - box.left, w / 2 + 12), box.width - w / 2 - 12)), y = Math.round(pos.y - box.top)
      const hx = Math.round(pos.x - box.left), h0 = Math.round(box.height)
      // 頭は息をするたびに少し上下するので、数 px の揺れでは吹き出しを動かさない（ボタンが押しやすいように）
      const near = (a: number, b: number) => Math.abs(a - b) < 4
      setHead((h) => (h && near(h.x, x) && near(h.y, y) && h.w === w && near(h.hx, hx) && h.h === h0 ? h : { x, y, w, hx, h: h0 }))
    }
    place()
    // はじめは、カメラが LaRa に寄っていくので、こまめに
    let id = window.setInterval(place, 100)
    const calm = window.setTimeout(() => { window.clearInterval(id); id = window.setInterval(place, 250) }, 2500)
    return () => { window.clearTimeout(calm); window.clearInterval(id) }
  }, [talking, sceneRef, boxRef])

  // 画面を離れるとき: LaRa を、聞いている姿のままにしない
  useEffect(() => () => { talkingRef.current = false }, [])

  return {
    talking, casual, head,
    on: () => talkingRef.current,
    /** キーボード・読み上げから話し始める（LaRa は「なあに？」と言う） */
    open: () => { if (!talkingRef.current) open() },
    tap: (words: string) => api.current.tap(words),
    leave: () => api.current.leave(),
    away: () => api.current.away(),
    stop,
    /** 入力欄や言葉にさわった（もう、ひとりでに閉じない） */
    touch: () => setCasual(false),
    draft: (text: string) => { draft.current = text },
  }
}
export type TalkScene = ReturnType<typeof useTalkScene>
