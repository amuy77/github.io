import { IconCloud, IconRain, IconSnow, IconSun } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { useDayWeatherView } from './dayWeather'
import type { Sky } from './jma'
import { SKY_COLOR, SKY_WORD } from './sky'

export function SkyIcon({ sky, size = 18, className }: { sky: Sky; size?: number; className?: string }) {
  const Icon = sky === 'rain' ? IconRain : sky === 'snow' ? IconSnow : sky === 'cloudy' ? IconCloud : IconSun
  return <span className={cx('inline-flex shrink-0', className)} style={{ color: SKY_COLOR[sky] }} role="img" aria-label={SKY_WORD[sky]}><Icon size={size} /></span>
}

const deg = (n: number) => `${Math.round(n)}℃`

/** その日の天気を 1 行で（きろくの日のページの上）。天気が無い日は何も出さない */
export function DayWeatherLine({ date, className }: { date: string; className?: string }) {
  const w = useDayWeatherView(date)
  if (!w) return null
  const temps = w.tmax !== null && w.tmin !== null ? `最高 ${deg(w.tmax)} ・ 最低 ${deg(w.tmin)}` : w.tmax !== null ? `最高 ${deg(w.tmax)}` : w.tmin !== null ? `最低 ${deg(w.tmin)}` : ''
  const rain = w.rainMm !== null && w.rainMm >= 0.5 ? `雨 ${w.rainMm >= 10 ? Math.round(w.rainMm) : Math.round(w.rainMm * 10) / 10} mm` : ''
  return (
    <p data-testid="day-weather" data-sky={w.sky} className={cx('flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-[12px] bg-oat-100 px-3 py-2 text-[14px]', className)}>
      <SkyIcon sky={w.sky} size={20} />
      <b>{w.text}</b>
      {(temps || rain) && <span className="tabular-nums text-espresso-700">{[temps, rain].filter(Boolean).join(' ・ ')}</span>}
    </p>
  )
}
