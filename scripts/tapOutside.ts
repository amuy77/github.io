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
/** お店の中から、外をタップする（LaRa がおでかけする） */
export async function tapOutside(page: Page) {
  const { out } = await outsidePoints(page)
  expect(out.length, 'some of the outside is on screen').toBeGreaterThan(0)
  const p = out[Math.floor(out.length / 2)]
  await page.mouse.click(p.x, p.y)
}
