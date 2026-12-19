import type { GenreRow, RecipeRow } from '@/lib/supabase/database.types'
import { genreColor } from '@/lib/genreColors'
import type { MenuLogWithItems } from './api'
import { addDays, parseIso, today } from '@/lib/dates'
import { familyKey, representativeOf } from '@/features/recipes/family'

/** グラフ用の色（ブランド色より少し彩度高め）。ジャンル色ごとの対応は src/lib/genreColors.ts */
export const CHART_NONE = '#9A8F85'


export interface GenreShare { key: string; name: string; color: string; count: number; share: number }
export interface RecipeFreq { recipe: RecipeRow; days: number; sold: number | null; lastServed: string }
export interface NotServed { recipe: RecipeRow; lastServed: string | null; daysSince: number | null }

export function genreShares(logs: MenuLogWithItems[], recipes: RecipeRow[], genres: GenreRow[]): GenreShare[] {
  const byRecipe = new Map(recipes.map((r) => [r.id, r]))
  const counts = new Map<string, number>()
  for (const l of logs) for (const it of l.menu_log_items) {
    const r = byRecipe.get(it.recipe_id)
    const key = r?.genre_id && genres.some((g) => g.id === r.genre_id) ? r.genre_id : 'none'
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  const out: GenreShare[] = genres.filter((g) => counts.has(g.id)).map((g) => ({ key: g.id, name: g.name, color: genreColor(g.color).chart, count: counts.get(g.id)!, share: total ? counts.get(g.id)! / total : 0 }))
  if (counts.has('none')) out.push({ key: 'none', name: 'ジャンルなし', color: CHART_NONE, count: counts.get('none')!, share: total ? counts.get('none')! / total : 0 })
  return out.sort((a, b) => b.count - a.count)
}

export function recipeFrequency(logs: MenuLogWithItems[], recipes: RecipeRow[], limit = 8): RecipeFreq[] {
  const byRecipe = new Map(recipes.map((r) => [r.id, r]))
  const agg = new Map<string, { days: number; sold: number | null; last: string }>()
  for (const l of logs) for (const it of l.menu_log_items) {
    const cur = agg.get(it.recipe_id) ?? { days: 0, sold: null, last: '' }
    cur.days += 1
    if (it.sold_count !== null) cur.sold = (cur.sold ?? 0) + it.sold_count
    if (l.log_date > cur.last) cur.last = l.log_date
    agg.set(it.recipe_id, cur)
  }
  return [...agg.entries()]
    .flatMap(([id, a]) => { const r = byRecipe.get(id); return r ? [{ recipe: r, days: a.days, sold: a.sold, lastServed: a.last }] : [] })
    .sort((a, b) => (b.sold ?? -1) - (a.sold ?? -1) || b.days - a.days)
    .slice(0, limit)
}

/**
 * しばらく出していないお店のメニュー。同じ料理の版（試作2 など）は 1 品として数える
 * （新しい版を出していれば、古い版を「まだ一度も」と言わない）。代表の版が お店のメニュー のものだけ
 */
export function notServedRecently(allLogs: MenuLogWithItems[], recipes: RecipeRow[], thresholdDays = 14): NotServed[] {
  const famOf = new Map(recipes.map((r) => [r.id, familyKey(r)]))
  const last = new Map<string, string>()
  for (const l of allLogs) for (const it of l.menu_log_items) {
    const k = famOf.get(it.recipe_id) ?? it.recipe_id
    if (!last.has(k) || l.log_date > last.get(k)!) last.set(k, l.log_date)
  }
  const fams = new Map<string, RecipeRow[]>()
  for (const r of recipes) if (r.status === 'published') fams.set(familyKey(r), [...(fams.get(familyKey(r)) ?? []), r])
  const t = parseIso(today()).getTime()
  return [...fams.entries()]
    .map(([k, fam]) => ({ k, rep: representativeOf(fam) }))
    .filter(({ rep }) => rep.purpose === 'menu')
    .map(({ k, rep }) => { const ls = last.get(k) ?? null; const daysSince = ls ? Math.round((t - parseIso(ls).getTime()) / 86_400_000) : null; return { recipe: rep, lastServed: ls, daysSince } })
    .filter((x) => x.daysSince === null || x.daysSince >= thresholdDays)
    .sort((a, b) => (b.daysSince ?? 9999) - (a.daysSince ?? 9999))
    .slice(0, 8)
}

export function dominantColor(log: MenuLogWithItems, recipes: RecipeRow[], genres: GenreRow[]): string {
  const shares = genreShares([log], recipes, genres)
  return shares[0]?.color ?? CHART_NONE
}

export interface SalesSummary { total: number; items: number; soldAll: number; days: number; missingPrice: RecipeRow[] }
/**
 * 売上: 売数 × 価格（価格と売数の両方があるものだけ）。価格が入っていないのに売れた品は missingPrice で知らせる（代表の版で）。
 * soldAll は価格の有無に関係なく売れた数の合計（「売れた 300 個のうち、価格が入ってる 108 個ぶんで」と正直に言うため）
 */
export function salesSummary(logs: MenuLogWithItems[], recipes: RecipeRow[]): SalesSummary {
  const byId = new Map(recipes.map((r) => [r.id, r]))
  // 古い版で記録した日も、その料理の今の版（代表）に価格があればそれで数える
  const repOf = new Map<string, RecipeRow>()
  for (const r of recipes) { const k = familyKey(r); if (!repOf.has(k)) repOf.set(k, representativeOf(recipes.filter((x) => familyKey(x) === k))) }
  const priceOf = (r: RecipeRow) => r.price ?? repOf.get(familyKey(r))?.price ?? null
  let total = 0, items = 0, soldAll = 0
  const missing = new Map<string, RecipeRow>()
  const days = new Set<string>()
  for (const l of logs) for (const it of l.menu_log_items) {
    if (!it.sold_count) continue
    soldAll += it.sold_count
    const r = byId.get(it.recipe_id)
    if (!r) continue
    const price = priceOf(r)
    if (price == null) { const rep = repOf.get(familyKey(r)) ?? r; missing.set(rep.id, rep); continue }
    total += it.sold_count * price; items += it.sold_count; days.add(l.log_date)
  }
  return { total, items, soldAll, days: days.size, missingPrice: [...missing.values()] }
}

/** その日に売れた数の合計（売数を 1 つも記録していない日は null） */
export function soldOn(logs: MenuLogWithItems[], date: string): number | null {
  const l = logs.find((x) => x.log_date === date)
  if (!l || !l.menu_log_items.some((it) => it.sold_count !== null)) return null
  return l.menu_log_items.reduce((a, it) => a + (it.sold_count ?? 0), 0)
}

export interface LastWeekCompare { date: string; sold: number; prevDate: string; prevSold: number }
/**
 * 先週の同じ曜日とくらべる: date（今日。今日の記録が無ければ、いちばん近い記録の日）の売れた数と、その 7 日前の売れた数。
 * どちらかに売数の記録が無ければ null（くらべられないときは何も言わない）
 */
export function lastWeekCompare(logs: MenuLogWithItems[], date: string): LastWeekCompare | null {
  const latest = logs.filter((l) => l.log_date <= date && soldOn(logs, l.log_date) !== null).sort((a, b) => b.log_date.localeCompare(a.log_date))[0]
  if (!latest) return null
  const prevDate = addDays(latest.log_date, -7)
  const sold = soldOn(logs, latest.log_date), prevSold = soldOn(logs, prevDate)
  if (sold === null || prevSold === null) return null
  return { date: latest.log_date, sold, prevDate, prevSold }
}

export const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'] as const
export interface WeekdayAvg { day: (typeof WEEKDAYS)[number]; days: number; avgSold: number | null }
/** 曜日ごとの 1 日あたりの売数（売数を記録した日だけで平均）。月曜はじまり */
export function weekdayAverages(logs: MenuLogWithItems[]): WeekdayAvg[] {
  const acc = WEEKDAYS.map(() => ({ days: 0, sold: 0 }))
  for (const l of logs) {
    const counted = l.menu_log_items.filter((it) => it.sold_count !== null)
    if (!counted.length) continue
    const i = (parseIso(l.log_date).getDay() + 6) % 7
    acc[i].days += 1
    acc[i].sold += counted.reduce((a, it) => a + (it.sold_count ?? 0), 0)
  }
  return acc.map((a, i) => ({ day: WEEKDAYS[i], days: a.days, avgSold: a.days ? Math.round((a.sold / a.days) * 10) / 10 : null }))
}

export type SkyKind = 'clear' | 'cloudy' | 'rain' | 'snow'
const SKY_ORDER: SkyKind[] = ['clear', 'cloudy', 'rain', 'snow']
export interface SkyAvg { sky: SkyKind; days: number; avgSold: number }
/**
 * 天気ごとの 1 日あたりの売数。売数を記録した日のうち、天気が残っている日だけで平均する。
 * 晴れ → くもり → 雨 → 雪 の順。1 日も無い空は入れない
 */
export function weatherAverages(logs: MenuLogWithItems[], skyOf: (date: string) => SkyKind | undefined): SkyAvg[] {
  const acc = new Map<SkyKind, { days: number; sold: number }>()
  for (const l of logs) {
    const counted = l.menu_log_items.filter((it) => it.sold_count !== null)
    const sky = skyOf(l.log_date)
    if (!counted.length || !sky) continue
    const a = acc.get(sky) ?? { days: 0, sold: 0 }
    a.days += 1
    a.sold += counted.reduce((n, it) => n + (it.sold_count ?? 0), 0)
    acc.set(sky, a)
  }
  return SKY_ORDER.flatMap((sky) => { const a = acc.get(sky); return a ? [{ sky, days: a.days, avgSold: Math.round((a.sold / a.days) * 10) / 10 }] : [] })
}

export interface RainEffect { ratio: number; wetDays: number; dryDays: number }
/**
 * 雨・雪の日は、降らない日（晴れ・くもり）の何倍売れるか。
 * どちらも 3 日以上そろってから（少ない日数で決めつけない）。降らない日の売数が 0 のときも null
 */
export function rainEffect(avgs: SkyAvg[], minDays = 3): RainEffect | null {
  const sum = (ks: SkyKind[]) => avgs.filter((a) => ks.includes(a.sky)).reduce((o, a) => ({ days: o.days + a.days, sold: o.sold + a.avgSold * a.days }), { days: 0, sold: 0 })
  const wet = sum(['rain', 'snow']), dry = sum(['clear', 'cloudy'])
  if (wet.days < minDays || dry.days < minDays || dry.sold <= 0) return null
  return { ratio: (wet.sold / wet.days) / (dry.sold / dry.days), wetDays: wet.days, dryDays: dry.days }
}

export interface PrepRow { recipe: RecipeRow; avg: number; samples: number }
/**
 * 仕込みの目安: その日と同じ曜日の過去の記録（売数があるもの）から、品ごとの平均売数。
 * 同じ料理の版はまとめて、代表の版の名前で出す。多い順
 */
export function prepForecast(logs: MenuLogWithItems[], recipes: RecipeRow[], date: string, limit = 6): PrepRow[] {
  const dow = parseIso(date).getDay()
  const same = logs.filter((l) => l.log_date < date && parseIso(l.log_date).getDay() === dow && l.menu_log_items.some((it) => it.sold_count !== null))
  if (!same.length) return []
  const famOf = new Map(recipes.map((r) => [r.id, familyKey(r)]))
  const sum = new Map<string, number>()
  for (const l of same) for (const it of l.menu_log_items) {
    if (it.sold_count === null) continue
    const k = famOf.get(it.recipe_id) ?? it.recipe_id
    sum.set(k, (sum.get(k) ?? 0) + it.sold_count)
  }
  return [...sum.entries()]
    .flatMap(([k, s]) => { const fam = recipes.filter((r) => familyKey(r) === k); return fam.length ? [{ recipe: representativeOf(fam), avg: Math.round((s / same.length) * 10) / 10, samples: same.length }] : [] })
    .filter((x) => x.avg > 0)
    .sort((a, b) => b.avg - a.avg)
    .slice(0, limit)
}

export interface GrossProfit { profit: number; sales: number; items: number }
/**
 * 粗利: 売数 ×（価格 − 原価）。価格があって、原価が材料すべてわかる品だけで数える（わからない品は入れない）。
 * costOf はレシピ → 原価（材料が全部わかれば円、そうでなければ null）
 */
export function grossProfit(logs: MenuLogWithItems[], recipes: RecipeRow[], costOf: (r: RecipeRow) => number | null): GrossProfit {
  const byId = new Map(recipes.map((r) => [r.id, r]))
  const repOf = new Map<string, RecipeRow>()
  for (const r of recipes) { const k = familyKey(r); if (!repOf.has(k)) repOf.set(k, representativeOf(recipes.filter((x) => familyKey(x) === k))) }
  const cache = new Map<string, number | null>()
  let profit = 0, sales = 0, items = 0
  for (const l of logs) for (const it of l.menu_log_items) {
    if (!it.sold_count) continue
    const r = byId.get(it.recipe_id)
    if (!r) continue
    // 古い版で記録した日も、今の版（代表）の価格と原価で数える
    const rep = r.price != null ? r : repOf.get(familyKey(r)) ?? r
    if (rep.price == null) continue
    if (!cache.has(rep.id)) cache.set(rep.id, costOf(rep))
    const cost = cache.get(rep.id)
    if (cost == null) continue
    profit += it.sold_count * (rep.price - cost); sales += it.sold_count * rep.price; items += it.sold_count
  }
  return { profit, sales, items }
}
