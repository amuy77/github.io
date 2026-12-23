import type { ClipRow, RecipeRow } from '@/lib/supabase/database.types'
import type { HomeCounts } from '@/features/home/useCounts'
import { searchLocal } from '@/features/ask/api'
import { clipTitle } from '@/features/clips/ClipCard'
import { paths } from '@/app/routes'
import { dayPartOfHour, today } from '@/lib/dates'
import { chatLine } from './chatVoice'
import { agendaReply, type Agenda } from '@/features/planner/agendaLine'
import { PLANNER_URL } from '@/features/planner/api'
import { parseAgendaDate } from '@/features/planner/parseDate'
import { asksMemory, parseRemember, type Remember } from '@/features/memory/remember'

/**
 * LaRa の返事 1 つ。links はタップで開ける画面、consult は「預ける」ボタンを出す、remember はおぼえること（書きこむのは呼んだ側）。
 * talk は「ほんとうは Claude に考えてほしい」しるし（chat = なんでもない話、find = 手元の検索では見つからなかった）。text は、Claude が使えないときの返事。
 * light は、ノートの目次がいらない話（渡さないので安い）
 */
export interface LaraReply { text: string; links?: { label: string; to: string }[]; consult?: boolean; remember?: Exclude<Remember, string>; talk?: 'chat' | 'find'; light?: boolean }

export interface LaraContext {
  hour: number
  counts: HomeCounts
  streak: number
  todayLogged: boolean
  /** 自分の分と、お店のほかの人の分 */
  recipes: RecipeRow[]
  clips: ClipRow[]
  /** だれが書いたか（自分のものなら空） */
  writerOf?: (x: { user_id: string }) => string
  /** しばらく出していないお店のメニュー（古い順） */
  notServed: RecipeRow[]
  /** 聞かれた日の Planner の予定と ToDo（plannerDateOf の日）。読めなければ agenda は null で、error にわけ */
  planner?: { date: string; agenda: Agenda | null; error?: 'login' | 'network' }
  /** LaRa がおぼえていること（新しい順）。まだ使えない（SQL の前）なら undefined */
  memories?: { text: string }[]
  /** 乱数（テストで固定できるように） */
  random?: () => number
}

const has = (t: string, ...words: string[]) => words.some((w) => t.includes(w))
/**
 * その言葉「だけ」を言っているか。「おはよう」は決まった返事でよいけれど、「おはよう、昨日は何してたの？」は会話なので Claude に考えてもらう。
 * 言葉・呼びかけ・ていねいな言い方・記号を取った残りが room 文字までなら「だけ」
 */
const only = (t: string, room: number, ...words: string[]) => has(t, ...words)
  && [...words.reduce((s, w) => s.split(w).join(''), t).replace(/lara|ララ|らら|ちゃん|教えて|おしえて|ございま(す|した)|さま|様|でした|です|ました|ます|[\s\p{P}\p{S}\p{Cf}\p{Mn}ー〜]/gu, '')].length <= room
/** 聞いている・見せてほしい言い方 */
const ASKING = /[?？]\s*$|教えて|おしえて|見せて|みせて|ある(かな|っけ)?$|は$/
const PLAN_WORDS = ['予定', 'スケジュール', 'todo', 'ｔｏｄｏ', 'タスク', 'やることリスト']
const TASK_WORDS = ['todo', 'ｔｏｄｏ', 'タスク', 'やることリスト']

/**
 * Planner の予定を聞かれているなら、その日（'YYYY-MM-DD'）。違えば null。
 * 「10/16 の予定は？」「来週の金曜のスケジュール」のほか、日付つきの「明日なにかある？」「16日って空いてる？」も
 */
export function plannerDateOf(input: string, todayIso: string): string | null {
  const t = input.trim().toLowerCase()
  const date = parseAgendaDate(t, todayIso)
  // 「開店の予定が 3 月になったよ」は、予定を聞いているのではなく、話してくれている
  if (has(t, ...PLAN_WORDS) && (t.length <= 10 || ASKING.test(t) || PLAN_WORDS.some((w) => t.endsWith(w)))) return date ?? todayIso
  if (date && date !== todayIso && has(t, '何がある', 'なにがある', '何かある', 'なにかある', '何ある', 'なにある', '空いて', 'あいて', '空き')) return date
  return null
}
const pick = <T>(a: T[], r: () => number) => a[Math.floor(r() * a.length)]
/** 夜（お店が暗くなるのと同じ境目）は、日なたや雲など昼の景色を言わない */
const isNight = (h: number) => dayPartOfHour(h) === 'night'

/** 相談っぽい言い方（その場では答えず、預かる） */
export const looksLikeConsult = (t: string) => has(t, '相談', 'どうしたら', 'どうすれば', 'アドバイス', '改善', '良くしたい', 'よくしたい', '美味しく', 'おいしく', 'どう思う', '悩', '迷って', 'コツ')

/** お店や料理の話（ノートの目次を見ながら答えたほうがよい） */
const SHOP_TALK = /レシピ|ネタ|メニュー|試作|仕込|原価|値段|価格|材料|味|料理|食べ|作[りるろっ]|焼|サンド|パン|ケーキ|タルト|スイーツ|お菓子|おかし|デザート|ドリンク|コーヒー|ランチ|ソース|クリーム|季節|旬|お客|提案|案|合う|合い/

/** その場で返せる返事を組み立てる。返せないものは、相談・長い文なら consult、なんでもない話なら talk を付けて返す */
export function localReply(input: string, ctx: LaraContext): LaraReply {
  const t = input.trim().toLowerCase()
  const r = ctx.random ?? Math.random
  const { counts, streak } = ctx
  // ボタンの名前。ほかの人のものなら、だれのかも添える
  const label = (name: string, x: { user_id: string }) => { const w = ctx.writerOf?.(x); return w ? `${name}（${w}）` : name }
  const say = (slot: Parameters<typeof chatLine>[0], vars?: Record<string, string | number>) => chatLine(slot, vars, r)

  // --- おぼえる・思い出す（Claude を呼ばずに、その場で）
  if (ctx.memories) {
    const rem = parseRemember(input)
    if (rem === 'ask') return { text: say('rememberWhat') }
    if (rem === 'secret') return { text: say('rememberSecret') }
    if (rem === 'private') return { text: say('rememberPrivate') }
    if (rem) return { text: say('remembered'), remember: rem }
    if (asksMemory(input)) {
      if (!ctx.memories.length) return { text: say('recallNone') }
      return { text: `${say('recallHead', { n: ctx.memories.length })}\n・${ctx.memories.slice(0, 3).map((m) => m.text).join('\n・')}`, links: [{ label: '全部見る', to: paths.settingsRules }] }
    }
  }

  // --- あいさつ・お礼・ねぎらい
  // 朝ごはんや起きたばかりの話は、朝（6〜10 時）だけ
  if (only(t, 2, 'おはよ')) return { text: say(isNight(ctx.hour) ? 'ohayoNight' : ctx.hour < 10 ? 'ohayo' : 'ohayoDay') + streakLine(streak, r) }
  if (only(t, 1, 'こんにちは', 'こんちは', 'やっほ', 'ハロー', 'hello')) return { text: say(isNight(ctx.hour) ? 'helloNight' : 'hello') + streakLine(streak, r) }
  if (only(t, 1, 'こんばんは')) return { text: say('konbanwa') + streakLine(streak, r) }
  if (only(t, 4, 'おつかれ', 'お疲れ', 'つかれた', '疲れた')) return { text: say('tired') + (ctx.todayLogged ? '' : '\n' + say('tiredLog')), links: ctx.todayLogged ? undefined : [{ label: '今日のメニューを記録', to: paths.menuDay(today()) }] }
  if (only(t, 2, 'ありがと', 'サンキュー', 'thanks')) return { text: say('thanks') }
  if (only(t, 3, 'おやすみ')) return { text: say('oyasumi') }

  // --- 予定・ToDo（Planner）
  const planDate = plannerDateOf(input, today())
  if (planDate) {
    const p = ctx.planner?.date === planDate ? ctx.planner : undefined
    const link = [{ label: 'Planner を開く', to: PLANNER_URL }]
    if (!p?.agenda) {
      return {
        text: p?.error === 'network'
          ? 'Planner につながらなかったみたい。電波のいい所で、もう一回聞いてみてね'
          : 'Planner の予定が読めなかったみたい。LaRa と同じアカウントで Planner にログインしてるか見てみてね',
        links: link,
      }
    }
    const a = p.agenda
    const part = has(t, ...TASK_WORDS) && !has(t, '予定', 'スケジュール') ? 'tasks' : has(t, '予定', 'スケジュール', '空いて', 'あいて', '空き') && !has(t, ...TASK_WORDS) ? 'events' : 'all'
    // 「今日の予定は？」には ToDo も一緒に
    return { text: agendaReply(a, part === 'events' && a.date === a.today ? 'all' : part), links: link }
  }

  // --- 今の状況
  if (only(t, 6, '確認待ち', '受信トレイ', 'トレイ', '届いて')) {
    if (counts.inbox === 0 && counts.pendingJobs === 0) return { text: say('inboxZero') }
    const parts = [counts.inbox > 0 ? say('inboxSome', { n: counts.inbox }) : say('inboxNone'), counts.pendingJobs > 0 ? say('pending', { n: counts.pendingJobs }) : ''].filter(Boolean)
    return { text: parts.join('、') + '。', links: [{ label: 'トレイを開く', to: paths.inbox }] }
  }
  // 「今日は何してたの？」は LaRa のことを聞いているので、ここでは答えない
  if (only(t, 5, 'なにしよ', '何しよ', 'なにする', '何する', 'なにすれば', '何すれば', 'なにやろ', '何やろ', 'やること')) {
    const todo: string[] = []
    if (counts.inbox > 0) todo.push(say('todoInbox', { n: counts.inbox }))
    if (!ctx.todayLogged) todo.push(say('todoLog'))
    const old = ctx.notServed[0]
    if (old) todo.push(say('todoOld', { title: old.title }))
    if (!todo.length) return { text: say('todoDone') + streakLine(streak, r) }
    return { text: `${say('todoHead')}\n・${todo.join('\n・')}`, links: [...(counts.inbox > 0 ? [{ label: 'トレイ', to: paths.inbox }] : []), ...(!ctx.todayLogged ? [{ label: '今日のメニューを記録', to: paths.menuDay(today()) }] : [])] }
  }
  if (only(t, 6, '記録', '連続')) return { text: ctx.todayLogged ? say('recordDone', { streak }) : streak > 0 ? say('recordNotYetStreak', { streak }) : say('recordNotYetZero'), links: ctx.todayLogged ? undefined : [{ label: '今日のメニューを記録', to: paths.menuDay(today()) }] }

  // --- おすすめ
  if (only(t, 4, 'おすすめ', 'オススメ', 'なに作', '何作')) {
    const menu = ctx.recipes.filter((x) => x.status === 'published' && x.purpose === 'menu')
    if (!menu.length) return { text: say('recommendNone'), links: [{ label: 'レシピ', to: paths.recipes }] }
    const top = [...menu].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0]
    const old = ctx.notServed.find((x) => x.id !== top.id)
    const lines = [say('recommendTop', { title: top.title }), old ? say('recommendOld', { title: old.title }) : ''].filter(Boolean)
    return { text: lines.join('\n'), links: [{ label: label(top.title, top), to: paths.recipe(top.id) }, ...(old ? [{ label: old.title, to: paths.recipe(old.id) }] : [])] }
  }

  // --- ネタちょうだい
  if (only(t, 4, 'ネタちょうだい', 'ネタください', 'アイデアちょうだい', 'ひらめき', 'インスピ', 'ネタ頂戴')) {
    const pool = ctx.clips.filter((c) => c.purpose === 'idea' || c.favorite)
    const src = pool.length ? pool : ctx.clips
    if (!src.length) return { text: say('ideaEmpty') }
    const c = pick(src, r)
    return { text: say('idea', { title: clipTitle(c), shop: c.shop_name ? `（${c.shop_name}）` : '' }), links: [{ label: label('ネタを開く', c), to: paths.clip(c.id) }] }
  }

  // --- 相談（その場では答えず預かる）
  if (only(t, 4, '相談したい', '相談がある', '相談いい')) return { text: say('consultAsk') }
  if (looksLikeConsult(t)) return consultReply(r)

  // --- 探す（「○○ある？」「○○のレシピ」「探して」など）
  const q = input.trim().replace(/(の)?(レシピ|ネタ)?(って|は)?(ある|あった|ない|探して|さがして|どこ|教えて|見せて)[?？!！。]*$/, '').replace(/[?？!！。]/g, '').trim()
  if (q && q.length <= 20) {
    const hits = searchLocal(q, ctx.recipes, ctx.clips).slice(0, 3)
    if (hits.length) return { text: say('found', { q }), links: hits.map((h) => h.type === 'recipe' ? { label: label(`📖 ${h.item.title}${h.item.variant_label ? `（${h.item.variant_label}）` : ''}`, h.item), to: paths.recipe(h.item.id) } : { label: label(`📌 ${clipTitle(h.item)}`, h.item), to: paths.clip(h.item.id) }) }
    // 言いかえや材料から探せるかもしれないので、Claude が使えれば、もう一度さがしてもらう
    if (has(t, 'ある', '探', 'さが', 'どこ', 'レシピ', 'ネタ')) return { text: say('notFound', { q }), talk: 'find' }
  }

  // --- それ以外: 長ければ相談、短ければなんでもない話
  if (t.length >= 15) return { ...consultReply(r), light: !SHOP_TALK.test(t) }
  return { text: say('chitchat') + '\n' + say('help'), talk: 'chat', light: true }
}

function consultReply(r: () => number): LaraReply {
  return { text: chatLine('consultOffer', {}, r), consult: true }
}

function streakLine(streak: number, r: () => number): string {
  return streak >= 2 ? '\n' + chatLine('streakLine', { streak }, r) : ''
}
