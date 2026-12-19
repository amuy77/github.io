import { IconCloud, IconMoon, IconRain, IconSnow, IconSun } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import type { Weather } from './jma'
import { SKY_WORD } from './sky'


/**
 * いまの宮崎の空と気温（ホームの左上、日付の下）。押すと LaRa が天気を教えてくれる。
 * 見た目は右上の小さなボタン（予定・アルバム・設定）とそろえる
 */
export function WeatherChip({ weather, night, onTap, className }: { weather: Weather; night: boolean; onTap: () => void; className?: string }) {
  const { sky, temp } = weather.now
  const Icon = sky === 'rain' ? IconRain : sky === 'snow' ? IconSnow : sky === 'cloudy' ? IconCloud : night ? IconMoon : IconSun
  const t = temp != null ? `${Math.round(temp)}°` : SKY_WORD[sky]
  return (
    <button type="button" onClick={onTap} data-testid="weather-chip" data-sky={sky}
      aria-label={`いまの${weather.place}の天気: ${SKY_WORD[sky]}${temp != null ? `、${Math.round(temp)}℃` : ''}。LaRa に天気を聞く`}
      className={cx('pointer-events-auto flex h-9 shrink-0 items-center gap-1 rounded-full border border-line bg-paper/90 px-2.5 text-[13px] font-bold text-espresso shadow-card backdrop-blur', className)}>
      <Icon size={17} />{t}
    </button>
  )
}
