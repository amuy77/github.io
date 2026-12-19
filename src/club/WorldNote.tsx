import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { MascotSays } from '@/components/mascot/Mascot'

/**
 * 「LaRa のお店」を出せないとき（3D が使えない端末・絵が止まった・電波がなくて読み込めなかった）に、わけと出口を LaRa の言葉で。
 * 会員証にはいつでも戻れる
 */
export function WorldNote({ children, retryLabel, onRetry }: { children: ReactNode; retryLabel?: string; onRetry?: () => void }) {
  const nav = useNavigate()
  return (
    <div className="flex flex-col gap-4 pt-[calc(32px+var(--safe-top))]" data-testid="world-note">
      <MascotSays mood="worried">{children}</MascotSays>
      {onRetry && <Button full onClick={onRetry}>{retryLabel ?? 'もう一度ひらく'}</Button>}
      <Button variant="secondary" full onClick={() => nav('/')}>会員証にもどる</Button>
    </div>
  )
}

/** お店の画面そのものを読み込めなかったとき（圏外で、まだ一度も開いていないなど） */
export function WorldUnavailable() {
  return <WorldNote retryLabel="もう一度ためす" onRetry={() => window.location.reload()}>いまは、お店をひらけないみたい。電波のいいところで、もう一度ためしてね。</WorldNote>
}
