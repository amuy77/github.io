import type { Page } from '@playwright/test'

/**
 * ページの中の「いま」（Date）だけを、この日時で止める。開く前に呼ぶ（開き直しても、そのまま）。
 *
 * page.clock.setFixedTime は、日付といっしょに、タイマー・描画の合図・performance.now まで作り物にする。
 * 作り物の時計は、少しずつしか進めないので、3D で 1 コマに時間がかかる画面（CI の、絵を CPU で描く機械）では、
 * 中の時間が何倍もゆっくりになって、カメラも、出てくるまでの間も、いつまでも終わらない。3D で長く遊ぶテストでは、こちらを使う
 */
export async function stopDate(page: Page, at: Date) {
  await page.addInitScript((ms) => {
    const Real = Date
    window.Date = new Proxy(Real, {
      construct: (t, args: unknown[], self) => Reflect.construct(t, args.length ? args : [ms], self === window.Date ? t : self) as Date,
      apply: () => new Real(ms).toString(),
      get: (t, k) => (k === 'now' ? () => ms : Reflect.get(t, k) as unknown),
    })
  }, at.getTime())
}
