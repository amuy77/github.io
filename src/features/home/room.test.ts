// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ITEMS, isRoomKind } from './shells'
import { FLOOR_SLOTS, FURN_USE, SLOTS, WALL_SLOTS, autoPlace, itemsFor, ownedRoomItems, placeAt, readRoom, roomShown, setStyle, slotById, slotOf, writeRoom, type RoomState } from './room'
import { hasSkin } from './shop3d/roomPieces'

const empty: RoomState = { wall: null, floor: null, rug: null, spots: {} }
const own = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, '2027-03-01']))
const all = own(...ITEMS.map((i) => i.id))

describe('room: slots and items', () => {
  it('there are more pieces than places to put them (so you choose), and every style has a pattern', () => {
    const furn = ITEMS.filter((i) => i.kind === 'furn'), art = ITEMS.filter((i) => i.kind === 'art')
    expect(furn.length).toBeGreaterThan(FLOOR_SLOTS.length)
    expect(art.length).toBeGreaterThan(WALL_SLOTS.length)
    expect(new Set(SLOTS.map((s) => s.id)).size).toBe(SLOTS.length)
    for (const s of SLOTS) expect(s.name.length, s.id).toBeGreaterThan(0)
    for (const i of ITEMS.filter((x) => x.kind === 'wall' || x.kind === 'floor' || x.kind === 'rug')) expect(hasSkin(i.id), i.id).toBe(true)
    // LaRa が使う家具は、どれもカタログにある家具
    for (const id of Object.keys(FURN_USE)) expect(ITEMS.find((i) => i.id === id)?.kind, id).toBe('furn')
  })

  it('lists what you own for a slot: furniture on the floor, art on the walls', () => {
    const mine = own('cushion', 'clock', 'wall-mint', 'ring')
    expect(ownedRoomItems(mine).map((i) => i.id).sort()).toEqual(['clock', 'cushion', 'wall-mint'])
    expect(ownedRoomItems(mine).every((i) => isRoomKind(i.kind))).toBe(true)
    expect(itemsFor(slotById('nook')!, mine).map((i) => i.id)).toEqual(['cushion'])
    expect(itemsFor(slotById('wallBack')!, mine).map((i) => i.id)).toEqual(['clock'])
    expect(ownedRoomItems(mine, 'wall').map((i) => i.id)).toEqual(['wall-mint'])
  })
})

describe('room: placing', () => {
  it('puts a piece in a slot, moves it when placed elsewhere, and puts it away', () => {
    const mine = own('cushion', 'lamp', 'clock')
    let r = placeAt(empty, 'nook', 'cushion', mine)
    expect(r.spots).toEqual({ nook: 'cushion' })
    r = placeAt(r, 'front', 'lamp', mine)
    // ほかの場所へ置くと、前の場所からは動く（同じ品が 2 つにはならない）
    r = placeAt(r, 'mid', 'cushion', mine)
    expect(r.spots).toEqual({ front: 'lamp', mid: 'cushion' })
    expect(slotOf(r, 'cushion')?.id).toBe('mid')
    // 置いてある場所に別の品を置くと、入れかわる（前の品は、しまわれる）
    r = placeAt(r, 'mid', 'lamp', mine)
    expect(r.spots).toEqual({ mid: 'lamp' })
    expect(slotOf(r, 'cushion')).toBeNull()
    expect(placeAt(r, 'mid', null, mine).spots).toEqual({})
  })

  it('refuses what you do not own, the wrong kind for the slot, and unknown slots', () => {
    const mine = own('cushion', 'clock')
    expect(placeAt(empty, 'nook', 'lamp', mine)).toBe(empty)
    expect(placeAt(empty, 'nook', 'clock', mine)).toBe(empty)
    expect(placeAt(empty, 'wallBack', 'cushion', mine)).toBe(empty)
    expect(placeAt(empty, 'nowhere', 'cushion', mine)).toBe(empty)
    expect(placeAt(empty, 'nook', 'ring', own('ring'))).toBe(empty)
  })

  it('a new piece goes to the first free slot of its kind; when all are taken it stays put away', () => {
    const a = autoPlace(empty, 'cushion', own('cushion'))!
    expect(a.slot.id).toBe(FLOOR_SLOTS[0].id)
    expect(a.room.spots).toEqual({ [FLOOR_SLOTS[0].id]: 'cushion' })
    const b = autoPlace(a.room, 'clock', own('cushion', 'clock'))!
    expect(b.slot.id).toBe(WALL_SLOTS[0].id)
    // もう置いてあるもの・床に置かないものは、何もしない
    expect(autoPlace(b.room, 'cushion', own('cushion', 'clock'))).toBeNull()
    expect(autoPlace(empty, 'wall-mint', own('wall-mint'))).toBeNull()
    expect(autoPlace(empty, 'lamp', {})).toBeNull()
    // 床の置き場所が、ぜんぶ埋まっているとき
    const furn = ITEMS.filter((i) => i.kind === 'furn').map((i) => i.id)
    let r = empty
    for (const id of furn.slice(0, FLOOR_SLOTS.length)) r = autoPlace(r, id, all)!.room
    expect(Object.keys(r.spots)).toHaveLength(FLOOR_SLOTS.length)
    expect(autoPlace(r, furn[FLOOR_SLOTS.length], all)).toBeNull()
  })

  it('wallpaper, floor and rug: one each from what you own, or back to the usual', () => {
    const mine = own('wall-mint', 'floor-check', 'rug-moon')
    let r = setStyle(empty, 'wall', 'wall-mint', mine)
    r = setStyle(r, 'floor', 'floor-check', mine)
    r = setStyle(r, 'rug', 'rug-moon', mine)
    expect(r).toMatchObject({ wall: 'wall-mint', floor: 'floor-check', rug: 'rug-moon' })
    expect(setStyle(r, 'wall', null, mine).wall).toBeNull()
    // 持っていない・種類がちがうものには替えない
    expect(setStyle(r, 'wall', 'wall-star', mine)).toBe(r)
    expect(setStyle(r, 'wall', 'floor-check', mine)).toBe(r)
  })
})

describe('room: what is shown', () => {
  it('drops what is not owned, unknown items and slots, the wrong kind, and duplicates', () => {
    const r: RoomState = { wall: 'wall-star', floor: 'rug-moon', rug: 'nope', spots: { nook: 'cushion', front: 'cushion', mid: 'clock', wallBack: 'clock', wallLeft: 'neon', attic: 'lamp', right: 'ghost' } }
    expect(roomShown(r, own('cushion', 'clock', 'rug-moon'))).toEqual({ wall: null, floor: null, rug: null, spots: { nook: 'cushion', wallBack: 'clock' } })
    expect(roomShown(r, {})).toEqual(empty)
  })
})

describe('room — kept on this device', () => {
  beforeEach(() => localStorage.clear())

  it('reads an empty room when nothing (or something broken) is stored, and tells the page when it changes', () => {
    expect(readRoom('k')).toEqual(empty)
    localStorage.setItem('k', '{oops')
    expect(readRoom('k')).toEqual(empty)
    localStorage.setItem('k', JSON.stringify({ wall: 3, floor: 'floor-check', spots: { nook: 'cushion', mid: 5 } }))
    expect(readRoom('k')).toEqual({ wall: null, floor: 'floor-check', rug: null, spots: { nook: 'cushion' } })
    const heard = vi.fn()
    window.addEventListener('lara-room', heard)
    writeRoom('k', { ...empty, rug: 'rug-wave', spots: { front: 'lamp' } })
    window.removeEventListener('lara-room', heard)
    expect(heard).toHaveBeenCalledTimes(1)
    expect(readRoom('k')).toEqual({ wall: null, floor: null, rug: 'rug-wave', spots: { front: 'lamp' } })
  })
})
