import { useLayoutEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useHasPlaceholder, useOnlineStatus } from '@/lib/online'

/** 帯の高さ（1 行）。題名や「戻る」に重ならないように、出ている間は画面の上の余白（--safe-top）をこのぶん増やす */
const HEIGHT = 36

export function OfflineBanner() {
  const online = useOnlineStatus()
  const waiting = useHasPlaceholder()
  useLayoutEffect(() => {
    if (online) return
    const root = document.documentElement.style
    root.setProperty('--safe-top', `calc(env(safe-area-inset-top, 0px) + ${HEIGHT}px)`)
    return () => { root.removeProperty('--safe-top') }
  }, [online])
  return (
    <AnimatePresence>
      {!online && (
        <motion.div role="status" initial={{ y: -HEIGHT }} animate={{ y: 0 }} exit={{ y: -HEIGHT }} data-testid="offline"
          style={{ height: `calc(env(safe-area-inset-top, 0px) + ${HEIGHT}px)`, paddingTop: 'env(safe-area-inset-top, 0px)' }}
          className="fixed inset-x-0 top-0 z-40 flex items-center justify-center whitespace-nowrap bg-espresso-900 px-3 text-[13px] font-bold text-oat-50 md:left-[var(--rail-w,88px)]">
          {waiting ? '圏外だよ。ここは、つながったら見られるよ' : '圏外だよ。保存は、つながってからね'}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
