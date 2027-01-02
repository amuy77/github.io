/**
 * 指でかくところ（お絵かきラテ・おようふくづくり）。指（ペン・矢印キー）の動きを、線の通り道（latte.ts の Op）にして、canvas にかく。
 * 画面に出ている絵は、覚える絵と同じもの（覚えるときに、形がかわらない）。canvas は、3D のカップの泡・大きなふくにはる。
 * 場所は、まん中を 0、ふちを 1 とする
 */
import { costOf, encodeOps, fromGrid, toGrid, type Mode, type Op } from './latte'

export interface PadTool { k: Op['k']; c: number; s: number; m: Mode }
/** 点と点の間（マス目）: いちばん近い・まっすぐなところで、いちばん遠い・のばすとき */
const NEAR = 3, FAR = 13, PULL_GAP = 5
/** まっすぐと見なす、線からのずれ（マス目） */
const FLAT = 0.7
const PAD = 512

/** 何にかくか（ラテの泡・ふく）は、これをもとに作る: 下の絵（ground）・ひとつかく（mark）・かけるところ（inside）・覚えられる長さ（room） */
export abstract class DrawPad {
  readonly canvas = document.createElement('canvas')
  readonly size = PAD
  tool: PadTool = { k: 'line', c: 0, s: 0, m: 0 }
  private ctx: CanvasRenderingContext2D
  /** かき終わったところまでの絵（いまの線は、この上に、かき直す） */
  private base = document.createElement('canvas')
  private ops: Op[] = []
  private left = 0
  /** かいている途中のもの。skip: まっすぐなので、はぶいた点。in: かけるところを通ったか */
  private live: { id: number; op: Op & { p: number[] }; skip: [number, number][]; at: [number, number]; in: boolean } | null = null
  /** 絵が変わった（3D のほうで、かき直す） */
  onPaint: (() => void) | null = null
  /** 何もかいていないときの絵（前の絵は、ここで消す） */
  protected abstract ground(ctx: CanvasRenderingContext2D, size: number): void
  /** ひとつかく。from: のばす の、もうかいた点の数 */
  protected abstract mark(ctx: CanvasRenderingContext2D, size: number, o: Op, from?: number): void
  /** かけるところの中か（まん中が 0、ふちが 1） */
  protected abstract inside(x: number, y: number): boolean
  constructor(private room: number) {
    this.canvas.width = this.canvas.height = this.base.width = this.base.height = PAD
    this.ctx = this.canvas.getContext('2d')!
  }
  /** いまの絵を、これにする（もどす・おまかせ・はじめから） */
  load(ops: readonly Op[]) {
    this.live = null; this.ops = [...ops]
    this.left = this.room - encodeOps(ops).length
    this.ground(this.ctx, PAD)
    for (const o of ops) this.mark(this.ctx, PAD, o)
    this.keep(); this.onPaint?.()
  }
  get drawn(): readonly Op[] { return [...this.ops] }
  get drawing() { return !!this.live }
  /** まだ、かけるか（1 まいに覚えられる長さまで） */
  get full() { return this.left < 5 }
  /** いまの絵を、下絵にする */
  private keep() { this.copy(this.base.getContext('2d')!, this.canvas) }
  private copy(to: CanvasRenderingContext2D, from: HTMLCanvasElement) { to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalCompositeOperation = 'copy'; to.drawImage(from, 0, 0); to.restore() }

  /** 指をおいた。かけないとき（いっぱい・ほかの指でかいている）は false */
  down(id: number, x: number, y: number): boolean {
    if (this.live || this.full) return false
    const { k, c, s, m } = this.tool, p = [toGrid(x), toGrid(y)], op = k === 'line' ? { k, c, m, p } : k === 'pull' ? { k, m, p } : { k, s, m, p }
    this.live = { id, op, skip: [], at: [p[0], p[1]], in: this.inside(x, y) }
    this.paint(0)
    return true
  }
  move(id: number, x: number, y: number) {
    const f = this.live
    if (!f || f.id !== id) return
    const q: [number, number] = [toGrid(x), toGrid(y)], p = f.op.p, n = p.length
    f.at = q; f.in = this.inside(x, y) || (f.in && f.op.k !== 'stamp')   // ぺたんとつけるものは、外ではなすと、やめる
    // ぺたんとつけるものは、指をはなすまで、ついてくる
    if (f.op.k === 'stamp') { [p[0], p[1]] = q; this.paint(0); return }
    const d = Math.hypot(q[0] - p[n - 2], q[1] - p[n - 1])
    if (f.op.k === 'pull') {
      if (d < PULL_GAP || this.left < 3 + n + 2) return
      p.push(...q); this.paint(n / 2); return
    }
    if (d >= NEAR) {
      // まっすぐ進んでいる間は、さいごの点を先へ動かす（覚える点が、少なくてすむ）
      const ax = p[n - 4], ay = p[n - 3], len = n > 2 ? Math.hypot(q[0] - ax, q[1] - ay) : 0
      const off = (x0: number, y0: number) => Math.abs((q[0] - ax) * (y0 - ay) - (q[1] - ay) * (x0 - ax)) / len
      const ahead = len > 0 && (q[0] - p[n - 2]) * (p[n - 2] - ax) + (q[1] - p[n - 1]) * (p[n - 1] - ay) > 0
      if (ahead && len <= FAR && [...f.skip, [p[n - 2], p[n - 1]]].every(([a, b]) => off(a, b) <= FLAT)) { f.skip.push([p[n - 2], p[n - 1]]); p[n - 2] = q[0]; p[n - 1] = q[1] }
      else if (this.left >= 3 + n + 2) { f.skip = []; p.push(...q) }
    }
    this.paint(0)
  }
  /** 指をはなした。ok: false なら、いまの分は、なかったことに（外だけをなぞったときも）。かいたら true */
  up(id: number, on = true): boolean {
    const f = this.live, ok = on && !!f?.in
    if (!f || f.id !== id) return false
    this.live = null
    const p = f.op.p, n = p.length, [x, y] = f.at
    if (ok && f.op.k === 'line' && n > 1 && Math.hypot(x - p[n - 2], y - p[n - 1]) >= 1 && (n > 2 || Math.hypot(x - p[0], y - p[1]) >= 2) && this.left >= 3 + n + 2) p.push(x, y)
    // 引っぱらずに、ちょんとさわっただけの「のばす」は、何もしない
    if (!ok || (f.op.k === 'pull' && n < 4)) { this.copy(this.ctx, this.base); this.onPaint?.(); return false }
    this.ops.push(f.op); this.left -= costOf(f.op)
    if (f.op.k === 'line') { this.copy(this.ctx, this.base); this.mark(this.ctx, PAD, f.op) }
    this.keep(); this.onPaint?.()
    return true
  }
  /** いま、かいている分。from: のばす の、もうかいた点の数 */
  private paint(from: number) {
    const f = this.live!, o = f.op
    if (o.k !== 'pull') {
      this.copy(this.ctx, this.base)
      const n = o.p.length, tail = o.k === 'line' && Math.hypot(f.at[0] - o.p[n - 2], f.at[1] - o.p[n - 1]) >= 1 ? f.at : []
      this.mark(this.ctx, PAD, { ...o, p: [...o.p, ...tail] })
    } else this.mark(this.ctx, PAD, o, from)
    this.onPaint?.()
  }
  /** 確認用: かいた線の、点 i の場所 */
  debugPoint(op: number, i: number): [number, number] | null { const p = this.ops[op]?.p; return p && i * 2 < p.length ? [fromGrid(p[i * 2]), fromGrid(p[i * 2 + 1])] : null }
}
