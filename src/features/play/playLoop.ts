/**
 * 遊んだ記録を、いつ合わせるか（LaRa Club と、お店側のホームで同じ）。
 * 開いたとき・戻ってきたとき・電波が戻ったときに読みに行って、遊んで少したったら送る。
 * 何を合わせるかは once がする（うまくいかなくても投げない。全部合わせられたら true を返す）
 */
import { PLAY_EVENTS } from './playSync'

/** 遊んでから、サーバーに送るまで（続けて遊んでいる間は、まとめて 1 回） */
const REST_MS = 4000
/** 戻ってきたとき、読み直すまであける時間 */
const AGAIN_MS = 60_000

export interface PlayLoop {
  /** 遊んだばかりの分を、いますぐ合わせる */
  flush(): Promise<void>
  stop(): void
}

/**
 * once(pull, watching): pull = サーバーを読みに行く回、watching = 開いている間に、だれかが遊んだ分を見に行くだけの回。
 * watchMs: 見に行く間（ママが置いたソファが、子どものスマホにも出る）。0 なら見に行かない
 */
export function startPlayLoop(once: (pull: boolean, watching: boolean) => Promise<boolean>, watchMs = 0): PlayLoop {
  let alive = true, timer = 0, running: Promise<void> | null = null, again = false, pullNext = false, last = 0
  const run = (pull: boolean, watching = false) => {
    window.clearTimeout(timer); timer = 0
    // 合わせている最中に来たら、終わってから。読みに行きたいとき（電波が戻った・戻ってきた）は、送るだけの回にすりかえない
    if (running) { again = true; pullNext ||= pull && !watching; return running }
    running = once(pull, watching).then((ok) => { if (ok && pull) last = Date.now() }).finally(() => {
      running = null
      if (!alive || !again) return
      const read = pullNext
      again = pullNext = false
      if (read) void run(true); else later()
    })
    return running
  }
  const later = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void run(false), REST_MS) }
  const changed = (e: Event) => { if (!(e instanceof CustomEvent && (e.detail as { quiet?: boolean } | null)?.quiet)) later() }
  const seen = () => {
    if (document.visibilityState === 'hidden') { if (timer) void run(false) } else if (Date.now() - last > AGAIN_MS) void run(true)
  }
  const online = () => void run(true)
  void run(true)
  const watch = watchMs ? window.setInterval(() => { if (document.visibilityState === 'visible') void run(true, true) }, watchMs) : 0
  for (const n of PLAY_EVENTS) window.addEventListener(n, changed)
  document.addEventListener('visibilitychange', seen)
  window.addEventListener('online', online)
  return {
    async flush() { await running; await run(false) },
    stop() {
      alive = false
      window.clearTimeout(timer); window.clearInterval(watch)
      for (const n of PLAY_EVENTS) window.removeEventListener(n, changed)
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('online', online)
    },
  }
}
