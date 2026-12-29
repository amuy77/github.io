import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { MutationCache, QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import '../styles/index.css'
import { ClubApp } from './ClubApp'
import { AuthProvider } from '../features/auth/AuthProvider'
import { ToastProvider, toastBus } from '../components/ui/Toast'
import { ErrorBoundary } from '../app/ErrorBoundary'
import { UpdateGate } from '../app/UpdateGate'
import { friendlyError } from '../lib/errors'
import { CLUB_CACHE_KEY } from '../lib/queryCache'

// LaRa Club（お客さん用アプリ）の入口。お店側（src/main.tsx）とは別の入口・別の置き場所。
// 会員証（会員番号・合言葉のもと・スタンプ）は端末に残して、圏外でも会員証を出せるようにする。ログアウト・退会で消す
const CACHE_DAYS = 30
const queryClient = new QueryClient({
  // gcTime に 30 日と書かない: ブラウザの setTimeout は約 24.8 日までしか待てず、こえると「いますぐ」になって、端末から戻した会員証をその場で捨ててしまう。
  // 開いている間は捨てないで、古いものは下の maxAge（30 日）で落とす
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true, gcTime: Infinity } },
  mutationCache: new MutationCache({ onError: (e) => toastBus.error(friendlyError(e)) }),
})
let storage: Storage | undefined
try { storage = window.localStorage } catch { storage = undefined }
const persister = createSyncStoragePersister({ storage: storage ?? null, key: CLUB_CACHE_KEY, throttleTime: 1000 })
const persistOptions = {
  persister,
  maxAge: CACHE_DAYS * 86_400_000,
  buster: 'v1',
  dehydrateOptions: { shouldDehydrateQuery: (q: { state: { status: string } }) => q.state.status === 'success' },
}

// 開いたときは、端末に残っていたものをまず出して、すぐ新しく読みに行く。お店でスタンプを押してもらってすぐ開きなおしたのに、前の数のまま、とならないように（圏外なら残っていたもののまま）
const readAgain = () => { void queryClient.invalidateQueries() }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions} onSuccess={readAgain}>
        <HashRouter>
          <ToastProvider>
            <AuthProvider>
              <UpdateGate><ClubApp /></UpdateGate>
            </AuthProvider>
          </ToastProvider>
        </HashRouter>
      </PersistQueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
)
