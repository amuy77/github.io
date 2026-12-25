import { describe, expect, it } from 'vitest'
import { FRIEND_STAMPS, stampById } from './friendStamps'

describe('friend stamps', () => {
  it('has the six pictures of docs/friend-messages.md, each with its own number, name and file', () => {
    expect(FRIEND_STAMPS.map((s) => s.name)).toEqual(['にこにこ', 'なみだ', 'ぺこり', 'びっくり', 'ばんざい', 'ゆびきり'])
    expect(new Set(FRIEND_STAMPS.map((s) => s.id)).size).toBe(6)
    expect(new Set(FRIEND_STAMPS.map((s) => s.src)).size).toBe(6)
    for (const s of FRIEND_STAMPS) { expect(s.src).toBeTruthy(); expect(stampById(s.id)).toBe(s) }
  })
  it('keeps to numbers the server and the database accept', () => {
    for (const s of FRIEND_STAMPS) expect(s.id).toMatch(/^[a-z0-9_]{1,24}$/)
  })
  it('knows nothing else', () => {
    for (const id of [undefined, '', 'でんわして', 'Smile', 'toString', 'constructor']) expect(stampById(id)).toBeUndefined()
  })
})
