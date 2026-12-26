import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Input } from '@/components/ui/Field'
import { PageHeader, Skeleton } from '@/components/ui/Page'
import { SettingsGroup } from '@/components/ui/Settings'
import { Confirm } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { Toggle } from '@/components/ui/Toggle'
import { MascotSays } from '@/components/mascot/Mascot'
import { celebrate } from '@/features/game/celebrate'
import { useClubMember, useClubVisits } from './api'
import { nameOf } from './family'
import { FriendNoteSheet } from './FriendNoteSheet'
import { stampById, stampLabel } from './friendStamps'
import { linesOf, type FriendNote } from './friendWords'
import { clearNote, COMING_DAYS, comingText, FRIEND_MAX, friendName, friendProblemText, joinFriend, makeFriendCode, noteProblemText, removeFriend, setSign, showFriend, signProblemText, useFriends, useFriendsChanged, useMySigns, type Friend, type FriendCode, type SignKind } from './friends'
import { usePlayer } from './kids'
import { usePublicCalendar } from '@/features/shopCalendar/api'
import { dayPlan, hoursText, visitProblem } from '@/features/shopCalendar/calendar'
import { useClubPreview } from './preview'
import { jstDay } from './stamps'
import { useNoteThings } from './useNoteThings'
import { Soft } from '@/components/ui/Soft'

/** 見本の会員証では、何も変えない（押したら、わけを言う） */
const PREVIEW_SAYS = '見本の会員証なので、ここは変えられないよ'

/**
 * お店の友だち: お店でなかよくなった人と、合言葉で友だちになる（おとなどうし・子どもどうし。見えるのは呼び名だけ）。
 * 伝言: お店に来た日に、選ぶ言葉を 1 通あずけられる。受け取るのは、次にお店に来たとき（club/friendWords.ts・FriendNoteSheet.tsx）
 * 「今いるよ」「行くよ」: 自分で押したときだけ出る。見えるのは、「見せる」をオンにした友だちにだけ。時間がたつと、ひとりでに消える
 */
export function FriendsPage() {
  const toast = useToast()
  const preview = useClubPreview()
  const me = useClubMember().data
  const { kids, kid } = usePlayer()
  const [code, setCode] = useState<FriendCode | null>(null)
  const friends = useFriends(code !== null)
  const changed = useFriendsChanged()
  // だれの友だち？（null = 自分）。はじめは、いま遊んでいる人
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const who = picked === undefined ? kid?.id ?? null : kids.some((k) => k.id === picked) ? picked : null
  const [busy, setBusy] = useState<'make' | 'join' | null>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<{ at: 'make' | 'join'; text: string } | null>(null)
  const [asking, setAsking] = useState<Friend | null>(null)
  // 伝言: noting = 言葉を選んでいる相手。taking = あずけた伝言を取り消そうとしている相手
  const [noting, setNoting] = useState<Friend | null>(null)
  const [taking, setTaking] = useState<Friend | null>(null)
  const visits = useClubVisits(!preview)
  const { names } = useNoteThings(!!friends?.some((f) => f.sent || f.got))
  // 「今いるよ」「行くよ」: signing = 頼んでいるところ。showing = 見せる・見せないを頼んでいるところ（答えが来るまで、スイッチは押したほうに）
  const signs = useMySigns()
  const [signing, setSigning] = useState<SignKind | null>(null)
  const [showing, setShowing] = useState<{ id: string; on: boolean } | null>(null)
  const [day, setDay] = useState('')
  const [signProblem, setSignProblem] = useState<string | null>(null)
  const { calendar } = usePublicCalendar()

  // 合言葉の残り時間（古くなったら、しまう）
  const [now, setNow] = useState(() => Date.now())
  // 今日、スタンプをもらったか（伝言は、お店に来た日にだけ。サーバーも確かめる）
  const here = Boolean(visits.data?.some((v) => v.day === jstDay(now)))
  useEffect(() => {
    if (!code) return
    const t = window.setInterval(() => { setNow(Date.now()); if (Date.now() >= code.until) setCode(null) }, 1000)
    return () => window.clearInterval(t)
  }, [code])

  // 「今いるよ」が消える時刻になったら、読み直す（サーバーからも、そのとき消える）
  const hereUntil = signs.find((s) => s.mine === who)?.here ?? null
  useEffect(() => {
    if (hereUntil === null) return
    const t = window.setTimeout(() => { setNow(Date.now()); void changed() }, Math.max(0, hereUntil - Date.now()) + 500)
    return () => window.clearTimeout(t)
  }, [hereUntil, changed])

  // 合言葉を出している間に友だちが増えたら、名前を呼んで、合言葉をしまう
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!friends) return
    const come = known.current && code ? friends.filter((f) => !known.current!.has(f.id)) : []
    known.current = new Set(friends.map((f) => f.id))
    if (come.length === 0) return
    setCode(null)
    toast(`${come.map(friendName).join('・')}と、友だちになったよ`, 'success')
    celebrate('big')
  }, [friends, code, toast])

  if (friends === undefined) return <div className="flex flex-col gap-5"><PageHeader title="お店の友だち" back="/settings" /><Skeleton className="h-64" /></div>
  if (friends === null || !me) return <Navigate to="/settings" replace />

  const whoName = who ? kids.find((k) => k.id === who)?.name ?? '' : nameOf(me)
  const list = friends.filter((f) => f.mine === who)
  const pick = (id: string | null) => { setPicked(id); setCode(null); setProblem(null); setSignProblem(null); setDay('') }
  const today = jstDay(now)
  // 行く日に、お店があいているか（お店のカレンダー）。お休みの日には「行くよ」を出せない
  const shut = calendar && day ? visitProblem(calendar, day) : null
  const openOn = calendar && day ? dayPlan(calendar, day).hours : null
  const mySign = signs.find((s) => s.mine === who)
  const hereOn = mySign?.here != null && mySign.here > now
  const comingOn = mySign?.coming && mySign.coming >= today ? mySign.coming : null
  const shown = list.filter((f) => f.show).length

  const make = async () => {
    if (preview) { toast(PREVIEW_SAYS); return }
    setBusy('make'); setProblem(null)
    const r = await makeFriendCode(who)
    setBusy(null)
    if (typeof r === 'string') setProblem({ at: 'make', text: friendProblemText(r) })
    else { setNow(Date.now()); setCode(r) }
  }
  const join = async (e: FormEvent) => {
    e.preventDefault()
    if (preview) { toast(PREVIEW_SAYS); return }
    const digits = typed.normalize('NFKC').replace(/\D/g, '')
    if (digits.length !== 6) { setProblem({ at: 'join', text: '合言葉は、6 けたの数字だよ。' }); return }
    setBusy('join'); setProblem(null)
    const r = await joinFriend(digits, who)
    if (typeof r === 'string') { setBusy(null); setProblem({ at: 'join', text: friendProblemText(r) }); return }
    await changed()
    setBusy(null); setTyped('')
    const name = friendName({ mine: who, name: r.name })
    if (r.already) { toast(`${name}とは、もう友だちだよ`); return }
    toast(`${name}と、友だちになったよ`, 'success')
    celebrate('big')
  }
  const remove = async (f: Friend) => {
    const p = await removeFriend(f.id)
    if (p) { toast(friendProblemText(p), 'error'); throw new Error(p) }
    await changed()
    toast(`${friendName(f)}を、はずしたよ`, 'info')
  }

  const note = (f: Friend) => {
    if (preview) { toast(PREVIEW_SAYS); return }
    if (!here) { toast(noteProblemText('not_today')); return }
    setNoting(f)
  }
  const take = async (f: Friend) => {
    const p = await clearNote(f.id)
    if (p) { toast(noteProblemText(p), 'error'); throw new Error(p) }
    await changed()
    toast(`${friendName(f)}への伝言を、取り消したよ`, 'info')
  }
  const show = async (f: Friend, on: boolean) => {
    if (preview) { toast(PREVIEW_SAYS); return }
    setShowing({ id: f.id, on })
    const p = await showFriend(f.id, on)
    if (p) toast(friendProblemText(p), 'error')
    await changed()
    setShowing(null)
  }
  const sign = async (kind: SignKind, on: boolean, e?: FormEvent) => {
    e?.preventDefault()
    if (preview) { toast(PREVIEW_SAYS); return }
    setSignProblem(null)
    if (on && kind === 'here' && !here) { setSignProblem(signProblemText('not_today')); return }
    if (on && kind === 'coming' && !day) { setSignProblem('行く日を、えらんでね。'); return }
    setSigning(kind)
    const p = await setSign(kind, on, who, day)
    if (p) { setSigning(null); setSignProblem(signProblemText(p)); return }
    await changed()
    setSigning(null)
    if (kind === 'coming') setDay('')
    const what = kind === 'here' ? '「今いるよ」' : '「行くよ」'
    toast(on ? (shown > 0 ? `${what}を、出したよ` : `${what}を、出したよ。見せる友だちを、えらんでね`) : `${what}を、取り消したよ`, on ? 'success' : 'info')
  }
  const lines = (n: FriendNote) => {
    const stamp = stampById(n.s)
    return (
      <div className="mt-1 flex items-end justify-between gap-3">
        <ul className="flex min-w-0 flex-col gap-0.5">
          {linesOf(n, names).map((l, i) => (
            <li key={i} className="text-[16px] font-bold leading-snug">{l.text}{l.means && <span className="ml-2 text-[14px] font-normal text-muted">（{l.means}）</span>}</li>
          ))}
        </ul>
        {stamp && <img src={stamp.src} alt={`絵: ${stampLabel(stamp)}`} className="size-16 shrink-0" data-testid="note-stamp-shown" />}
      </div>
    )
  }

  const min = code ? Math.max(1, Math.ceil((code.until - now) / 60_000)) : 0
  const codePanel = code && (
    <div className="flex flex-col items-center gap-2 rounded-card bg-mustard-300/25 px-4 py-4 text-center" data-testid="friend-code-panel">
      <Soft as="p" className="text-[14px] text-espresso-700">友だちのスマホの「お店の友だち」に、この数字を入れてね</Soft>
      <p className="font-display text-[34px] font-extrabold tracking-[0.12em] tabular-nums" data-testid="friend-code" aria-label={`合言葉 ${code.code.split('').join(' ')}`}>{code.code.slice(0, 3)} {code.code.slice(3)}</p>
      <Soft as="p" className="text-[14px] text-muted">あと {min} 分・1 回だけ使えるよ</Soft>
    </div>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="お店の友だち" back="/settings" />
      <MascotSays mood="happy" size={56}><span data-testid="friends-says">{friends.some((f) => f.got) ? '友だちから、伝言をあずかってるよ。' : friends.some((f) => f.here) ? '友だちが、いまお店にいるよ。' : friends.length > 0 ? 'お店でできた友だちだよ。また会えるといいね。' : 'お店でなかよくなった人と、友だちになれるよ。となりにいるときに、合言葉を見せっこしてね。'}</span></MascotSays>

      {kids.length > 0 && (
        <section aria-label="だれの友だち？" data-testid="friends-who" className="flex flex-col gap-2">
          <h2 className="px-1 text-[14px] font-bold text-espresso-700">だれの友だち？</h2>
          <div className="flex flex-wrap gap-2">
            <Chip active={who === null} onClick={() => pick(null)} className="h-11 max-w-full px-4 text-[16px]"><span className="truncate">{nameOf(me)}</span></Chip>
            {kids.map((k) => (
              <Chip key={k.id} active={who === k.id} onClick={() => pick(k.id)} className="h-11 max-w-full px-4 text-[16px]"><span className="truncate">{k.name}</span></Chip>
            ))}
          </div>
        </section>
      )}

      {list.length > 0 ? (
        <SettingsGroup title={`${whoName}の友だち`}>
          {list.map((f) => (
            <div key={f.id} className="flex flex-col gap-2.5 px-4 py-3" data-testid="friend-row">
              <div className="flex min-h-10 items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-[16px] font-bold leading-snug">{friendName(f)}</span>
                <Button variant="ghost" size="sm" aria-label={`${friendName(f)}をはずす`} onClick={() => (preview ? toast(PREVIEW_SAYS) : setAsking(f))}>はずす</Button>
              </div>
              {(f.here || (f.coming !== null && f.coming >= today)) && (
                <ul className="flex flex-col gap-0.5 rounded-[14px] bg-green-600/10 px-3 py-2.5 text-[16px] font-bold text-green-600" data-testid="friend-sign">
                  {f.here && <Soft as="li">いま、お店にいるよ</Soft>}
                  {f.coming !== null && f.coming >= today && <Soft as="li">{comingText(f.coming, today)}、来るよ</Soft>}
                </ul>
              )}
              {f.got && (
                <div className="rounded-[14px] bg-mustard-300/25 px-3 py-2.5" data-testid="friend-got">
                  <Soft as="p" className="text-[14px] font-bold text-espresso-700">{friendName(f)}から、あずかってるよ</Soft>
                  {lines(f.got)}
                </div>
              )}
              {f.sent && (
                <div className="rounded-[14px] border border-line px-3 py-2.5" data-testid="friend-sent">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[14px] font-bold text-muted">あずけた伝言</p>
                    <button type="button" className="-my-2 min-h-11 px-1 text-[14px] font-bold text-espresso-700 underline underline-offset-4" aria-label={`${friendName(f)}への伝言を取り消す`} onClick={() => setTaking(f)}>取り消す</button>
                  </div>
                  {lines(f.sent)}
                </div>
              )}
              <Button variant="secondary" size="sm" full aria-label={`${friendName(f)}に${f.sent ? '伝言をかえる' : '伝言をのこす'}`} onClick={() => note(f)}>{f.sent ? '伝言をかえる' : '伝言をのこす'}</Button>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-[14px] leading-snug text-espresso-700">「今いるよ」「行くよ」を見せる</span>
                <Toggle checked={showing?.id === f.id ? showing.on : f.show} disabled={showing !== null} label={`${friendName(f)}に「今いるよ」「行くよ」を見せる`} onChange={(on) => void show(f, on)} />
              </div>
            </div>
          ))}
        </SettingsGroup>
      ) : (
        <Soft as="p" className="rounded-card border border-dashed border-line px-4 py-4 text-center text-[14px] text-muted" data-testid="friends-empty">{kids.length > 0 ? `${whoName}の友だちは、まだいないよ` : '友だちは、まだいないよ'}</Soft>
      )}

      {list.length > 0 && (
        <section aria-label="来ることを知らせる" data-testid="friend-signs" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <Soft as="h2" className="text-[16px] font-bold">{who ? `${whoName}が来ることを、知らせる` : '来ることを、知らせる'}</Soft>
          <Soft as="p" className="text-[14px] leading-relaxed text-muted" data-testid="friend-signs-who">{shown > 0 ? `「見せる」をオンにした友だち（${shown} 人）にだけ、見えるよ。` : '「見せる」をオンにした友だちにだけ、見えるよ。まだ、だれにも見せていないよ。'}{who ? 'おうちの人が、きめてね。' : ''}</Soft>
          {hereOn ? (
            <div className="flex items-center justify-between gap-3 rounded-[14px] bg-mustard-300/25 px-3 py-2.5" data-testid="sign-here">
              <Soft as="p" className="min-w-0 text-[16px] font-bold leading-snug">「今いるよ」を出しているよ</Soft>
              <button type="button" className="-my-2 min-h-11 shrink-0 px-1 text-[14px] font-bold text-espresso-700 underline underline-offset-4" aria-label="「今いるよ」を取り消す" disabled={signing !== null} onClick={() => void sign('here', false)}>取り消す</button>
            </div>
          ) : (
            <Button variant="secondary" full loading={signing === 'here'} disabled={signing !== null} onClick={() => void sign('here', true)}>「今いるよ」を出す</Button>
          )}
          {comingOn ? (
            <div className="flex items-center justify-between gap-3 rounded-[14px] bg-mustard-300/25 px-3 py-2.5" data-testid="sign-coming">
              <Soft as="p" className="min-w-0 text-[16px] font-bold leading-snug">「{comingText(comingOn, today)}、行くよ」を出しているよ</Soft>
              <button type="button" className="-my-2 min-h-11 shrink-0 px-1 text-[14px] font-bold text-espresso-700 underline underline-offset-4" aria-label="「行くよ」を取り消す" disabled={signing !== null} onClick={() => void sign('coming', false)}>取り消す</button>
            </div>
          ) : (
            <form onSubmit={(e) => void sign('coming', true, e)} aria-label="行く日を知らせる" className="flex flex-col gap-3">
              <Input label={`行く日（今日から ${COMING_DAYS} 日先まで）`} type="date" min={today} max={jstDay(now + COMING_DAYS * 86_400_000)} value={day} onChange={(e) => { setDay(e.target.value); setSignProblem(null) }} hint={openOn ? `その日のお店は、${hoursText(openOn)}だよ` : undefined} />
              {shut && <p role="alert" className="text-[14px] font-bold text-brick-500" data-testid="sign-shut">{shut}</p>}
              <Button type="submit" variant="secondary" full loading={signing === 'coming'} disabled={signing !== null || !!shut}>「行くよ」を出す</Button>
            </form>
          )}
          {signProblem && <p role="alert" className="text-[14px] font-bold text-brick-500">{signProblem}</p>}
        </section>
      )}

      {list.length < FRIEND_MAX && (
        <section aria-label="合言葉を作る" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <Soft as="h2" className="text-[16px] font-bold">このスマホで合言葉を作る</Soft>
          {codePanel ?? <Button variant="primary" full loading={busy === 'make'} onClick={() => void make()}>合言葉を作る</Button>}
          {problem?.at === 'make' && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem.text}</p>}
        </section>
      )}

      {list.length < FRIEND_MAX && !code && (
        <form onSubmit={(e) => void join(e)} aria-label="合言葉を入れる" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <Soft as="h2" className="text-[16px] font-bold">友だちのスマホに出た合言葉を入れる</Soft>
          <Input label="合言葉（6 けたの数字）" inputMode="numeric" autoComplete="off" placeholder="123 456" maxLength={7} value={typed} onChange={(e) => { setTyped(e.target.value); setProblem(null) }} />
          <Button type="submit" variant="secondary" full loading={busy === 'join'}>友だちになる</Button>
          {problem?.at === 'join' && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem.text}</p>}
        </form>
      )}

      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-relaxed text-muted" data-testid="friends-rules">
        <Soft as="li">友だちになれるのは、お店に来た日だけだよ（その日のスタンプをもらってからね）。</Soft>
        <Soft as="li">おとなどうし・子どもどうしで、友だちになれるよ。子どもの分は、おうちの人がいっしょにつないでね。</Soft>
        <Soft as="li">友だちに見えるのは、呼び名だけ。会員番号も、来た日も、食べたものも、見えないよ。</Soft>
        <Soft as="li">メッセージは、送れないよ。お店に来た日に、えらんだ言葉と絵の伝言を 1 つ、あずけられるよ。</Soft>
        <Soft as="li">伝言は、友だちがつぎにお店に来たときに、わたすよ。読んだかどうかは、分からないよ。</Soft>
        <Soft as="li">「今いるよ」「行くよ」は、自分で出したときだけ。「見せる」をオンにした友だちにだけ、見えるよ。</Soft>
        <Soft as="li">友だちが見せてくれている間は、LaRa のお店の前に、小さな旗が立つよ。ひらいた旗は「今いるよ」、まいてある旗は「今日、行くよ」。</Soft>
        <Soft as="li">「今いるよ」は 2 時間、「行くよ」はその日がおわると、消えるよ。あとには、のこらないよ。</Soft>
        <Soft as="li">いつでもはずせるよ。相手には、知らせないよ。</Soft>
      </ul>

      <Confirm open={asking !== null} onClose={() => setAsking(null)} danger
        title={`${asking ? friendName(asking) : ''}を、友だちからはずしますか？`}
        body="相手には、知らせません。相手の画面からも、消えます。合言葉があれば、また友だちになれます"
        confirmLabel="はずす"
        onConfirm={() => remove(asking!)} />
      <Confirm open={taking !== null} onClose={() => setTaking(null)} danger
        title={`${taking ? friendName(taking) : ''}への伝言を、取り消しますか？`}
        body="取り消すと、もどせません。伝言は、お店に来た日にだけ、あずけられます"
        confirmLabel="取り消す"
        onConfirm={() => take(taking!)} />
      <FriendNoteSheet friend={noting} onClose={() => setNoting(null)} onDone={changed} />
    </div>
  )
}
