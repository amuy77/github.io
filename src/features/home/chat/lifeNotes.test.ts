// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { updateSettings } from '@/features/settings/useSettings'
import { treasureOf } from '@/features/home/album'
import { guestOfDay } from '@/features/home/guests'
import { outfitFor, outfitInfo } from '@/features/home/shop3d/outfit'
import { markVisited } from '@/characters'
import { lifeNotes } from './lifeNotes'

const D = '2026-12-23', Y = '2026-12-22'
beforeEach(() => { localStorage.clear(); updateSettings({ outfit: 'auto' }) })

describe('lifeNotes: 島であったこと', () => {
  it('はじめて開いた端末でも、服と友だちは言える。無いことは言わない', () => {
    const n = lifeNotes(D).join('\n')
    expect(n).toContain(guestOfDay(Y).call); expect(n).toContain(guestOfDay(D).call)
    expect(n).not.toMatch(/釣った|拾った|花壇|貝がら/)
  })
  it('昨日釣った魚・拾ったもの・花壇・貝がらを、あったとおりに', () => {
    localStorage.setItem('lara.album', JSON.stringify({ pickedOn: Y }))
    localStorage.setItem('lara.fish', JSON.stringify({ caught: { hirame: { n: 1, best: 45.2, first: Y }, aji: { n: 3, best: 20, first: '2026-12-01' }, nope: { n: 1, best: 1, first: Y } } }))
    localStorage.setItem('lara.home.gardenSeen', JSON.stringify([3, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]))
    localStorage.setItem('lara.shells', JSON.stringify({ n: 41 }))
    const n = lifeNotes(D)
    expect(n).toContain(`昨日、浜辺で「${treasureOf(Y).name}」を拾った`)
    expect(n).toContain('昨日、桟橋ではじめて「ヒラメ」を釣った（45.2 cm）')
    expect(n).toContain('図鑑にいるもの: ヒラメ・アジ')
    expect(n).toContain('花壇: 12 か所のうち 2 か所が、花や実まで育った')
    expect(n).toContain('集めた貝がら: 41 個')
    // サーバーで切られない長さと数
    expect(n.length).toBeLessThanOrEqual(12)
    for (const x of n) expect(x.length).toBeLessThanOrEqual(100)
  })
  it('LuRu が来た日は、そのことも。来ていなければ言わない', () => {
    expect(lifeNotes(D).join()).not.toContain('LuRu')
    markVisited('luru', D)
    expect(lifeNotes(D)).toContain('今日、LuRu（ルル）が遊びに来て、お店と浜辺で遊んだ')
    localStorage.clear(); markVisited('luru', Y)
    expect(lifeNotes(D)).toContain('昨日、LuRu（ルル）が遊びに来て、お店と浜辺で遊んだ')
  })
  it('服: 固定にしていればその服。ほかの作品の名前は渡さない', () => {
    updateSettings({ outfit: 'rose' })
    expect(lifeNotes(D)[0]).toBe('服: 「バラのドレス」')
    updateSettings({ outfit: 'baymax' })
    expect(lifeNotes(D)[0]).toBe('服: 「白くてふわふわの服」')
    updateSettings({ outfit: 'auto' })
    const id = outfitFor('auto', D)
    if (id !== 'baymax') expect(lifeNotes(D)[0]).toContain(outfitInfo(id).label)
  })
  it('こわれた記録があっても落ちない', () => {
    for (const k of ['lara.album', 'lara.fish', 'lara.home.gardenSeen', 'lara.shells', 'lara.guests']) localStorage.setItem(k, '{broken')
    expect(lifeNotes(D).length).toBeGreaterThan(0)
  })
})
