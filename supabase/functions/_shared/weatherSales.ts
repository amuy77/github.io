// 天気ごとの売れ方（アプリの分析と、朝のお知らせの「仕込みのヒント」で同じ計算を使う）

export type SkyKind = 'clear' | 'cloudy' | 'rain' | 'snow'
/** 1 日ぶんの記録（売数だけ見る） */
export interface SoldDay { log_date: string; menu_log_items: { sold_count: number | null }[] }

const SKY_ORDER: SkyKind[] = ['clear', 'cloudy', 'rain', 'snow']
export interface SkyAvg { sky: SkyKind; days: number; avgSold: number }
/**
 * 天気ごとの 1 日あたりの売数。売数を記録した日のうち、天気が残っている日だけで平均する。
 * 晴れ → くもり → 雨 → 雪 の順。1 日も無い空は入れない
 */
export function weatherAverages(logs: SoldDay[], skyOf: (date: string) => SkyKind | undefined): SkyAvg[] {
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

/** 「9 割くらい」と言ってよいか（ほとんど同じなら言わない）。言うなら、何割か */
export function rainTenths(e: RainEffect | null | undefined): number | null {
  return e && Math.abs(1 - e.ratio) >= 0.05 ? Math.round(e.ratio * 10) : null
}
