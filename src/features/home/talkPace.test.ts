// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { LESSONS, LESSONS_A_DAY, LESSONS_KEY, LESSON_GAP_MS, TOPIC_GAP_MS, TalkPace, readLessons, type Lesson } from './talkPace'

/** 記録を手元に持つ、ためし用の間合い */
function make() {
  const kept: Record<string, number> = {}
  return { kept, pace: new TalkPace({ read: (d) => kept[d] ?? 0, write: (d, n) => { kept[d] = n } }) }
}
/** 1 秒ごとに、まだ言えていない案内がみんなで聞いてくる（画面と同じ）。言えたものを、時刻つきで返す */
function run(pace: TalkPace, asks: Partial<Record<Lesson, number>>, seconds: number, day = '2027-04-01', from = 0) {
  const said: { l: Lesson; at: number }[] = [], left = { ...asks }
  for (let s = from; s <= from + seconds; s++) {
    for (const l of Object.keys(left) as Lesson[]) {
      if (s - from < left[l]!) continue
      if (pace.lesson(l, s * 1000, day)) { said.push({ l, at: s }); delete left[l] }
    }
  }
  return said
}
const ALL: Record<Lesson, number> = { clothes: 180, latte: 170, rolls: 160, kites: 150, tunes: 140, stars: 130, castle: 120, sweets: 110, hide: 100, isle: 90, scope: 75, farm: 40, shell: 28, fish: 24, look: 20, gacha: 16, out: 12, talk: 8 }

describe('LaRa が自分から言い出すことの間合い', () => {
  it('はじめて開いた日: 案内は、決めた順に、間をあけて、3 つまで', () => {
    const { pace, kept } = make()
    const said = run(pace, ALL, 600)
    expect(said.map((x) => x.l)).toEqual(['talk', 'out', 'gacha'])
    for (let i = 1; i < said.length; i++) expect((said[i].at - said[i - 1].at) * 1000).toBeGreaterThanOrEqual(LESSON_GAP_MS)
    expect(kept['2027-04-01']).toBe(LESSONS_A_DAY)
  })
  it('残りは、また来た日に。何日か来れば、全部知れる', () => {
    const { pace } = make()
    const left: Partial<Record<Lesson, number>> = { ...ALL }, order: Lesson[] = []
    for (let d = 1; d <= Math.ceil(LESSONS.length / LESSONS_A_DAY); d++) {
      const said = run(pace, left, 600, `2027-04-0${d}`, d * 86_400)
      expect(said.length).toBeLessThanOrEqual(LESSONS_A_DAY)
      for (const x of said) { order.push(x.l); delete left[x.l] }
    }
    expect(order).toEqual([...LESSONS])
  })
  it('いま言えない案内（まだガチャを回せない など）は、順番をふさがない', () => {
    const { pace } = make()
    expect(run(pace, { fish: 0, farm: 0 }, 200).map((x) => x.l)).toEqual(['fish', 'farm'])
    // 先の案内が聞いてこなくなったら、2 秒ほどで次へ
    const b = make().pace
    b.lesson('out', 0, 'd')
    for (const t of [500, 1500, 2400]) expect(b.lesson('farm', t, 'd')).toBe(false)
    expect(b.lesson('farm', 3400, 'd')).toBe(true)
  })
  it('だれかがしゃべっていて、みんなの待ちが切れたあとも、順番は変わらない', () => {
    const { pace } = make()
    // 12 秒から聞いていた「おさんぽ」も、しゃべっている間（20〜50 秒）は聞けない。静かになって、はじめに聞いてきたのが「はたけ」でも、おさんぽが先
    pace.note(10_000)
    for (let t = 12_000; t < 20_000; t += 1000) expect(pace.lesson('out', t, 'd')).toBe(false)
    expect(pace.lesson('farm', 50_100, 'd')).toBe(false)
    expect(pace.lesson('out', 50_600, 'd')).toBe(false)
    expect(pace.lesson('farm', 51_100, 'd')).toBe(false)
    expect(pace.lesson('out', 51_600, 'd')).toBe(true)
  })
  it('知らせのすぐあとには、知らせも案内も言わない', () => {
    const { pace } = make()
    expect(pace.soon(0)).toBe(false)
    pace.note(10_000)
    expect(pace.soon(10_000 + TOPIC_GAP_MS - 1)).toBe(true)
    const end = 10_000 + TOPIC_GAP_MS
    for (let t = 12_000; t < end; t += 1000) expect(pace.lesson('talk', t, 'd')).toBe(false)
    expect(pace.soon(end)).toBe(false)
    expect(pace.lesson('talk', end, 'd')).toBe(true)
    // 案内も、知らせのうちに数える
    expect(pace.soon(end + 1000)).toBe(true)
  })
})

describe('その日に教えた数', () => {
  beforeEach(() => localStorage.clear())
  it('日が変われば 0 から。こわれた記録でも、動く', () => {
    expect(readLessons('2027-04-01')).toBe(0)
    localStorage.setItem(LESSONS_KEY, JSON.stringify({ day: '2027-04-01', n: 2 }))
    expect(readLessons('2027-04-01')).toBe(2)
    expect(readLessons('2027-04-02')).toBe(0)
    localStorage.setItem(LESSONS_KEY, '{')
    expect(readLessons('2027-04-01')).toBe(0)
    localStorage.setItem(LESSONS_KEY, JSON.stringify({ day: '2027-04-01', n: 'x' }))
    expect(readLessons('2027-04-01')).toBe(0)
  })
})
