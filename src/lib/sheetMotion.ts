/**
 * シートが開く・閉じる動きの間かどうか。3D のお店は、その間だけ描くのを休む（描くのに時間がかかるスマホで、シートの動きがカクつかないように）。
 * 動きが終わらないことがあっても 3D が止まったままにならないよう、長くても LIMIT で終わりにする
 */
const LIMIT = 900
const moving = new Map<symbol, number>()

export function sheetMoves(id: symbol, now = performance.now()) { moving.set(id, now + LIMIT) }
export function sheetRests(id: symbol) { moving.delete(id) }
export function isSheetMoving(now = performance.now()): boolean {
  for (const [id, until] of moving) { if (until > now) return true; moving.delete(id) }
  return false
}
