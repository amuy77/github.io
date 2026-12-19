import { describe, expect, it } from 'vitest'
import { CHAT_LINES, chatLine } from './chat/chatVoice'
import { VOICE_LINES } from './shop3d/voiceLines'
import { eventLine, monologue, tapLine, weatherReport, type VoiceCtx } from './shop3d/laraVoice'
import { SHOP_PLACE, buildWeather } from '@/features/weather/jma'
import forecast from '@/features/weather/fixtures/forecast-450000.json'
import point from '@/features/weather/fixtures/point-87376.json'

// セリフのデータが崩れていないか（smoke から移した。Playwright を起動せずに数秒で回る）
describe('LaRa のセリフ', () => {
  it('chat voice: every reply keeps its facts ({vars}) and the words the app looks for', () => {
    // 数や名前が入る場面は、どのセリフにも必ずその {変数} がある（口調を変えても中身が落ちない）
    const facts: Record<string, string[]> = {
      inboxSome: ['n'], pending: ['n'], todoInbox: ['n'], todoOld: ['title'], recordDone: ['streak'], recordNotYetStreak: ['streak'],
      recommendTop: ['title'], recommendOld: ['title'], idea: ['title', 'shop'], found: ['q'], notFound: ['q'], streakLine: ['streak'],
      consulted: ['time'], answerHead: ['q'],
    }
    const all = { n: 3, title: 'BLT', shop: '（店）', q: 'BLT', streak: 5, time: '9:00' }
    for (const [slot, list] of Object.entries(CHAT_LINES) as [keyof typeof CHAT_LINES, string[]][]) {
      expect(list.length, `${slot}: 2 通り以上`).toBeGreaterThanOrEqual(2)
      for (const line of list) {
        const used = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
        expect(used.filter((v) => !(facts[slot] ?? []).includes(v)), `${slot}: 「${line}」 uses an unknown {var}`).toEqual([])
        for (const v of facts[slot] ?? []) expect(used, `${slot}: 「${line}」 drops {${v}}`).toContain(v)
      }
      for (let i = 0; i < list.length; i++) expect(chatLine(slot, all, () => i / list.length + 0.01)).not.toMatch(/[{}]/)
    }
    for (const l of CHAT_LINES.found) expect(l).toMatch(/「\{q\}」.*見つけた|見つけた.*「\{q\}」/)
    for (const l of CHAT_LINES.consulted) expect(l).toContain('預かった')
    for (const l of CHAT_LINES.answerHead) expect(l).toContain('「{q}」の相談')
  })

  it('LaRa voice: every scene has lines, and every bubble is short', () => {
    const awake = ['machine', 'mailbox', 'window', 'water', 'waterBanana', 'read', 'rest', 'sweep', 'wipe', 'chalkboard', 'shelf', 'dance', 'nap',
      'daze', 'snack', 'roll', 'ukulele', 'plantTalk', 'chase', 'peek', 'perch', 'wander', 'ballBounce', 'ballBelly', 'ballBalance', 'ballRoll', 'outside']
    const lives = ['morning', 'day', 'evening', 'late']
    const need = [
      ...awake.map((a) => `activity.${a}`), ...lives.map((l) => `counter.${l}`), ...lives.map((l) => `greet.${l}`), 'greet.longAway', 'greet.soon',
      'musing.any', ...lives.map((l) => `musing.${l}`), 'sleep.talk', 'sleep.wake', 'tap.first', 'tap.again', 'tap.many', 'tap.walking', 'worried',
      'data.inbox', 'data.answers', 'data.recipes', 'data.clips', 'data.streak', 'data.streakZero', 'data.menuDone', 'nap.wake',
      ...Array.from({ length: 12 }, (_, i) => `month.${i + 1}`), ...Array.from({ length: 7 }, (_, i) => `weekday.${i}`),
      'outfit.moon', 'outfit.hoodie', 'outfit.pumpkin', 'outfit.baymax', 'outfit.rose', 'outfit.mermaid', 'outfit.blossom', 'outfit.apple', 'outfit.glass',
      'events.sneeze', 'events.trip', 'events.doze', 'events.foundBook', 'events.gull', 'events.star', 'events.yawn', 'events.goOut', 'events.comeHome',
      'weather.rain', 'weather.rain.window', 'weather.rain.outside', 'weather.cloudy', 'weather.snow', 'weather.hot', 'weather.cold', 'events.goOutRain', 'events.comeHomeRain',
    ]
    expect(need.filter((k) => !VOICE_LINES[k]?.length), 'scenes without lines').toEqual([])
    const withN = new Set(['data.inbox', 'data.recipes', 'data.clips', 'data.streak'])
    for (const [key, list] of Object.entries(VOICE_LINES)) for (const seq of list) {
      expect(seq.length, `${key}: 1〜3 bubbles`).toBeGreaterThan(0)
      expect(seq.length, `${key}: 1〜3 bubbles`).toBeLessThanOrEqual(3)
      for (const b of seq) {
        expect([...b.replaceAll('{n}', 'NN')].length, `${key}: 「${b}」 is too long`).toBeLessThanOrEqual(22)
        if (!withN.has(key)) expect(b.includes('{n}'), `${key}: {n} only where a number goes`).toBe(false)
      }
      if (withN.has(key)) expect(seq.some((b) => b.includes('{n}')), `${key}: needs {n}`).toBe(true)
    }
  })

  const ctx = (over: Partial<VoiceCtx> = {}): VoiceCtx => ({
    activity: 'window', life: 'day', hour: 14, sleeping: false, waking: false, worried: false, outfit: 'moon', month: 6, weekday: 2,
    inbox: 0, answers: 0, recipes: 3, clips: 2, streak: 1, menuToday: false, ...over,
  })
  const SUNNY = /ひなた|日なた|お日さま|まぶし|きらきら|お月さま|星/

  it('LaRa voice: on a rainy day she never talks about sunshine, and talks about the rain', () => {
    const rainy = ctx({ weather: { sky: 'rain', temp: 12 } })
    const said = new Set<string>()
    for (let i = 0; i < 400; i++) for (const act of ['window', 'outside', 'daze', 'perch', 'wander'] as const) {
      for (const b of [...monologue({ ...rainy, activity: act }), ...tapLine({ ...rainy, activity: act }, 1, false)]) said.add(b)
    }
    expect([...said].filter((b) => SUNNY.test(b)), 'sunny lines on a rainy day').toEqual([])
    const rainLines = new Set([...VOICE_LINES['weather.rain'], ...VOICE_LINES['weather.rain.window'], ...VOICE_LINES['weather.rain.outside']].flat())
    expect([...said].some((b) => rainLines.has(b)), 'she mentions the rain').toBe(true)
    // 晴れの日は、雨の話をしない（天気を映していないときも）
    for (const w of [{ sky: 'clear' as const, temp: 20 }, null]) {
      const fine = new Set<string>()
      for (let i = 0; i < 300; i++) for (const b of monologue(ctx({ weather: w }))) fine.add(b)
      expect([...fine].filter((b) => rainLines.has(b))).toEqual([])
    }
  })

  it('LaRa voice: going out and coming home in the rain are about the umbrella', () => {
    const rain = new Set(VOICE_LINES['events.goOutRain'].flat())
    for (let i = 0; i < 20; i++) {
      expect(rain.has(eventLine('goOut', true)![0])).toBe(true)
      expect(rain.has(eventLine('goOut')![0])).toBe(false)
      expect(rain.has(eventLine('sneeze', true)![0])).toBe(false)
    }
  })

  it('LaRa voice: asked about the weather, she tells now, the rest of today, the chance of rain, and tomorrow', () => {
    const w = buildWeather(SHOP_PLACE, '2026-12-19T16:50:00+09:00', point, forecast)!
    expect(weatherReport(w)).toEqual(['いまの宮崎は くもり、14.5℃だよ', 'このあとは「くもり 夜 雨」', '雨は 70% くらい。傘、あるといいよ', 'あしたは「雨 夕方から くもり」、8〜11℃'])
    expect(weatherReport(w, { sleeping: true })).toEqual(['むにゃ…', 'いまの宮崎は くもり、14.5℃…'])
    // 予報が読めなかったときは、いまの空だけ
    expect(weatherReport({ ...w, today: null, tomorrow: null })).toEqual(['いまの宮崎は くもり、14.5℃だよ'])
    expect(weatherReport({ ...w, now: { ...w.now, sky: 'clear', temp: null }, today: { ...w.today!, pop: 10 }, tomorrow: null })).toEqual(['いまの宮崎は 晴れだよ', 'このあとは「くもり 夜 雨」', '雨の心配は、なさそう'])
  })
})
