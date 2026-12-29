import type { ReactNode } from 'react'
import { useUpdating } from './useUpdate'

/**
 * 「更新」を押したあとは、アプリをまるごとはずして、入れかえが終わるのを待つ画面にする（終わると、ひとりでに開きなおす）。
 * 見た目は、開くときの画面と同じ（index.html の .boot）
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  if (!useUpdating()) return children
  return (
    <div className="boot" role="status">
      <img src={`${import.meta.env.BASE_URL}brand/wordmark.png`} alt="LaRa" width={150} height={53} />
      <p>新しい版に、入れかえてるよ<br />少しだけ待っててね</p>
    </div>
  )
}
