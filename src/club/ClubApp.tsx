import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { Skeleton } from '@/components/ui/Page'
import { UpdateToast } from '@/app/UpdateToast'
import { finishLineLogin, type LineReturn } from './line'
import { WelcomePage } from './WelcomePage'
import { CardPage } from './CardPage'
import { WorldUnavailable } from './WorldNote'
import { ErrorBoundary } from '@/app/ErrorBoundary'

const ClubSettingsPage = lazy(() => import('./ClubSettingsPage').then((m) => ({ default: m.ClubSettingsPage })))
// 3D のお店は大きいので、開いたときに読み込む（会員証を先に出す）
const WorldPage = lazy(() => import('./WorldPage'))

/** LINE のログイン画面から戻ってきたところか（URL に code か error が付いている） */
const cameBack = () => /[?&](code|error)=/.test(window.location.search)

function Loading() {
  return <div className="flex flex-col gap-3 pt-[calc(24px+var(--safe-top))]"><Skeleton className="h-8 w-40" /><Skeleton className="h-64" /></div>
}

/**
 * LaRa Club（お客さん用アプリ）。ログイン前は「ようこそ」、ログイン後は会員証。会員証から「LaRa のお店」（3D の世界）へ行ける。
 * お店側のアプリとは入口もログインの置き場所も別（src/lib/supabase/client.ts）。データベースでは別の役割（club_member）で入る
 */
export function ClubApp() {
  const { session, loading } = useAuth()
  const qc = useQueryClient()
  const [back, setBack] = useState<LineReturn | 'working'>(() => (cameBack() ? 'working' : 'none'))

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

  // ログアウト・退会したら、端末に残した会員証（合言葉のもと・スタンプ）も消す
  const userId = session?.user.id
  useEffect(() => { if (!loading && !userId) qc.clear() }, [loading, userId, qc])

  return (
    <div className="mx-auto min-h-full w-full max-w-[520px] px-4 pb-[calc(32px+var(--safe-bottom))]">
      {loading ? <Loading /> : !session ? (
        <WelcomePage back={back} />
      ) : (
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route index element={<CardPage />} />
            <Route path="/settings" element={<ClubSettingsPage />} />
            {/* 読み込めなかったとき（圏外など）は、わけと会員証への出口を出す */}
            <Route path="/world" element={<ErrorBoundary fallback={<WorldUnavailable />}><WorldPage /></ErrorBoundary>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      )}
      <div className="fixed inset-x-0 bottom-[calc(12px+var(--safe-bottom))] z-40 mx-auto w-full max-w-[520px] px-4"><UpdateToast /></div>
    </div>
  )
}
