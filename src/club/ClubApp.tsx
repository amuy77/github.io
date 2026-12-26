import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { Soft } from '@/components/ui/Soft'
import { Skeleton } from '@/components/ui/Page'
import { UpdateToast } from '@/app/UpdateToast'
import { finishLineLogin, type LineReturn } from './line'
import { WelcomePage } from './WelcomePage'
import { CardPage } from './CardPage'
import { WorldUnavailable } from './WorldNote'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import { Button } from '@/components/ui/Button'
import { endPreview, PreviewContext, readPreview, shopUrl, staffHere } from './preview'
import { OPEN_TO_ALL } from '@/lib/queryCache'
import { PlaySyncProvider } from './PlaySyncProvider'

const CalendarPage = lazy(() => import('./CalendarPage').then((m) => ({ default: m.CalendarPage })))
const ClubSettingsPage = lazy(() => import('./ClubSettingsPage').then((m) => ({ default: m.ClubSettingsPage })))
const FamilyPage = lazy(() => import('./FamilyPage').then((m) => ({ default: m.FamilyPage })))
const FriendsPage = lazy(() => import('./FriendsPage').then((m) => ({ default: m.FriendsPage })))
const MenuPage = lazy(() => import('./MenuPage').then((m) => ({ default: m.MenuPage })))
const TermsPage = lazy(() => import('./TermsPage').then((m) => ({ default: m.TermsPage })))
// 3D のお店は大きいので、開いたときに読み込む（会員証を先に出す）
const WorldPage = lazy(() => import('./WorldPage'))

/** LINE のログイン画面から戻ってきたところか（URL に code か error が付いている） */
const cameBack = () => /[?&](code|error)=/.test(window.location.search)

function Loading() {
  return <div className="flex flex-col gap-3 pt-[calc(24px+var(--safe-top))]"><Skeleton className="h-8 w-40" /><Skeleton className="h-64" /></div>
}

/** 会員証・設定・3D のお店（ログインした会員も、見本の会員証も同じ画面） */
function ClubRoutes() {
  return (
    <PlaySyncProvider><Suspense fallback={<Loading />}>
      <Routes>
        <Route index element={<CardPage />} />
        <Route path="/settings" element={<ClubSettingsPage />} />
        <Route path="/family" element={<FamilyPage />} />
        <Route path="/friends" element={<FriendsPage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/terms" element={<TermsPage back="/settings" />} />
        {/* 読み込めなかったとき（圏外など）は、わけと会員証への出口を出す */}
        <Route path="/world" element={<ErrorBoundary fallback={<WorldUnavailable />}><WorldPage /></ErrorBoundary>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense></PlaySyncProvider>
  )
}

/** ログインしていないとき: はじめの画面と、メニュー・お店のカレンダー（会員でなくても見られる） */
function GuestRoutes({ back }: { back: LineReturn | 'working' }) {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/menu" element={<MenuPage guest />} />
        <Route path="/calendar" element={<CalendarPage />} />
        {/* お約束は、ログインの前に読める */}
        <Route path="/terms" element={<TermsPage back="/" />} />
        <Route path="*" element={<WelcomePage back={back} />} />
      </Routes>
    </Suspense>
  )
}

/**
 * お店の人のスマホだけ: いちばん上の帯から、お店のアプリへ戻れる（見本の会員証のときは「見本」だと分かるように）。
 * back: 戻る先（お店のアプリの画面。無ければ設定）。
 * 3D のお店は画面いっぱいなので、そこでは出さない（3D のお店には「会員証にもどる」がある）。
 * 帯がスマホの上の切り欠きをよけるので、その下の画面はよけなくてよい（--safe-top を 0 にする）
 */
function StaffBar({ preview, back, children }: { preview: boolean; back?: string; children: ReactNode }) {
  const path = useLocation().pathname
  if (path.startsWith('/world')) return <>{children}</>
  const text = path.startsWith('/menu') ? 'お客さんに見えているメニューだよ' : path.startsWith('/calendar') ? 'お客さんに見えているカレンダーだよ' : preview ? '見本の会員証だよ。お店の人のスマホにだけ出てるよ' : 'お店のアプリにも入っているスマホだよ'
  return (
    <>
      <div className="sticky top-0 z-30 -mx-4 bg-oat-50/95 px-4 pb-2 pt-[calc(8px+var(--safe-top))] backdrop-blur" data-testid="club-staff-bar">
        <div className={preview ? 'flex items-center gap-3 rounded-card border border-mustard-300 bg-mustard-300/30 py-2 pl-3.5 pr-2' : 'flex items-center gap-3 rounded-card border border-line bg-paper py-2 pl-3.5 pr-2'}>
          <Soft as="p" className="min-w-0 flex-1 text-[14px] font-bold leading-snug">{text}</Soft>
          <Button variant="secondary" className="shrink-0" onClick={() => { endPreview(); window.location.assign(shopUrl(back ?? '/settings')) }}>お店にもどる</Button>
        </div>
      </div>
      <div style={{ '--safe-top': '0px' } as CSSProperties}>{children}</div>
    </>
  )
}

/**
 * LaRa Club（お客さん用アプリ）。ログイン前は「ようこそ」、ログイン後は会員証。会員証から「LaRa のお店」（3D の世界）へ行ける。
 * お店のメニュー（/menu）とカレンダー（/calendar）は、ログインしていなくても見られる。
 * お店側のアプリとは入口もログインの置き場所も別（src/lib/supabase/client.ts）。データベースでは別の役割（club_member）で入る。
 * お店の人が、お店のアプリの「お客さんの画面を見る」から来たときは、ログインしていなくても見本の会員証を出す（src/club/preview.ts）
 */
export function ClubApp() {
  const { session, loading } = useAuth()
  const qc = useQueryClient()
  const [back, setBack] = useState<LineReturn | 'working'>(() => (cameBack() ? 'working' : 'none'))
  // お店の人のスマホか・見本で開くように頼まれたか（開いたときに 1 回だけ見る）
  const [staff] = useState(staffHere)
  const [preview] = useState(() => (staff ? readPreview() : null))

  useEffect(() => {
    if (!cameBack()) return
    let alive = true
    void finishLineLogin(window.location.search).then((r) => {
      // URL に付いてきた code は 1 回きり。残さない（読み直しても、もう一度使おうとしない）
      window.history.replaceState(null, '', `${window.location.pathname}#/`)
      if (alive) setBack(r)
    })
    return () => { alive = false }
  }, [])

  // ログアウト・退会したら、端末に残した会員証（合言葉のもと・スタンプ）も消す。お店のメニューとカレンダーは、だれでも見られるものなので残す
  const userId = session?.user.id
  useEffect(() => {
    if (!loading && !userId) qc.removeQueries({ predicate: (q) => !OPEN_TO_ALL.some((k) => k === q.queryKey[0]) })
  }, [loading, userId, qc])

  return (
    <div className="mx-auto min-h-full w-full max-w-[520px] px-4 pb-[calc(32px+var(--safe-bottom))]">
      <main>
      {loading ? <Loading /> : session ? (
        staff ? <StaffBar preview={false}><ClubRoutes /></StaffBar> : <ClubRoutes />
      ) : preview ? (
        <PreviewContext.Provider value={preview}>
          <StaffBar preview back={preview.back}><ClubRoutes /></StaffBar>
        </PreviewContext.Provider>
      ) : (
        <GuestRoutes back={back} />
      )}
      </main>
      <div className="fixed inset-x-0 bottom-[calc(12px+var(--safe-bottom))] z-40 mx-auto w-full max-w-[520px] px-4"><UpdateToast /></div>
    </div>
  )
}
