// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { mergePlay, samePlay, settle, stampBy, type PlayData } from './playBook'
import { onlyParts, playLocal, sharedLocal, shopLocal, syncPlay, type PlayKeys, type PlayStore } from './playSync'
import { buy, earn, readShells, writeShells } from '@/features/home/shells'
import { baitLeft, readFishBook, recordCatch, writeFishBook, FISH } from '@/features/home/fishing'
import { emptyEvents, readEvents, stamp, writeEvents } from '@/features/home/events'
import { readRoom, writeRoom } from '@/features/home/room'
import { forgetClubPlay, playKeys, shopIdOf } from '@/club/finds'

/** 作りもののサーバー（1 行）。rev がちがえば書かない */
function server(row: { data: unknown; rev: number } | null = null) {
  const s = { row, saves: 0, lose: false, down: false }
  const store: PlayStore = {
    load: async () => { if (s.down) throw new Error('offline'); return s.row && structuredClone(s.row) },
    save: async (data, rev) => {
      if (s.down) throw new Error('offline')
      if ((s.row?.rev ?? 0) !== rev) return false
      s.row = { data: structuredClone(data), rev: rev + 1 }; s.saves++
      if (s.lose) { s.lose = false; throw new Error('the answer never came') }
      return true
    },
  }
  return { s, store }
}
const phone = (name: string): PlayKeys => Object.fromEntries(['finds', 'fish', 'shells', 'room', 'guests', 'events', 'gacha', 'menu', 'buddy', 'yard', 'farm', 'scope', 'isle', 'hide', 'sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'lattes', 'clothes', 'ball', 'mark'].map((p) => [p, `${name}.${p}`])) as PlayKeys
const give = (k: PlayKeys, n: number) => writeShells(k.shells, earn(readShells(k.shells), n))
const shells = (k: PlayKeys) => readShells(k.shells).n
const D = '2026-12-24'

beforeEach(() => localStorage.clear())

describe('2 台のスマホの記録を合わせる', () => {
  it('新しいスマホで入り直すと、前のスマホの記録がそのまま出てくる', async () => {
    const a = phone('a'), b = phone('b'), { store } = server()
    give(a, 120)
    writeShells(a.shells, buy(readShells(a.shells), 'ring', D) ?? readShells(a.shells))
    writeFishBook(a.fish, recordCatch(readFishBook(a.fish), FISH[0], 20, D).book)
    // 前にいた「島のお客さん」の記録（いまはどこにも出ないけれど、消さない）
    localStorage.setItem(a.guests, JSON.stringify({ hearts: { nagi: 3 }, met: { nagi: '2026-12-20' }, gifts: {}, today: null }))
    writeEvents(a.events, stamp(emptyEvents(), 'christmas', D).book)
    writeRoom(a.room, { ...readRoom(a.room), wall: 'wall-mint' })
    localStorage.setItem(a.ball, '7')
    await syncPlay(playLocal(a), store)
    await syncPlay(playLocal(b), store)
    expect(readShells(b.shells)).toEqual(readShells(a.shells))
    expect(readFishBook(b.fish)).toEqual(readFishBook(a.fish))
    expect(JSON.parse(localStorage.getItem(b.guests)!)).toMatchObject({ hearts: { nagi: 3 }, met: { nagi: '2026-12-20' } })
    expect(readEvents(b.events)).toEqual(readEvents(a.events))
    expect(readRoom(b.room).wall).toBe('wall-mint')
    expect(localStorage.getItem(b.ball)).toBe('7')
  })

  it('両方で遊んだ分は、どちらも残る（貝がらは、ふえた分と使った分の両方）', async () => {
    const a = phone('a'), b = phone('b'), { store } = server()
    give(a, 100)
    await syncPlay(playLocal(a), store); await syncPlay(playLocal(b), store)
    give(a, 30)                                                              // a: 130
    const bought = buy(earn(readShells(b.shells), 5), 'ring', D)!            // b: 105 - 値段
    const price = 105 - bought.n
    writeShells(b.shells, bought)
    await syncPlay(playLocal(a), store); await syncPlay(playLocal(b), store); await syncPlay(playLocal(a), store)
    expect(shells(a)).toBe(135 - price)
    expect(shells(b)).toBe(135 - price)
    expect(readShells(a.shells).owned).toHaveProperty('ring')
  })

  it('何度合わせても、ふえも減りもしない。変わっていなければ送らない', async () => {
    const a = phone('a'), { s, store } = server()
    await syncPlay(playLocal(a), store)
    expect(s.row).toBeNull()   // まだ何も遊んでいなければ、行も作らない
    give(a, 10)
    for (let i = 0; i < 4; i++) await syncPlay(playLocal(a), store, i % 2 === 0)
    expect(shells(a)).toBe(10)
    expect(s.saves).toBe(1)
  })

  it('送ったのに返事が届かなくても、2 回足さない', async () => {
    const a = phone('a'), b = phone('b'), { s, store } = server()
    give(a, 10); await syncPlay(playLocal(a), store); await syncPlay(playLocal(b), store)
    give(a, 7); s.lose = true
    await expect(syncPlay(playLocal(a), store, false)).rejects.toThrow()
    give(a, 1)
    await syncPlay(playLocal(a), store, false)
    expect(shells(a)).toBe(18)
    // 届いていたあとに、もう 1 台が書いていても
    give(a, 100); s.lose = true
    await expect(syncPlay(playLocal(a), store)).rejects.toThrow()
    give(b, 1000); await syncPlay(playLocal(b), store)
    await syncPlay(playLocal(a), store)
    expect(shells(a)).toBe(1118)
    expect((s.row!.data as { shells: { n: number } }).shells.n).toBe(1118)
  })

  it('圏外で遊んだ分は、つながったときに届く。でたらめな順番でも、貝がらの数は合う', async () => {
    const phones = ['a', 'b', 'c'].map(phone), { s, store } = server()
    let seed = 7, total = 0
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 300; i++) {
      const k = phones[Math.floor(r() * 3)]
      if (r() < 0.6) { const n = 1 + Math.floor(r() * 9); give(k, n); total += n; continue }
      s.down = r() < 0.2; s.lose = !s.down && r() < 0.3
      await syncPlay(playLocal(k), store, r() < 0.5).catch(() => {})
      s.down = false; s.lose = false
    }
    for (let round = 0; round < 2; round++) for (const k of phones) await syncPlay(playLocal(k), store)
    for (const k of phones) expect(shells(k)).toBe(total)
  })

  it('このスマホの分が消えたり、こわれたりしても、サーバーの記録は減らない', async () => {
    const a = phone('a'), { store } = server()
    give(a, 50); await syncPlay(playLocal(a), store)
    localStorage.setItem(a.shells, '{こわれた'); await syncPlay(playLocal(a), store)
    expect(shells(a)).toBe(50)
    localStorage.clear(); await syncPlay(playLocal(a), store)
    expect(shells(a)).toBe(50)
  })

  it('新しいアプリが作った記録には、さわらない。知らない項目も消さない', async () => {
    const a = phone('a')
    give(a, 5)
    const newer = server({ data: { v: 2, something: 1 }, rev: 9 })
    expect(await syncPlay(playLocal(a), newer.store)).toBe('newer')
    expect(newer.s.row!.rev).toBe(9)
    const more = server({ data: { v: 1, garden: { x: 1 }, shells: { n: 1, sparkle: 'yes' } }, rev: 3 })
    await syncPlay(playLocal(a), more.store)
    expect(more.s.row!.data).toMatchObject({ garden: { x: 1 }, shells: { n: 6, sparkle: 'yes' } })
  })

  it('合わせただけのときは、quiet の合図（「+3」を出さない・送り直さない）', async () => {
    const a = phone('a'), b = phone('b'), { store } = server()
    give(a, 9); await syncPlay(playLocal(a), store)
    const got: unknown[] = []
    const on = (e: Event) => got.push((e as CustomEvent).detail)
    window.addEventListener('lara-shells', on)
    await syncPlay(playLocal(b), store)
    window.removeEventListener('lara-shells', on)
    expect(got).toEqual([{ quiet: true }])
  })
})

describe('家族でいっしょのお店', () => {
  const catchOne = (k: PlayKeys, times = 1) => { for (let i = 0; i < times; i++) writeFishBook(k.fish, recordCatch(readFishBook(k.fish), FISH[0], 20, D).book) }
  it('つかまえた魚は、みんなのもの。今日のえさは、スマホ 1 台ごと（だれかが使いきっても、ほかの人はつれる）', async () => {
    const mom = phone('mom'), kid = phone('kid'), { s, store } = server({ data: { v: 1, fish: { caught: {}, day: D, used: 5, more: 0, taught: true } }, rev: 1 })
    const M = sharedLocal(playLocal(mom)), K = sharedLocal(playLocal(kid))
    await syncPlay(M, store); await syncPlay(K, store)
    const full = baitLeft(readFishBook(kid.fish), D, false)
    expect(full).toBe(6)
    catchOne(mom, 6)
    await syncPlay(M, store); await syncPlay(K, store)
    expect(baitLeft(readFishBook(mom.fish), D, false)).toBe(0)
    expect(readFishBook(kid.fish).caught[FISH[0].id]?.n).toBe(6)
    expect(baitLeft(readFishBook(kid.fish), D, false)).toBe(6)
    catchOne(kid, 2)
    await syncPlay(K, store); await syncPlay(M, store)
    expect(readFishBook(mom.fish).caught[FISH[0].id]?.n).toBe(8)
    expect(baitLeft(readFishBook(kid.fish), D, false)).toBe(4)
    expect(baitLeft(readFishBook(mom.fish), D, false)).toBe(0)
    // 何も変わっていないのに、送りあわない・知らせない
    const n = s.saves; let told = 0
    const count = () => told++
    window.addEventListener('lara-fish', count)
    for (let i = 0; i < 3; i++) { await syncPlay(K, store); await syncPlay(M, store) }
    window.removeEventListener('lara-fish', count)
    expect(s.saves).toBe(n); expect(told).toBe(0)
  })
  it('とっておいた自分のお店は、家族で遊んでいる間も変わらない。家族の続きを持って出たら、そのまま続きから', async () => {
    const own = playKeys(shopIdOf({ member_no: 1001 })), family = playKeys(shopIdOf({ member_no: 1001, family_id: 'abc' }))
    expect(Object.values(own).some((k) => (Object.values(family) as string[]).includes(k))).toBe(false)
    const mine = server(), ours = server({ data: { v: 1 }, rev: 1 })
    give(own, 40); catchOne(own, 1)
    await syncPlay(playLocal(own), mine.store)
    ours.s.row = { data: structuredClone(mine.s.row!.data), rev: 1 }   // 合言葉を作った人のお店が、家族のお店になる
    await syncPlay(sharedLocal(playLocal(family)), ours.store)
    expect(shells(family)).toBe(shells(own))
    give(family, 25)
    await syncPlay(sharedLocal(playLocal(family)), ours.store); await syncPlay(playLocal(own), mine.store)
    const before = shells(own)
    expect(shells(family)).toBe(before + 25)
    // ぬけた: データベースが、家族の続きを自分の行に入れる（club_shop_take）。このスマホの前の姿と合わせても、2 回足されない
    const a = mine.s.row!.data as PlayData, b = ours.s.row!.data as PlayData
    mine.s.row = { data: { ...b, by: { ...b.by, ...a.by } }, rev: mine.s.row!.rev + 1 }
    await syncPlay(playLocal(own), mine.store)
    expect(shells(own)).toBe(before + 25)
    expect(readFishBook(own.fish).caught[FISH[0].id]?.n).toBe(1)
  })
})

describe('合わせ方の決まり', () => {
  const m = (l: object, b: object | null, r: object | null) => mergePlay(l as PlayData, b && ({ v: 1, ...b } as PlayData), r && ({ v: 1, ...r } as PlayData))
  it('選んだもの: このスマホで変えていればそれ、変えていなければサーバーの', () => {
    const room = (wall: string | null, spots = {}) => ({ room: { wall, floor: null, rug: null, spots } })
    expect(m(room('mint'), room('mint'), room('sunset', { mid: 'lamp' })).room).toMatchObject({ wall: 'sunset', spots: { mid: 'lamp' } })
    expect(m(room('wave'), room('mint'), room('sunset', { mid: 'lamp' })).room).toMatchObject({ wall: 'wave', spots: { mid: 'lamp' } })
  })
  it('はたけ: うねごとに、まいた・とったほうを。とれた数は足して、はじめての日は早いほう', () => {
    const f = (beds: object, got: object = {}, odd: object = {}) => ({ farm: { beds, got, odd } })
    const nin = ['ninjin', D], pi = ['piman', D], g = (n: number, first = D) => ({ n, first })
    // 別々のうねにまいた → 両方のこる。片方がとったうねは、空く
    expect(m(f({ 0: nin, 1: pi }), f({ 0: nin }), f({ 2: pi }, { ninjin: g(1) })).farm).toEqual({ beds: { 1: pi, 2: pi }, got: { ninjin: g(1) }, odd: {} })
    // 2 台とも同じうねを変えていたら、このスマホの
    expect(m(f({ 0: nin }), f({}), f({ 0: pi })).farm).toEqual({ beds: { 0: nin }, got: {}, odd: {} })
    // とれた数: 2 から、こっちで +1・あっちで +3 → 6。はじめての日は早いほう
    expect(m(f({}, { imo: g(3, '2026-12-20') }, { imo: '2026-12-22' }), f({}, { imo: g(2, '2026-12-20') }), f({}, { imo: g(5, '2026-12-18') }, { imo: '2026-12-21' })).farm)
      .toEqual({ beds: {}, got: { imo: g(6, '2026-12-18') }, odd: { imo: '2026-12-21' } })
  })

  it('見はらし台: 見つけた数は足して、はじめての日は早いほう。さいごに見つけたものは、あとのほう', () => {
    const s = (seen: object, last: object | null = null) => ({ scope: { seen, last } }), g = (n: number, first = D) => ({ n, first }), at = (d: string, id: string) => ({ at: d, id })
    expect(m(s({ iruka: g(3, '2026-12-20') }, at('2026-12-24.2', 'iruka')), s({ iruka: g(2, '2026-12-20') }), s({ iruka: g(5, '2026-12-18'), ferry: g(1) }, at('2026-12-24.4', 'ferry'))).scope)
      .toEqual({ seen: { iruka: g(6, '2026-12-18'), ferry: g(1) }, last: at('2026-12-24.4', 'ferry') })
    // 片方だけが見つけた・どちらもまだ
    expect(m(s({ niji: g(1) }, at('2026-12-24.1', 'niji')), null, s({})).scope).toEqual({ seen: { niji: g(1) }, last: at('2026-12-24.1', 'niji') })
    expect(m(s({}), null, s({})).scope).toEqual({ seen: {}, last: null })
  })

  it('小島: 見つけた数は足して、はじめての日は早いほう。今日の番号は、2 台の分をまとめる', () => {
    const s = (day: string | null, found: number[], got: object) => ({ isle: { day, found, got } }), g = (n: number, first = D) => ({ n, first })
    // 同じ日に、1 台が 0 番・もう 1 台が 2 番
    expect(m(s(D, [0], { coin: g(3, '2026-12-20') }), s('2026-12-23', [1], { coin: g(2, '2026-12-20') }), s(D, [2], { coin: g(2, '2026-12-18'), kagi: g(1) })).isle)
      .toEqual({ day: D, found: [0, 2], got: { coin: g(3, '2026-12-18'), kagi: g(1) } })
    // 日付がちがえば、新しい日のほう（前の日の番号は、持ちこさない）
    expect(m(s('2026-12-23', [0, 1], {}), null, s(D, [2], {})).isle).toEqual({ day: D, found: [2], got: {} })
    expect(m(s(null, [], {}), null, s(null, [], {})).isle).toEqual({ day: null, found: [], got: {} })
  })

  it('かくれんぼ: 見つけた数は足して、はじめての日は早いほう。今日の回数は、2 台でふえた分を足す', () => {
    const s = (day: string | null, n: number, got: object) => ({ hide: { day, n, got } }), g = (n: number, first = D) => ({ n, first })
    expect(m(s(D, 3, { taru: g(3, '2026-12-20') }), s(D, 1, { taru: g(2, '2026-12-20') }), s(D, 2, { taru: g(2, '2026-12-18'), fune: g(1) })).hide)
      .toEqual({ day: D, n: 4, got: { taru: g(3, '2026-12-18'), fune: g(1) } })
    // 日付がちがえば、新しい日のほう（前の日の回数は、持ちこさない）
    expect(m(s('2026-12-23', 3, {}), null, s(D, 1, {})).hide).toEqual({ day: D, n: 1, got: {} })
    expect(m(s(null, 0, {}), null, s(null, 0, {})).hide).toEqual({ day: null, n: 0, got: {} })
  })

  it('おかしづくり: 2 台で作ったおかしは、どちらも残る（作った順・同じものは 1 つ）。作った数と、ひみつのおかしは足す', () => {
    const row = (id: string, day = D, x = 'aa') => ({ id: `0000000${id}aa`, day, s: x }), g = (n: number, first = D) => ({ n, first })
    const s = (day: string | null, n: number, all: number, made: object[], got: object = {}) => ({ sweets: { day, n, all, list: made, got } })
    expect(m(s(D, 2, 3, [row('01'), row('02'), row('04')], { kao: g(2) }), s(D, 1, 2, [row('01'), row('02')], { kao: g(1) }), s(D, 2, 3, [row('01'), row('02'), row('03')], { kao: g(1, '2026-12-01'), wa: g(1) })).sweets)
      .toEqual({ day: D, n: 3, all: 4, list: [row('01'), row('02'), row('03'), row('04')], got: { kao: g(2, '2026-12-01'), wa: g(1) } })
    // 日付がちがえば、今日の数は、新しい日のほう。こわれた行は外す
    expect(m(s('2026-12-23', 3, 1, [row('01', '2026-12-23'), { id: 5 }, 'x' as never]), null, s(D, 1, 1, [row('02')])).sweets).toEqual({ day: D, n: 1, all: 2, list: [row('01', '2026-12-23'), row('02')], got: {} })
    // たくさんあっても、しまっておける数まで（あたらしいほうを残す）。しまった数は、数えつづける
    const many = (from: number) => Array.from({ length: 80 }, (_, i) => ({ id: `${String(from + i * 2).padStart(9, '0')}aa`, day: D, s: 'aa' }))
    const both = m(s(D, 1, 80, many(0)), null, s(D, 1, 80, many(1))).sweets as { all: number; list: { id: string }[] }
    expect([both.list.length, both.list[0].id, both.list[99].id]).toEqual([100, '000000060aa', '000000159aa'])
  })

  it('すなのお城: 2 台で作ったお城は、どちらも残る。同じお城は、あとからさわったほう。浜辺に立つのは、あとから決めたほう', () => {
    const row = (id: string, t: number, x = 'Ht', more: object = {}) => ({ id: `0000000${id}aa`, day: D, s: x, t, ...more }), g = (n: number, first = D) => ({ n, first })
    const s = (n: number, cur: string | null, curT: number, list: object[], got: object = {}) => ({ castle: { day: D, n, cur: cur && `0000000${cur}aa`, curT, list, got } })
    const base = s(1, '01', 10, [row('01', 10)], { chibi: g(1) })
    expect(m(s(2, '02', 40, [row('01', 20, 'HtKt', { paid: D }), row('02', 40)], { chibi: g(2) }), base, s(2, '03', 30, [row('01', 30, 'HtyKt'), row('03', 30)], { chibi: g(1, '2026-12-01'), kai: g(1) })).castle)
      .toEqual({ day: D, n: 3, cur: '000000002aa', curT: 40, list: [row('01', 30, 'HtyKt', { paid: D }), row('02', 40), row('03', 30)], got: { chibi: g(2, '2026-12-01'), kai: g(1) } })
    // 「あたらしいお城」（まっさら）も、あとから決めたほうなら、そのとおりに。前のお城は、アルバムにのこる
    expect(m(s(1, null, 50, [row('01', 10)]), base, base).castle).toMatchObject({ cur: null, curT: 50, list: [row('01', 10)] })
    expect(m(base, base, s(1, null, 50, [row('01', 10)])).castle).toMatchObject({ cur: null, curT: 50 })
    // もう無いお城は、立てられない
    expect(m(s(0, '09', 60, [row('01', 10)]), null, s(0, null, 0, [])).castle).toMatchObject({ cur: null })
  })

  it('星つなぎ: 2 台で作った星座は、どちらも残る。名前は、あとからつけたほう', () => {
    const row = (id: string, t: number, w = 'ab', x = 'AB') => ({ id: `0000000${id}aa`, day: D, k: 1, s: x, w, t }), g = (n: number, first = D) => ({ n, first })
    const s = (n: number, list: object[], got: object = {}, day = D) => ({ stars: { day, n, list, got } })
    const base = s(1, [row('01', 10)], { hashi: g(1) })
    expect(m(s(2, [row('01', 40, 'cd'), row('02', 20)], { hashi: g(2) }), base, s(3, [row('01', 30, 'ef'), row('03', 25)], { hashi: g(1, '2026-12-01'), ie: g(1) })).stars)
      .toEqual({ day: D, n: 4, list: [row('01', 40, 'cd'), row('02', 20), row('03', 25)], got: { hashi: g(2, '2026-12-01'), ie: g(1) } })
    // 今日の数は、日がかわったら数えなおす。読めない星座は、入れない
    expect(m(s(3, [], {}, '2026-01-01'), null, s(1, [row('01', 10), { id: 'x' }, row('02', 5, 'ab', 'ABC')])).stars).toEqual({ day: D, n: 1, list: [row('01', 10)], got: {} })
  })

  it('貝がらの音あそび: 2 台で作った歌は、どちらも残る。今日の数と、ひみつの歌の数も、足し合わせる', () => {
    const row = (id: string, x = '012') => ({ id: `0000000${id}aa`, day: D, s: x, d: 'pyon', v: 1, w: 'a' }), g = (n: number, first = D) => ({ n, first })
    const s = (n: number, list: object[], got: object = {}, day = D) => ({ tunes: { day, n, list, got } })
    const base = s(1, [row('01')], { hoshi: g(1) })
    expect(m(s(2, [row('01'), row('02')], { hoshi: g(2) }), base, s(3, [row('01'), row('03')], { hoshi: g(1, '2026-12-01'), taki: g(1) })).tunes)
      .toEqual({ day: D, n: 4, list: [row('01'), row('02'), row('03')], got: { hoshi: g(2, '2026-12-01'), taki: g(1) } })
    // 今日の数は、日がかわったら数えなおす。読めない歌は、入れない
    expect(m(s(3, [], {}, '2026-01-01'), null, s(1, [row('01'), { id: 'x' }, row('02', '9')])).tunes).toEqual({ day: D, n: 1, list: [row('01')], got: {} })
  })

  it('たこあげ: 2 台であげたたこは、どちらも残る。会ったもの・ひみつのたこ・今日の数も、足し合わせる', () => {
    const row = (id: string, k: string) => ({ id: `0000000${id}aa`, day: D, k }), g = (n: number, first = D) => ({ n, first })
    const s = (n: number, list: object[], got: object = {}, met: object = {}, day = D) => ({ kites: { day, n, list, got, met } })
    const base = s(1, [row('01', 'hakr')], { tako: g(1) }, { wata: g(1) })
    expect(m(s(2, [row('01', 'hakr'), row('02', 'mamr')], { tako: g(2) }, { wata: g(3) }), base, s(3, [row('01', 'hakr'), row('03', 'hakr')], { tako: g(1, '2026-12-01'), koi: g(1) }, { wata: g(2), kutsu: g(1) })).kites)
      .toEqual({ day: D, n: 4, list: [row('02', 'mamr'), row('03', 'hakr')], got: { tako: g(2, '2026-12-01'), koi: g(1) }, met: { wata: g(4), kutsu: g(1) } })
    // 今日の数は、日がかわったら数えなおす。読めないたこは、入れない
    expect(m(s(3, [], {}, {}, '2026-01-01'), null, s(1, [row('01', 'hakr'), { id: 'x' }, row('02', '9')])).kites).toEqual({ day: D, n: 1, list: [row('01', 'hakr')], got: {}, met: {} })
  })

  it('ころころコース: 2 台で作ったコースは、どちらも残る。ひみつのコース・今日の数も、足し合わせる', () => {
    const row = (id: string, c: string) => ({ id: `0000000${id}aa`, day: D, c }), g = (n: number, first = D) => ({ n, first })
    const s = (n: number, list: object[], got: object = {}, day = D) => ({ rolls: { day, n, list, got } })
    const base = s(1, [row('01', 'dskjbs')], { umi: g(1) })
    expect(m(s(2, [row('01', 'dskjbs'), row('02', 'kkkkkk')], { umi: g(2) }), base, s(3, [row('01', 'dskjbs'), row('03', 'dskjbs')], { umi: g(1, '2026-12-01'), risu: g(1) })).rolls)
      .toEqual({ day: D, n: 4, list: [row('02', 'kkkkkk'), row('03', 'dskjbs')], got: { umi: g(2, '2026-12-01'), risu: g(1) } })
    // 今日の数は、日がかわったら数えなおす。読めないコースは、入れない
    expect(m(s(3, [], {}, '2026-01-01'), null, s(1, [row('01', 'dskjbs'), { id: 'x' }, row('02', '9')])).rolls).toEqual({ day: D, n: 1, list: [row('01', 'dskjbs')], got: {} })
  })

  it('お絵かきラテ: 2 台でかいた絵は、どちらも残る。答えてついた名前・ひみつのラテ・今日の数も', () => {
    const row = (id: string, s: string, w?: string) => ({ id: `0000000${id}aa`, day: D, s, ...(w ? { w } : {}) }), g = (n: number, first = D) => ({ n, first })
    const s = (n: number, list: object[], got: object = {}, day = D) => ({ lattes: { day, n, list, got } })
    const base = s(1, [row('01', 'a')], { suppin: g(1) })
    expect(m(s(2, [row('01', 'a', 'j'), row('02', 'e')], { suppin: g(2) }), base, s(2, [row('01', 'a'), row('03', 'b')], { suppin: g(1, '2026-12-01'), niji: g(1) })).lattes)
      .toEqual({ day: D, n: 3, list: [row('01', 'a', 'j'), row('02', 'e'), row('03', 'b')], got: { suppin: g(2, '2026-12-01'), niji: g(1) } })
    // 今日の数は、日がかわったら数えなおす。読めない絵は、入れない
    expect(m(s(3, [], {}, '2026-01-01'), null, s(1, [row('01', 'a'), { id: 'x' }, row('02', '9')])).lattes).toEqual({ day: D, n: 1, list: [row('01', 'a')], got: {} })
  })

  it('おようふくづくり: 2 台で作ったふくは、どちらも残る。きているふくは、あとからえらんだほう（いつものふくにもどしたのも）', () => {
    const row = (id: string, s: string, w?: string) => ({ id: `0000000${id}aa`, day: D, s, ...(w ? { w } : {}) }), g = (n: number, first = D) => ({ n, first })
    const wear = (id: string, at: number) => ({ id: id && `0000000${id}aa`, day: D, at })
    const s = (n: number, list: object[], got: object, w: object | null, day = D) => ({ clothes: { day, n, list, got, wear: w } })
    const base = s(1, [row('01', 'aaa')], { arai: g(1) }, wear('01', 5))
    expect(m(s(2, [row('01', 'aaa', 'a'), row('02', 'bab')], { arai: g(2) }, wear('02', 9)), base, s(2, [row('01', 'aaa'), row('03', 'aab')], { arai: g(1, '2026-12-01'), funanori: g(1) }, wear('03', 8))).clothes)
      .toEqual({ day: D, n: 3, list: [row('01', 'aaa', 'a'), row('02', 'bab'), row('03', 'aab')], got: { arai: g(2, '2026-12-01'), funanori: g(1) }, wear: wear('02', 9) })
    expect(m(s(1, [row('01', 'aaa')], {}, wear('01', 5)), base, s(1, [row('01', 'aaa')], {}, wear('', 6))).clothes).toMatchObject({ wear: wear('', 6) })
    // 今日の数は、日がかわったら数えなおす。読めないふくは、入れない
    expect(m(s(3, [], {}, null, '2026-01-01'), null, s(1, [row('01', 'aaa'), { id: 'x' }, row('02', '9')], {}, { day: 'x' })).clothes).toEqual({ day: D, n: 1, list: [row('01', 'aaa')], got: {}, wear: null })
  })

  it('原っぱ: 1 マスずつ見る。2 台で別々のところに置いた物は、両方残る。しまった物は、もどってこない', () => {
    const y = (put: object) => ({ yard: { put } })
    const bench = ['yard-bench', 0], fence = ['yard-fence', 1]
    // 片方で足して、もう片方でべつの場所に足した
    expect(m(y({ '1,1': bench, '2,2': fence }), y({ '1,1': bench }), y({ '1,1': bench, '3,3': fence })).yard).toEqual({ put: { '1,1': bench, '2,2': fence, '3,3': fence } })
    // このスマホでしまった / べつのスマホでしまった
    expect(m(y({}), y({ '1,1': bench }), y({ '1,1': bench, '3,3': fence })).yard).toEqual({ put: { '3,3': fence } })
    expect(m(y({ '1,1': bench, '2,2': fence }), y({ '1,1': bench, '2,2': fence }), y({ '2,2': fence })).yard).toEqual({ put: { '2,2': fence } })
    // 同じマスを両方で変えたら、このスマホのもの
    expect(m(y({ '1,1': fence }), y({}), y({ '1,1': bench })).yard).toEqual({ put: { '1,1': fence } })
  })
  it('今日のぶん: 新しい日のほう。同じ日なら、どちらかで済んでいれば済み', () => {
    const s = (day: string, find: boolean, visit: boolean) => ({ shells: { n: 0, day, find, visit } })
    expect(m(s('2026-12-24', false, true), null, s('2026-12-24', true, false)).shells).toMatchObject({ find: true, visit: true })
    expect(m(s('2026-12-24', false, false), null, s('2026-12-23', true, true)).shells).toMatchObject({ day: '2026-12-24', find: false, visit: false })
    const g = (day: string, heard: boolean, done: boolean) => ({ guests: { hearts: { a: 3 }, met: {}, gifts: {}, today: { day, guest: 'a', heard, done } } })
    expect(m(g('2026-12-24', true, false), null, g('2026-12-24', true, true)).guests).toMatchObject({ hearts: { a: 3 }, today: { done: true } })
  })
  it('図鑑: 回数は足す・大きさは大きいほう・はじめての日は早いほう', () => {
    const f = (n: number, best: number, first: string) => ({ fish: { caught: { aji: { n, best, first } }, day: null, used: 0, more: 0, taught: true } })
    expect(m(f(5, 30, '2026-12-20'), f(3, 22, '2026-12-20'), f(4, 41, '2026-12-19')).fish).toMatchObject({ caught: { aji: { n: 6, best: 41, first: '2026-12-19' } } })
  })
  it('来店ガチャ: たくさん回したほうを残す（回した分が戻って、もう一度回せたりしない）', () => {
    const g = (n: number, last: string, dup = false) => ({ gacha: { n, dup, recent: [last] } })
    expect(m(g(5, 'haniwa', true), null, g(3, 'furin')).gacha).toEqual({ n: 5, dup: true, recent: ['haniwa'] })
    expect(m(g(3, 'furin'), g(3, 'furin'), g(6, 'bubbles')).gacha).toEqual({ n: 6, dup: false, recent: ['bubbles'] })
    expect(m({}, null, g(6, 'bubbles')).gacha).toMatchObject({ n: 6 })
  })
  it('メニュー図鑑: 両方で押した日を合わせる。消した日は、もどってこない', () => {
    const e = (name: string, ...days: string[]) => ({ name, section: 'sweets', days })
    const k = (ate: object) => ({ menu: { ate } })
    // 2 台で別々に押した
    expect(m(k({ a: e('プリン', '2026-12-24') }), k({}), k({ a: e('プリン', '2026-12-20'), b: e('タルト', '2026-12-21') })).menu)
      .toEqual({ ate: { a: e('プリン', '2026-12-20', '2026-12-24'), b: e('タルト', '2026-12-21') } })
    // このスマホで 1 日分と、1 品を消した
    const was = k({ a: e('プリン', '2026-12-20', '2026-12-24'), b: e('タルト', '2026-12-21') })
    expect(m(k({ a: e('プリン', '2026-12-20') }), was, was).menu).toEqual({ ate: { a: e('プリン', '2026-12-20') } })
    // ほかのスマホで消した分は、こっちでも消える。そのあいだにこっちで押した分は残る
    expect(m(k({ a: e('プリン', '2026-12-20', '2026-12-24', '2026-12-25'), b: e('タルト', '2026-12-21') }), was, k({ b: e('タルト', '2026-12-21') })).menu)
      .toEqual({ ate: { a: e('プリン', '2026-12-25'), b: e('タルト', '2026-12-21') } })
    // はじめて合わせるスマホは、足すだけ
    expect(m(k({ a: e('プリン', '2026-12-25') }), null, was).menu).toMatchObject({ ate: { a: { days: ['2026-12-20', '2026-12-24', '2026-12-25'] }, b: { days: ['2026-12-21'] } } })
  })
  it('返事が届かなかった保存が届いていたら、それを「前の姿」にする。覚えておくスマホは 8 台まで', () => {
    const data = { v: 1, ball: 3 } as PlayData, mark = { dev: 'me', n: 5, base: null, rev: 1, sent: [{ n: 4, data }, { n: 5, data: { v: 1, ball: 4 } as PlayData }] }
    expect(settle(mark, { v: 1, by: { me: 4 } })).toMatchObject({ base: data, sent: [{ n: 5 }] })
    expect(settle(mark, { v: 1, by: { you: 4 } })).toMatchObject({ base: null, sent: [{ n: 4 }, { n: 5 }] })
    const by = stampBy({ v: 1, by: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`p${i}`, 1])) }, 'me', 2)
    expect(Object.keys(by)).toHaveLength(8); expect(by.me).toBe(2)
    expect(samePlay({ v: 1, ball: 2, by: { a: 1 } }, { v: 1, by: { b: 9 }, ball: 2 })).toBe(true)
  })
  it('退会すると、この端末に覚えていたものは 1 つも残らない', () => {
    for (const k of [...Object.values(playKeys(1001)), ...Object.values(playKeys('f0a1b-2c'))]) localStorage.setItem(k, '1')
    localStorage.setItem(playKeys(1002).shells, '1')
    forgetClubPlay(1001)
    expect(Object.keys(localStorage)).toEqual([playKeys(1002).shells])
  })
})

describe('スマホのない子の「食べたよ」', () => {
  beforeEach(() => localStorage.clear())
  const e = (name: string, ...days: string[]) => ({ name, section: 'sweets', days })
  const kidLocal = (id: string) => onlyParts(playLocal(playKeys(`k${id}`)), ['menu'])

  it('その子の行には「食べたよ」だけを送る。ほかのものが紛れていても、送らない・受け取らない', async () => {
    const { s, store } = server({ data: { v: 1 }, rev: 1 })
    const k = playKeys('kabc')
    localStorage.setItem(k.menu, JSON.stringify({ ate: { a: e('プリン', '2027-04-02') } }))
    localStorage.setItem(k.shells, JSON.stringify({ n: 999 }))
    expect(await syncPlay(kidLocal('abc'), store)).toBe('ok')
    expect(Object.keys(s.row!.data as object).sort()).toEqual(['by', 'menu', 'v'])
    expect((s.row!.data as PlayData).menu).toEqual({ ate: { a: e('プリン', '2027-04-02') } })
    // サーバーに、ほかの部分があっても（今の決まりでは入らない）、このスマホには書かない
    s.row = { data: { ...(s.row!.data as object), room: { wall: 'x' } }, rev: s.row!.rev }
    await syncPlay(kidLocal('abc'), store)
    expect(localStorage.getItem(k.room)).toBeNull()
    expect(JSON.parse(localStorage.getItem(k.shells)!)).toEqual({ n: 999 })
  })

  it('何も押していなければ、読むだけで書かない。2 台で押した分は、両方残る', async () => {
    const { s, store } = server({ data: { v: 1 }, rev: 1 })
    expect(await syncPlay(kidLocal('abc'), store)).toBe('ok')
    expect(s.saves).toBe(0)
    // ママのスマホで押した
    localStorage.setItem(playKeys('kabc').menu, JSON.stringify({ ate: { a: e('プリン', '2027-04-02') } }))
    await syncPlay(kidLocal('abc'), store)
    // パパのスマホ（べつの置き場所で代わりにする）で、べつの日に押した
    const papa = onlyParts(playLocal(Object.fromEntries(Object.entries(playKeys('kabc')).map(([p, v]) => [p, `papa.${v}`])) as PlayKeys), ['menu'])
    localStorage.setItem(`papa.${playKeys('kabc').menu}`, JSON.stringify({ ate: { a: e('プリン', '2027-04-05'), b: e('タルト', '2027-04-05') } }))
    await syncPlay(papa, store)
    await syncPlay(kidLocal('abc'), store)
    expect(JSON.parse(localStorage.getItem(playKeys('kabc').menu)!)).toEqual({ ate: { a: e('プリン', '2027-04-02', '2027-04-05'), b: e('タルト', '2027-04-05') } })
    // 会員の「食べたよ」には、まざらない
    expect(localStorage.getItem(playKeys(1001).menu)).toBeNull()
  })
})

describe('お店側の島（お店の人みんなで 1 つ）', () => {
  const D2 = '2026-12-25'
  const play = (k: PlayKeys) => shopLocal(playLocal(k))
  const album = (k: PlayKeys, v: object) => localStorage.setItem(k.finds, JSON.stringify(v))

  it('べつべつに遊んでいた 2 人の分が、どちらも残る。部屋の置き方は、先につないだほう', async () => {
    const a = phone('a'), b = phone('b'), { store } = server()
    give(a, 100); give(b, 40)
    writeFishBook(a.fish, recordCatch(readFishBook(a.fish), FISH[0], 20, D).book)
    writeFishBook(b.fish, recordCatch(readFishBook(b.fish), FISH[1], 30, D2).book)
    writeRoom(a.room, { ...readRoom(a.room), wall: 'wall-mint' }); writeRoom(b.room, { ...readRoom(b.room), wall: 'wall-sky' })
    localStorage.setItem(a.yard, JSON.stringify({ put: { '1,1': ['bench', 0], '3,3': ['lamp', 0] } }))
    localStorage.setItem(b.yard, JSON.stringify({ put: { '1,1': ['swing', 0], '5,5': ['lamp', 1] } }))
    localStorage.setItem(b.farm, JSON.stringify({ beds: { 0: ['carrot', D] }, got: {}, odd: {} }))
    await syncPlay(play(a), store); await syncPlay(play(b), store); await syncPlay(play(a), store)
    for (const k of [a, b]) {
      expect(shells(k)).toBe(140)
      expect(Object.keys(readFishBook(k.fish).caught).sort()).toEqual([FISH[0].id, FISH[1].id].sort())
      expect(readRoom(k.room).wall).toBe('wall-mint')
      expect(JSON.parse(localStorage.getItem(k.yard)!).put).toEqual({ '1,1': ['bench', 0], '3,3': ['lamp', 0], '5,5': ['lamp', 1] })
      expect(JSON.parse(localStorage.getItem(k.farm)!).beds).toEqual({ 0: ['carrot', D] })
    }
    // ひとつになったあとは、変えたほうが残る
    writeRoom(b.room, { ...readRoom(b.room), wall: 'wall-sky' })
    await syncPlay(play(b), store); await syncPlay(play(a), store)
    expect(readRoom(a.room).wall).toBe('wall-sky')
  })

  it('相手がまだ部屋をいじっていなければ、自分の置き方が残る', async () => {
    const a = phone('a'), b = phone('b'), { store } = server()
    give(a, 10)
    writeRoom(b.room, { ...readRoom(b.room), wall: 'wall-sky' })
    await syncPlay(play(a), store); await syncPlay(play(b), store); await syncPlay(play(a), store)
    expect(readRoom(a.room).wall).toBe('wall-sky')
  })

  it('たからものと服の図かんは、みんなのもの。LaRa が言ったことは、送らない・消えない', async () => {
    const a = phone('a'), b = phone('b'), { s, store } = server()
    album(a, { outfits: { moon: '2026-12-02', frog: D }, sayings: [{ text: '歯医者さん、がんばってね', date: D }], treasures: { acorn: 2 }, pickedOn: D })
    album(b, { outfits: { moon: '2026-12-01' }, sayings: [{ text: 'おはよう！', date: D }], treasures: { acorn: 1, star: 1 }, pickedOn: '2026-12-23' })
    await syncPlay(play(a), store)
    expect(JSON.stringify(s.row)).not.toContain('歯医者')
    await syncPlay(play(b), store); await syncPlay(play(a), store)
    const [x, y] = [a, b].map((k) => JSON.parse(localStorage.getItem(k.finds)!))
    for (const v of [x, y]) expect(v).toMatchObject({ outfits: { moon: '2026-12-01', frog: D }, treasures: { acorn: 3, star: 1 }, pickedOn: D })
    expect(x.sayings).toEqual([{ text: '歯医者さん、がんばってね', date: D }])
    expect(y.sayings).toEqual([{ text: 'おはよう！', date: D }])
    // 何も変わっていなければ、もう送らない
    const n = s.saves
    for (let i = 0; i < 3; i++) { await syncPlay(play(a), store); await syncPlay(play(b), store) }
    expect(s.saves).toBe(n)
  })

  it('新しいスマホには、島がまるごと出てくる。つりのえさは 1 台ごと', async () => {
    const a = phone('a'), b = phone('b'), { store } = server()
    give(a, 55)
    writeFishBook(a.fish, recordCatch(readFishBook(a.fish), FISH[0], 20, D).book)
    album(a, { outfits: { moon: D }, sayings: [], treasures: { shell: 1 }, pickedOn: D })
    await syncPlay(play(a), store); await syncPlay(play(b), store)
    expect(shells(b)).toBe(55)
    expect(JSON.parse(localStorage.getItem(b.finds)!)).toMatchObject({ outfits: { moon: D }, treasures: { shell: 1 } })
    expect(baitLeft(readFishBook(b.fish), D, false)).toBe(6)
  })

  it('LaRa Club の記録には、服の図かんは入らない', () => {
    const m = mergePlay({ finds: { treasures: { acorn: 1 }, pickedOn: D } }, null, { v: 1, finds: { treasures: { star: 1 }, pickedOn: null } })
    expect(m.finds).toEqual({ treasures: { acorn: 1, star: 1 }, pickedOn: D })
  })
})
