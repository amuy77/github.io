import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { IconCalendar, IconMoon, IconQr } from '@/components/ui/icons'
import { Mascot, MascotSays } from '@/components/mascot/Mascot'
import { clubConfigured } from './config'
import { startLineLogin, type LineReturn } from './line'
import { MenuLink } from './MenuLink'
import { CalendarLink } from './CalendarLink'
import { usePublicCalendar } from '@/features/shopCalendar/api'
import { longDay, shopNow } from '@/features/shopCalendar/calendar'
import { SHOP_INFO } from './terms'
import { Phrases } from '@/components/ui/Phrases'
import { Soft } from '@/components/ui/Soft'

// | は、折り返してよいところ（せまい画面で、「ス / タンプ」のように言葉の途中で折れないように）
const POINTS = [
  { Icon: IconQr, text: 'お店で|会員証を見せると、|スタンプが |1 個もらえるよ' },
  { Icon: IconCalendar, text: 'スタンプは 1 日 1 個。|来た日が、|そのまま|思い出になるよ' },
  { Icon: IconMoon, text: '10 個で|カードが 1 枚|いっぱい。|何枚でも続くよ' },
]

/** ログインする前の画面。何のアプリか・何を受け取るかを先に言ってから、LINE でログインしてもらう */
export function WelcomePage({ back }: { back: LineReturn | 'working' }) {
  const [going, setGoing] = useState(false)
  // オープンの日が決まって、お店のカレンダーに入ったら、その日を言う
  const since = usePublicCalendar().calendar?.hours.since
  const opened = !!since && since <= shopNow().day
  const says = back === 'working' ? 'LINE から戻ってきたね。いま、会員証を用意してるよ。'
    : back === 'cancelled' ? 'ログインをやめたんだね。また、いつでもどうぞ。'
    : back === 'failed' ? 'うまくログインできなかったみたい。もう一度ためしてね。'
    : clubConfigured ? 'いらっしゃい。ここは LaRa の会員証だよ。' : opened ? 'いらっしゃい。LaRa Cafe & Sweets Lab へようこそ。' : `いらっしゃい。LaRa は ${since ? longDay(since) : '2027 年 4 月'}、宮崎にオープンするよ。`
  return (
    <div className="flex flex-col gap-6 pt-[calc(32px+var(--safe-top))]">
      <header className="flex flex-col items-center gap-2 text-center">
        <Mascot size={128} mood={back === 'failed' ? 'worried' : back === 'working' ? 'thinking' : 'happy'} />
        <h1 className="font-display text-[28px] font-extrabold leading-tight">LaRa Club</h1>
        <p className="text-[14px] text-muted">LaRa Cafe &amp; Sweets Lab の会員証</p>
      </header>
      <MascotSays mood={back === 'failed' ? 'worried' : 'idle'} size={48}><span data-testid="club-says">{says}</span></MascotSays>

      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-paper shadow-card">
        {POINTS.map(({ Icon, text }) => (
          <li key={text} className="flex items-center gap-3 px-4 py-3.5 text-[15px] font-bold leading-relaxed">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-oat-100 text-green-600"><Icon /></span>
            <span className="min-w-0"><Phrases text={text} /></span>
          </li>
        ))}
      </ul>

      {/* メニューは、会員でなくても見られる（オープン前から、どんなお店か分かるように） */}
      {back !== 'working' && <div className="flex flex-col gap-3"><MenuLink sub="会員でなくても|見られるよ" /><CalendarLink /></div>}

      {clubConfigured ? (
        back !== 'working' && (
          <div className="flex flex-col gap-3">
            <Button size="lg" full loading={going} onClick={() => { setGoing(true); void startLineLogin().catch(() => setGoing(false)) }}>LINE でログイン</Button>
            <Soft as="p" className="px-1 text-[14px] leading-relaxed text-muted" data-testid="club-consent">
              受け取るのは、LINE の名前（会員証の呼び名に使うよ）と、同じ人だと分かるための番号だけ。メールアドレスやトークは見ないよ。いつでも退会できて、退会すると全部消えるよ。
              {SHOP_INFO && 'ログインすると、下のお約束に「いいよ」と言ったことになるよ。'}
            </Soft>
            {SHOP_INFO && <Link to="/terms" data-testid="club-terms-link" className="mx-auto inline-flex min-h-11 items-center px-3 text-[16px] font-bold text-green-600 underline underline-offset-4">お約束を読む</Link>}
          </div>
        )
      ) : (
        <Soft as="p" className="rounded-card border border-line bg-paper px-4 py-3.5 text-[15px] font-bold leading-relaxed shadow-card" data-testid="club-soon">{opened ? '会員証は、もうすぐ使えるようになるよ。もう少し待っててね。' : '会員証は、もうすぐ使えるようになるよ。オープンまで、もう少し待っててね。'}</Soft>
      )}
    </div>
  )
}

