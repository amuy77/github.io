// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { ASLEEP, CASTLE_SHELLS, COLS, DECOS, EMPTY_BOOK, EMPTY_CASTLE, HIGH, KEEP, PAID, ROWS, SANDS, SECRETS, castleCount, castleName, castleOf, countOf, decode, dig, encode, finish, freshCastle, pieceById, put, readCastle, remarkOf, saveCastle, secretOf, spotFor, standCastle, tidyRows, writeCastle, type Castle, type CastleBook, type PieceId } from './castle'
import { NEW_BONUS } from './shells'

const D = '2027-07-20', T = 1_800_000_000_000
const at = (ch: string) => ch.charCodeAt(0) - 65
const ok = (c: ReturnType<typeof put>): Castle => { if (typeof c === 'string') throw new Error(c); return c }
/** ますを決めて置く（'Kt' = K のますに、とう） */
const build = (...steps: [string, PieceId][]) => steps.reduce<Castle>((c, [ch, id]) => ok(put(c, id, at(ch))), EMPTY_CASTLE)
/** ボタンだけを押して置く */
const press = (c: Castle, id: PieceId) => { const i = spotFor(c, id); return i === null ? null : ok(put(c, id, i)) }
const mash = (...ids: PieceId[]) => ids.reduce<Castle>((c, id) => press(c, id) ?? c, EMPTY_CASTLE)
const PIECES = [...SANDS, ...DECOS]

describe('すなのお城: つむ・かざる・とる', () => {
  it('やねとかざりは、いつもいちばん上。あとから下につんでも、やねごと高くなる', () => {
    const c = build(['K', 'tou'], ['K', 'yane'], ['K', 'hata'], ['K', 'kabe'])
    expect(c[at('K')]).toEqual({ blocks: ['tou', 'kabe'], cap: 'yane', deco: 'hata', wet: false })
    expect(countOf(c)).toBe(4)
    // やねとかざりは、前のものと入れかわる
    expect(ok(put(ok(put(c, 'yama', at('K'))), 'hana', at('K')))[at('K')]).toMatchObject({ cap: 'yama', deco: 'hana' })
  })
  it('置けないのは、いちばん高いとき・すなの上のお水・もう同じものがあるときだけ', () => {
    const full = build(...Array.from({ length: HIGH }, (): [string, PieceId] => ['H', 'tou']))
    expect(put(full, 'kabe', at('H'))).toBe('high')
    expect(put(full, 'hori', at('H'))).toBe('dry')
    expect(put(ok(put(full, 'yane', at('H'))), 'yane', at('H'))).toBe('same')
    // お水のますに、すなをのせると、うまる。かざりは、うかべられる
    const pool = build(['P', 'hori'], ['P', 'hana'])
    expect(pool[at('P')]).toEqual({ blocks: [], cap: null, deco: 'hana', wet: true })
    expect(ok(put(pool, 'kabe', at('P')))[at('P')]).toEqual({ blocks: ['kabe'], cap: null, deco: 'hana', wet: false })
  })
  it('シャベル: 上から順にとれる。ぜんぶとったら、何も無いますにもどる', () => {
    let c: Castle | null = build(['H', 'tou'], ['H', 'mon'], ['H', 'yane'], ['H', 'hata'])
    const left: string[] = []
    while ((c = dig(c!, at('H')))) left.push(encode(c))
    expect(left).toEqual(['Htmy', 'Htm', 'Ht', ''])
    expect(encode(dig(build(['B', 'hori']), at('B'))!)).toBe('')
    expect(dig(EMPTY_CASTLE, 0)).toBeNull()
  })
})

describe('すなのお城: ボタンで置くところ', () => {
  it('どのボタンを押しつづけても、置けるところが無くなるまで、かならず置ける', () => {
    for (const { id } of PIECES) {
      let c: Castle = EMPTY_CASTLE, n = 0
      for (;;) { const next = press(c, id); if (!next) break; c = next; expect(countOf(c), id).toBe(++n); expect(n).toBeLessThan(80) }
      expect(n, id).toBe(['kabe', 'tou', 'mon'].includes(id) ? COLS * ROWS * HIGH : COLS * ROWS)
    }
  })
  it('とうは、まず四つの角に。もんは、手前のまん中に。やねは、とうの上に', () => {
    expect(encode(mash('tou', 'tou', 'tou', 'tou')).replace(/t/g, '')).toBe('AEKO')
    expect(encode(mash('mon'))).toBe('Mm')
    expect(encode(mash('tou', 'kabe', 'yane'))).toBe('KtyLk')
    expect(encode(mash('yane'))).toBe('Hy')
  })
  it('でたらめにボタンを押しても、おかしな形にならない（覚えて、読みもどせる）', () => {
    let seed = 7
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let k = 0; k < 40; k++) {
      let c: Castle = EMPTY_CASTLE
      for (let i = 0; i < 60; i++) {
        const id = PIECES[Math.floor(r() * PIECES.length)].id, cell = r() < 0.5 ? spotFor(c, id) : Math.floor(r() * COLS * ROWS)
        if (r() < 0.15) { c = dig(c, Math.floor(r() * COLS * ROWS)) ?? c; continue }
        const next = cell === null ? 'full' : put(c, id, cell)
        if (typeof next !== 'string') c = next
      }
      expect(decode(encode(c)), encode(c)).toEqual(c)
      expect(encode(c).length).toBeLessThanOrEqual(120)
    }
  })
  it('かざりは、まだかざりの無いところへ', () => {
    let c: Castle = mash('tou', 'tou', 'mon', 'yane', 'kabe', 'kabe')
    for (let i = 0; i < 6; i++) { const cell = spotFor(c, 'hata')!; expect(c[cell]?.deco ?? null).toBeNull(); c = ok(put(c, 'hata', cell)) }
    expect(c.filter((x) => x?.deco === 'hata')).toHaveLength(6)
  })
})

describe('すなのお城: 覚える形', () => {
  it('知らない形・こわれた形は、読まない', () => {
    for (const s of ['Zt', 'At1', 'Ayt', 'Atttt', 'Aot', 'Ahi', 'AtAt', 'tA', 'Aq', 'Ayy']) expect(decode(s), s).toBeNull()
    expect(decode('')).toEqual(EMPTY_CASTLE)
  })
  it('1 文字の名前は、重ならない', () => { expect(new Set(PIECES.map((p) => p.c)).size).toBe(PIECES.length) })
})

describe('すなのお城: ひみつのお城', () => {
  it('図かんの絵は、どれも、そのお城の作り方のとおり', () => {
    for (const s of SECRETS) {
      const c = decode(s.art)
      expect(c, s.id).not.toBeNull()
      expect(s.is(c!), s.id).toBe(true)
      // ほかのひみつと、まちがえない（はじめて作ったときに、その名前で出る）
      expect(secretOf(EMPTY_BOOK, c!)?.id, s.id).toBe(s.id)
    }
  })
  it('とちゅうのお城は、ひみつにならない。まだ作っていないものを、先に見つける', () => {
    expect(secretOf(EMPTY_BOOK, EMPTY_CASTLE)).toBeNull()
    expect(secretOf(EMPTY_BOOK, build(['H', 'tou']))).toBeNull()
    expect(secretOf(EMPTY_BOOK, build(['H', 'tou'], ['H', 'hata']))?.id).toBe('chibi')
    expect(secretOf(EMPTY_BOOK, build(['H', 'tou'], ['H', 'hata'], ['G', 'kabe']))).toBeNull()
    let both = build(['A', 'tou'], ['E', 'tou'], ['P', 'tou'], ['T', 'tou'])
    for (let i = 0; i < 6; i++) both = press(both, 'hata')!
    expect(secretOf({ got: {} }, both)?.id).toBe('yosumi')
    expect(secretOf({ got: { yosumi: { n: 1, first: D } } }, both)?.id).toBe('hata')
    expect(secretOf({ got: { yosumi: { n: 1, first: D }, hata: { n: 1, first: D } } }, both)?.id).toBe('yosumi')
  })
  it('ボタンだけでも、ひみつのお城が見つかる（小さい子・キーボードでも）', () => {
    const many = (id: PieceId, n: number) => Array<PieceId>(n).fill(id)
    const by = (...ids: PieceId[]) => secretOf(EMPTY_BOOK, mash(...ids))?.id
    expect(by('tou', 'hata')).toBe('chibi')
    // とうを 4 回押しただけなら、お水の手前に立つ、ふつうのお城（いつも「ひみつ」にならないように）
    expect(by(...many('tou', 4))).toBeUndefined()
    expect(by(...many('hori', 8))).toBe('mizu')
    expect(by(...many('yama', 6))).toBe('dango')
    expect(by(...many('akari', 6))).toBe('akari')
    expect(by(...many('kai', 6))).toBe('kai')
    expect(by(...many('kusa', 6))).toBe('jungle')
    expect(by(...many('hata', 6))).toBe('hata')
    // ぜんぶのボタンを、1 回ずつ
    expect(by(...PIECES.map((p) => p.id))).toBe('minna')
  })
})

describe('すなのお城: 言葉', () => {
  it('LaRa のひとことは、どれも 22 文字まで。言葉の間に、空白を入れない', () => {
    for (const l of [...PIECES, ...SECRETS, ASLEEP]) { expect([...l.line].length, l.line).toBeLessThanOrEqual(22); expect(l.line).not.toMatch(/[ \u3000]/) }
  })
  it('名前: 大きさと、いちばん多いかざり', () => {
    expect(castleName(build(['H', 'tou']))).toBe('ちいさな、すなのお城')
    // ひみつのお城の名前は、ふつうの名前と重ならない
    const plainNames = DECOS.map((d) => `${d.name}のお城`)
    for (const x of SECRETS) expect(plainNames).not.toContain(x.name)
    expect(castleName(mash(...Array<PieceId>(8).fill('kabe'), 'hana', 'hana', 'hata'))).toBe('お花のお城')
    expect(castleName(mash(...Array<PieceId>(24).fill('kabe'), 'kai'))).toBe('大きな、貝がらのお城')
  })
  it('ひとことは、つかったもののことだけ', () => {
    const c = build(['H', 'tou'], ['P', 'hori'], ['H', 'akari'])
    const keys = new Set(Array.from({ length: 30 }, (_, i) => remarkOf(c, () => i / 30).key))
    expect(keys).toEqual(new Set(['castle.on.tou', 'castle.on.hori', 'castle.on.akari']))
  })
})

describe('すなのお城: 帳面', () => {
  beforeEach(() => localStorage.clear())
  const one = build(['H', 'tou'], ['K', 'kabe']), two = ok(put(one, 'hana', at('Q')))
  it('ひとつ置くたびに覚える。つづきは同じお城、「あたらしいお城」なら別のお城。前のお城ものこる', () => {
    let b = saveCastle(EMPTY_BOOK, D, one, T)
    expect(castleOf(b)).toEqual(one)
    b = saveCastle(b, '2027-07-21', two, T + 10)
    expect(b.list).toHaveLength(1)
    expect(b.list[0]).toMatchObject({ day: '2027-07-21', s: encode(two), t: T + 10 })
    expect(saveCastle(b, D, two, T + 20)).toBe(b)
    const old = b.cur!
    b = freshCastle(b, T + 30)
    expect(castleOf(b)).toEqual(EMPTY_CASTLE)
    expect(saveCastle(b, D, EMPTY_CASTLE)).toBe(b)
    b = saveCastle(b, D, one, T + 40)
    expect(b.list).toHaveLength(2)
    expect(b.cur).not.toBe(old)
    // アルバムから、また立てる
    b = standCastle(b, old, T + 50)
    expect(castleOf(b)).toEqual(two)
    expect(standCastle(b, 'nothing')).toBe(b)
    writeCastle('k', b)
    expect(readCastle('k')).toEqual(b)
  })
  it('時計がもどっていても、あたらしいお城は、いちばんあと。立てたお城の時刻も、前よりあと', () => {
    let b = freshCastle(saveCastle(EMPTY_BOOK, D, one, T), T)
    const was = b.curT
    b = saveCastle(b, D, two, T - 1e9)
    expect(b.list.map((x) => x.s)).toEqual([encode(one), encode(two)])
    expect(b.curT).toBeGreaterThan(was)
  })
  it('貝がら: お城 1 つに 1 日 1 回、1 日 PAID こ分まで。次の日は、同じお城でも、またもらえる', () => {
    expect(finish(EMPTY_BOOK, D)).toBeNull()
    let b: CastleBook = saveCastle(EMPTY_BOOK, D, one, T)
    const a = finish(b, D)!
    expect(a).toMatchObject({ shells: CASTLE_SHELLS, isNew: false, name: 'ちいさな、すなのお城' })
    expect(finish(a.book, D)!.shells).toBe(0)
    expect(finish(a.book, '2027-07-21')!.shells).toBe(CASTLE_SHELLS)
    b = a.book
    const paid = [a.shells]
    for (let i = 1; i < 5; i++) { b = saveCastle(freshCastle(b), D, one, T + i * 100); const r = finish(b, D)!; paid.push(r.shells); b = r.book }
    expect(paid.filter(Boolean)).toHaveLength(PAID)
  })
  it('はじめてのひみつのお城は、いつでも少し多い。回数と、はじめての日をおぼえる', () => {
    const c = build(['H', 'tou'], ['H', 'hata'])
    const a = finish({ ...saveCastle(EMPTY_BOOK, D, c, T), day: D, n: PAID }, D)!
    expect(a).toMatchObject({ isNew: true, shells: NEW_BONUS, name: SECRETS[0].name, remark: { key: 'castle.chibi' } })
    const again = finish(a.book, '2027-07-22')!
    expect(again).toMatchObject({ isNew: false, shells: CASTLE_SHELLS })
    expect(again.book.got.chibi).toEqual({ n: 2, first: D })
    expect(castleCount(again.book)).toEqual({ got: 1, all: SECRETS.length })
  })
  it('しまっておくのは KEEP こまで。浜辺に立っているお城は、古くても、なくならない', () => {
    const rows = Array.from({ length: KEEP + 5 }, (_, i) => ({ id: `00000${String(i).padStart(3, '0')}`, day: D, s: 'Ht', t: i + 1 }))
    expect(tidyRows(rows)).toHaveLength(KEEP)
    const kept = tidyRows(rows, rows[0].id)
    expect(kept).toHaveLength(KEEP)
    expect(kept[0].id).toBe(rows[0].id)
    expect(kept.at(-1)!.id).toBe(rows.at(-1)!.id)
  })
  it('こわれた記録でも、読めるものだけ読む', () => {
    localStorage.setItem('k', '{broken'); expect(readCastle('k')).toEqual(EMPTY_BOOK)
    localStorage.setItem('k', JSON.stringify({ day: 5, n: 'x', cur: '000001aa', curT: 9, list: [{ id: '000001aa', day: D, s: 'Ht', t: 3 }, { id: '000002aa', day: 'x', s: 'Ht' }, { id: '000003aa', day: D, s: '<b>' }, 4], got: { chibi: { n: 0 }, new1: { n: 2, first: D } } }))
    expect(readCastle('k')).toEqual({ day: null, n: 0, cur: '000001aa', curT: 9, list: [{ id: '000001aa', day: D, s: 'Ht', t: 3 }], got: { new1: { n: 2, first: D } } })
    // 知らない id の LaRa のひとことは無い
    expect(pieceById('tou').name).toBe('とう')
  })
})
