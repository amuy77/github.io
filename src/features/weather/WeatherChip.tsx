import { IconCloud, IconMoon, IconRain, IconSnow, IconSun } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import type { Weather } from './jma'
import { SKY_WORD } from './sky'


/**
 * いまの宮崎の空と気温（ホームの左上、日付の下）。押すと LaRa が天気を教えてくれる。
 * 見た目は右上の小さなボタン（予定・アルバム・設定）とそろえる
 * large: お客さん版（LaRa Club）の大きさ（押すところは 44px 以上）。who: 教えてくれる子の名前（お客さんが LuRu を選んでいたら LuRu）
 */
export function WeatherChip({ weather, night, onTap, className, large, who = 'LaRa' }: { weather: Weather; night: boolean; onTap: () => void; className?: string; large?: boolean; who?: string }) {
  const { sky, temp } = weather.now
  const Icon = sky === 'rain' ? IconRain : sky === 'snow' ? IconSnow : sky === 'cloudy' ? IconCloud : night ? IconMoon : IconSun
  const t = temp != null ? `${Math.round(temp)}°` : SKY_WORD[sky]
  return (
    <button type="button" onClick={onTap} data-testid="weather-chip" data-sky={sky}
      aria-label={`いまの${weather.place}の天気: ${SKY_WORD[sky]}${temp != null ? `、${Math.round(temp)}℃` : ''}。${who} に天気を聞く`}
      className={cx('hit pointer-events-auto flex shrink-0 items-center gap-1 rounded-full border border-line bg-paper/90 font-bold text-espresso shadow-card backdrop-blur', large ? 'h-11 px-3.5 text-[14px]' : 'h-9 px-2.5 text-[13px]', className)}>
      <Icon size={large ? 20 : 17} />{t}
    </button>
  )
}
