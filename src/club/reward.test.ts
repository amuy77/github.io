import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { rewardsWaiting } from './reward'
import { CARD_SIZE } from './stamps'

const got = (...cards: number[]) => cards.map((card_no) => ({ card_no, created_at: '2027-05-01T03:00:00Z' }))

describe('rewards', () => {
  it('gives one for each full card, and keeps the ones not taken yet', () => {
    expect(rewardsWaiting(0, [])).toBe(0)
    expect(rewardsWaiting(9, [])).toBe(0)
    expect(rewardsWaiting(10, [])).toBe(1)
    expect(rewardsWaiting(19, got(1))).toBe(0)
    expect(rewardsWaiting(34, [])).toBe(3)
    expect(rewardsWaiting(34, got(2, 1))).toBe(1)
  })
  it('never goes below zero when a stamp was taken back after the reward', () => {
    expect(rewardsWaiting(9, got(1))).toBe(0)
    expect(rewardsWaiting(10, got(1))).toBe(0)
  })
  it('counts the marks, not the card numbers: two people who each had card 1 before sharing one card have taken two', () => {
    expect(rewardsWaiting(20, got(1, 1))).toBe(0)
    expect(rewardsWaiting(30, got(1, 1))).toBe(1)
  })
  it('counts the same card size as the database', () => {
    for (const f of ['20261230000000_club_rewards.sql', '20261231000000_club_family.sql']) expect(readFileSync(`supabase/migrations/${f}`, 'utf8')).toContain(`)::integer / ${CARD_SIZE} as full_cards`)
  })
})
