import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import { useAuth } from '@/features/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { IconChevronRight, IconGift, IconHome, IconMoon, IconSettings } from '@/components/ui/icons'
import { Phrases } from '@/components/ui/Phrases'
import { LoadError, Skeleton } from '@/components/ui/Page'
import { MascotSays } from '@/components/mascot/Mascot'
import { celebrateFrom } from '@/features/game/celebrate'
import { webglAvailable } from '@/features/home/webgl'
import { cx } from '@/lib/cx'
import { useClubMember, useClubRewards, useClubSecret, useClubVisits } from './api'
import { CLUB_STEP_SEC, clubCode, clubQrText, clubSecondsLeft, clubStep, memberNoLabel } from './code'
import { cardOf, useFamily } from './family'
import { foundList, playKeys, readFinds } from './finds'
import { FriendHereAsk } from './FriendHereAsk'
import { GACHA_NAME, readGacha, turnsLeft } from '@/features/home/gacha'
import { readEvents } from '@/features/home/events'
import { Books } from '@/features/home/Books'
import { EventStamps } from '@/features/home/SeasonUI'
import { REWARD_WHAT, rewardsWaiting } from './reward'
import { CARD_HALF, CARD_SIZE, cardLine, jstDay, stampCard } from './stamps'
import { QrCode } from './QrCode'
import { MenuLink } from './MenuLink'
import { CalendarLink } from './CalendarLink'
import { WhoPicker } from './WhoPicker'
import { usePlaySync } from './playSyncContext'
import { isFailed, isUnreadable, isWaiting } from '@/lib/query'
import { Soft } from '@/components/ui/Soft'


/** 1 秒ごとの「いま」 */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t) }, [])
  return now
}

/** いまの 6 けた（30 秒ごとに変わる）。合言葉のもとが無い間は null */
function useCode(secret: string | null | undefined, step: number): string | null {
  const [made, setMade] = useState<{ key: string; code: string } | null>(null)
  const key = `${secret ?? ''}:${step}`
  useEffect(() => {
    if (!secret) return
    let alive = true
    void clubCode(secret, step).then((code) => { if (alive) setMade({ key: `${secret}:${step}`, code }) })
    return () => { alive = false }
  }, [secret, step])
  return made && made.key === key ? made.code : null
}

/** 会員証（ログインしたあとの最初の画面）: QR と 6 けた、「LaRa のお店」への入口、スタンプカード */
export function CardPage() {
  const { signOut } = useAuth()
  const reduced = useReducedMotion()
  const now = useNow()
  const member = useClubMember()
  const secret = useClubSecret()
  const visits = useClubVisits(true, true)
  const family = useFamily()
  const { saved, shop: playing } = usePlaySync()
  const code = useCode(secret.data, clubStep(now))

  const total = visits.data?.length ?? 0
  const today = jstDay(now)
  const stampedToday = Boolean(visits.data?.some((v) => v.day === today))
  const { cardNo, filled } = stampCard(total)
  // ごほうび（カード 1 枚で 1 つ）。待っている間は、お店で受け取ったらすぐ変わるように読み直す
  const [watchRewards, setWatchRewards] = useState(false)
  const rewards = useClubRewards(true, watchRewards).data
  const waiting = visits.data && rewards ? rewardsWaiting(total, rewards) : 0
  if (watchRewards !== waiting > 0) setWatchRewards(waiting > 0)
  const gotToday = Boolean(rewards?.some((r) => jstDay(Date.parse(r.created_at)) === today))

  // 開いている間に押してもらったら、すぐ分かるように: スタンプカードまで画面を動かして、新しい 1 個をぽんと出す。
  // 「開いたとき、さいごに来た日」より新しい今日の分があれば、いま押してもらったところ（その日は、最初に読めたときに 1 回だけ控える）。
  // 数では見ない: 開いている間に家族がつながると、前の日の分がまとめてふえる
  const newest = visits.data?.[0]?.day ?? ''
  const [opened, setOpened] = useState<string | null>(null)
  if (opened === null && visits.data) setOpened(newest)
  const fresh = opened !== null && stampedToday && newest > opened
  const stampsRef = useRef<HTMLElement | null>(null)
  const newestRef = useRef<HTMLLIElement | null>(null)
  const seen = useRef<string | null>(null)
  useEffect(() => {
    if (!visits.data) return
    if (seen.current !== null && stampedToday && newest > seen.current) {
      stampsRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
      // 画面が動き終わってから、新しいスタンプのところで紙ふぶき
      const kind = filled === CARD_SIZE || filled === CARD_HALF ? 'big' : 'small'
      window.setTimeout(() => celebrateFrom(newestRef.current, kind), reduced ? 0 : 450)
    }
    seen.current = newest
  }, [visits.data, stampedToday, newest, filled, reduced])

  if ((!member.data && isUnreadable(member)) || (!secret.data && isUnreadable(secret))) {
    // 圏外で、まだ一度も読めていない（一度読めたら、圏外でも会員証は出る）。失敗したときは、もう一度のボタンを出す
    const failed = isFailed(member) || isFailed(secret)
    return (
      <div className="pt-[calc(32px+var(--safe-top))]">
        {failed ? <LoadError onRetry={() => { void member.refetch(); void secret.refetch() }} />
          : <MascotSays mood="worried"><span data-testid="club-card-offline">いま、電波がとどいていないみたい。つながったら、会員証を出すね。</span></MascotSays>}
      </div>
    )
  }
  if (isWaiting(member) || isWaiting(secret)) return <div className="flex flex-col gap-3 pt-[calc(24px+var(--safe-top))]"><Skeleton className="h-8 w-40" /><Skeleton className="h-96" /></div>
  if (!member.data || !secret.data) {
    // ログインはできているのに会員の行が無い（ふつうは起きない）。出口を必ず用意する
    return (
      <div className="flex flex-col gap-4 pt-[calc(32px+var(--safe-top))]">
        <MascotSays mood="worried">会員証が見つからないみたい。いちどログアウトして、もう一度ためしてね。</MascotSays>
        <Button variant="secondary" full onClick={() => void signOut()}>ログアウト</Button>
      </div>
    )
  }
  const m = member.data
  const left = clubSecondsLeft(now)
  // 遊んだ記録は、お店ごと（家族とつながっていれば、家族でいっしょのお店）
  const shop = playing ?? m.member_no
  const found = foundList(readFinds(shop))
  const events = readEvents(playKeys(shop).events)
  const eventsSeen = Object.keys(events.seen).length > 0
  // 来店ガチャが、あと何回まわせるか（スタンプがまだ読めていない間は、出さない）
  const turns = visits.data ? turnsLeft(total, readGacha(playKeys(shop).gacha)) : 0

  return (
    <div className="flex flex-col gap-5 pt-[calc(14px+var(--safe-top))]">
      <header className="flex items-center gap-2">
        <h1 className="font-display flex-1 text-[22px] font-extrabold leading-tight">LaRa Club</h1>
        <Link to="/settings" aria-label="設定" className="grid size-11 place-items-center rounded-full text-espresso-700 hover:bg-oat-100"><IconSettings /></Link>
      </header>

      <MascotSays mood={stampedToday ? 'happy' : 'idle'} size={56}><span data-testid="club-line">{cardLine({ total, stampedToday })}</span></MascotSays>

      {/* お店に来た日だけ: 友だちに「今いるよ」を見せるか、LaRa が聞く（見せる友だちを選んでいる人にだけ） */}
      {stampedToday && <FriendHereAsk today={today} />}

      <section aria-label="会員証" className="flex flex-col items-center gap-3 rounded-card border border-line bg-paper px-4 py-5 shadow-card">
        <div className="flex w-full items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-[20px] font-bold" data-testid="club-name">{m.display_name ? `${m.display_name} さん` : '会員さん'}</p>
          <p className="shrink-0 font-display text-[16px] font-bold text-muted" data-testid="club-no">{memberNoLabel(m.member_no)}</p>
        </div>
        {code ? <QrCode text={clubQrText(m.member_no, code)} size={220} label="会員証の QR コード" /> : <Skeleton className="size-[220px]" />}
        <Soft as="p" className="text-[14px] text-muted">お店で、この画面を見せてね</Soft>
        <div className="w-full border-t border-dashed border-line pt-3 text-center">
          <Soft as="p" className="text-[14px] text-muted">読めないときは、この番号を伝えてね</Soft>
          <p className="font-display text-[24px] font-extrabold tracking-wider tabular-nums" data-testid="club-code">{code ? `${m.member_no}-${code.slice(0, 3)} ${code.slice(3)}` : '…'}</p>
          {/* 残り時間（30 秒で新しい番号に変わる） */}
          <div className="mx-auto mt-2 h-1.5 w-40 overflow-hidden rounded-full bg-oat-100" role="img" aria-label={`あと ${left} 秒で新しい番号に変わります`}>
            <div className="h-full rounded-full bg-green-600 transition-[width] duration-1000 ease-linear" style={{ width: `${(left / CLUB_STEP_SEC) * 100}%` }} />
          </div>
        </div>
      </section>

      {/* ごほうびが待っているとき・今日受け取ったとき。会員証といっしょに見せるので、すぐ下に。押すものではない（印をつけるのは、お店の人） */}
      {(waiting > 0 || gotToday) && (
        <section aria-label="ごほうび" data-testid="club-reward" data-waiting={waiting} className="flex items-center gap-3 rounded-card border border-mustard-400 bg-mustard-300/25 px-4 py-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mustard-400 text-espresso-900"><IconGift size={22} /></span>
          <div className="min-w-0 flex-1">
            <Soft as="p" className="text-[16px] font-bold">{waiting > 0 ? `ごほうびが、${waiting} つ待ってるよ` : 'ごほうび、受け取ったよ'}</Soft>
            <Soft as="p" className="text-[14px] text-espresso-700">{waiting > 0 ? `${REWARD_WHAT ? `${REWARD_WHAT}。` : ''}ほしい日に、お店で教えてね` : 'えへへ。また、ためようね'}</Soft>
          </div>
        </section>
      )}

      {/* スマホのない子がいるときだけ: だれが遊ぶかを選ぶ（LaRa の呼ぶ名前と「食べたよ」が、その人の分になる） */}
      <WhoPicker title="いま遊んでいるのは、だれ？" />

      {/* LaRa のお店（3D の世界）への入口。会員証のすぐ下。3D を出せない端末では、押せる形で見せない */}
      {webglAvailable() && (
        <Link to="/world" data-testid="club-world-link" className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-paper px-4 py-3 shadow-card">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-600/10 text-green-700"><IconHome size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold">LaRa のお店をのぞく</span>
            <span className="block text-[14px] text-muted"><Phrases text={typeof shop === 'string' ? '家族みんなで、|1 つのお店だよ' : 'スタンプで、|にぎやかになるよ'} /></span>
          </span>
          <IconChevronRight className="shrink-0 text-muted" />
        </Link>
      )}

      {/* 来店ガチャ: まわせるときだけ出る。押すと、お店の前の機械のところへ */}
      {turns > 0 && webglAvailable() && (
        <Link to="/world?gacha" data-testid="club-gacha-link" className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-paper px-4 py-3 shadow-card">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mustard-300/50 text-espresso-900"><IconMoon size={22} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold"><Phrases text={`${GACHA_NAME}が、|${turns} 回まわせるよ`} /></span>
            <span className="block text-[14px] text-muted"><Phrases text="お店に来てくれた日の|おたのしみ" /></span>
          </span>
          <IconChevronRight className="shrink-0 text-muted" />
        </Link>
      )}

      {/* 来てくれた日は、食べたものをおぼえるところ（メニュー図鑑）への入口にもなる */}
      <MenuLink sub={stampedToday ? '今日は、|何を食べた？' : '値段と|アレルギーも|見られるよ'} />
      <CalendarLink />

      <section ref={stampsRef} aria-label="スタンプ" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-5 shadow-card">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-[20px] font-extrabold">スタンプ</h2>
          <p className="text-[14px] font-bold text-muted" data-testid="club-total">{total} 個{cardNo > 1 ? `（${cardNo} 枚目）` : ''}</p>
        </div>
        {fresh && <Soft as="p" role="status" className="text-[16px] font-bold text-green-700" data-testid="club-fresh">スタンプを押してもらったよ</Soft>}
        <ol className="grid grid-cols-5 gap-2.5" data-testid="club-stamps">
          {Array.from({ length: CARD_SIZE }, (_, i) => {
            const on = i < filled
            const latest = fresh && i === filled - 1
            return (
              <motion.li key={latest ? `new-${total}` : i} ref={latest ? newestRef : undefined} data-on={on} aria-label={on ? `${i + 1} 個目: 押してある` : `${i + 1} 個目: まだ`}
                initial={latest && !reduced ? { scale: 0.2, rotate: -30 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 360, damping: 13 }}
                className={cx('grid aspect-square place-items-center rounded-full text-[16px] font-bold', on ? 'bg-mustard-400 text-espresso-900 shadow-card' : 'border-2 border-dashed border-line text-muted')}>
                {on ? <IconMoon size={24} /> : i + 1}
              </motion.li>
            )
          })}
        </ol>
        {rewards && <Soft as="p" className="text-[14px] text-muted" data-testid="club-reward-rule">{CARD_SIZE} 個たまると、ごほうびが 1 つ{REWARD_WHAT ? `（${REWARD_WHAT}）` : ''}</Soft>}
        {newest && <Soft as="p" className="text-[14px] text-muted">さいごに来た日: {Number(newest.slice(5, 7))} 月 {Number(newest.slice(8, 10))} 日</Soft>}
        {/* 家族で 1 枚のカード: つながっていれば、だれの 1 枚か。まだなら、まとめられることを知らせる */}
        {family && (
          <Link to="/family" data-testid="club-family-link" className="-mx-4 -mb-5 flex min-h-12 items-center gap-2 border-t border-line px-4 py-2 text-[14px] font-bold text-green-700">
            <span className="min-w-0 flex-1">{family.length > 1 ? cardOf(family) : '家族で 1 枚にまとめる'}</span>
            <IconChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
          </Link>
        )}
      </section>

      {/* 浜辺でひろったもの（LaRa のお店の砂浜に、1 日 1 つ落ちている）。3D を出せない端末では拾えないので、何も無ければ出さない */}
      {(found.length > 0 || webglAvailable()) && (
        <section aria-label="浜辺でひろったもの" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-5 shadow-card">
          <div className="flex items-baseline justify-between gap-3">
            <Soft as="h2" className="font-display text-[20px] font-extrabold">浜辺でひろったもの</Soft>
            {found.length > 0 && <Soft as="p" className="text-[14px] font-bold text-muted" data-testid="club-finds-count">{found.length} しゅるい</Soft>}
          </div>
          {found.length === 0 ? (
            <Soft as="p" className="text-[14px] text-muted" data-testid="club-finds-empty">LaRa のお店の浜辺に、1 日 1 つ、何かが落ちてるよ。見つけたら、ここに並ぶよ。</Soft>
          ) : (
            <>
              <ul className="grid grid-cols-3 gap-2" data-testid="club-finds">
                {found.map((t) => (
                  <li key={t.id} className="flex flex-col items-center gap-0.5 rounded-card border border-line px-1 py-2 text-center">
                    <span className="text-[28px] leading-none" aria-hidden>{t.emoji}</span>
                    <span className="text-[14px] font-bold leading-tight">{t.name}</span>
                    {t.n > 1 && <span className="text-[14px] tabular-nums text-muted">× {t.n}</span>}
                  </li>
                ))}
              </ul>
              <Soft as="p" className="text-[14px] text-muted">{saved ? 'スマホを替えても、ちゃんと残るよ' : 'このスマホに覚えているよ'}</Soft>
            </>
          )}
        </section>
      )}

      {/* 島であつめたもの（つり・はたけ・ぼうえんきょう）。いくつ会えたかと、図かん */}
      <Books keys={playKeys(shop)} guest frame={(rows) => (
        <section aria-label="あつめたもの" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-5 shadow-card">
          <h2 className="font-display text-[20px] font-extrabold">あつめたもの</h2>
          {rows}
        </section>
      )} />

      {/* 行事と夜空のスタンプ（LaRa のお店で、行事の日や特別な夜に押される）。3D を出せない端末では集められないので、何も無ければ出さない */}
      {(eventsSeen || webglAvailable()) && (
        <section aria-label="行事と夜空" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-5 shadow-card">
          <h2 className="font-display text-[20px] font-extrabold">行事と夜空</h2>
          <EventStamps book={events} />
        </section>
      )}
    </div>
  )
}
