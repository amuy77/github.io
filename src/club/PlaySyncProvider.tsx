import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { getSupabase } from '@/lib/supabase/client'
import { PLAY_EVENTS, playLocal, syncPlay, type PlayStore } from '@/features/play/playSync'
import { useClubMember } from './api'
import { playKeys } from './finds'
import { PlaySyncContext } from './playSyncContext'
import { useClubPreview } from './preview'

/** 遊んでから、サーバーに送るまで（続けて遊んでいる間は、まとめて 1 回） */
const REST_MS = 4000
/** はじめてのスマホで、サーバーの記録を待つ長さ */
const WAIT_MS = 3000
/** 戻ってきたとき、読み直すまであける時間 */
const AGAIN_MS = 60_000

const storeOf = (userId: string): PlayStore => ({
  async load() {
    const { data, error } = await getSupabase().from('club_play').select('data, rev').maybeSingle()
    if (error) throw error
    return data as { data: unknown; rev: number } | null
  },
  async save(data, rev) {
    const t = getSupabase().from('club_play')
    if (!rev) {
      const { error } = await t.insert({ user_id: userId, data })
      if (error?.code === '23505') return false   // ほかのスマホが先に作っていた
      if (error) throw error
      return true
    }
    const { data: rows, error } = await t.update({ data }).eq('user_id', userId).eq('rev', rev).select('rev')
    if (error) throw error
    return (rows ?? []).length > 0
  },
})
/** 2 つのタブが同時に合わせないように、順番に（使えないブラウザでは、そのまま） */
const inTurn = (fn: () => Promise<unknown>) => (navigator.locks ? navigator.locks.request('lara-club-play', fn) : fn())

/**
 * LaRa Club: 遊んだ記録を、サーバー（club_play。本人の 1 行だけ）にも覚える。スマホを替えても、LINE で入り直せば続きから遊べる。
 * 遊びはいつも、この端末の記録で動く（圏外でも遊べる）。サーバーとは、開いたとき・戻ってきたとき・遊んで少したったときに合わせるだけ。
 * 合わせられなくても（圏外・表がまだ無い）、だまって次の機会を待つ。合わせ方は features/play/playBook.ts
 */
export function PlaySyncProvider({ children }: { children: ReactNode }) {
  const preview = useClubPreview()
  const member = useClubMember().data
  const no = preview ? null : member?.member_no ?? null, userId = member?.user_id
  const [done, setDone] = useState<{ no: number; saved: boolean } | null>(null)

  useEffect(() => {
    if (no === null || !userId) return
    let alive = true, timer = 0, running = false, again = false, last = 0
    const local = playLocal(playKeys(no), () => alive), store = storeOf(userId)
    const run = async (pull: boolean) => {
      window.clearTimeout(timer)
      if (running) { again = true; return }
      running = true
      let saved = false
      try { await inTurn(async () => { saved = (await syncPlay(local, store, pull)) === 'ok' }); if (pull) last = Date.now() } catch { /* 圏外・表がまだ無い: 次の機会に */ }
      running = false
      if (!alive) return
      setDone({ no, saved })
      if (again) { again = false; later() }
    }
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void run(false), REST_MS) }
    const changed = (e: Event) => { if (!(e instanceof CustomEvent && (e.detail as { quiet?: boolean } | null)?.quiet)) later() }
    const seen = () => {
      if (document.visibilityState === 'hidden') { if (timer) void run(false) } else if (Date.now() - last > AGAIN_MS) void run(true)
    }
    const online = () => void run(true)
    void run(true)
    const wait = window.setTimeout(() => setDone((d) => (d?.no === no ? d : { no, saved: false })), WAIT_MS)
    for (const n of PLAY_EVENTS) window.addEventListener(n, changed)
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', online)
    return () => {
      alive = false
      window.clearTimeout(timer); window.clearTimeout(wait)
      for (const n of PLAY_EVENTS) window.removeEventListener(n, changed)
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('online', online)
    }
  }, [no, userId])

  // このスマホで合わせたことがあれば、待たずに遊べる
  const known = useMemo(() => no !== null && playLocal(playKeys(no)).mark().base !== null, [no])
  const mine = done !== null && done.no === no ? done : null
  const ready = no === null || known || mine !== null, saved = mine?.saved ?? false
  const value = useMemo(() => ({ ready, saved }), [ready, saved])
  return <PlaySyncContext.Provider value={value}>{children}</PlaySyncContext.Provider>
}
