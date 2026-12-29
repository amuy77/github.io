import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Soft } from '@/components/ui/Soft'
import { startUpdate, triedLately, watchForUpdate } from './updateCheck'
import { useUpdateState } from './useUpdate'

/**
 * 新しいバージョンがあるときだけ出る小さな案内（入力中に勝手にリロードしない）。置き場所は AppShell のボトムの積み重ね。
 * 出るのは 2 つのとき: 新しい版の用意ができた（ブラウザが受け取りおえた）・新しい版が公開されているのを、アプリが見つけた。
 * 「あとで」は、次にアプリへ戻ってくるまで
 */
export function UpdateToast() {
  const { needRefresh: [ready] } = useRegisterSW()
  const newer = useUpdateState() === 'newer'
  const [later, setLater] = useState(false)
  useEffect(() => watchForUpdate(), [])
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') setLater(false) }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  if (later || !(ready || (newer && !triedLately()))) return null
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-paper p-3 shadow-sheet">
      <span className="text-xl" aria-hidden>✨</span>
      <Soft as="p" className="flex-1 text-[13px] font-bold">新しいバージョンがあります</Soft>
      <button type="button" className="hit h-9 rounded-chip bg-green-600 px-3 text-[13px] font-bold text-white" onClick={startUpdate}>更新</button>
      <button type="button" className="hit h-9 rounded-chip px-2 text-[13px] font-bold text-muted" onClick={() => setLater(true)}>あとで</button>
    </div>
  )
}
