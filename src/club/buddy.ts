import { useCallback, useSyncExternalStore } from 'react'

/**
 * いちばんの友だち: お店にいる主役を、LaRa か LuRu から、ひとりずつ選ぶ。
 * - はじめてお店に入ったときに、1 回だけ聞く（「どっちと、なかよくなる？」）。あとから、設定で変えられる
 * - 選ばなかった子も、いなくならない。今までどおり、遊びに来る
 * - 選ばなければ、今までどおり LaRa。聞くのは 1 回だけで、選ばずに閉じても、もう聞かない
 * - 男の子用・女の子用とは、言わない
 * 覚えるのは、自分の番号（スマホのない子は、その子）のところ。家族でいっしょのお店でも、ひとりずつ。
 * サーバーにも覚える（features/play/playBook.ts の buddy。スマホを替えても、同じ子がいる）
 */
export type BuddyId = 'lara' | 'luru'
export const BUDDIES: readonly BuddyId[] = ['lara', 'luru']
const EVENT = 'lara-buddy'
const isBuddy = (v: unknown): v is BuddyId => v === 'lara' || v === 'luru'

/** null: まだ選んでいない（お店には LaRa がいる） */
export function readBuddy(key: string): BuddyId | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { id?: unknown } | null
    return isBuddy(v?.id) ? v.id : null
  } catch { return null }
}
export function writeBuddy(key: string, id: BuddyId) {
  try { localStorage.setItem(key, JSON.stringify({ id })) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event(EVENT))
}
const readAsked = (key: string) => { try { return localStorage.getItem(key) !== null } catch { return true } }
function writeAsked(key: string) {
  try { localStorage.setItem(key, '1') } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { quiet: true } }))
}
const watch = (on: () => void) => {
  window.addEventListener(EVENT, on); window.addEventListener('storage', on)
  return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on) }
}

export interface Buddy {
  /** 選んだ子。null: まだ選んでいない */
  picked: BuddyId | null
  /** まだ聞いていない（選んでいない・閉じてもいない）。置き場所がまだ分からない間は false */
  toAsk: boolean
  choose: (id: BuddyId) => void
  /** 選ばずに閉じた（もう聞かない。設定で選べる） */
  later: () => void
}

/**
 * いま遊んでいる人の、いちばんの友だち。keys: その人の置き場所（club/kids.ts の usePlayer）。null の間は、何も読まない・書かない。
 * ほかのスマホで選んだ分が届いたら、読み直す
 */
export function useBuddy(keys: { buddy: string; asked: string } | null): Buddy {
  const buddyKey = keys?.buddy ?? null, askedKey = keys?.asked ?? null
  const picked = useSyncExternalStore(watch, () => (buddyKey ? readBuddy(buddyKey) : null), () => null)
  const asked = useSyncExternalStore(watch, () => (askedKey ? readAsked(askedKey) : true), () => true)
  const choose = useCallback((id: BuddyId) => { if (buddyKey) writeBuddy(buddyKey, id); if (askedKey) writeAsked(askedKey) }, [buddyKey, askedKey])
  const later = useCallback(() => { if (askedKey) writeAsked(askedKey) }, [askedKey])
  return { picked, toAsk: picked === null && !asked, choose, later }
}
