import { createContext, useContext } from 'react'
import type { ClubMemberRow, ClubVisitRow } from '@/lib/supabase/database.types'
import { jstDay } from './stamps'

/**
 * 見本の会員証（お店の人が、お店のアプリから「お客さんの画面」をのぞくとき）。
 * お店のアプリの「お客さんの画面を見る」が、このタブにだけ印（sessionStorage）を付けて LaRa Club を開く。
 * LaRa Club は、印があって、しかもこの端末でお店のアプリにログインしているときだけ、見本の会員証を出す（お客さんのスマホでは出ない）。
 * 見本はデータベースにさわらない。会員番号・スタンプは作りもの。3D のお店で遊んだことは、見本の会員番号の分として、このスマホにだけ残る
 */
export const PREVIEW_KEY = 'lara.club.preview'
/** 見本の会員番号（本物の会員番号は 1001 から。重ならない） */
export const PREVIEW_NO = 1000
/** 見本のスタンプの数（1 枚目がいっぱいで、2 枚目の途中: カードが何枚も続くことが分かる） */
export const PREVIEW_STAMPS = 13
/** 見本の LaRa の木: みんなの来店の合計（花がさいて、ブランコが届いたところ。features/home/tree.ts） */
export const PREVIEW_TREE = 420
/** 見本の会員証の合言葉のもと（QR と 6 けたを出すためだけ。データベースには無いので、読んでもスタンプは押せない） */
export const PREVIEW_SECRET = 'lara-club-preview'

/** back: 「お店にもどる」で戻る、お店のアプリの画面（# のあと）。無ければ設定 */
export type ClubPreview = { name: string; back?: string }
const SAFE_BACK = /^\/[a-z0-9/_-]*$/i

/** この端末で、お店のアプリにログインしているか（同じサイトなので、お店側のログインの置き場所が見える。中身は使わない） */
export function staffHere(url: string | undefined = import.meta.env.VITE_SUPABASE_URL): boolean {
  try {
    if (!url) return false
    const ref = new URL(url).hostname.split('.')[0]
    const saved = JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) ?? 'null') as { access_token?: unknown } | null
    return typeof saved?.access_token === 'string' && saved.access_token !== ''
  } catch { return false }
}

/** お店のアプリから見本で開くように頼まれているか（このタブだけ） */
export function readPreview(): ClubPreview | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(PREVIEW_KEY) ?? 'null') as Partial<ClubPreview> | null
    if (!v || typeof v.name !== 'string') return null
    return typeof v.back === 'string' && SAFE_BACK.test(v.back) ? { name: v.name.slice(0, 20), back: v.back } : { name: v.name.slice(0, 20) }
  } catch { return null }
}
/** お店のアプリ: 見本で開いてね、の印を付ける（呼び名は、ログインしている人の呼び名。back は、戻ってくる画面） */
export function startPreview(name: string, back?: string) {
  const v: ClubPreview = back && SAFE_BACK.test(back) ? { name: name.slice(0, 20), back } : { name: name.slice(0, 20) }
  try { sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(v)) } catch { /* 印を付けられなくても、Club のはじめの画面は開ける */ }
}
export function endPreview() {
  try { sessionStorage.removeItem(PREVIEW_KEY) } catch { /* noop */ }
}
/** お店のアプリの、この画面の URL（Club の置き場所 /github.io/club/ の 1 つ上） */
export function shopUrl(hash: string, base: string = import.meta.env.BASE_URL): string {
  return `${base.replace(/club\/$/, '')}#${hash}`
}

/** 見本の会員 */
export function previewMember(name: string, nowMs: number): ClubMemberRow {
  const at = new Date(nowMs - 40 * 86_400_000).toISOString()
  return { user_id: 'preview', shop_id: 'preview', member_no: PREVIEW_NO, display_name: name, created_at: at, updated_at: at }
}
/** 見本の来店（新しい順）。きのうから、2〜4 日おきに。今日はまだ（お店で見せる前の、いつもの会員証） */
export function previewVisits(nowMs: number, n: number = PREVIEW_STAMPS): Pick<ClubVisitRow, 'id' | 'day' | 'created_at'>[] {
  const gaps = [1, 3, 2, 4, 3, 2, 3]
  const out: Pick<ClubVisitRow, 'id' | 'day' | 'created_at'>[] = []
  let back = 0
  for (let i = 0; i < n; i++) {
    back += gaps[i % gaps.length]
    const at = nowMs - back * 86_400_000
    out.push({ id: `preview-${i}`, day: jstDay(at), created_at: new Date(at).toISOString() })
  }
  return out
}

/** いま見本の会員証を出しているか（出していなければ null） */
export const PreviewContext = createContext<ClubPreview | null>(null)
export const useClubPreview = () => useContext(PreviewContext)
