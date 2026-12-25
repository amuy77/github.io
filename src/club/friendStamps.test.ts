import { describe, expect, it } from 'vitest'
import { FRIEND_STAMPS, stampById, stampLabel, stampShelves } from './friendStamps'

describe('friend stamps', () => {
  it('has the pictures of docs/friend-messages.md — six of LaRa, six of LuRu — each with its own number and file', () => {
    expect(FRIEND_STAMPS.filter((s) => s.who === 'lara').map((s) => s.name)).toEqual(['にこにこ', 'なみだ', 'ぺこり', 'びっくり', 'ばんざい', 'ゆびきり'])
    expect(FRIEND_STAMPS.filter((s) => s.who === 'luru').map((s) => s.name)).toEqual(['にやり', 'なみだ', 'ぺこり', 'びっくり', 'ばんざい', 'ゆびきり'])
    for (const all of [FRIEND_STAMPS.map((s) => s.id), FRIEND_STAMPS.map((s) => s.src), FRIEND_STAMPS.map(stampLabel)]) expect(new Set(all).size).toBe(12)
    for (const s of FRIEND_STAMPS) { expect(s.src).toBeTruthy(); expect(stampById(s.id)).toBe(s) }
  })
  it('keeps to numbers the server and the database accept', () => {
    for (const s of FRIEND_STAMPS) expect(s.id).toMatch(/^[a-z0-9_]{1,24}$/)
  })
  it('puts the best friend first, and never leaves the other out', () => {
    expect(stampShelves(null).map((s) => s.title)).toEqual(['LaRa の絵', 'LuRu の絵'])
    expect(stampShelves('lara').map((s) => s.title)).toEqual(['LaRa の絵', 'LuRu の絵'])
    expect(stampShelves('luru').map((s) => s.title)).toEqual(['LuRu の絵', 'LaRa の絵'])
    expect(stampShelves('luru').flatMap((s) => s.stamps)).toHaveLength(FRIEND_STAMPS.length)
  })
  it('knows nothing else', () => {
    for (const id of [undefined, '', 'でんわして', 'Smile', 'toString', 'constructor']) expect(stampById(id)).toBeUndefined()
  })
})
