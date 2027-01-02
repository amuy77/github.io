import { describe, expect, it, vi } from 'vitest'
import { CHAT_LINES, chatLine } from './chat/chatVoice'
import { LARA_ACTS } from './chat/acts'
import { VOICE_LINES } from './shop3d/voiceLines'
import { SUNSET, eventLine, findHintLine, gardenGrewLine, gardenTapLine, greetLine, lookHintLine, monologue, petLine, placeLine, seasonLine, setLearnedLines, setVoiceFamily, setVoiceGuest, tapLine, terraceHintLine, terraceNewLine, treeHintLine, treeNewLine, treeTapLine, weatherReport, youName, type VoiceCtx } from './shop3d/laraVoice'
import { TERRACE_ITEMS } from './terrace'
import { TREE_STAGES } from './tree'
import { seasonOf } from './fourSeasons'
import { today } from '@/lib/dates'
import { LURU_VOICE_LINES } from '@/characters/luru/voiceLines'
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
      consulted: ['time'], answerHead: ['q'], recallHead: ['n'], planAsk: ['title'],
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
    // さそうことには、さそう言葉と、さそわれたときの返事が、どちらもある
    for (const a of Object.keys(LARA_ACTS)) for (const k of [`act_${a}`, `ask_${a}`]) expect(CHAT_LINES, k).toHaveProperty(k)
    for (const l of CHAT_LINES.answerHead) expect(l).toContain('「{q}」の相談')
  })

  it('LaRa voice: every scene has lines, and every bubble is short', () => {
    const awake = ['machine', 'mailbox', 'window', 'water', 'waterBanana', 'read', 'rest', 'sweep', 'wipe', 'chalkboard', 'shelf', 'dance', 'nap',
      'daze', 'snack', 'roll', 'ukulele', 'plantTalk', 'chase', 'peek', 'perch', 'wander', 'ballBounce', 'ballBelly', 'ballBalance', 'ballRoll', 'ballCatch', 'outside',
      'tend', 'cushion', 'plush', 'record', 'aquarium', 'stove', 'telescope']
    const lives = ['morning', 'day', 'evening', 'late']
    const need = [
      ...awake.map((a) => `activity.${a}`), ...lives.map((l) => `counter.${l}`), ...lives.map((l) => `greet.${l}`), 'greet.longAway', 'greet.soon',
      'musing.any', ...lives.map((l) => `musing.${l}`), 'sleep.talk', 'sleep.wake', 'tap.first', 'tap.again', 'tap.many', 'tap.walking', 'worried',
      'data.inbox', 'data.answers', 'data.recipes', 'data.clips', 'data.streak', 'data.streakZero', 'data.menuDone', 'nap.wake',
      ...Array.from({ length: 12 }, (_, i) => `month.${i + 1}`), ...Array.from({ length: 7 }, (_, i) => `weekday.${i}`),
      'outfit.moon', 'outfit.hoodie', 'outfit.pumpkin', 'outfit.fuwafuwa', 'outfit.marumaru', 'outfit.rose', 'outfit.mermaid', 'outfit.blossom', 'outfit.apple', 'outfit.glass', 'outfit.made',
      'events.sneeze', 'events.trip', 'events.doze', 'events.foundBook', 'events.gull', 'events.star', 'events.yawn', 'events.goOut', 'events.comeHome',
      'weather.rain', 'weather.rain.window', 'weather.rain.outside', 'weather.cloudy', 'weather.snow', 'weather.hot', 'weather.cold', 'events.goOutRain', 'events.comeHomeRain',
      'guest.greet', 'guest.musing', 'guest.stamps', 'guest.left', 'guest.today', 'guest.half', 'guest.full', 'guest.noStamps', ...['recipes', 'clips', 'menu', 'inbox', 'add'].map((h) => `guest.tap.${h}`),
      // 花壇: はじめて見せるとき・育ったとき・タップされたとき（お店側と、お客さん向け）
      ...['garden', 'guest.garden'].flatMap((g) => [`${g}.intro`, ...['grow', 'flower', 'veg', 'full'].map((n) => `${g}.grew.${n}`), `${g}.tap.growing`, `${g}.tap.full`]), 'guest.garden.tap.bare',
      // 浜辺に落ちているものに気づいたとき（お店側もお客さん側も同じ言葉）
      'find.hint',
      // テラスに家具が届いたとき（お店側と、お客さん向け）と、届いているのに見えていないとき（どちらも同じ言葉）
      'terrace.hint', ...['terrace', 'guest.terrace'].flatMap((g) => [...TERRACE_ITEMS, 'many'].map((n) => `${g}.new.${n}`)),
      // 指で見まわせることを教えるとき（どちらも同じ言葉）
      'look.hint',
      // ボタンの無い操作（LaRa をタップして話す・外をタップしておでかけ）を教えるとき
      'talk.hint', 'out.hint',
      // 桟橋で釣りができることを教えるとき（どちらも同じ言葉）
      'ball.catch', 'ball.rally', 'ball.best', 'fish.hint', 'pet.awake', 'pet.asleep',
      'tree.hint', 'tree.new.many', ...TREE_STAGES.map((s) => `tree.tap.${s}`), ...TREE_STAGES.slice(1).map((s) => `tree.new.${s}`),
      'gacha.hint', 'shell.hint', 'room.hint', 'yard.hint', 'farm.hint', 'farm.ready', 'scope.hint', 'isle.hint', 'hide.hint', 'sweets.hint', 'castle.hint', 'stars.hint', 'tunes.hint', 'kites.hint', 'rolls.hint', 'latte.hint', 'clothes.hint', 'family.greet',
    ]
    expect(need.filter((k) => !VOICE_LINES[k]?.length), 'scenes without lines').toEqual([])
    const withN = new Set(['bouquet.tap', 'guest.bouquet.tap', 'ball.rally', 'ball.best', 'data.inbox', 'data.recipes', 'data.clips', 'data.streak', 'guest.stamps', 'guest.left'])
    for (const [key, list] of Object.entries(VOICE_LINES)) for (const seq of list) {
      expect(seq.length, `${key}: 1〜3 bubbles`).toBeGreaterThan(0)
      expect(seq.length, `${key}: 1〜3 bubbles`).toBeLessThanOrEqual(3)
      for (const b of seq) {
        expect([...b.replaceAll('{n}', 'NN')].length, `${key}: 「${b}」 is too long`).toBeLessThanOrEqual(22)
        if (!withN.has(key)) expect(b.includes('{n}'), `${key}: {n} only where a number goes`).toBe(false)
        // {you}（お客さんの呼び方）は、お客さん向けのセリフにだけ
        if (!/^(guest|family)\./.test(key)) expect(b.includes('{you}'), `${key}: {you} only in guest and family lines`).toBe(false)
        expect(b.replaceAll('{n}', '').replaceAll('{you}', ''), `${key}: 「${b}」 has an unknown {var}`).not.toMatch(/[{}]/)
      }
      if (withN.has(key)) expect(seq.some((b) => b.includes('{n}')), `${key}: needs {n}`).toBe(true)
    }
  })

  const ctx = (over: Partial<VoiceCtx> = {}): VoiceCtx => ({
    activity: 'window', life: 'day', hour: 14, sleeping: false, waking: false, worried: false, outfit: 'moon', month: 6, weekday: 2,
    inbox: 0, answers: 0, recipes: 3, clips: 2, streak: 1, menuToday: false, ...over,
  })
  const SUNNY = /ひなた|日なた|お日さま|まぶし|きらきら|お月さま|星/

  it('LaRa voice: on a winter evening that is already dark, she does not talk about the sunset', () => {
    vi.useFakeTimers()
    try {
      const said = (at: Date) => {
        vi.setSystemTime(at)
        const out = new Set<string>()
        for (let i = 0; i < 400; i++) for (const act of ['counter', 'daze', 'wander'] as const) {
          for (const b of [...greetLine(ctx({ life: 'evening', activity: act }), 'normal'), ...monologue(ctx({ life: 'evening', activity: act }))]) out.add(b)
        }
        return [...out]
      }
      expect(said(new Date(2026, 11, 24, 18, 30)).filter((b) => /夕やけ|夕日|オレンジ/.test(b))).toEqual([])
      expect(said(new Date(2026, 5, 21, 19, 10)).some((b) => /夕やけ|夕日|オレンジ/.test(b)), 'she does in summer').toBe(true)
      // 暗い夕方でも、言うことがちゃんと残っている
      for (const k of ['counter.evening', 'greet.evening', 'musing.evening']) expect(VOICE_LINES[k].filter((x) => !SUNSET.test(x.join(''))).length, k).toBeGreaterThanOrEqual(5)
    } finally { vi.useRealTimers() }
  })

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
  it('LaRa voice: the more new words she has, the more often she says them; expired ones and sunny ones on a rainy day stay unsaid', () => {
    const word = (say: string[], over: object = {}) => ({ say, scene: 'any' as const, until_date: null, created_at: '2026-12-10T03:00:00Z', ...over })
    const rate = (n: number, c = ctx()) => {
      setLearnedLines(Array.from({ length: n }, (_, i) => word([`ことば${i}`])), '2026-12-22')
      let hit = 0
      for (let i = 0; i < 2000; i++) if (monologue(c)[0].startsWith('ことば')) hit++
      return hit / 2000
    }
    try {
      expect(rate(0)).toBe(0)
      const few = rate(3), many = rate(60)
      expect(few).toBeGreaterThan(0.02); expect(many).toBeGreaterThan(few + 0.1); expect(many).toBeLessThan(0.6)
      setLearnedLines([word(['もうおわった話'], { until_date: '2026-12-21' }), word(['きょうまで'], { until_date: '2026-12-22' }), word(['ひなたのタルト']), word(['タルトの夢…'], { scene: 'sleep' }), word(['くすぐったい'], { scene: 'tap' })], '2026-12-22')
      const said = new Set<string>(), asleep = new Set<string>(), tapped = new Set<string>()
      for (let i = 0; i < 1500; i++) {
        for (const b of monologue(ctx({ weather: { sky: 'rain', temp: 12 } }))) said.add(b)
        for (const b of monologue(ctx({ sleeping: true }))) asleep.add(b)
        for (const b of tapLine(ctx(), 1, false)) tapped.add(b)
      }
      expect(said.has('きょうまで')).toBe(true)
      for (const no of ['もうおわった話', 'ひなたのタルト', 'タルトの夢…', 'くすぐったい']) expect(said.has(no), no).toBe(false)
      expect(asleep.has('タルトの夢…')).toBe(true); expect(tapped.has('くすぐったい')).toBe(true)
      // お店の中の話なので、お客さんには言わない
      setVoiceGuest('ゆうま')
      const club = new Set<string>()
      for (let i = 0; i < 1500; i++) for (const b of monologue(ctx())) club.add(b)
      expect([...club].filter((b) => /きょうまで|ひなたのタルト/.test(b))).toEqual([])
    } finally { setVoiceGuest(null); setLearnedLines([]) }
  })

  it('LaRa voice: family is called by name instead of 店主さん', () => {
    const hear = () => { const s = new Set<string>(); for (let i = 0; i < 1500; i++) for (const b of [...greetLine(ctx(), 'normal'), ...tapLine(ctx(), 1 + (i % 5), false), ...monologue(ctx())]) s.add(b); return [...s] }
    try {
      setVoiceFamily('はな')
      const named = hear()
      expect(named.some((b) => b.includes('はな'))).toBe(true)
      expect(named.filter((b) => /店主さん|\{you\}/.test(b))).toEqual([])
      setVoiceFamily('')
      expect(hear().filter((b) => /はな、|\{you\}/.test(b))).toEqual([])
    } finally { setVoiceFamily('') }
  })

  it('LaRa voice (LaRa Club): to a customer she uses their name, and never talks shop', () => {
    expect(youName('ゆうま')).toBe('ゆうまさん')
    expect(youName(' あやちゃん ')).toBe('あやちゃん')
    expect(youName('')).toBe('お客さん')
    const staffTalk = /トレイ|「話す」|ネタ帳|相談|何出した|今日のメニュー|店主|件ある|品になった|記録|いっしょにねる|いっしょ…むにゃ/
    const guest = (over: Partial<VoiceCtx> = {}) => ctx({ inbox: 0, answers: 0, recipes: 0, clips: 0, streak: 0, menuToday: false, stamps: { total: 7, left: 3, today: true }, ...over })
    setVoiceGuest('ゆうま')
    try {
      const said: string[] = []
      for (let i = 0; i < 750; i++) {
        const c = guest({ activity: (['window', 'mailbox', 'read', 'machine', 'outside'] as const)[i % 5], life: (['morning', 'day', 'evening', 'late'] as const)[i % 4] })
        said.push(...monologue(c), ...tapLine(c, 1 + (i % 5), i % 2 === 0), ...greetLine(c, (['normal', 'long', 'soon'] as const)[i % 3]))
        // 寝ているとき・起こされたときのセリフも（寝言・寝起き）
        const zz = guest({ sleeping: i % 2 === 0, waking: i % 2 === 1, activity: i % 4 < 2 ? 'nap' : 'window', life: i % 4 < 2 ? 'day' : 'sleep' })
        said.push(...monologue(zz), ...tapLine(zz, 1, false))
        said.push(...(eventLine((['sneeze', 'trip', 'gull', 'goOut', 'comeHome'] as const)[i % 5]) ?? []))
        said.push(...placeLine((['clips', 'recipes', 'menu', 'inbox', 'add'] as const)[i % 5]))
        // 花壇の話も、お客さんには「来てくれた日」の話（記録の話はしない）
        said.push(...gardenGrewLine((['intro', 'grow', 'flower', 'veg', 'full'] as const)[i % 5]), ...gardenTapLine((['bare', 'growing', 'full'] as const)[i % 3]))
        // 浜辺に落ちているものに気づいたとき
        said.push(...findHintLine(), ...lookHintLine(), ...petLine(i % 2 === 0))
        // テラスに家具が届いたとき（ひとつ / いくつも）と、届いているのに見えていないとき
        said.push(...terraceNewLine(i % 6 === 5 ? [...TERRACE_ITEMS] : [TERRACE_ITEMS[i % 5]]), ...terraceHintLine())
      }
      for (const b of said) {
        expect(b, `「${b}」 is shop talk`).not.toMatch(staffTalk)
        expect(b, `「${b}」 still has a {var}`).not.toMatch(/[{}]/)
      }
      // 呼び名で呼ぶ（お客さん向けのあいさつと、「店主さん」を言いかえたセリフ）。スタンプの数も言う
      expect(said.some((b) => b.includes('ゆうまさん、いらっしゃ〜い'))).toBe(true)
      // 「店主さん」と呼ぶセリフは、呼び名に言いかえる（1 回のタップで出るのは 2% ほどなので、外れようのない回数だけ押す。2000 回で 40 回ほど出る）
      const taps: string[] = []
      for (let i = 0; i < 2000; i++) taps.push(...tapLine(guest(), 1, false))
      expect(taps.some((b) => b.includes('ゆうまさんの手、あったかいねぇ'))).toBe(true)
      for (const b of taps) expect(b, `「${b}」 is shop talk`).not.toMatch(staffTalk)
      expect(said.some((b) => /スタンプ、?7こ|7かいも/.test(b))).toBe(true)
      expect(said.some((b) => b.includes('あと3こ'))).toBe(true)
      expect(said.some((b) => b.includes('ゆうまさんのお花'))).toBe(true)
      expect(said.some((b) => /来た日に、ひとつ咲く|来てくれた日に、ひとつ咲く/.test(b))).toBe(true)
      expect(said.some((b) => /^ゆうまさんが来(ると、家具がふえるよ|てくれると、ふえるの)$/.test(b))).toBe(true)
      // 開いたときのあいさつは、いつも呼び名で（寝ているときは寝言）
      for (let i = 0; i < 200; i++) expect(greetLine(guest(), 'normal').join('')).toContain('ゆうまさん')
      const greets = VOICE_LINES['guest.greet'].map((l) => l.join('').replaceAll('{you}', 'ゆうまさん'))
      for (let i = 0; i < 200; i++) {
        const asleep = greetLine(guest({ sleeping: true }), 'normal').join('')
        expect(greets, `「${asleep}」 is a greeting, said in her sleep`).not.toContain(asleep)
        expect(asleep).not.toMatch(staffTalk)
      }
      // スタンプがまだ無い人には、数の話をしない（押し方を言う）
      const none: string[] = []
      for (let i = 0; i < 600; i++) none.push(...monologue(guest({ stamps: { total: 0, left: 10, today: false } })))
      expect(none.some((b) => /お店でぽんって押す|会員証を見せたら/.test(b))).toBe(true)
      for (const b of none) expect(b, `「${b}」`).not.toMatch(/スタンプ、?0こ|0かい|あと10こ|ぽんってしたね/)
    } finally { setVoiceGuest(null) }
    // お店側（店主）に戻したら、いつものまま: 「店主さん」と呼び、お客さん向けのセリフは言わない
    const back: string[] = []
    for (let i = 0; i < 1500; i++) back.push(...monologue(ctx({ recipes: 3, clips: 2, streak: 4 })), ...tapLine(ctx(), 1, false), ...greetLine(ctx(), 'normal'))
    expect(back.some((b) => b.includes('店主さん'))).toBe(true)
    for (const b of back) expect(b, `「${b}」`).not.toMatch(/\{you\}|ゆうまさん|スタンプ|会員証/)
    // 何千回も言わせて確かめるので、ほかの仕事で混んでいる機械では 5 秒をこえることがある
  }, 20_000)

  it('LaRa voice: the garden — the owner hears that it grows on recorded days, and each kind of growth has its own words', () => {
    const of = (key: string) => VOICE_LINES[key].map((l) => l.join('/'))
    for (let i = 0; i < 60; i++) {
      // はじめて見せるときは、どうすると育つかを言う
      expect(gardenGrewLine('intro').join('')).toContain('記録した日')
      for (const news of ['grow', 'flower', 'veg', 'full'] as const) expect(of(`garden.grew.${news}`)).toContain(gardenGrewLine(news).join('/'))
      // 花が咲いていれば、ときどき季節の花のことも言う
      const now = of(`season.tap.${seasonOf(today())}`)
      expect([...of('garden.tap.growing'), ...now]).toContain(gardenTapLine('growing').join('/'))
      expect([...of('garden.tap.full'), ...now]).toContain(gardenTapLine('full').join('/'))
      // お店側の花壇は、はじめからひとつ咲いている（「まだ芽だけ」のセリフは無い）ので、育っている途中の話をする
      expect(of('garden.tap.growing')).toContain(gardenTapLine('bare').join('/'))
    }
    // お店側のセリフは、お客さんの話をしない
    for (const key of Object.keys(VOICE_LINES).filter((k) => k.startsWith('garden.'))) for (const b of VOICE_LINES[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/スタンプ|会員証|来てくれた/)
    // お客さん向けは、記録の話をしない。育ち方（来てくれた日に咲く）は、はじめのひとことで言う
    for (const key of Object.keys(VOICE_LINES).filter((k) => k.startsWith('guest.garden.'))) for (const b of VOICE_LINES[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/記録|店主/)
    for (const l of VOICE_LINES['guest.garden.intro']) expect(l.join('')).toMatch(/来た日に、ひとつ咲く/)
  })

  it('LaRa voice: the seasons — each has its own words, the same for the owner and the guests, and only the flowers are talked about (the vegetables may not have grown yet)', () => {
    for (const news of ['spring', 'summer', 'autumn', 'winter', 'blossom', 'red'] as const) {
      const of = VOICE_LINES[`season.${news}`].map((l) => l.join('/'))
      for (let i = 0; i < 20; i++) expect(of).toContain(seasonLine(news).join('/'))
    }
    for (const lines of [VOICE_LINES, LURU_VOICE_LINES]) for (const key of Object.keys(lines).filter((k) => k.startsWith('season.')))
      for (const b of lines[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/記録|店主|スタンプ|いちご|トマト|かぼちゃ|だいこん|いも/)
  })

  it('LaRa voice: the shared tree — every stage has its own words, and nobody is ranked', () => {
    const of = (k: string) => VOICE_LINES[k].map((l) => l.join('/'))
    for (let i = 0; i < 20; i++) {
      for (const s of TREE_STAGES) expect(of(`tree.tap.${s}`)).toContain(treeTapLine(s).join('/'))
      for (const s of TREE_STAGES) if (s !== 'seed') expect(of(`tree.new.${s}`)).toContain(treeNewLine([s]).join('/'))
      expect(of('tree.new.many')).toContain(treeNewLine(['leaf', 'flower']).join('/'))
      expect(of('tree.hint')).toContain(treeHintLine().join('/'))
    }
    // 見にいき方を言う・人数や順位、おまけの話はしない
    for (const l of VOICE_LINES['tree.hint']) expect(l.join('')).toMatch(/木.*外をタップ/)
    for (const key of Object.keys(VOICE_LINES).filter((k) => k.startsWith('tree.'))) for (const b of VOICE_LINES[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/[0-9０-９]|何人|いちばん(多|来)|記録|もらえる|無料|割引|特典|あと少し/)
  })
  it('LaRa voice: the terrace — each piece has its own words, several at once are told together, and the first one says how more will come', () => {
    const of = (key: string) => VOICE_LINES[key].map((l) => l.join('/'))
    for (let i = 0; i < 60; i++) {
      for (const item of TERRACE_ITEMS) expect(of(`terrace.new.${item}`)).toContain(terraceNewLine([item]).join('/'))
      expect(of('terrace.new.many')).toContain(terraceNewLine(['lantern', 'plant']).join('/'))
      expect(of('terrace.new.many')).toContain(terraceNewLine([...TERRACE_ITEMS]).join('/'))
      expect(of('terrace.hint')).toContain(terraceHintLine().join('/'))
    }
    // はじめのひとつ（ランタン）のときに、どうすると増えるかを言う: お店側は「記録」、お客さんには「来てくれると」
    for (const l of VOICE_LINES['terrace.new.lantern']) expect(l.join('')).toMatch(/記録(をつづけると|した日がふえると)/)
    for (const l of VOICE_LINES['guest.terrace.new.lantern']) expect(l.join('')).toMatch(/\{you\}が来(ると|てくれると)/)
    // 見えていないときのひとことは、どうすれば見にいけるかも言う（外をタップ）
    for (const l of VOICE_LINES['terrace.hint']) expect(l.join('')).toMatch(/テラス.*外をタップ/)
    // お店側のセリフは、お客さんの話をしない。お客さん向けは、記録の話をしない
    for (const key of Object.keys(VOICE_LINES).filter((k) => k.startsWith('terrace.'))) for (const b of VOICE_LINES[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/スタンプ|会員証|来てくれた/)
    for (const key of Object.keys(VOICE_LINES).filter((k) => k.startsWith('guest.terrace.'))) for (const b of VOICE_LINES[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/記録|店主|お客さん/)
    // ごほうびを約束しない（何がもらえるかは、まだ決まっていない）
    for (const key of Object.keys(VOICE_LINES).filter((k) => /(^|\.)terrace\./.test(k))) for (const b of VOICE_LINES[key].flat()) expect(b, `${key}: 「${b}」`).not.toMatch(/もらえる|プレゼント|無料|割引|特典/)
    // お客さんのときは、お客さん向けのセリフから（呼び名を入れて）
    setVoiceGuest('はな')
    try {
      const fill = (key: string) => VOICE_LINES[key].map((l) => l.join('/').replaceAll('{you}', 'はなさん'))
      for (let i = 0; i < 60; i++) {
        for (const item of TERRACE_ITEMS) expect(fill(`guest.terrace.new.${item}`)).toContain(terraceNewLine([item]).join('/'))
        expect(fill('guest.terrace.new.many')).toContain(terraceNewLine(['bench', 'table', 'hammock']).join('/'))
      }
    } finally { setVoiceGuest(null) }
  })
})
