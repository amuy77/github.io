import { expect, type Page } from '@playwright/test'

/** いま画面に見えている、外の地面（庭・浜辺・海）。お店の中から、決まった場所を知らない人がタップするように、画面を細かく見ていって探す */
const outsidePoints = (page: Page) => page.evaluate(() => {
  type V = { x: number; z: number }
  type In = { ndc: { set(x: number, y: number): void }; ray: { setFromCamera(a: unknown, c: unknown): void; intersectObjects(l: unknown[], r: boolean): { object: unknown; point: V }[] }; camera: unknown; outGround: unknown[]; pickList(): unknown[]; blockers(): unknown[] }
  const l = (window as unknown as { __lara: In }).__lara, r = document.querySelector('canvas')!.getBoundingClientRect(), out: { x: number; y: number }[] = []
  let all = 0
  for (let y = r.top + 12; y < r.bottom; y += 24) for (let x = r.left + 12; x < r.right; x += 24) {
    if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue
    all++
    l.ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); l.ray.setFromCamera(l.ndc, l.camera)
    if (l.ray.intersectObjects(l.pickList(), true).length) continue
    const hit = l.ray.intersectObjects([...l.outGround, ...l.blockers()], true)[0]
    if (hit && l.outGround.includes(hit.object) && !(hit.point.x > -3.5 && hit.point.x < 4.8 && hit.point.z > -3 && hit.point.z < 5.7)) out.push({ x, y })
  }
  return { all, out }
})
/**
 * カメラが止まるまで待つ（「向きを戻す」のあとは、ボタンが消えてからも、少しのあいだ動いている）。
 * くらべる前に、絵が何枚か進むのを待つ（重い機械では、1 枚も進まないうちに 2 回見て、止まったと思ってしまう）。
 * 待っている間に LaRa が自分で外へ出ると、カメラがついていって、いつまでも止まらない。だから、いまいるところに、いてもらう。
 * 見くらべるのは、カメラの場所だけ。カメラは、だんだんゆっくりになって止まるので、1cm より小さい動きは、止まったとみなす
 */
async function cameraStill(page: Page) {
  type L = { lastT: number; nextSwitch: number; debugState(): { look: { cam: number[]; target: number[] } } }
  const look = () => page.evaluate(async () => {
    const l = (window as unknown as { __lara: L }).__lara
    l.nextSwitch = l.lastT + 1e6
    for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(r))
    const { cam, target } = l.debugState().look
    return [...cam, ...target].map((v) => v.toFixed(2)).join()
  })
  let last = await look()
  await expect.poll(async () => { const now = await look(), same = now === last; last = now; return same }, { intervals: [250], timeout: 30_000 }).toBe(true)
}
/**
 * お店の中から、外をタップする（LaRa がおでかけする）。
 * まわりも地面のところをえらぶ（木や花壇のすぐきわだと、カメラがほんの少し動いただけで、そっちをさわってしまう）
 */
export async function tapOutside(page: Page) {
  await cameraStill(page)
  const { out } = await outsidePoints(page)
  expect(out.length, 'some of the outside is on screen').toBeGreaterThan(0)
  const has = new Set(out.map((p) => `${p.x},${p.y}`)), near = [-24, 0, 24]
  const open = out.filter((p) => near.every((dx) => near.every((dy) => has.has(`${p.x + dx},${p.y + dy}`))))
  const list = open.length ? open : out, p = list[Math.floor(list.length / 2)]
  await page.mouse.click(p.x, p.y)
}
