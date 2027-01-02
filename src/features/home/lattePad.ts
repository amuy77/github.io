/** お絵かきラテの、かくところ（指の動きは drawPad.ts、絵の具は lattePaint.ts）。canvas は、3D のカップの泡にはる（shop3d/lattePieces.ts） */
import { DrawPad } from './drawPad'
import { MAX_CODE, type DrinkId, type Latte, type Op } from './latte'
import { paintFoam, paintOp } from './lattePaint'

export class LattePad extends DrawPad {
  private drink: DrinkId = 'milk'
  constructor() { super(MAX_CODE - 1); this.load([]) }
  protected ground(ctx: CanvasRenderingContext2D, size: number) { paintFoam(ctx, size, this.drink) }
  protected mark(ctx: CanvasRenderingContext2D, size: number, o: Op, from?: number) { paintOp(ctx, size, o, from) }
  protected inside(x: number, y: number) { return Math.hypot(x, y) < 1.03 }
  /** いまの絵を、これにする（のみものをかえた・もどす・おまかせ） */
  set(l: Latte) { this.drink = l.drink; this.load(l.ops) }
  get latte(): Latte { return { drink: this.drink, ops: this.drawn } }
}
