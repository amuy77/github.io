import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
import type { ClubKidRow } from '@/lib/supabase/database.types'
import { isMissingTable } from '@/features/publicMenu/api'
import { useClubMember } from './api'
import { FAMILY_MAX } from './family'
import { forgetKidPlay, forgetKidsExcept, playKeys, whoKey } from './finds'
import { useClubPreview } from './preview'

/**
 * スマホのない子（「いま遊んでいるのは、だれ？」）。
 * - 入れるのは、会員（おうちの人）。受け取るのは、呼び名だけ（本名・誕生日・年・性別は聞かない）
 * - 入れた人の家族みんなに見える・直せる・消せる。お店の人には見えない
 * - 会員証で「だれ？」を選ぶと、その子の名前で LaRa が呼んで、メニュー図鑑の「食べたよ」と、いちばんの友だち（LaRa か LuRu）がその子の分になる。
 *   選ばなくても、今まで通り遊べる（選ぶのは、このスマホだけの話。サーバーには送らない）
 * - お店（貝がら・家具・魚）は、今まで通り、会員か家族の 1 つ。子どもごとには分けない
 * 表と決まりは supabase/migrations/20270101000000_club_kids.sql。その子の「食べたよ」を合わせるのは PlaySyncProvider.tsx
 */
export const KID_MAX = 6
export const KID_NAME_MAX = 12

export type Kid = Pick<ClubKidRow, 'id' | 'name' | 'user_id'>

/** 呼び名を、データベースが受け取る形に（前後の空白と、見えない文字をとる・12 文字まで） */
export function tidyKidName(s: string): string {
  // eslint-disable-next-line no-control-regex
  return Array.from(s.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()).slice(0, KID_NAME_MAX).join('').trim()
}

/**
 * 家族のカードにいる、スマホのない子（入れた順）。
 * null: まだ始まっていない（データベースの更新の前）→ 画面では、子どもの話をしない。見本の会員証では、だれもいない
 */
export function useKids(enabled = true): Kid[] | null | undefined {
  const preview = useClubPreview()
  const me = useClubMember(enabled).data
  const q = useQuery({
    queryKey: qk.clubKids,
    enabled: enabled && !preview && !!me,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_kids').select('id, name, user_id').order('created_at').order('id').limit(KID_MAX * FAMILY_MAX)
      if (error) { if (isMissingTable(error)) return null; throw error }
      const rows = (data ?? []) as Kid[]
      // いまサーバーから読めた顔ぶれにいない子の分は、このスマホからも消す（家族のだれかが消した・家族からぬけた）。
      // 前に読んだ一覧（端末に残したもの）では消さない: 入れたばかりの子の、まだ送っていない分を消さないように
      forgetKidsExcept(rows.map((k) => k.id))
      return rows
    },
  })
  if (!me) return undefined
  return preview ? NOBODY : q.data
}
const NOBODY: Kid[] = []

export type KidProblem = 'full' | 'offline' | 'gone' | 'failed'
/** うまくいかなかったわけを、LaRa の言葉に */
export function kidProblemText(p: KidProblem): string {
  switch (p) {
    case 'full': return `ひとりが入れられるのは、${KID_MAX} 人までだよ。`
    case 'offline': return 'つながらないみたい。電波のいいところで、もう一度ためしてね。'
    case 'gone': return 'もう、いないみたい。家族のだれかが消したのかも。'
    default: return 'うまくいかなかったみたい。もう一度ためしてね。'
  }
}
type Done = { ok: true } | { ok: false; problem: KidProblem }
const problemOf = (e: { code?: string; message?: string } | null): KidProblem =>
  typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : e?.code === 'P0001' && /kids_full/.test(e.message ?? '') ? 'full' : e?.code ? 'failed' : 'offline'

/** 入れる・呼び名を直す・消す。終わったら、一覧を読み直す */
export function useKidActions() {
  const qc = useQueryClient()
  const me = useClubMember().data
  const again = useCallback(() => qc.invalidateQueries({ queryKey: qk.clubKids }), [qc])
  const add = useCallback(async (name: string): Promise<Done> => {
    if (!me) return { ok: false, problem: 'failed' }
    const { error } = await getSupabase().from('club_kids').insert({ user_id: me.user_id, name: tidyKidName(name) })
    if (error) return { ok: false, problem: problemOf(error) }
    await again()
    return { ok: true }
  }, [me, again])
  const rename = useCallback(async (id: string, name: string): Promise<Done> => {
    const { data, error } = await getSupabase().from('club_kids').update({ name: tidyKidName(name) }).eq('id', id).select('id')
    if (error) return { ok: false, problem: problemOf(error) }
    await again()
    return (data ?? []).length > 0 ? { ok: true } : { ok: false, problem: 'gone' }
  }, [again])
  const remove = useCallback(async (id: string): Promise<Done> => {
    const { error } = await getSupabase().from('club_kids').delete().eq('id', id)
    if (error) return { ok: false, problem: problemOf(error) }
    forgetKidPlay(id)
    if (me && readWho(me.member_no) === id) writeWho(me.member_no, null)
    await again()
    return { ok: true }
  }, [me, again])
  return { add, rename, remove }
}

// ---------- いま遊んでいるのは、だれ？（このスマホに覚える） ----------
const WHO_EVENT = 'lara-who'
export function readWho(memberNo: number): string | null {
  try { return localStorage.getItem(whoKey(memberNo)) || null } catch { return null }
}
/** null: 会員本人（スマホの持ち主） */
export function writeWho(memberNo: number, kidId: string | null) {
  try { if (kidId) localStorage.setItem(whoKey(memberNo), kidId); else localStorage.removeItem(whoKey(memberNo)) } catch { /* 覚えられなくても遊べる */ }
  window.dispatchEvent(new Event(WHO_EVENT))
}
const watchWho = (on: () => void) => {
  window.addEventListener(WHO_EVENT, on); window.addEventListener('storage', on)
  return () => { window.removeEventListener(WHO_EVENT, on); window.removeEventListener('storage', on) }
}

/** いま遊んでいる人 */
export interface Player {
  /** 選んだ子。null: 会員本人 */
  kid: Kid | null
  /** LaRa が呼ぶ名前（子は、入れた呼び名のまま。会員は、会員証の呼び名） */
  name: string
  /** メニュー図鑑（「食べたよ」）を覚える場所。まだ分からない間は null */
  menuKey: string | null
  /** いちばんの友だち（LaRa か LuRu）を覚える場所（club/buddy.ts）。まだ分からない間は null */
  buddyKeys: { buddy: string; asked: string } | null
  /** 選べる子（いなければ、選ぶところは出さない） */
  kids: Kid[]
  choose: (kidId: string | null) => void
}

/**
 * いま遊んでいるのは、だれか。選んだ子がもういなければ（消された）、会員本人に戻る。
 * 子どもの一覧がまだ読めていない間は、選んだ子の分を会員の分に書かないように、menuKey を null にして待つ
 */
export function usePlayer(enabled = true): Player {
  const me = useClubMember(enabled).data
  const kids = useKids(enabled)
  const no = me?.member_no ?? null
  const picked = useSyncExternalStore(watchWho, () => (no === null ? null : readWho(no)), () => null)
  const choose = useCallback((kidId: string | null) => { if (no !== null) writeWho(no, kidId) }, [no])
  return useMemo(() => {
    const list = kids ?? NOBODY
    const kid = picked ? list.find((k) => k.id === picked) ?? null : null
    const waiting = picked !== null && kids === undefined
    const keys = no === null || waiting ? null : playKeys(kid ? `k${kid.id}` : no)
    return {
      kid, kids: list, choose,
      name: kid ? kid.name : me?.display_name ?? '',
      menuKey: keys && keys.menu,
      buddyKeys: keys && { buddy: keys.buddy, asked: keys.buddyAsked },
    }
  }, [kids, picked, me?.display_name, no, choose])
}
