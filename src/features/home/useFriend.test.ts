// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShopScene } from './shop3d/shopScene'
import { useFriend, type FriendOptions, type Speech } from './useFriend'

vi.mock('./sound', () => ({ sound: { voice: () => {} } }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** 3D の世界のかわり（友達の居場所だけ答える） */
const world = () => ({ visitFriend: () => {}, friendStatus: () => ({ area: 'inside' }), friendScreenPos: () => ({ x: 100, y: 200 }), residentScreenPos: () => ({ x: 200, y: 200 }), holdResident: () => {} }) as unknown as ShopScene

function open(lara: (Speech | null)[], talking = () => false) {
  const scene = world(), box = document.createElement('div')
  box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 800 }) as DOMRect
  const opts: FriendOptions = { max: 220, wet: () => false, talking, lara: { left: () => 0, cut: () => {}, show: (s) => { lara.push(s) } } }
  let friend!: ReturnType<typeof useFriend>
  const root = createRoot(document.createElement('div'))
  const Host = () => { friend = useFriend({ current: scene }, { current: box }, opts); return null }
  act(() => root.render(createElement(Host)))
  act(() => friend.visit('luru'))
  return { scene, get friend() { return friend }, close: () => act(() => root.unmount()) }
}
/** LaRa の返しが出るまで進める */
const untilLara = (lara: (Speech | null)[]) => { for (let i = 0; i < 100 && !lara.at(-1); i++) act(() => { vi.advanceTimersByTime(200) }) }

describe('友達と LaRa の掛け合い', () => {
  beforeEach(() => { vi.useFakeTimers(); localStorage.clear() })
  afterEach(() => { vi.useRealTimers() })

  it('LaRa の返しは、言い終わったら消える', () => {
    const lara: (Speech | null)[] = [], t = open(lara)
    act(() => { t.friend.onEvent(t.scene, 'prank'); vi.advanceTimersByTime(1) })
    expect(t.friend.bubble?.name).toBe('LuRu')
    untilLara(lara)
    expect(lara.at(-1)?.text).toBeTruthy()
    act(() => { vi.advanceTimersByTime(30_000) })
    expect(lara.at(-1)).toBeNull()
    expect(t.friend.saying()).toBe(false)
    t.close()
  })
  it('LaRa が返している途中で友達をタップしても、LaRa の吹き出しが出たままにならない', () => {
    const lara: (Speech | null)[] = [], t = open(lara)
    act(() => t.friend.onEvent(t.scene, 'prank'))
    untilLara(lara)
    act(() => t.friend.tap(t.scene))
    expect(lara.at(-1)).toBeNull()
    act(() => { vi.advanceTimersByTime(30_000) })
    expect(lara.at(-1)).toBeNull()
    expect(t.friend.bubble).toBeNull()
    t.close()
  })
  it('切り上げたときも消える。出ていないときは、LaRa の自分の吹き出しにさわらない', () => {
    const lara: (Speech | null)[] = [], t = open(lara)
    act(() => t.friend.tap(t.scene))
    act(() => t.friend.hush())
    expect(lara).toEqual([])
    act(() => t.friend.onEvent(t.scene, 'prank'))
    untilLara(lara)
    act(() => t.friend.hush())
    expect(lara.at(-1)).toBeNull()
    t.close()
  })
})
