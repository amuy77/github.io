import { describe, expect, it } from 'vitest'
import { localReply, plannerDateOf, type LaraContext } from './localLara'
import { paths } from '@/app/routes'
import { addDays, today } from '@/lib/dates'
import type { ClipRow, RecipeRow } from '@/lib/supabase/database.types'
import type { Agenda } from '@/features/planner/agendaLine'

const agenda = (date: string, over: Partial<Agenda> = {}): Agenda => ({
  date, today: today(), url: '', tasks: [],
  events: [{ title: '打ち合わせ', all_day: false, start: '10:00', end: '11:00', location: null, calendar: 'Planner' }], ...over,
})

const ctx = (over: Partial<LaraContext> = {}): LaraContext => ({
  hour: 9, counts: { clips: 3, recipes: 5, menuLogs: 2, inbox: 0, drafts: 0, pendingJobs: 0 }, streak: 4, todayLogged: true,
  recipes: [], clips: [], notServed: [], random: () => 0.01, ...over,
})

describe('localReply: おぼえる・思い出す', () => {
  it('「〜って覚えて」は、おぼえる中身を渡す（書きこむのは呼んだ側）。あいさつの言葉が入っていても、こちらが先', () => {
    expect(localReply('おはようのコーヒーは 7 時からって覚えて', ctx({ memories: [] })).remember).toEqual({ kind: 'shop', text: 'おはようのコーヒーは 7 時から' })
    expect(localReply('覚えて', ctx({ memories: [] })).remember).toBeUndefined()
    expect(localReply('覚えて：暗証番号は 1234 だよ', ctx({ memories: [] })).remember).toBeUndefined()
  })
  it('「なに覚えてる？」には、数と新しい 3 つ。設定の一覧へのボタンも', () => {
    const r = localReply('なに覚えてる？', ctx({ memories: ['A です', 'B です', 'C です', 'D です'].map((text) => ({ text })) }))
    expect(r.text).toContain('4 個'); expect(r.text).toContain('・C です'); expect(r.text).not.toContain('D です')
    expect(r.links).toEqual([{ label: '全部見る', to: paths.settingsRules }])
    expect(localReply('なに覚えてる？', ctx({ memories: [] })).text).toContain('まだ')
  })
  it('まだ使えない（SQL を流す前）なら、おぼえたふりをしない', () => {
    const r = localReply('席は 24 席って覚えて', ctx())
    expect(r.remember).toBeUndefined()
    expect(r.text).not.toContain('おぼえた')
  })
})

describe('localReply: お店のほかの人のレシピとネタ', () => {
  const r = { id: 'r1', user_id: 'yu', title: 'BLT サンド', variant_label: '試作2', notes: '', ingredients: [], steps: [], rating: 3, status: 'published', purpose: 'menu' } as unknown as RecipeRow
  const c = { id: 'c1', user_id: 'yu', type: 'photo', title: '日向夏タルト', note: '', shop_name: null, tags: [], rating: null, purpose: 'idea', preview: null, favorite: false } as unknown as ClipRow
  const labels = (q: string, me: string) => localReply(q, ctx({ recipes: [r], clips: [c], writerOf: (x) => (x.user_id === me ? '' : 'ゆま') })).links?.map((l) => l.label)
  it('だれのものかを添える。自分のものには付けない', () => {
    expect(labels('BLT ある？', 'ha')).toEqual(['📖 BLT サンド（試作2）（ゆま）'])
    expect(labels('BLT ある？', 'yu')).toEqual(['📖 BLT サンド（試作2）'])
    expect(labels('おすすめ教えて', 'ha')).toEqual(['BLT サンド（ゆま）'])
    expect(labels('ネタちょうだい', 'ha')).toEqual(['ネタを開く（ゆま）'])
  })
})

describe('localReply', () => {
  it('あいさつには中身のある返事（{変数} が残らない）', () => {
    for (const q of ['おはよう', 'こんにちは', 'こんばんは', 'ありがとう', 'おやすみ']) {
      const r = localReply(q, ctx())
      expect(r.text.length).toBeGreaterThan(0)
      expect(r.text).not.toMatch(/[{}]/)
      expect(r.consult).toBeFalsy()
    }
  })
  it('おつかれ: 今日の記録がまだなら、記録へのリンクを添える', () => {
    expect(localReply('おつかれ', ctx({ todayLogged: true })).links).toBeUndefined()
    expect(localReply('おつかれ', ctx({ todayLogged: false })).links).toEqual([{ label: '今日のメニューを記録', to: paths.menuDay(today()) }])
  })
  it('予定: Planner が読めなければそう言って Planner へのリンク', () => {
    const r = localReply('今日の予定は？', ctx({ planner: { date: today(), agenda: null, error: 'login' } }))
    expect(r.text).toContain('ログイン')
    expect(r.links?.[0].label).toBe('Planner を開く')
    expect(localReply('今日の予定は？', ctx({ planner: { date: today(), agenda: null, error: 'network' } })).text).toContain('つながらなかった')
  })
  it('予定: 聞かれた日（10/16 など）の分を、その日付つきで答える', () => {
    // 今日・明日・明後日だと「明日」のような言い方になるので、10 日先の日付で聞く（テストを走らせる日に左右されないように）
    const far = addDays(today(), 10)
    const md = `${Number(far.slice(5, 7))}/${Number(far.slice(8, 10))}`
    const d = plannerDateOf(`${md}の予定は？`, today())!
    expect(d).toBe(far)
    const r = localReply(`${md}の予定は？`, ctx({ planner: { date: d, agenda: agenda(d) } }))
    expect(r.text).toMatch(new RegExp(`^${md.replace('/', '\\/')}（.）の予定は 1 件だよ。`))
    expect(r.text).toContain('10:00 打ち合わせ')
  })
  it('予定: 明日は「明日」と言う。別の日の分しか無ければ読めなかった扱い', () => {
    const tm = addDays(today(), 1)
    expect(localReply('明日の予定は？', ctx({ planner: { date: tm, agenda: agenda(tm) } })).text).toContain('明日の予定は 1 件')
    expect(localReply('明日の予定は？', ctx({ planner: { date: today(), agenda: agenda(today()) } })).text).toContain('読めなかった')
  })
  it('予定かどうか: 日付つきの「なにかある？」も予定、「今日なにしよう」は違う', () => {
    expect(plannerDateOf('明日なにかある？', today())).toBe(addDays(today(), 1))
    expect(plannerDateOf('今日なにしよう？', today())).toBeNull()
    expect(plannerDateOf('おすすめ教えて', today())).toBeNull()
    expect(plannerDateOf('スケジュール教えて', today())).toBe(today())
  })
  it('なんでもない話は、決まった返事で終わらせず Claude に考えてもらう（talk）。あいさつの言葉が入っていても同じ', () => {
    for (const q of ['昨日は何してたの？', '今日は何してたの？', '元気？', 'おはよう、昨日は何してたの？', 'こんにちは、元気？', '今日はいい気分なんだ', 'いいことあった？', '海きれいだね', '迷うなあ', '新しい木のトレイ買ったよ', '荷物が届いてうれしかった']) {
      const r = localReply(q, ctx())
      expect([q, !!r.talk || !!r.consult]).toEqual([q, true])
    }
    expect(localReply('昨日は何してたの？', ctx())).toMatchObject({ talk: 'chat' })
    expect(localReply('昨日は彩加と海に行ってきて、すごく楽しかったよ', ctx())).toMatchObject({ consult: true })
  })
  it('あいさつは、お客さんの LaRa と同じように、サーバーの LaRa が答える（greet）。届かなかったときの言葉も持っている', () => {
    for (const q of ['おはよう', 'おはようございます！', 'おはよう LaRa', 'こんにちは〜', 'やっほー', 'こんばんは', 'お疲れさまでした', '今日も疲れたよ', 'ありがとうね', 'おやすみなさい🌙']) {
      const r = localReply(q, ctx())
      expect([q, r.talk, r.consult, r.text.length > 0]).toEqual([q, 'greet', undefined, true])
    }
  })
  it('お店の件数・やること・予定は、今までどおりその場ですぐ答える', () => {
    for (const q of ['確認待ちある？', '今日なにしよう？', '今日のやることは？', '記録どう？', 'おすすめ教えて', '今日のおすすめは？', 'ネタちょうだい', '相談したい', '今日の予定は？']) {
      const r = localReply(q, ctx())
      expect([q, r.talk, r.consult]).toEqual([q, undefined, undefined])
    }
  })
  it('予定の話をしてくれただけなら、予定を読み上げない', () => {
    expect(plannerDateOf('開店の予定が3月に決まったよ', today())).toBeNull()
    expect(plannerDateOf('来週の金曜のスケジュール', today())).not.toBeNull()
  })
  it('手元で見つからなかった探しものは、Claude にもう一度さがしてもらう（使えなければ「見つからなかった」）', () => {
    const r = localReply('ドリアンある？', ctx())
    expect(r).toMatchObject({ talk: 'find' })
    expect(r.text).toContain('「ドリアン」')
  })
  it('長い相談は預かる（consult）', () => {
    const r = localReply('新しい秋メニューを考えたいんだけど、栗を使って何か良い案はある？', ctx())
    expect(r.consult).toBe(true)
  })
})
