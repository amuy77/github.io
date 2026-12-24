// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { VOICE_LINES } from '@/features/home/shop3d/voiceLines'
import { greetLine, monologue, petLine, setTasteLines, setVoiceGuest, setVoiceSpeaker, tapLine, weatherReport, type VoiceCtx } from '@/features/home/shop3d/laraVoice'
import type { Weather } from '@/features/weather/jma'
import { LURU_VOICE_LINES } from './voiceLines'

/** LuRu には無くてよい場面: お店の人にだけ言うこと・お店側の花壇とテラス・LaRa の着せ替え・お客さんには使わない時間ごとのあいさつ */
const NOT_FOR_LURU = /^(data\.|worried$|family\.|garden\.|terrace\.new\.|outfit\.|talk\.hint$|greet\.(morning|day|evening|late)$)/
const all = Object.entries(LURU_VOICE_LINES)
const bubbles = all.flatMap(([key, list]) => list.flat().map((b) => [key, b] as const))

describe('LuRu が主役のときのセリフ（宮崎弁）', () => {
  it('LaRa がお客さんに言う場面は、LuRu も全部言える（場面の名前は LaRa と同じ）', () => {
    const need = Object.keys(VOICE_LINES).filter((k) => !NOT_FOR_LURU.test(k))
    expect(need.filter((k) => (LURU_VOICE_LINES[k]?.length ?? 0) < Math.min(2, VOICE_LINES[k].length)), 'LuRu のセリフが足りない場面').toEqual([])
    expect(Object.keys(LURU_VOICE_LINES).filter((k) => !VOICE_LINES[k] || NOT_FOR_LURU.test(k)), 'LaRa に無い場面・LuRu が言わない場面').toEqual([])
    expect(need.length).toBeGreaterThan(160)
  })

  it('吹き出しは 1〜3 個・1 つ 22 文字まで。同じ場面に、同じセリフを 2 回書いていない', () => {
    for (const [key, list] of all) {
      expect(new Set(list.map((s) => s.join('/'))).size, `${key}: 同じセリフがある`).toBe(list.length)
      for (const seq of list) {
        expect(seq.length, `${key}: 1〜3 bubbles`).toBeGreaterThan(0)
        expect(seq.length, `${key}: 1〜3 bubbles`).toBeLessThanOrEqual(3)
        for (const b of seq) expect([...b.replaceAll('{n}', 'NN')].length, `${key}: 「${b}」 is too long`).toBeLessThanOrEqual(22)
      }
    }
  })

  it('数と呼び名が入るのは、LaRa と同じ場面だけ', () => {
    for (const [key, b] of bubbles) {
      expect(b.replaceAll('{n}', '').replaceAll('{you}', ''), `${key}: 「${b}」`).not.toMatch(/[{}]/)
      if (b.includes('{n}')) expect(VOICE_LINES[key].flat().some((x) => x.includes('{n}')), `${key}: 「${b}」 に数は入らない`).toBe(true)
      if (b.includes('{you}')) expect(key, `「${b}」`).toMatch(/^guest\./)
    }
    // 数を言う場面では、どのセリフにも数が入る
    for (const key of ['ball.rally', 'ball.best', 'guest.stamps', 'guest.left']) for (const s of LURU_VOICE_LINES[key]) expect(s.join(''), key).toContain('{n}')
  })

  it('使わない言葉を言わない（「〜しね」・人をきずつける言葉・ほかの地域の言い方・LaRa の話し方）', () => {
    for (const [key, b] of bubbles) {
      const at = `${key}: 「${b}」`
      expect(b, at).not.toMatch(/しね/)
      expect(b, at).not.toMatch(/おまえ|わり[ゃぁ]|われ|くらす|せからし|こえちょる|がんたれ|せんいち/)
      expect(b, at).not.toMatch(/げな[。！？…]*$|どげん|ばい[。！？…]*$|むじい/)
      // 自分のことは「おれ」。LaRa の口ぐせ（〜なの・〜だよ）で終わらない
      expect(b, at).not.toMatch(/わたし|ぼく|あたし/)
      expect(b, at).not.toMatch(/(なの|だよ|だね|なんだ)[。！？…]*$/)
    }
    const text = bubbles.map(([, b]) => b)
    expect(text.some((b) => b.includes('おれ'))).toBe(true)
    // 全部の文に「っちゃ」を付けない（付けすぎると、まねをした宮崎弁に聞こえる）
    expect(text.filter((b) => b.includes('っちゃ')).length / text.length).toBeLessThan(0.2)
  })

  it('お客さんへの約束と案内は、LaRa と同じ中身（言い方だけ宮崎弁）', () => {
    const of = (re: RegExp) => bubbles.filter(([k]) => re.test(k))
    for (const [key, b] of of(/^guest\.garden\./)) expect(b, `${key}: 「${b}」`).not.toMatch(/記録|店主/)
    for (const [key, b] of of(/^guest\.terrace\./)) expect(b, `${key}: 「${b}」`).not.toMatch(/記録|店主|お客さん|もらえる|プレゼント|無料|割/)
    for (const [key, b] of of(/^tree\./)) expect(b, `${key}: 「${b}」`).not.toMatch(/[0-9０-９]|何人/)
    for (const l of LURU_VOICE_LINES['guest.garden.intro']) expect(l.join('')).toMatch(/来た日に、ひとつ咲く/)
    for (const l of LURU_VOICE_LINES['guest.terrace.new.lantern']) expect(l.join('')).toMatch(/\{you\}が来(ると|てくれると)/)
    // 画面のボタンや場所の名前は、そのまま言う
    const says = (key: string, re: RegExp) => { for (const l of LURU_VOICE_LINES[key]) expect(l.join(''), key).toMatch(re) }
    says('fish.hint', /「つり」/); says('room.hint', /「模様替え」/); says('shell.hint', /左上の貝がら/)
    says('tree.hint', /木.*外をタップ/); says('terrace.hint', /テラス.*外をタップ/); says('out.hint', /タップ/)
    const some = (key: string, word: string) => expect(LURU_VOICE_LINES[key].some((l) => l.join('').includes(word)), key).toBe(true)
    some('sky.hint.fireworks', '「花火を見る」'); some('sky.hint.shower', '「流れ星を見る」'); some('sky.hint.tsukimi', '「お月見をする」'); some('sky.hint.fullmoon', '「満月を見る」')
    // スタンプのごほうびの中身は、約束しない
    for (const [key, b] of of(/^guest\./)) expect(b, `${key}: 「${b}」`).not.toMatch(/ごほうび|もらえる|無料|タダ/)
  })
})

describe('LuRu に話してもらう（setVoiceSpeaker）', () => {
  afterEach(async () => { await setVoiceSpeaker('lara'); setVoiceGuest(null); setTasteLines([]) })
  const ctx = (over: Partial<VoiceCtx> = {}) => ({ activity: 'window', life: 'day', hour: 13, sleeping: false, waking: false, worried: false, outfit: 'moon', month: 4, weekday: 2, inbox: 3, answers: 1, recipes: 5, clips: 2, streak: 4, menuToday: true, stamps: { total: 3, left: 7, today: true }, ...over }) as VoiceCtx
  /** 呼び名と数を、もとの形に戻す（セリフ集と見くらべるため） */
  const norm = (b: string) => b.replaceAll('はなさん', '{you}').replace(/[0-9]+/g, '{n}')
  const luru = new Set(bubbles.map(([, b]) => norm(b)))
  const lara = new Set(Object.values(VOICE_LINES).flat(2).map((b) => norm(b.replaceAll('店主さん', '{you}'))))
  const heard = (n: number) => Array.from({ length: n }, (_, i) => [monologue(ctx({ life: (['morning', 'day', 'evening', 'late'] as const)[i % 4], weekday: i % 7, month: (i % 12) + 1 })), tapLine(ctx(), (i % 5) + 1, i % 3 === 0), greetLine(ctx(), (['normal', 'long', 'soon'] as const)[i % 3]), petLine(i % 4 === 0)]).flat(2).map(norm)

  it('読みこみを待っている間に LaRa に戻されたら、LaRa のまま', async () => {
    setVoiceGuest('はな')
    const first = setVoiceSpeaker('luru')
    await setVoiceSpeaker('lara')
    await first
    for (const b of heard(40)) expect(lara.has(b), `LaRa のセリフではない: 「${b}」`).toBe(true)
  })

  it('LuRu を選ぶと、ひとりごと・タップ・あいさつ・なでたときが、全部 LuRu の言葉になる。LaRa に戻すと、LaRa の言葉', async () => {
    setVoiceGuest('はな')
    setTasteLines([['3回ともレモンだよ', 'レモンの人だね']])
    await setVoiceSpeaker('luru')
    const said = heard(300)
    for (const b of said) expect(luru.has(b), `LuRu のセリフではない: 「${b}」`).toBe(true)
    // 呼び名で呼ぶ・スタンプの数を言う・LaRa の言葉で作った好みのひとことは言わない
    expect(said.some((b) => b.includes('{you}'))).toBe(true)
    expect(said).not.toContain('レモンの人だね')
    expect(greetLine(ctx(), 'normal').join('')).toContain('はなさん')

    await setVoiceSpeaker('lara')
    const back = heard(120)
    expect(back).toContain('レモンの人だね')
    for (const b of back) expect(lara.has(b) || b === '{n}回ともレモンだよ' || b === 'レモンの人だね', `LaRa のセリフではない: 「${b}」`).toBe(true)
  })

  it('天気も、LuRu の言い方で（数字と予報の言葉は同じ）', async () => {
    const w: Weather = { place: '宮崎', now: { sky: 'cloudy', temp: 14.5 }, today: { text: 'くもり 夜 雨', pop: 70, tmax: null, tmin: null }, tomorrow: { text: '雨', pop: 80, tmax: 11, tmin: 8 } } as unknown as Weather
    await setVoiceSpeaker('luru')
    expect(weatherReport(w)).toEqual(['いまの宮崎は くもり、14.5℃やじ', 'このあとは「くもり 夜 雨」', '雨は 70% くらい。かさ、いるかもよ', 'あしたは「雨」、8〜11℃'])
    expect(weatherReport({ ...w, today: { ...w.today!, pop: 10 }, tomorrow: null })[2]).toBe('雨は、ふらんみたいやね')
    expect(weatherReport(w, { sleeping: true })).toEqual(['ぐー…', 'いまの宮崎は くもり、14.5℃…'])
    await setVoiceSpeaker('lara')
    expect(weatherReport(w)[0]).toBe('いまの宮崎は くもり、14.5℃だよ')
  })
})
