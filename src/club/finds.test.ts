// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { treasureOf } from '@/features/home/album'
import { forgetClubPlay, foundList, pickFind, readFinds } from './finds'

describe('club finds — what a customer picked up on the beach', () => {
  beforeEach(() => localStorage.clear())

  it('one a day: the second pick on the same day gives nothing, the next day gives another', () => {
    const first = pickFind(7, '2027-03-01')
    expect(first?.id).toBe(treasureOf('2027-03-01').id)
    expect(pickFind(7, '2027-03-01')).toBeNull()
    expect(pickFind(7, '2027-03-02')?.id).toBe(treasureOf('2027-03-02').id)
    const f = readFinds(7)
    expect(f.pickedOn).toBe('2027-03-02')
    expect(Object.values(f.treasures).reduce((a, b) => a + b, 0)).toBe(2)
  })

  it('is kept per member, and never touches the shop app\'s album', () => {
    pickFind(7, '2027-03-01')
    expect(readFinds(8)).toEqual({ treasures: {}, pickedOn: null })
    expect(pickFind(8, '2027-03-01')).not.toBeNull()
    expect(localStorage.getItem('lara.album')).toBeNull()
  })

  it('lists what was found with how many, and nothing that was not', () => {
    expect(foundList(readFinds(7))).toEqual([])
    const t = pickFind(7, '2027-03-01')!
    expect(foundList(readFinds(7))).toEqual([{ id: t.id, emoji: t.emoji, name: t.name, n: 1 }])
  })

  it('survives broken storage, and leaving the club forgets it on this phone', () => {
    localStorage.setItem('lara.club.finds:7', '{broken')
    expect(readFinds(7)).toEqual({ treasures: {}, pickedOn: null })
    pickFind(7, '2027-03-01')
    localStorage.setItem('lara.club.gardenSeen', '[3,1]')
    localStorage.setItem('lara.club.terraceSeen', '2')
    localStorage.setItem('lara.club.terraceHint', '2027-03-01')
    for (const k of ['lara.club.fish:7', 'lara.club.shells:7', 'lara.club.room:7', 'lara.club.yard:7', 'lara.club.farm:7', 'lara.club.scope:7', 'lara.club.isle:7', 'lara.club.hide:7', 'lara.club.sweets:7', 'lara.club.castle:7', 'lara.club.stars:7', 'lara.club.tunes:7', 'lara.club.kites:7', 'lara.club.rolls:7', 'lara.club.lattes:7', 'lara.club.clothes:7', 'lara.club.guests:7', 'lara.club.events:7', 'lara.club.fishHint', 'lara.club.shellHint', 'lara.club.roomHint', 'lara.club.yardHint', 'lara.club.farmHint', 'lara.club.farmReady', 'lara.club.scopeHint', 'lara.club.isleHint', 'lara.club.guestHint', 'lara.club.fish:8', 'lara.club.shells:8', 'lara.club.room:8', 'lara.club.yard:8', 'lara.club.farm:8', 'lara.club.scope:8', 'lara.club.isle:8', 'lara.club.hide:8', 'lara.club.sweets:8', 'lara.club.castle:8', 'lara.club.stars:8', 'lara.club.tunes:8', 'lara.club.kites:8', 'lara.club.rolls:8', 'lara.club.lattes:8', 'lara.club.clothes:8', 'lara.club.guests:8', 'lara.club.events:8']) localStorage.setItem(k, '1')
    forgetClubPlay(7)
    expect(readFinds(7)).toEqual({ treasures: {}, pickedOn: null })
    expect(localStorage.getItem('lara.club.gardenSeen')).toBeNull()
    // テラスの「前に見た数」も消す（次に入る人に、前の人の家具を見せない）
    expect(localStorage.getItem('lara.club.terraceSeen')).toBeNull()
    expect(localStorage.getItem('lara.club.terraceHint')).toBeNull()
    // つり図鑑と、貝がら・持ちもの・模様替えの置き方・島のお客さんとのなかよしも消す（ほかの会員のものは、そのまま）
    for (const k of ['lara.club.fish:7', 'lara.club.shells:7', 'lara.club.room:7', 'lara.club.yard:7', 'lara.club.farm:7', 'lara.club.scope:7', 'lara.club.isle:7', 'lara.club.hide:7', 'lara.club.sweets:7', 'lara.club.castle:7', 'lara.club.stars:7', 'lara.club.tunes:7', 'lara.club.kites:7', 'lara.club.rolls:7', 'lara.club.lattes:7', 'lara.club.clothes:7', 'lara.club.guests:7', 'lara.club.events:7', 'lara.club.fishHint', 'lara.club.shellHint', 'lara.club.roomHint', 'lara.club.yardHint', 'lara.club.farmHint', 'lara.club.farmReady', 'lara.club.scopeHint', 'lara.club.isleHint', 'lara.club.guestHint']) expect(localStorage.getItem(k), k).toBeNull()
    for (const k of ['lara.club.fish:8', 'lara.club.shells:8', 'lara.club.room:8', 'lara.club.yard:8', 'lara.club.farm:8', 'lara.club.scope:8', 'lara.club.isle:8', 'lara.club.hide:8', 'lara.club.sweets:8', 'lara.club.castle:8', 'lara.club.stars:8', 'lara.club.tunes:8', 'lara.club.kites:8', 'lara.club.rolls:8', 'lara.club.lattes:8', 'lara.club.clothes:8', 'lara.club.guests:8', 'lara.club.events:8']) expect(localStorage.getItem(k), k).toBe('1')
  })
})
