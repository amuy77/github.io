// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FIND_SHELLS, readShells, takeFindShells, writeShells } from './shells'

describe('shells — kept on this device', () => {
  beforeEach(() => localStorage.clear())

  it('reads an empty purse when nothing (or something broken) is stored', () => {
    expect(readShells('k')).toMatchObject({ n: 0, owned: {}, off: [], float: null, seen: false })
    localStorage.setItem('k', '{oops')
    expect(readShells('k').n).toBe(0)
    localStorage.setItem('k', JSON.stringify({ n: -4, owned: null, off: 'x' }))
    expect(readShells('k')).toMatchObject({ n: 0, owned: {}, off: [] })
  })

  it('writing tells the screen (the chip counts up)', () => {
    const heard = vi.fn()
    window.addEventListener('lara-shells', heard)
    writeShells('k', { ...readShells('k'), n: 7 })
    window.removeEventListener('lara-shells', heard)
    expect(heard).toHaveBeenCalledTimes(1)
    expect(readShells('k').n).toBe(7)
  })

  it('a beach find pays once a day, per purse', () => {
    expect(takeFindShells('a', '2027-03-01')).toBe(FIND_SHELLS)
    expect(takeFindShells('a', '2027-03-01')).toBe(0)
    expect(readShells('a').n).toBe(FIND_SHELLS)
    expect(takeFindShells('b', '2027-03-01')).toBe(FIND_SHELLS)
    expect(takeFindShells('a', '2027-03-02')).toBe(FIND_SHELLS)
    expect(readShells('a').n).toBe(FIND_SHELLS * 2)
  })
})
