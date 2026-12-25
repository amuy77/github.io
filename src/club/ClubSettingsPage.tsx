import { useState } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Page'
import { SettingsGroup, SettingsRow } from '@/components/ui/Settings'
import { Confirm } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { friendlyError } from '@/lib/errors'
import { useClubMember, useRenameMember } from './api'
import { useFamily } from './family'
import { useFriends } from './friends'
import { useBuddy } from './buddy'
import { BuddyCards, BuddyNote } from './BuddyPicker'
import { usePlayer } from './kids'
import { usePlaySync } from './playSyncContext'
import { memberNoLabel } from './code'
import { leaveClub } from './line'
import { forgetClubPlay } from './finds'
import { useClubPreview } from './preview'
import { SHOP_INFO } from './terms'
import { TasteShareSection } from './TasteShareSection'

/** 見本の会員証では、何も変えない（押したら、わけを言う） */
const PREVIEW_SAYS = '見本の会員証なので、ここは変えられないよ'

/** LaRa Club の設定: 呼び名・ログアウト・退会 */
export function ClubSettingsPage() {
  const { signOut } = useAuth()
  const toast = useToast()
  const preview = useClubPreview()
  const member = useClubMember()
  const family = useFamily()
  const friends = useFriends()
  const rename = useRenameMember()
  // いちばんの友だち（LaRa か LuRu）: いま遊んでいる人の分を、ここで変えられる
  const player = usePlayer()
  const { ready } = usePlaySync()
  const buddyKeys = ready ? player.buddyKeys : null
  const who = useBuddy(buddyKeys)
  const [draft, setDraft] = useState<string | null>(null)
  const [asking, setAsking] = useState<'logout' | 'leave' | null>(null)
  const m = member.data
  const name = draft ?? m?.display_name ?? ''
  const changed = Boolean(m) && name.trim() !== m!.display_name

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="設定" back="/" />

      <SettingsGroup title="会員証の呼び名" footer={m ? `会員番号は ${memberNoLabel(m.member_no)}。お店でスタンプを押すとき、この呼び名が出るよ。` : undefined}>
        <div className="flex flex-col gap-3 p-4">
          <Input label="呼び名" value={name} maxLength={20} onChange={(e) => setDraft(e.target.value)} placeholder="例: みか" autoComplete="nickname" />
          {changed && (
            <Button loading={rename.isPending} onClick={() => preview ? toast(PREVIEW_SAYS) : rename.mutate({ userId: m!.user_id, name: name.trim() }, { onSuccess: () => { setDraft(null); toast('呼び名を変えたよ', 'success') } })}>この呼び名にする</Button>
          )}
        </div>
      </SettingsGroup>

      {buddyKeys && (
        <SettingsGroup title={player.kid ? `${player.kid.name}の、なかよしの友だち` : 'なかよしの友だち'} footer={<BuddyNote />}>
          <div className="p-4"><BuddyCards value={who.picked ?? 'lara'} onPick={who.choose} /></div>
        </SettingsGroup>
      )}

      {family && (
        <SettingsGroup title="家族のカード">
          <SettingsRow title="家族で 1 枚にまとめる" sub="家族で来たら、スタンプは 1 回に 1 個" value={family.length > 1 ? `${family.length} 人` : undefined} to="/family" />
        </SettingsGroup>
      )}

      {friends && (
        <SettingsGroup title="お店の友だち">
          <SettingsRow title="お店の友だち" sub="お店でなかよくなった人と、合言葉で" value={friends.length > 0 ? `${friends.length} 人` : undefined} to="/friends" />
        </SettingsGroup>
      )}

      <TasteShareSection />

      <SettingsGroup title="アカウント" footer="受け取っているのは、LINE の名前と、同じ人だと分かるための番号だけ。退会すると、会員証・スタンプ・遊んだ記録は全部消えるよ。">
        {SHOP_INFO && <SettingsRow title="お約束を読む" sub="何を受け取って、何に使うか" to="/terms" />}
        {/* 押すと確かめるだけ（別の画面には行かない）ので、右の › は出さない */}
        <SettingsRow title="ログアウト" trailing={<></>} onClick={() => (preview ? toast(PREVIEW_SAYS) : setAsking('logout'))} />
        <SettingsRow title="退会する" danger onClick={() => (preview ? toast(PREVIEW_SAYS) : setAsking('leave'))} />
      </SettingsGroup>

      <Confirm open={asking === 'logout'} onClose={() => setAsking(null)} title="ログアウトしますか？" body="もう一度使うときは、LINE でログインします。スタンプも、遊んだ記録も消えません" confirmLabel="ログアウト" onConfirm={() => signOut()} />
      <Confirm open={asking === 'leave'} onClose={() => setAsking(null)} title="退会しますか？" body="会員証・スタンプ・遊んだ記録が全部消えます。元に戻せません" confirmLabel="退会する" danger
        onConfirm={async () => { try { await leaveClub(() => forgetClubPlay(m?.member_no ?? null)) } catch (e) { toast(friendlyError(e, '退会できませんでした'), 'error'); throw e } }} />
    </div>
  )
}
