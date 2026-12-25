import { describe, expect, it } from 'vitest'
import { DUP_FROM, EMPTY_GACHA, GACHA_ITEMS, RECENT, WEARS, gachaCount, isSong, pull, turnsLeft, type GachaBook } from './gacha'
import { CATALOG_ORDER, ROOM_ORDER, YARD_ORDER, buy, decorShown, earn, isForSale, ownedCount, readShells, receive, setDecorOn, songsOwned, wearShown, type ShellBook } from './shells'
import { DECOR_AT, outsideBlocked } from './shop3d/outside'
import { SONGS, songSeconds } from './sound/songs'

const empty: ShellBook = { n: 0, owned: {}, off: [], float: null, day: null, find: false, visit: false, bait: false, seen: false }
/** はじめから n 回まわした、出てきた順 */
function play(seed: string, n: number) {
  let book: GachaBook = EMPTY_GACHA
  const owned: Record<string, string> = {}, out: { id: string; dup: boolean }[] = []
  for (let i = 0; i < n; i++) { const p = pull(seed, book, owned); out.push({ id: p.item.id, dup: p.dup }); owned[p.item.id] = '2027-04-01'; book = p.book }
  return { out, owned, book }
}
const seeds = Array.from({ length: 400 }, (_, i) => String(1000 + i))

describe('来店ガチャの決まり', () => {
  it('16 種。どれも買えない・カタログに並ばない・名前とひとことがある', () => {
    expect(GACHA_ITEMS).toHaveLength(16)
    for (const i of GACHA_ITEMS) {
      expect(isForSale(i), i.id).toBe(false)
      expect(buy(earn(empty, 999), i.id, '2027-04-01'), i.id).toBeNull()
      expect([...CATALOG_ORDER, ...ROOM_ORDER, ...YARD_ORDER] as string[], i.id).not.toContain(i.id)
      expect(i.line.length, i.id).toBeLessThanOrEqual(22)
      expect(receive(empty, i.id, '2027-04-01').owned[i.id], i.id).toBe('2027-04-01')
    }
    // 身につけるものは、だれのものか決まっている
    expect(Object.keys(WEARS).sort()).toEqual(GACHA_ITEMS.filter((i) => i.kind === 'wear').map((i) => i.id).sort())
  })

  it('はじめの 3 回と、続けては、かぶらない', () => {
    for (const s of seeds) {
      const { out } = play(s, 30)
      expect(out.slice(0, DUP_FROM).some((o) => o.dup), s).toBe(false)
      const full = out.findIndex((_, i) => new Set(out.slice(0, i + 1).map((o) => o.id)).size === GACHA_ITEMS.length)
      for (let i = 1; i <= full; i++) expect(out[i].dup && out[i - 1].dup, `${s} の ${i + 1} 回目`).toBe(false)
      // 「かぶり」と言うときだけ、もう持っているもの
      const seen = new Set<string>()
      for (const o of out) { expect(o.dup, s).toBe(seen.has(o.id)); seen.add(o.id) }
      // さっきと同じものは、続けて出ない
      for (let i = 1; i < out.length; i++) expect(out[i].id, s).not.toBe(out[i - 1].id)
      // たくさん持っていたら、最近出たどれともかぶらない（同じものばかり続かない）
      for (let i = 1; i < out.length; i++) if (new Set(out.slice(0, i).map((o) => o.id)).size >= RECENT + 2) expect(out.slice(Math.max(0, i - RECENT), i).map((o) => o.id), `${s} の ${i + 1} 回目`).not.toContain(out[i].id)
    }
  })

  it('ぜんぶそろうまで、だいたい 18 回。たまにかぶる人がほとんどで、長くても 28 回', () => {
    const turns = seeds.map((s) => { const { out } = play(s, 40); return out.findIndex((_, i) => new Set(out.slice(0, i + 1).map((o) => o.id)).size === GACHA_ITEMS.length) + 1 })
    const avg = turns.reduce((a, b) => a + b, 0) / turns.length
    expect(avg).toBeGreaterThan(17); expect(avg).toBeLessThan(20)
    expect(Math.min(...turns)).toBe(16)
    expect(Math.max(...turns)).toBeLessThanOrEqual(28)
    expect(turns.filter((t) => t > 16).length / turns.length).toBeGreaterThan(0.6)
  })

  it('同じ会員の同じ回は、いつも同じもの。人がちがえば、ちがう順番', () => {
    expect(play('1001', 20).out).toEqual(play('1001', 20).out)
    expect(new Set(seeds.map((s) => play(s, 4).out.map((o) => o.id).join())).size).toBeGreaterThan(300)
    // はじめの 1 こは、どれもまんべんなく出る
    const first = new Map<string, number>()
    for (const s of seeds) { const id = play(s, 1).out[0].id; first.set(id, (first.get(id) ?? 0) + 1) }
    expect(first.size).toBe(16)
    for (const [id, n] of first) expect(n, id).toBeGreaterThan(9)
  })

  it('来た日の数だけ回せて、使わなかった分は残る。スタンプが取り消されても、マイナスにはならない', () => {
    expect(turnsLeft(0, EMPTY_GACHA)).toBe(0)
    expect(turnsLeft(5, EMPTY_GACHA)).toBe(5)
    expect(turnsLeft(5, { n: 2, dup: false, recent: [] })).toBe(3)
    expect(turnsLeft(4, { n: 5, dup: false, recent: [] })).toBe(0)
  })

  it('持ちもの: ガチャのものはカタログの数に入れない。身につけるものと飾りは、はずせる', () => {
    let b = empty
    for (const i of GACHA_ITEMS) b = receive(b, i.id, '2027-04-01')
    expect(ownedCount(b).got).toBe(0)
    expect(gachaCount(b.owned)).toEqual({ got: 16, all: 16 })
    expect(wearShown(b)).toHaveLength(3)
    expect(wearShown(setDecorOn(b, 'wear-ribbon', false))).not.toContain('wear-ribbon')
    expect(decorShown(b)).toEqual(['haniwa', 'bubbles', 'fireflies', 'furin'])
    expect(songsOwned(b).every(isSong)).toBe(true)
    expect(songsOwned(b)).toHaveLength(2)
    // どのうたにも曲がある。長すぎない（きいてみる・LaRa が自分でうたうとき）
    for (const id of songsOwned(b)) { expect(SONGS[id], id).toBeTruthy(); expect(songSeconds(id), id).toBeGreaterThan(6); expect(songSeconds(id), id).toBeLessThan(15) }
    expect(readShells('no-such-key').owned).toEqual({})
  })

  it('飾りの置き場所が決まっていて、LaRa はそこをよけて歩く', () => {
    for (const i of GACHA_ITEMS.filter((g) => g.kind === 'decor')) expect(DECOR_AT, i.id).toHaveProperty(i.id)
    expect(outsideBlocked(DECOR_AT.haniwa[0], DECOR_AT.haniwa[1])).toBe(true)
  })
})
