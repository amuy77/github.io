import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { PageHeader, Skeleton } from '@/components/ui/Page'
import { SettingsGroup, SettingsRow } from '@/components/ui/Settings'
import { Confirm } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { MascotSays } from '@/components/mascot/Mascot'
import { celebrate } from '@/features/game/celebrate'
import { useClubMember } from './api'
import { forgetFamilyPlay } from './finds'
import { memberNoLabel } from './code'
import { KidsSection } from './KidsSection'
import { cardOf, FAMILY_MAX, joinFamily, leaveFamily, makeCode, nameOf, problemText, useFamily, useFamilyChanged, type FamilyCode, type FamilyPerson } from './family'
import { usePlaySync } from './playSyncContext'
import { useClubPreview } from './preview'
import { Soft } from '@/components/ui/Soft'

/** 見本の会員証では、何も変えない（押したら、わけを言う） */
const PREVIEW_SAYS = '見本の会員証なので、ここは変えられないよ'

/** 家族のカード: 合言葉でつながると、スタンプが家族で 1 枚になる（家族で来たら、1 回に 1 個） */
export function FamilyPage() {
  const toast = useToast()
  const preview = useClubPreview()
  const me = useClubMember().data
  const [code, setCode] = useState<FamilyCode | null>(null)
  const family = useFamily(code !== null)
  const changed = useFamilyChanged()
  const { flush } = usePlaySync()
  const [busy, setBusy] = useState<'make' | 'join' | null>(null)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<{ at: 'make' | 'join'; text: string } | null>(null)
  const [asking, setAsking] = useState<FamilyPerson | null>(null)

  // 合言葉の残り時間（古くなったら、しまう）
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!code) return
    const t = window.setInterval(() => { setNow(Date.now()); if (Date.now() >= code.until) setCode(null) }, 1000)
    return () => window.clearInterval(t)
  }, [code])

  // 合言葉を出している間に入ってきたら、名前を呼んで、スタンプを数えなおす
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!family) return
    const come = known.current && code ? family.filter((p) => !known.current!.has(p.user_id)) : []
    known.current = new Set(family.map((p) => p.user_id))
    if (come.length === 0) return
    setCode(null)
    toast(`${come.map(nameOf).join('・')}が、入ったよ`, 'success')
    celebrate('big')
    void changed()
  }, [family, code, toast, changed])

  if (family === undefined) return <div className="flex flex-col gap-5"><PageHeader title="家族のカード" back="/" /><Skeleton className="h-64" /></div>
  if (family === null || !me) return <Navigate to="/" replace />
  const together = family.length > 1

  const make = async () => {
    if (preview) { toast(PREVIEW_SAYS); return }
    setBusy('make'); setProblem(null)
    await flush()   // 遊んだばかりの分も、家族のお店に入るように
    const r = await makeCode()
    setBusy(null)
    if (typeof r === 'string') setProblem({ at: 'make', text: problemText(r) })
    else { setNow(Date.now()); setCode(r) }
  }
  const join = async (e: FormEvent) => {
    e.preventDefault()
    if (preview) { toast(PREVIEW_SAYS); return }
    const digits = typed.normalize('NFKC').replace(/\D/g, '')
    if (digits.length !== 6) { setProblem({ at: 'join', text: '合言葉は、6 けたの数字だよ。' }); return }
    setBusy('join'); setProblem(null)
    await flush()
    const p = await joinFamily(digits)
    if (p) { setBusy(null); setProblem({ at: 'join', text: problemText(p) }); return }
    await changed()
    setBusy(null); setTyped('')
    toast('家族のカードになったよ', 'success')
    celebrate('big')
  }
  const leave = async (who: FamilyPerson) => {
    const self = who.user_id === me.user_id
    await flush()
    const p = await leaveFamily(self ? undefined : who.user_id)
    if (p) { toast(problemText(p), 'error'); throw new Error(p) }
    if (self && me.family_id) forgetFamilyPlay(me.family_id)
    await changed()
    toast(self ? '自分だけのカードに戻ったよ' : `${nameOf(who)}を、はずしたよ`, 'success')
  }

  const min = code ? Math.max(1, Math.ceil((code.until - now) / 60_000)) : 0
  const codePanel = code && (
    <div className="flex flex-col items-center gap-2 rounded-card bg-mustard-300/25 px-4 py-4 text-center" data-testid="family-code-panel">
      <Soft as="p" className="text-[14px] text-espresso-700">家族のスマホの「家族のカード」に、この数字を入れてね</Soft>
      <p className="font-display text-[34px] font-extrabold tracking-[0.12em] tabular-nums" data-testid="family-code" aria-label={`合言葉 ${code.code.split('').join(' ')}`}>{code.code.slice(0, 3)} {code.code.slice(3)}</p>
      <Soft as="p" className="text-[14px] text-muted">あと {min} 分・1 回だけ使えるよ</Soft>
    </div>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="家族のカード" back="/" />
      <MascotSays mood="happy" size={56}><span data-testid="family-says">{together ? 'みんなで 1 枚だよ。だれの会員証でも、同じカードにたまるからね。お店も、みんなで 1 つ。' : '家族のスタンプを、1 枚にまとめられるよ。家族で来たら、1 回に 1 個。'}</span></MascotSays>

      {together && (
        <SettingsGroup title={cardOf(family)}>
          {family.map((p) => {
            const self = p.user_id === me.user_id
            return (
              <SettingsRow key={p.user_id} title={nameOf(p)} sub={memberNoLabel(p.member_no)} value={self ? '自分' : undefined}
                trailing={self ? undefined : <Button variant="ghost" size="sm" aria-label={`${nameOf(p)}をはずす`} onClick={() => setAsking(p)}>はずす</Button>} />
            )
          })}
        </SettingsGroup>
      )}

      {family.length < FAMILY_MAX && (
        <section aria-label="合言葉を作る" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <Soft as="h2" className="text-[16px] font-bold">{together ? '家族をふやす' : 'このスマホで合言葉を作る'}</Soft>
          {codePanel ?? <Button variant={together ? 'secondary' : 'primary'} full loading={busy === 'make'} onClick={() => void make()}>合言葉を作る</Button>}
          {problem?.at === 'make' && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem.text}</p>}
        </section>
      )}

      {!together && !code && (
        <form onSubmit={(e) => void join(e)} aria-label="合言葉を入れる" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <Soft as="h2" className="text-[16px] font-bold">家族のスマホに出た合言葉を入れる</Soft>
          <Input label="合言葉（6 けたの数字）" inputMode="numeric" autoComplete="off" placeholder="123 456" maxLength={7} value={typed} onChange={(e) => { setTyped(e.target.value); setProblem(null) }} />
          <Button type="submit" variant="secondary" full loading={busy === 'join'}>家族のカードにする</Button>
          {problem?.at === 'join' && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem.text}</p>}
        </form>
      )}

      <KidsSection />

      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-relaxed text-muted" data-testid="family-rules">
        <Soft as="li">スタンプもごほうびも LaRa のお店も、家族でひとつになるよ。</Soft>
        <Soft as="li">お店は、合言葉を作った人のところに集まるよ。自分のお店は、とっておくからね。</Soft>
        <Soft as="li">スマホがない子は、そのままでだいじょうぶ。だれかの会員証で、みんなの 1 個になるよ。</Soft>
        <Soft as="li">つながった人には、おたがいの呼び名と会員番号、家族のだれかが来た日が見えるよ。「食べたよ」は見えないよ（スマホがない子の分だけは、家族に見えるよ）。</Soft>
        <Soft as="li">いつでもぬけられるよ。スタンプもお店も、自分の分に戻るよ。</Soft>
      </ul>

      {together && <SettingsGroup><SettingsRow title="家族のカードからぬける" danger onClick={() => setAsking(family[0])} /></SettingsGroup>}

      <Confirm open={asking !== null} onClose={() => setAsking(null)} danger
        title={asking?.user_id === me.user_id ? '家族のカードからぬけますか？' : `${asking ? nameOf(asking) : ''}をはずしますか？`}
        body={asking?.user_id === me.user_id ? 'スタンプも LaRa のお店も、自分の分に戻ります。合言葉があれば、またつながれます' : 'その人のスタンプも LaRa のお店も、その人の分に戻ります。合言葉があれば、またつながれます'}
        confirmLabel={asking?.user_id === me.user_id ? 'ぬける' : 'はずす'}
        onConfirm={() => leave(asking!)} />
    </div>
  )
}
