// @vitest-environment happy-dom
import { CROPS } from '@/features/home/farm'
import { RELICS, SHIP_PARTS } from '@/features/home/isle'
import { ASLEEP, BASES, CREAMS, SECRETS, TOPS } from '@/features/home/sweets'
import { ASLEEP as CASTLE_ASLEEP, DECOS, SANDS, SECRETS as CASTLES } from '@/features/home/castle'
import { ASLEEP as STARS_ASLEEP, SECRETS as STARS, THINGS as STAR_THINGS } from '@/features/home/stars'
import { ASLEEP as TUNES_ASLEEP, SECRETS as TUNES, THINGS as SOUNDS } from '@/features/home/tunes'
import { ASLEEP as KITES_ASLEEP, MEETS, PRINTS, SECRETS as KITES } from '@/features/home/kites'
import { ASLEEP as ROLLS_ASLEEP, PIECES, SECRETS as ROLLS } from '@/features/home/rolls'
import { ASLEEP as LATTE_ASLEEP, SECRETS as LATTES, WHATS } from '@/features/home/latte'
import { ASK as CLOTHES_ASK, ASLEEP as CLOTHES_ASLEEP, SECRETS as CLOTHES, WHERES } from '@/features/home/clothes'
import { THINGS } from '@/features/home/scope'
import { afterEach, describe, expect, it } from 'vitest'
import { VOICE_LINES } from '@/features/home/shop3d/voiceLines'
import { greetLine, itemLine, monologue, petLine, setTasteLines, setVoiceGuest, setVoiceSpeaker, tapLine, voicePitch, voiceSpeaker, weatherReport, type VoiceCtx } from '@/features/home/shop3d/laraVoice'
import { FISH } from '@/features/home/fishing'
import { ITEMS } from '@/features/home/shells'
import { TREASURES } from '@/features/home/album'
import { DRIFT, SKY_BUTTON } from '@/features/home/events'
import { CHARACTERS, FRIENDS, visitorsOf } from '@/characters'
import { LARA_VISIT_LINES } from '@/characters/laraVisit'
import type { FriendLines } from '@/characters/types'
import type { Weather } from '@/features/weather/jma'
import { LURU_ITEM_LINES, LURU_VOICE_LINES } from './voiceLines'
import { LURU_LINES } from './lines'

/** LuRu には無くてよい場面: お店の人にだけ言うこと・お店側の花壇と花束とテラス・LaRa の着せ替え・お客さんには使わない時間ごとのあいさつ */
const NOT_FOR_LURU = /^(data\.|worried$|family\.|garden\.|bouquet\.|terrace\.new\.|outfit\.|talk\.hint$|greet\.(morning|day|evening|late)$)/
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
      // 自分のことは「オレ」。LaRa の口ぐせ（〜なの・〜だよ）で終わらない
      expect(b, at).not.toMatch(/わたし|ぼく|あたし/)
      expect(b, at).not.toMatch(/(なの|だよ|だね|なんだ)[。！？…]*$/)
    }
    const text = bubbles.map(([, b]) => b)
    expect(text.some((b) => b.includes('オレ'))).toBe(true)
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

/** LuRu の言葉で、使わないもの（上の「使わない言葉を言わない」と同じ） */
const NOT_LURU = [/しね/, /おまえ|わり[ゃぁ]|われ|くらす|せからし|こえちょる|がんたれ|せんいち/, /げな[。！？…]*$|どげん|ばい[。！？…]*$|むじい/, /わたし|ぼく|あたし/, /(なの|だよ|だね|なんだ)[。！？…]*$/]

describe('LuRu が主役のときの、ひとつずつのひとこと（魚・買ったもの・拾ったもの・夜空）', () => {
  it('LaRa がひとこと言うものは、LuRu も全部言える（知らない id は無い）', () => {
    const need = [
      ...FISH.map((f) => `fish.${f.id}`), ...CROPS.flatMap((c) => [`farm.${c.id}`, `farm.${c.id}.odd`]), ...THINGS.map((t) => `scope.${t.id}`), ...RELICS.map((r) => `isle.${r.id}`), ...SHIP_PARTS.map((p) => `ship.${p.id}`), ...BASES.map((b) => `sweets.base.${b.id}`), ...CREAMS.map((c) => `sweets.cream.${c.id}`), ...TOPS.map((x) => `sweets.top.${x.id}`), ...SECRETS.map((s) => `sweets.${s.id}`), ASLEEP.key, ...[...SANDS, ...DECOS].map((p) => `castle.on.${p.id}`), ...CASTLES.map((s) => `castle.${s.id}`), CASTLE_ASLEEP.key, ...STAR_THINGS.map((x) => `stars.as.${x.id}`), ...STARS.map((s) => `stars.${s.id}`), STARS_ASLEEP.key, ...SOUNDS.map((x) => `tunes.as.${x.id}`), ...TUNES.map((s) => `tunes.${s.id}`), TUNES_ASLEEP.key, ...PRINTS.map((x) => `kites.as.${x.id}`), ...KITES.map((s) => `kites.${s.id}`), ...MEETS.map((x) => `kites.met.${x.id}`), KITES_ASLEEP.key, ...PIECES.map((x) => `rolls.as.${x.id}`), ...ROLLS.map((s) => `rolls.${s.id}`), ROLLS_ASLEEP.key, 'latte.ask', ...LATTES.map((s) => `latte.${s.id}`), ...WHATS.map((w) => `latte.what.${w.id}`), LATTE_ASLEEP.key, CLOTHES_ASK.key, ...CLOTHES.map((s) => `clothes.${s.id}`), ...WHERES.map((w) => `clothes.go.${w.id}`), CLOTHES_ASLEEP.key, ...ITEMS.map((i) => `shop.${i.id}`), ...TREASURES.map((t) => `find.${t.id}`), ...DRIFT.map((d) => `drift.${d.id}`),
      ...Object.keys(SKY_BUTTON).flatMap((k) => (k === 'stars' ? [`sky.${k}`] : [`sky.${k}`, `sky.${k}.sub`])), 'sky.meteors', 'sky.mine', 'wish.ok', 'wish.again', 'wish.miss', 'wish.miss.sub',
    ]
    expect(need.filter((k) => !LURU_ITEM_LINES[k])).toEqual([])
    expect(Object.keys(LURU_ITEM_LINES).filter((k) => !need.includes(k))).toEqual([])
  })
  it('吹き出しに出るものは 22 文字まで。使わない言葉を言わない', () => {
    for (const [key, b] of Object.entries(LURU_ITEM_LINES)) {
      if (!key.endsWith('.sub')) expect([...b.replaceAll('{x}', 'ふたご座流星群')].length, `${key}: 「${b}」 is too long`).toBeLessThanOrEqual(22)
      for (const re of NOT_LURU) expect(b, `${key}: 「${b}」`).not.toMatch(re)
      if (b.includes('{x}')) expect(['sky.shower', 'sky.mine']).toContain(key)
    }
  })
  it('LuRu が話しているときだけ、LuRu の言い方になる。声も LuRu の高さ', async () => {
    expect([itemLine('fish.aji', 'アジだ！フライにしたいな'), voiceSpeaker(), voicePitch()]).toEqual(['アジだ！フライにしたいな', 'lara', undefined])
    await setVoiceSpeaker('luru')
    expect([itemLine('fish.aji', 'アジだ！フライにしたいな'), voiceSpeaker(), voicePitch()]).toEqual([LURU_ITEM_LINES['fish.aji'], 'luru', 380])
    expect(itemLine('sky.shower', '今夜はふたご座流星群', 'ふたご座流星群')).toBe('今夜はふたご座流星群やじ')
    // LuRu の分が無いもの（あとから足した品など）は、LaRa の言い方のまま
    expect(itemLine('shop.まだ無い', 'これは、ララの')).toBe('これは、ララの')
    await setVoiceSpeaker('lara')
    expect(itemLine('fish.aji', 'アジだ！フライにしたいな')).toBe('アジだ！フライにしたいな')
  })
})

describe('LaRa が遊びに来る側のとき（LuRu を選んだ人のお店）', () => {
  const flat = (o: object): [string, unknown][] => Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? [[k, v] as [string, unknown]] : flat(v as object).map(([k2, v2]) => [`${k}.${k2}`, v2] as [string, unknown])))
  const all = (l: FriendLines) => flat(l) as [string, string[][]][]
  it('LuRu が来るときと同じ場面が、全部ある。吹き出しは 1〜3 個・22 文字まで', () => {
    expect(all(LARA_VISIT_LINES).map(([k]) => k).sort()).toEqual(all(LURU_LINES).map(([k]) => k).sort())
    for (const [key, list] of all(LARA_VISIT_LINES)) {
      expect(list.length, key).toBeGreaterThanOrEqual(3)
      for (const seq of list) {
        expect(seq.length, key).toBeGreaterThan(0); expect(seq.length, key).toBeLessThanOrEqual(3)
        for (const b of seq) expect([...b].length, `${key}: 「${b}」 is too long`).toBeLessThanOrEqual(22)
      }
    }
  })
  it('LaRa は標準語で「ララ」。返しは LuRu の宮崎弁（使わない言葉を言わない）', () => {
    for (const [key, list] of all(LARA_VISIT_LINES)) for (const b of list.flat()) {
      const at = `${key}: 「${b}」`
      if (key.endsWith('Reply')) for (const re of NOT_LURU) expect(b, at).not.toMatch(re)
      else expect(b, at).not.toMatch(/わたし|ぼく|オレ|っちゃ|やじ|ちょる|とよ[。！？]*$/)
    }
    const replies = all(LARA_VISIT_LINES).filter(([k]) => k.endsWith('Reply')).flatMap(([, l]) => l.flat())
    expect(replies.some((b) => /ちょ|やじ|とよ|と！？|んね/.test(b))).toBe(true)
  })
  it('遊びに来るのは、主役ではないほう。お店側の「LaRa の友達」は、今までどおり LuRu だけ', () => {
    expect(visitorsOf('lara').map((c) => c.id)).toEqual(['luru'])
    expect(visitorsOf('luru').map((c) => c.id)).toEqual(['lara'])
    expect(FRIENDS.map((c) => c.id)).toEqual(['luru'])
    expect(CHARACTERS.map((c) => [c.id, c.pitch])).toEqual([['lara', 560], ['luru', 380]])
  })
})
