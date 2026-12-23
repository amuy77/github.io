import { describe, expect, it } from 'vitest'
import { agendaLine, type Agenda, type AgendaEvent } from './agendaLine'

const ev = (title: string, start: string | null, end: string | null = null): AgendaEvent => ({ title, all_day: !start, start, end, location: null, calendar: 'Planner' })
const day = (events: AgendaEvent[], tasks: Agenda['tasks'] = []): Agenda => ({ date: '2026-12-23', today: '2026-12-23', events, tasks, url: '' })
const at = (h: number, m: number) => new Date(2026, 11, 23, h, m)
/** どのくじが当たっても */
const all = (a: Agenda, now: Date) => [0, 0.34, 0.67, 0.99].map((r) => agendaLine(a, undefined, now, () => r))

describe('予定のひとこと', () => {
  it('これからの予定は、時刻と名前で知らせる', () => {
    for (const s of all(day([ev('面接', '16:30', '17:30')]), at(15, 0))) { expect(s).toContain('16:30 から『面接』'); expect(s).not.toMatch(/いまは|途中/) }
  })
  it('もう始まっている予定を「あるよ」と言わない（終わりの時刻が無くても）', () => {
    for (const end of ['17:30', null]) for (const s of all(day([ev('面接', '16:30', end)]), at(16, 33))) { expect(s).toContain('『面接』'); expect(s).toMatch(/いまは|途中/); expect(s).not.toMatch(/あるよ|このあと/) }
  })
  it('始まって何時間もたち、終わりが分からないものは、言い切らない', () => {
    for (const s of all(day([ev('仕込み', '09:00')]), at(15, 0))) { expect(s).toContain('9:00 から『仕込み』だね'); expect(s).not.toMatch(/いまは|途中|あるよ/) }
  })
  it('次の予定があれば、始まっているものより先に言う。終わったものは言わない', () => {
    for (const s of all(day([ev('打ち合わせ', '10:00', '11:00'), ev('面接', '16:30', '17:30')]), at(10, 30))) expect(s).toContain('『面接』')
    expect(agendaLine(day([ev('打ち合わせ', '10:00', '11:00')]), undefined, at(12, 0))).toBeNull()
  })
})
