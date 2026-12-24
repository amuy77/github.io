import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import { onlyParts, PLAY_EVENTS, playLocal, sharedLocal, syncPlay, type PlayStore } from '@/features/play/playSync'
import { isMissingTable } from '@/features/publicMenu/api'
import { useClubMember } from './api'
import { forgetFamilyPlay, forgetKidPlay, playKeys, type ShopId } from './finds'
import { useKids } from './kids'
import { PlaySyncContext } from './playSyncContext'
import { useClubPreview } from './preview'

/** 遊んでから、サーバーに送るまで（続けて遊んでいる間は、まとめて 1 回） */
const REST_MS = 4000
/** はじめてのスマホで、サーバーの記録を待つ長さ */
const WAIT_MS = 3000
/** 戻ってきたとき、読み直すまであける時間 */
const AGAIN_MS = 60_000

/** 家族でいっしょのお店: 開いている間、だれかが遊んだ分を読みに行く間（ママが置いたソファが、子どものスマホにも出る） */
const FAMILY_MS = 60_000

/** 自分のお店（club_play。本人の 1 行だけ） */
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
/**
 * 家族でいっしょのお店（club_family_play。家族の 1 行だけ）。行は、家族になったときにデータベースが作る。
 * onGone: もう家族ではなかった（ぬけた・はずれた）。onTable: 表があるか（データベースの更新の前は、無い）
 */
const familyStoreOf = (familyId: string, onGone: () => void, onTable: (there: boolean) => void): PlayStore => ({
  async load() {
    const { data, error } = await getSupabase().from('club_family_play').select('data, rev').eq('family_id', familyId).maybeSingle()
    if (error) { if (isMissingTable(error)) onTable(false); throw error }
    onTable(true)
    if (!data) { onGone(); throw new Error('family shop: not a member any more') }
    return data as { data: unknown; rev: number }
  },
  async save(data, rev) {
    const { data: rows, error } = await getSupabase().from('club_family_play').update({ data }).eq('family_id', familyId).eq('rev', rev).select('rev')
    if (error) throw error
    return (rows ?? []).length > 0
  },
})
/**
 * スマホのない子の「食べたよ」と、選んだ友だち（club_kids の 1 行。行は、おうちの人が呼び名を入れたときにできる）。
 * onGone: もういなかった（家族のだれかが消した・家族からぬけた）
 */
const kidStoreOf = (kidId: string, onGone: () => void): PlayStore => ({
  async load() {
    const { data, error } = await getSupabase().from('club_kids').select('data, rev').eq('id', kidId).maybeSingle()
    if (error) throw error
    if (!data) { onGone(); throw new Error('kid: not here any more') }
    return data as { data: unknown; rev: number }
  },
  async save(data, rev) {
    const { data: rows, error } = await getSupabase().from('club_kids').update({ data }).eq('id', kidId).eq('rev', rev).select('rev')
    if (error) throw error
    return (rows ?? []).length > 0
  },
})
/** スマホのない子の分で、合わせるもの（データベースも、これだけを受け取る） */
const KID_PARTS = ['menu', 'buddy'] as const
/** 2 つのタブが同時に合わせないように、順番に（使えないブラウザでは、そのまま） */
const inTurn = (fn: () => Promise<unknown>) => (navigator.locks ? navigator.locks.request('lara-club-play', fn) : fn())

/**
 * LaRa Club: 遊んだ記録を、サーバーにも覚える。スマホを替えても、LINE で入り直せば続きから遊べる。
 * 遊びはいつも、この端末の記録で動く（圏外でも遊べる）。サーバーとは、開いたとき・戻ってきたとき・遊んで少したったときに合わせるだけ。
 * 合わせられなくても（圏外・表がまだ無い）、だまって次の機会を待つ。合わせ方は features/play/playBook.ts
 *
 * 家族とつながっている間は、合わせる先が 2 つになる: 自分の分（「食べたよ」・選んだ友だちと、とっておく自分のお店）と、家族でいっしょのお店。
 * スマホのない子がいれば、その子の「食べたよ」と選んだ友だちも、1 人ずつ合わせる（遊べるかどうか・「保存できた」の印には、入れない）
 */
export function PlaySyncProvider({ children }: { children: ReactNode }) {
  const preview = useClubPreview()
  const member = useClubMember().data
  const no = preview ? null : member?.member_no ?? null, userId = member?.user_id, familyId = preview ? null : member?.family_id ?? null
  const at = no === null ? null : `${no}/${familyId ?? ''}`
  // スマホのない子（いなければ ''。並びが変わっても、同じ顔ぶれなら合わせ直さない）
  const kids = useKids()
  const kidIds = useMemo(() => (preview ? '' : (kids ?? []).map((k) => k.id).sort().join(',')), [preview, kids])
  /** 合わせ終わったもの（own: 自分の分・family: 家族のお店の分が、サーバーにも入った） */
  const [done, setDone] = useState<{ at: string; own: boolean; family: boolean } | null>(null)
  // 家族のお店の表がまだ無い（データベースの更新の前に、家族とだけつながっている）: 今まで通り、自分のお店で遊ぶ
  const [noTable, setNoTable] = useState(false)
  const flushRef = useRef<() => Promise<void>>(async () => {})
  const qc = useQueryClient()

  useEffect(() => {
    if (no === null || !userId || at === null) return
    let alive = true, timer = 0, running: Promise<void> | null = null, again = false, last = 0, gone = false
    const isAlive = () => alive
    const pairs: { name: 'own' | 'family' | 'kid'; local: ReturnType<typeof playLocal>; store: PlayStore; lost?: () => boolean }[] = [{ name: 'own', local: playLocal(playKeys(no), isAlive), store: storeOf(userId) }]
    if (familyId) {
      // もう家族ではなかった（はずれた・家族がおしまいになった）: このスマホに覚えていた家族のお店の分を消して、会員証を読み直す（自分のお店に戻る）
      const left = () => {
        gone = true
        forgetFamilyPlay(familyId)
        for (const queryKey of [qk.clubMember, qk.clubFamily, qk.clubVisits, qk.clubRewards]) void qc.invalidateQueries({ queryKey })
      }
      pairs.push({ name: 'family', local: sharedLocal(playLocal(playKeys(`f${familyId}`), isAlive)), store: familyStoreOf(familyId, left, (there) => { if (alive) setNoTable(!there) }) })
    }
    for (const id of kidIds ? kidIds.split(',') : []) {
      // もういなかった: このスマホに覚えていたその子の分を消して、一覧を読み直す
      let lost = false
      const left = () => { lost = true; forgetKidPlay(id); void qc.invalidateQueries({ queryKey: qk.clubKids }) }
      pairs.push({ name: 'kid', local: onlyParts(playLocal(playKeys(`k${id}`), isAlive), KID_PARTS), store: kidStoreOf(id, left), lost: () => lost })
    }
    // watching: 家族のお店を見に行くだけの回（子どもの分は、読みに行かない）
    const once = async (pull: boolean, watching: boolean) => {
      const ok = { own: false, family: false, kid: true }
      // どれかがうまくいかなくても、ほかは合わせる
      for (const { name, local, store, lost } of pairs) {
        if (gone && name === 'family') continue
        if (name === 'kid' && (watching || lost?.())) continue
        try {
          await inTurn(async () => { if (alive) { const done = (await syncPlay(local, store, pull)) === 'ok'; if (name === 'kid') ok.kid &&= done; else ok[name] = done } })
        } catch { if (name === 'kid') ok.kid = false /* 圏外・表がまだ無い: 次の機会に */ }
      }
      if (pull && pairs.every((p) => ok[p.name])) last = Date.now()
      if (alive) setDone({ at, own: ok.own, family: ok.family })
    }
    const run = (pull: boolean, watching = false) => {
      window.clearTimeout(timer); timer = 0
      if (running) { again = true; return running }
      running = once(pull, watching).finally(() => { running = null; if (alive && again) { again = false; later() } })
      return running
    }
    const later = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void run(false), REST_MS) }
    const changed = (e: Event) => { if (!(e instanceof CustomEvent && (e.detail as { quiet?: boolean } | null)?.quiet)) later() }
    const seen = () => {
      if (document.visibilityState === 'hidden') { if (timer) void run(false) } else if (Date.now() - last > AGAIN_MS) void run(true)
    }
    const online = () => void run(true)
    flushRef.current = () => Promise.race([(async () => { await running; await run(false) })(), new Promise<void>((ok) => window.setTimeout(ok, WAIT_MS))])
    void run(true)
    const wait = window.setTimeout(() => setDone((d) => (d?.at === at ? d : { at, own: false, family: false })), WAIT_MS)
    const watch = familyId ? window.setInterval(() => { if (document.visibilityState === 'visible') void run(true, true) }, FAMILY_MS) : 0
    for (const n of PLAY_EVENTS) window.addEventListener(n, changed)
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', online)
    return () => {
      alive = false
      flushRef.current = async () => {}
      if (gone && familyId) forgetFamilyPlay(familyId)   // 読み直しを待つ間に遊んだ分も、残さない
      window.clearTimeout(timer); window.clearTimeout(wait); window.clearInterval(watch)
      for (const n of PLAY_EVENTS) window.removeEventListener(n, changed)
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('online', online)
    }
  }, [no, userId, familyId, at, kidIds, qc])

  const shared = familyId !== null && !noTable
  const shop: ShopId | null = no === null ? (member ? member.member_no : null) : shared ? `f${familyId}` : no
  // このスマホで合わせたことがあれば、待たずに遊べる
  const known = useMemo(() => no !== null && [no, ...(familyId ? [`f${familyId}` as const] : [])].every((s) => playLocal(playKeys(s)).mark().base !== null), [no, familyId])
  const mine = done !== null && done.at === at ? done : null
  const ready = no === null || known || mine !== null, saved = mine !== null && mine.own && (!shared || mine.family)
  const flush = useCallback(() => flushRef.current(), [])
  const value = useMemo(() => ({ shop, ready, saved, flush }), [shop, ready, saved, flush])
  return <PlaySyncContext.Provider value={value}>{children}</PlaySyncContext.Provider>
}
