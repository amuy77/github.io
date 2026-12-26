import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router'
import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { IconCamera, IconCheck, IconGift, IconMoon, IconX } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { MascotSays } from '@/components/mascot/Mascot'
import { celebrate } from '@/features/game/celebrate'
import { paths } from '@/app/routes'
import { cx } from '@/lib/cx'
import { getSupabase } from '@/lib/supabase/client'
import { qk } from '@/lib/supabase/queryKeys'
// 会員証の数字の読み方・スタンプカードの数え方は、お客さん用アプリ（src/club）と同じものを使う
import { parseClubCode } from '@/club/code'
import { REWARD_WHAT } from '@/club/reward'
import { CARD_SIZE, jstDay } from '@/club/stamps'
import { checkin, giveReward, outcomeText, takeBackReward, undoCheckin, type CheckinOutcome } from './checkin'
import { tasteLine, useClubTaste } from './taste'
import { useQrCamera } from './useQrCamera'

/** 同じお客さんの会員証が映ったままでも、この間はもう一度押そうとしない */
const SAME_MEMBER_QUIET_MS = 120_000

/** 今日押したスタンプの数（自分のお店の分だけが読める）。まだ表が無ければ null */
function useTodayCount(day: string) {
  return useQuery({
    queryKey: qk.clubToday(day),
    queryFn: async () => {
      const { data, error } = await getSupabase().from('club_visits').select('id').eq('day', day).limit(1000)
      return error ? null : (data ?? []).length
    },
  })
}

/**
 * 設定 › 会員証を読む（お店側）: お客さんの会員証の QR をカメラで読んで、今日のスタンプを 1 個押す。
 * カメラが使えないとき・QR が読めないときは、会員証に出ている数字を打っても押せる。
 * 数字が正しいかは、データベースが確かめる（この画面は、読んだ数字を渡すだけ）
 */
export function ClubScanPage() {
  const qc = useQueryClient()
  // ホームの近道から来たら、戻るとホームへ（設定から来たら、設定へ）
  const fromHome = (useLocation().state as { from?: string } | null)?.from === 'home'
  // 日本時間の今日。開いたまま日付が変わっても、次に押したときに数え直す
  const [day, setDay] = useState(() => jstDay(Date.now()))
  const today = useTodayCount(day)
  const [outcome, setOutcome] = useState<CheckinOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  /** 結果の画面から押したことが、うまくいかなかったわけ（結果の画面の中に出す） */
  const [failed, setFailed] = useState('')
  const [no, setNo] = useState('')
  const [code, setCode] = useState('')
  // 結果を見せている間・問い合わせている間は、カメラに何が映っても読まない
  const paused = useRef(false)
  const last = useRef<{ memberNo: number; at: number } | null>(null)

  const send = useCallback(async (memberNo: number, digits: string) => {
    paused.current = true
    setBusy(true); setFailed('')
    const o = await checkin(memberNo, digits)
    setBusy(false)
    setOutcome(o)
    if (o.kind === 'stamped' || o.kind === 'already') last.current = { memberNo, at: Date.now() }
    if (o.kind === 'stamped') {
      celebrate(o.stamps % CARD_SIZE === 0 ? 'big' : 'small')
      navigator.vibrate?.(60)
      setNo(''); setCode('')
      const d = jstDay(Date.now())
      setDay(d)
      void qc.invalidateQueries({ queryKey: qk.clubToday(d) })
    }
  }, [qc])

  const onRead = useCallback((text: string) => {
    if (paused.current) return
    const p = parseClubCode(text)
    if (!p) { paused.current = true; setOutcome({ kind: 'not_card' }); return }
    if (last.current && last.current.memberNo === p.memberNo && Date.now() - last.current.at < SAME_MEMBER_QUIET_MS) return
    void send(p.memberNo, p.code)
  }, [send])

  const { videoRef, state: camera, start } = useQrCamera(onRead)
  // 開いたらすぐカメラをつける（押す手間をひとつ減らす）。だめだったら、わけと「もう一度」を出す
  useEffect(() => { void start() }, [start])

  const next = () => { setOutcome(null); setFailed(''); paused.current = false; if (camera !== 'on') void start() }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = parseClubCode(`${no.trim()}-${code.replace(/\s/g, '')}`)
    if (!p) { paused.current = true; setOutcome({ kind: 'bad_code' }); return }
    void send(p.memberNo, p.code)
  }

  /**
   * 結果の画面から押すこと（取り消す・ごほうびを渡す）。だめだったときは、結果の画面をそのまま残す
   * （消すと、いま押したボタンも消えて、もう一度ためせなくなる）
   */
  const redo = async (run: () => Promise<CheckinOutcome>, good: CheckinOutcome['kind'][], sorry: string) => {
    setBusy(true); setFailed('')
    const o = await run()
    setBusy(false)
    if (!good.includes(o.kind)) { setFailed(`${sorry}${outcomeText(o).body}`); return null }
    setOutcome(o)
    return o
  }
  /** ごほうびを渡した: 印をつける。お客さんの会員証からも、その 1 つが消える */
  const give = async (memberNo: number, card: number) => {
    if (await redo(() => giveReward(memberNo, card), ['given'], '印をつけられなかったよ。')) { celebrate('big'); navigator.vibrate?.(60) }
  }
  const takeBack = (memberNo: number, card: number) => redo(() => takeBackReward(memberNo, card), ['taken_back', 'not_given'], '取り消せなかったよ。')

  /** 押しまちがい: 今日の 1 個を取り消す。同じ会員証を、すぐ読みなおせるようにする */
  const undo = async (memberNo: number) => {
    const o = await redo(() => undoCheckin(memberNo), ['undone', 'nothing'], '取り消せなかったよ。')
    if (!o) return
    last.current = null
    void qc.invalidateQueries({ queryKey: qk.clubToday(jstDay(Date.now())) })
  }

  const text = outcome ? outcomeText(outcome) : null
  // 「お店の人に教えてもいいよ」を選んだ人の、よく食べるもの。会員証を読んだ結果が出ているあいだだけ
  const taste = useClubTaste(outcome && (outcome.kind === 'stamped' || outcome.kind === 'already' || outcome.kind === 'given') ? outcome.memberNo : null, day).data
  const tasteOwner = outcome && 'name' in outcome ? outcome.name : ''
  /** まだ渡していないごほうびがある会員を読んだところ */
  const gift = outcome && 'rewards' in outcome && outcome.kind !== 'given' && outcome.rewards > 0 && outcome.rewardCard !== null ? { memberNo: outcome.memberNo, n: outcome.rewards, card: outcome.rewardCard } : null
  const says = outcome?.kind === 'given' ? 'おめでとう。ララも、ちょっとほしいな。'
    : outcome?.kind === 'stamped' ? 'ありがとう。また来てくれるといいな。'
    : camera === 'on' ? 'お客さんの会員証の QR を、カメラに映してね。'
    : camera === 'denied' ? 'カメラが「許可しない」になってるみたい。下に数字を入れても押せるよ。'
    : camera === 'none' ? 'カメラが使えないみたい。下に数字を入れても押せるよ。'
    : 'お客さんの会員証を読んで、スタンプを押すよ。'

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <PageHeader title="会員証を読む" back={fromHome ? paths.home : paths.settings} />
      <div className="flex flex-col gap-5">
        <MascotSays mood={outcome?.kind === 'stamped' || outcome?.kind === 'given' ? 'happy' : 'idle'} size={56}><span data-testid="scan-says">{says}</span></MascotSays>

        <section aria-label="カメラ" className="relative mx-auto grid w-full max-w-[420px] overflow-hidden rounded-card border border-line bg-espresso-900 shadow-card" data-testid="scan-stage" data-camera={camera}>
          {/* いつもは正方形。小さいスマホでボタンがふえたとき（ごほうび）は、結果に合わせて下にのびる */}
          <div aria-hidden className="col-start-1 row-start-1 aspect-square w-full" />
          <video ref={videoRef} muted playsInline aria-hidden className={cx('absolute inset-0 size-full object-cover', camera !== 'on' && 'invisible')} />
          {/* 読む場所の目じるし */}
          {camera === 'on' && !outcome && !busy && <div aria-hidden className="pointer-events-none absolute inset-[16%] rounded-[18px] border-[3px] border-white/85 shadow-[0_0_0_999px_rgba(0,0,0,0.28)]" />}

          {camera !== 'on' && !outcome && !busy && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-oat-100 p-6 text-center">
              {camera === 'starting' ? <Soft as="p" className="text-[16px] font-bold text-espresso-700">カメラをつけているよ…</Soft> : (
                <>
                  <Soft as="p" className="text-[16px] leading-relaxed text-espresso-700" data-testid="scan-camera-note">
                    {camera === 'denied' ? 'iPhone の「設定」でカメラを許可してから、もう一度ためしてね。'
                      : camera === 'none' ? 'この端末では、カメラが見つからなかったよ。'
                      : 'カメラは止めてあるよ。'}
                  </Soft>
                  <Button icon={<IconCamera size={18} />} onClick={() => void start()}>{camera === 'off' ? 'カメラで読む' : 'もう一度カメラをつける'}</Button>
                </>
              )}
            </div>
          )}

          {busy && <div className="absolute inset-0 grid place-items-center bg-paper/95 text-[17px] font-bold text-espresso-700" role="status">たしかめているよ…</div>}

          {text && outcome && !busy && (
            <div className="relative col-start-1 row-start-1 flex min-w-0 flex-col items-center justify-center gap-3 bg-paper p-5 text-center" role="status" aria-live="polite" data-testid="scan-result" data-kind={outcome.kind}>
              {/* 小さいスマホでも入りきるように、わけやごほうびを出すときは絵をしまう */}
              {!failed && !gift && <span className={cx('grid size-16 place-items-center rounded-full', text.tone === 'good' ? 'bg-mustard-400 text-espresso-900' : text.tone === 'info' ? 'bg-green-600 text-white' : 'bg-oat-100 text-brick-500')}>
                {outcome.kind === 'given' ? <IconGift size={34} /> : text.tone === 'good' ? <IconMoon size={34} /> : text.tone === 'info' ? <IconCheck size={32} /> : <IconX size={32} />}
              </span>}
              <p className="text-balance text-[20px] font-bold leading-snug">{text.title}</p>
              <p className="text-balance text-[16px] leading-relaxed text-espresso-700">{text.body}</p>
              {gift && (
                <div className="flex w-full flex-col items-center gap-2 rounded-card bg-mustard-300/25 px-3 py-3" data-testid="scan-reward">
                  <Soft as="p" className="text-[16px] font-bold">ごほうびが {gift.n} つあるよ{REWARD_WHAT ? `（${REWARD_WHAT}）` : ''}</Soft>
                  <Button variant="mustard" icon={<IconGift size={18} />} onClick={() => void give(gift.memberNo, gift.card)}>ごほうびを渡した</Button>
                </div>
              )}
              <Button className="mt-1" icon={<IconCamera size={18} />} onClick={next}>{text.tone === 'warn' ? 'もう一度読む' : 'つぎの人を読む'}</Button>
              {(outcome.kind === 'stamped' || outcome.kind === 'already') && <Button variant="ghost" size="sm" onClick={() => void undo(outcome.memberNo)}>今日のスタンプを取り消す</Button>}
              {outcome.kind === 'given' && <Button variant="ghost" size="sm" onClick={() => void takeBack(outcome.memberNo, outcome.card)}>渡した印を取り消す</Button>}
              {failed && <p role="alert" className="text-[14px] font-bold leading-snug text-brick-500">{failed}</p>}
            </div>
          )}
        </section>

        {taste && !busy && (
          <section aria-label="よく食べるもの" className="flex flex-col gap-2 rounded-card border border-line bg-paper p-4" data-testid="scan-taste">
            <p className="text-[16px] font-bold">よく食べるもの</p>
            <dl className="flex flex-col gap-1.5 text-[16px] leading-relaxed">
              {taste.me.length > 0 && <div><dt className="text-[14px] text-muted">{tasteOwner ? `${tasteOwner} さん` : '会員さん'}</dt><dd className="[overflow-wrap:anywhere]">{tasteLine(taste.me)}</dd></div>}
              {taste.kids.map((k) => <div key={k.name}><dt className="text-[14px] text-muted">{k.name}</dt><dd className="[overflow-wrap:anywhere]">{tasteLine(k.top)}</dd></div>)}
            </dl>
            <Soft as="p" className="text-[14px] leading-relaxed text-muted">「お店の人に教える」をオンにしてくれた人の分だけ、出ているよ。</Soft>
          </section>
        )}

        <form onSubmit={submit} className="flex flex-col gap-3" aria-label="数字で押す">
          <SectionTitle>数字で押す</SectionTitle>
          <Soft as="p" className="-mt-1 text-[14px] leading-relaxed text-muted">QR が読めないときは、会員証の QR の下の数字を入れてね（例: 1001-123 456）。</Soft>
          <div className="grid grid-cols-2 gap-3">
            <Input label="会員番号" inputMode="numeric" autoComplete="off" placeholder="1001" maxLength={9} value={no} onChange={(e) => setNo(e.target.value)} />
            <Input label="6 けたの数字" inputMode="numeric" autoComplete="off" placeholder="123 456" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary" full loading={busy} icon={<IconMoon size={18} />}>スタンプを押す</Button>
        </form>

        {typeof today.data === 'number' && <Soft as="p" className="text-center text-[14px] text-muted" data-testid="scan-today">今日押したスタンプ: {today.data} 個</Soft>}
      </div>
    </div>
  )
}
