import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useClubMember } from './api'
import { nameOf } from './family'
import { setSign, signProblemText, useFriends, useFriendsChanged, useMySigns } from './friends'
import { usePlayer } from './kids'
import { Soft } from '@/components/ui/Soft'

/** 「今日は、見せない」を押した日（この日のうちは、もう聞かない） */
const ASKED_KEY = 'lara-club-here-asked'
const readAsked = () => { try { return localStorage.getItem(ASKED_KEY) } catch { return null } }

/**
 * スタンプをもらった日に、会員証で LaRa が聞く:「友だちに『今いるよ』を見せる？」
 * - 聞くのは、「見せる」をオンにした友だちがいる人の分だけ（いなければ、何も出さない）
 * - 押したときだけ出る。「今日は、見せない」を押したら、その日はもう聞かない
 * today: 日本の今日（年-月-日）。スタンプをもらった日にだけ、置く
 */
export function FriendHereAsk({ today }: { today: string }) {
  const toast = useToast()
  const me = useClubMember().data
  const { kids } = usePlayer()
  const friends = useFriends()
  const signs = useMySigns()
  const changed = useFriendsChanged()
  const [asked, setAsked] = useState(readAsked)
  const [busy, setBusy] = useState<string | null | undefined>(undefined)
  if (!me || !friends || asked === today) return null

  // 見せる友だちがいて、まだ「今いるよ」を出していない人（自分 = null・家族のカードにいる子）
  const people = [{ id: null as string | null, name: nameOf(me) }, ...kids.map((k) => ({ id: k.id as string | null, name: k.name }))]
    .filter((p) => friends.some((f) => f.mine === p.id && f.show) && !signs.some((s) => s.mine === p.id && s.here !== null))
  if (people.length === 0) return null

  const show = async (id: string | null) => {
    setBusy(id)
    const p = await setSign('here', true, id)
    if (p) { setBusy(undefined); toast(signProblemText(p), 'error'); return }
    await changed()
    setBusy(undefined)
    toast('「今いるよ」を、出したよ', 'success')
  }
  const skip = () => {
    try { localStorage.setItem(ASKED_KEY, today) } catch { /* 覚えられなくても、聞くのをやめるだけ */ }
    setAsked(today)
  }
  const one = people.length === 1

  return (
    <section aria-label="友だちに知らせる" data-testid="here-ask" className="flex flex-col gap-3 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
      <div>
        <Soft as="h2" className="text-[16px] font-bold leading-snug">友だちに「今いるよ」を見せる？</Soft>
        <Soft as="p" className="mt-1 text-[14px] leading-relaxed text-muted">「見せる」をオンにした友だちにだけ、2 時間見えるよ。{kids.length > 0 ? '子どもの分は、おうちの人がきめてね。' : ''}</Soft>
      </div>
      {!one && (
        <div className="flex flex-col gap-2">
          {people.map((p) => (
            <Button key={p.id ?? 'me'} variant="secondary" full loading={busy === p.id} disabled={busy !== undefined} onClick={() => void show(p.id)}><span className="truncate">{p.name}の分を見せる</span></Button>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <button type="button" className="min-h-11 px-1 text-[14px] font-bold text-espresso-700" disabled={busy !== undefined} onClick={skip}>今日は、見せない</button>
        {one && <Button variant="primary" loading={busy === people[0].id} disabled={busy !== undefined} onClick={() => void show(people[0].id)}>見せる</Button>}
      </div>
    </section>
  )
}
