import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { SettingsGroup, SettingsRow } from '@/components/ui/Settings'
import { Confirm, Sheet } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { useClubMember } from './api'
import { KID_MAX, KID_NAME_MAX, kidProblemText, tidyKidName, useKidActions, useKids, type Kid } from './kids'
import { useClubPreview } from './preview'
import { useTasteShare } from './tasteShare'
import { Soft } from '@/components/ui/Soft'

/** 見本の会員証では、何も変えない（押したら、わけを言う） */
const PREVIEW_SAYS = '見本の会員証なので、ここは変えられないよ'

/**
 * 家族のカードのページの「スマホがない子」。おうちの人が、呼び名だけを入れる（本名・誕生日・年は聞かない）。
 * 入れると、会員証とメニューに「だれ？」が出て、その子の名前で LaRa が呼ぶ・その子の「食べたよ」を集められる。
 * データベースの更新の前（表が無い）は、何も出さない
 */
export function KidsSection() {
  const toast = useToast()
  const preview = useClubPreview()
  const me = useClubMember().data
  const kids = useKids()
  const { add, rename, remove } = useKidActions()
  // 「お店の人に教える」が始まっているときだけ、その話をする（データベースの更新の前は、言わない）
  const share = useTasteShare()
  /** 開いているシート: 新しく入れる（'new'）か、直す子 */
  const [editing, setEditing] = useState<Kid | 'new' | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [asking, setAsking] = useState<Kid | null>(null)

  if (!me || !kids) return null
  const mine = kids.filter((k) => k.user_id === me.user_id).length
  const open = (k: Kid | 'new') => {
    if (preview) { toast(PREVIEW_SAYS); return }
    setName(k === 'new' ? '' : k.name); setProblem(null); setEditing(k)
  }
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const tidy = tidyKidName(name)
    if (!tidy) { setProblem('呼び名を入れてね。'); return }
    if (editing === null) return
    if (editing !== 'new' && tidy === editing.name) { setEditing(null); return }
    setBusy(true); setProblem(null)
    const r = editing === 'new' ? await add(tidy) : await rename(editing.id, tidy)
    setBusy(false)
    if (!r.ok) { setProblem(kidProblemText(r.problem)); return }
    setEditing(null)
    toast(editing === 'new' ? `${tidy}を、入れたよ` : '呼び名を変えたよ', 'success')
  }
  const erase = async (k: Kid) => {
    const r = await remove(k.id)
    if (!r.ok) { toast(kidProblemText(r.problem), 'error'); throw new Error(r.problem) }
    setEditing(null)
    toast(`${k.name}を、消したよ`, 'info')
  }

  return (
    <>
      <SettingsGroup title="スマホがない子" footer="入れるのは、呼び名だけ。誕生日や年は聞かないよ。入れると、会員証とメニューで「だれ？」を選べるよ。">
        {kids.map((k) => <SettingsRow key={k.id} title={k.name} onClick={() => open(k)} />)}
        {mine < KID_MAX && <SettingsRow title="子どもの呼び名を入れる" sub={kids.length === 0 ? 'LaRa が、その名前で呼ぶよ' : undefined} onClick={() => open('new')} />}
      </SettingsGroup>

      <Sheet open={editing !== null} onClose={() => { if (!busy) setEditing(null) }} title={editing === 'new' ? '子どもの呼び名を入れる' : '呼び名を直す'}>
        <form onSubmit={(e) => void save(e)} className="flex flex-col gap-4" data-testid="kid-form">
          <Input label="呼び名" hint="LaRa が呼ぶ名前だよ（「そらちゃん」みたいに）。本名でなくていいよ。" value={name} maxLength={KID_NAME_MAX} autoComplete="off" enterKeyHint="done"
            placeholder="例: そらちゃん" onChange={(e) => { setName(e.target.value); setProblem(null) }} />
          {problem && <p role="alert" className="text-[14px] font-bold text-brick-500">{problem}</p>}
          <Soft as="p" className="text-[14px] leading-relaxed text-muted">家族のカードの人には見えるよ。お店のアプリには出ないよ{share ? '（設定の「お店の人に教える」をオンにした子だけ、会員証を読んでもらった日に出るよ）' : ''}。</Soft>
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="min-h-11 px-1 text-[16px] font-bold text-espresso-700" onClick={() => setEditing(null)} disabled={busy}>やめる</button>
            <Button type="submit" loading={busy}>保存する</Button>
          </div>
          {editing !== null && editing !== 'new' && (
            <button type="button" className="min-h-11 self-start text-[16px] font-bold text-brick-500" onClick={() => setAsking(editing)} disabled={busy}>削除する</button>
          )}
        </form>
      </Sheet>

      <Confirm open={asking !== null} onClose={() => setAsking(null)} danger title={`${asking?.name ?? ''}を消しますか？`}
        body="この子の「食べたよ」も消えます。元に戻せません" confirmLabel="削除する" onConfirm={() => erase(asking!)} />
    </>
  )
}
