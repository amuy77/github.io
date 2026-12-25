/** 前に確かめてから、次に確かめるまで（行ったり来たりするたびに、通信しない） */
export const CHECK_GAP_MS = 10 * 60_000

const watching = new WeakSet<object>()

/**
 * アプリに戻ってきたとき・電波が戻ったときに、新しい版がないか確かめる。
 * ブラウザがひとりでに確かめるのは、ページを開きなおしたときだけ。ホーム画面に置いたアプリは、閉じずに何日も使うことが多いので、
 * これが無いと、新しい版を出しても気づかない。見つかったら、いつもの「新しいバージョンがあります」が出る（勝手に読みなおさない）
 */
export function checkOnReturn(reg: Pick<ServiceWorkerRegistration, 'update'>, now: () => number = Date.now) {
  // 画面を作りなおしても（ログインしなおしたときなど）、見張りは 1 つだけ
  if (watching.has(reg)) return
  watching.add(reg)
  let last = now()
  const check = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || now() - last < CHECK_GAP_MS) return
    last = now()
    // 圏外や、つながりの悪いときは、次に戻ってきたときにまた確かめる
    void reg.update().catch(() => { last = 0 })
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
}
