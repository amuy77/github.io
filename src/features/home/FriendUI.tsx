import { AnimatePresence, motion } from 'motion/react'
import { soft } from '@/lib/phrases'
import type { Speech } from './useFriend'

/** 遊びに来た友達の吹き出し（名前つき、緑のふち）。max: 最大の幅（px） */
export function FriendBubble({ bubble, max, className = 'text-[13px]' }: { bubble: (Speech & { name: string }) | null; max: number; className?: string }) {
  return (
    <AnimatePresence>
      {bubble && (
        <motion.div key={bubble.text + bubble.x} role="status" aria-label={`${bubble.name} のセリフ`}
          initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
          className={`soft pointer-events-none absolute w-max -translate-x-1/2 -translate-y-full rounded-card border-2 border-green-600/50 bg-paper px-3 py-2 font-bold shadow-card ${className}`}
          style={{ left: bubble.x, top: bubble.y - 8, maxWidth: max }}>
          <span className="mr-1 text-[11px] text-green-700">{bubble.name}</span>{soft(bubble.text)}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
