import { useCallback, useEffect, useRef, useState } from 'react'
import { TUNE_LEAD } from './sound/engine'
import { secOf, type Tune } from './tunes'

/** 歌の絵の、いま鳴っているところ（何こめか。鳴っていないときは -1） */
export function usePlayhead() {
  const [at, setAt] = useState(-1)
  const timer = useRef(0)
  const stop = useCallback(() => { window.clearInterval(timer.current); setAt(-1) }, [])
  const start = useCallback((t: Pick<Tune, 's' | 'v'>) => {
    window.clearInterval(timer.current)
    const from = performance.now() + TUNE_LEAD * 1000, sec = secOf(t.v) * 1000
    const tick = () => { const i = Math.floor((performance.now() - from) / sec); if (i >= t.s.length) stop(); else setAt(Math.max(-1, i)) }
    timer.current = window.setInterval(tick, 40)
  }, [stop])
  useEffect(() => () => window.clearInterval(timer.current), [])
  return { at, start, stop }
}
