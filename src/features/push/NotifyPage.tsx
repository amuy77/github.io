import { Link } from 'react-router'
import { PageHeader, Skeleton } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { SettingsGroup, SettingsRow } from '@/components/ui/Settings'
import { Toggle } from '@/components/ui/Toggle'
import { useToast } from '@/components/ui/Toast'
import { IconBell } from '@/components/ui/icons'
import { Soft } from '@/components/ui/Soft'
import { MascotSays } from '@/components/mascot/Mascot'
import { paths } from '@/app/routes'
import { friendlyError } from '@/lib/errors'
import { MORNING_TIMES } from '../../../supabase/functions/_shared/pushText.ts'
import { PushError, askPushPermission, pushProblemText, pushSupport } from './client'
import { usePush } from './usePush'
import { isWaiting } from '@/lib/query'

const timeLabel = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3)}`

/**
 * 設定 › お知らせ: LaRa からのお知らせ（プッシュ通知）を、この端末で受け取るかどうか。
 * 受け取れない端末（iPhone でホーム画面に追加していない・古いブラウザ）では、スイッチを出さずにわけを話す
 */
export function SettingsNotifyPage() {
  const toast = useToast()
  const support = pushSupport()
  const { device, row, on, enable, disable, prefs, test } = usePush()
  const denied = support === 'ok' && typeof Notification !== 'undefined' && Notification.permission === 'denied'
  const busy = enable.isPending || disable.isPending

  const say = (e: unknown) => toast(e instanceof PushError ? pushProblemText[e.problem] : friendlyError(e, 'うまくいかなかったみたい。もう一度ためしてね'), 'error')
  const turn = (v: boolean) => {
    // 許可は、押したその場で聞く（あとから聞くと iPhone では聞けない）
    if (v) enable.mutate(askPushPermission(), { onSuccess: () => toast('お知らせをオンにしたよ'), onError: say })
    else disable.mutate(undefined, { onSuccess: () => toast('お知らせをオフにしたよ'), onError: say })
  }
  const tryIt = () => test.mutate(undefined, {
    onSuccess: (ok) => (ok ? toast('送ったよ。すぐ届くはず') : toast('届かなかったみたい。一度オフにして、もう一度オンにしてみてね', 'error')),
    onError: say,
  })

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <PageHeader title="お知らせ" back={paths.settings} />
      <div className="flex flex-col gap-5">
        <MascotSays mood="happy" size={56}>朝の天気や、週のはじめの手紙を、わたしから知らせるよ。</MascotSays>

        {support === 'needs-install' && (
          <Card className="flex flex-col gap-3 text-[15px] leading-relaxed" data-testid="push-needs-install">
            <Soft as="p"><b>iPhone は、ホーム画面に追加した LaRa にだけ届くよ。</b></Soft>
            <Soft as="p" className="text-muted">ホーム画面に追加して、そこから LaRa を開いてから、もう一度ここに来てね。</Soft>
            <Link to={paths.settingsInstall} className="inline-flex h-11 items-center justify-center rounded-chip border border-line bg-paper px-4 text-[15px] font-bold">ホーム画面に追加するには</Link>
          </Card>
        )}
        {support === 'unsupported' && (
          <Card className="text-[15px] leading-relaxed" data-testid="push-unsupported">このブラウザには、お知らせを届けられないみたい。iPhone なら、ホーム画面に追加した LaRa で受け取れるよ。</Card>
        )}

        {support === 'ok' && (isWaiting(device) ? <Skeleton className="h-14" /> : device.data?.noTable ? (
          <Card className="text-[15px] leading-relaxed" data-testid="push-not-ready">{pushProblemText['no-table']}</Card>
        ) : (
          <>
            {denied && !on && (
              <Card className="flex flex-col gap-1 text-[15px] leading-relaxed" data-testid="push-denied">
                <Soft as="p"><b>お知らせが「許可しない」になってるよ。</b></Soft>
                <Soft as="p" className="text-muted">iPhone の「設定」→「通知」→「LaRa」で許可してから、下のスイッチをオンにしてね。</Soft>
              </Card>
            )}
            <SettingsGroup footer={on ? 'この端末（いま見ているスマホやパソコン）に届くよ。ほかの端末でも受け取りたいときは、その端末でオンにしてね。' : undefined}>
              <SettingsRow icon={<IconBell size={18} />} title="お知らせを受け取る" sub={on ? `${row?.device || 'この端末'}に届きます` : 'オフ: お知らせは届きません'}
                trailing={<Toggle checked={on} onChange={turn} disabled={busy} label="お知らせを受け取る" />} />
            </SettingsGroup>

            {on && row && (
              <>
                <SettingsGroup title="知らせること">
                  <SettingsRow title="朝の天気と仕込みのヒント" sub="毎朝、今日の宮崎の天気とひとこと"
                    trailing={<Toggle checked={row.morning} onChange={(v) => prefs.mutate({ morning: v }, { onError: say })} label="朝の天気と仕込みのヒント" />} />
                  <SettingsRow title="週のはじめの手紙" sub="月曜の朝、先週のふりかえりが届いたら"
                    trailing={<Toggle checked={row.weekly} onChange={(v) => prefs.mutate({ weekly: v }, { onError: say })} label="週のはじめの手紙" />} />
                  {(row.morning || row.weekly) && (
                    <SettingsRow title="届く時刻" sub="朝のこの時刻に届きます"
                      trailing={(
                        <select aria-label="届く時刻" value={row.morning_time} onChange={(e) => prefs.mutate({ morning_time: e.target.value }, { onError: say })}
                          className="h-11 rounded-chip border border-line bg-paper px-3 text-[16px] font-bold tabular-nums">
                          {MORNING_TIMES.map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
                        </select>
                      )} />
                  )}
                </SettingsGroup>
                <Button variant="secondary" full loading={test.isPending} icon={<IconBell size={18} />} onClick={tryIt}>ためしに送ってみる</Button>
              </>
            )}
          </>
        ))}
      </div>
    </div>
  )
}
