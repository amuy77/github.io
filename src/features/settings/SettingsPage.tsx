import { useState } from 'react'
import { startUpdate } from '@/app/updateCheck'
import { useUpdateState } from '@/app/useUpdate'
import { useIsMutating } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/ui/Page'
import { Card } from '@/components/ui/Card'
import { Confirm } from '@/components/ui/Sheet'
import { SettingsGroup, SettingsRow } from '@/components/ui/Settings'
import { Toggle } from '@/components/ui/Toggle'
import { IconChevronRight } from '@/components/ui/icons'
import { Mascot } from '@/components/mascot/Mascot'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSession } from '@/features/auth/useSession'
import { paths } from '@/app/routes'
import { pushConfigured } from '@/features/push/client'
import { usePush } from '@/features/push/usePush'
import { clubConfigured } from '@/club/config'
import { startPreview } from '@/club/preview'
import { FRIENDS, VISIT_FREQS } from '@/characters'
import { useGenres } from '@/features/genres/hooks'
import { useIngredientPrices } from '@/features/recipes/priceHooks'
import { usePreferences } from '@/features/ai/hooks'
import { useMemories, useMonthlyCost } from '@/features/memory/api'
import { talkMonthSay, useClubTalkMonth } from '@/features/club/talkMonth'
import { useClubStats } from '@/features/club/stats'
import { resetOnboarding } from '@/features/home/onboardingState'
import { outfitFor, outfitInfo } from '@/features/home/shop3d/outfit'
import { updateSettings, useSettings } from './useSettings'
import { useShopMembers } from './shopHooks'
import { BackupRow } from './BackupCard'

/**
 * 設定のトップ。iPhone の設定アプリと同じ形: 一番上に自分（呼び名・お店）、グループごとの箱に 1 行 1 項目、
 * 右に今の値、押すと下の画面へ。長い一覧や選ぶものは下の画面（/settings/…）に置き、ここは 1 画面強に収める
 */
export function SettingsPage() {
  const { user, signOut } = useAuth()
  const saving = useIsMutating() > 0
  const { userId } = useSession()
  const { home3d, outfit, friends, ratingDetail, sound, weather } = useSettings()
  const push = usePush()
  const nav = useNavigate()
  const update = useUpdateState()
  const members = useShopMembers().data
  const me = members?.find((m) => m.user_id === userId)
  const genres = useGenres().data
  const prices = useIngredientPrices().data
  const rules = usePreferences().data
  const memories = useMemories().data
  const cost = useMonthlyCost().data
  // 会員証の準備（LINE ログイン）ができるまでは、聞きに行かない（まだ無い関数を、毎回たずねない）
  const clubTalk = useClubTalkMonth(clubConfigured).data
  // お客さんのようす（名前なしの数）: データベースの関数ができてから出る
  const clubStats = useClubStats(clubConfigured).data
  const [leaving, setLeaving] = useState(false)
  const today = outfitInfo(outfitFor(outfit))
  const friendValue = FRIENDS.map((f) => `${f.name}: ${VISIT_FREQS.find((v) => v.value === (friends[f.id] ?? 'sometimes'))?.label ?? ''}`).join('、')

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <PageHeader title="設定" />
      <div className="flex flex-col gap-6">
        {/* 自分（呼び名・お店・メール）。押すとプロフィールへ */}
        <Link to={paths.settingsProfile} className="flex items-center gap-3 rounded-card border border-line bg-paper p-4 shadow-card active:bg-oat-50">
          <Mascot size={52} />
          <span className="min-w-0 flex-1">
            {/* 読み上げ用: 何のカードかを頭に言う（aria-label で上書きすると、見えている名前が読まれなくなる） */}
            <span className="sr-only">プロフィール: </span>
            {/* お店のメンバーで呼び名がまだなら、入れてもらうよう知らせる */}
            {me && !me.display_name
              ? <span className="block truncate text-[17px] font-bold text-green-700">呼び名を入れてね</span>
              : <span className="block truncate font-display text-[19px] font-bold">{me?.display_name || 'わたし'}</span>}
            <span className="block truncate text-[13px] text-muted">{me ? `🏠 ${me.shops?.name ?? 'お店'} ・ ${me.role === 'owner' ? 'オーナー' : 'スタッフ'}` : user?.email ?? ''}</span>
          </span>
          <IconChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
        </Link>

        {/* お客さん用アプリ（LaRa Club）。見本・お客さんのメニューはいつでも。会員証を読むのは、LINE ログインの準備ができてから */}
        <SettingsGroup title="LaRa Club"
          footer={`お客さんのアプリを、見本の会員証で開きます。上の「お店にもどる」で、ここへ戻ります。「お客さんのメニュー」は、会員でなくても見られるメニューです${clubConfigured ? '。「会員証を読む」は、お客さんの QR から来店のスタンプを押します（1 人 1 日 1 個）' : ''}`}>
          <SettingsRow icon="👀" title="お客さんの画面を見る" sub="LaRa Club（会員証・3D のお店）"
            onClick={() => { startPreview(me?.display_name || 'わたし'); window.location.assign(`${import.meta.env.BASE_URL}club/#/`) }} />
          <SettingsRow icon="🍽️" title="お客さんのメニュー" sub="LaRa Club に出す品・値段・アレルギー" to={paths.publicMenu} />
          <SettingsRow icon="🗓️" title="お店のカレンダー" sub="いつもの時間・お休み・イベント" to={paths.shopCalendar} />
          {clubConfigured && <SettingsRow icon="🎫" title="会員証を読む" to={paths.settingsClub} />}
          {clubStats && <SettingsRow icon="📊" title="お客さんのようす" sub="来店と「食べたよ」を、名前なしの数で" to={paths.settingsClubStats} />}
          {/* お客さんの会話の準備ができてから出る（データベースの関数が無い間は、出さない）。見えるのは合計だけ */}
          {clubTalk && <SettingsRow icon="💬" title="お客さんの会話" sub={talkMonthSay(clubTalk).sub} value={talkMonthSay(clubTalk).value} />}
        </SettingsGroup>

        <SettingsGroup title="LaRa">
          <SettingsRow icon="🧊" title="3D のお店ホーム" sub={home3d ? 'LaRa のお店が 3D で動きます' : 'オフ: ボタンが並ぶ画面になります'}
            trailing={<Toggle checked={home3d} onChange={(v) => updateSettings({ home3d: v })} label="3D のお店ホーム" />} />
          <SettingsRow icon="🔊" title="音" sub={sound ? '波の音や足音、LaRa の声がします' : 'オフ: 音は出ません'}
            trailing={<Toggle checked={sound} onChange={(v) => updateSettings({ sound: v })} label="音" />} />
          <SettingsRow icon="🌤️" title="天気" sub={weather ? '宮崎の空を、お店に映します（出典: 気象庁ホームページ）' : 'オフ: お店はいつも晴れ'}
            trailing={<Toggle checked={weather} onChange={(v) => updateSettings({ weather: v })} label="天気" />} />
          {pushConfigured && <SettingsRow icon="🔔" title="お知らせ" value={push.device.isLoading ? undefined : push.on ? 'オン' : 'オフ'} to={paths.settingsNotify} />}
          <SettingsRow icon="👗" title="LaRa の服" value={outfit === 'auto' ? `おまかせ（今日: ${today.label}）` : today.label} to={paths.settingsOutfit} />
          <SettingsRow icon="🐾" title="LaRa の友達" value={friendValue} to={paths.settingsFriends} />
          <SettingsRow icon="💡" title="LaRa が覚えたこと" value={rules && memories ? `${rules.length + memories.rows.length} 件` : undefined} to={paths.settingsRules} />
          {!!cost && <SettingsRow icon="💬" title="LaRa と話した分" sub="今月の Claude の利用料。1 ドル 150 円で計算" value={`約 ${cost.toLocaleString()} 円`} />}
        </SettingsGroup>

        <SettingsGroup title="ネタ帳・レシピ" footer="ジャンルは、ネタ帳とレシピで同じものを使います。仕入れ値を入れると、レシピの原価と利益が出ます">
          <SettingsRow icon="🏷️" title="ジャンル" value={genres ? `${genres.length} 個` : undefined} to={paths.settingsGenres} />
          <SettingsRow icon="🧾" title="材料の仕入れ値" value={prices?.ready ? `${prices.rows.length} 品` : undefined} to={paths.settingsPrices} />
          <SettingsRow icon="⭐" title="★をくわしく" sub={ratingDetail ? 'ネタとお店は 5 段階、レシピは 3 段階の言葉で' : 'オフ: いまいち・ふつう・また食べたい の 3 つ'}
            trailing={<Toggle checked={ratingDetail} onChange={(v) => updateSettings({ ratingDetail: v })} label="★をくわしく" />} />
        </SettingsGroup>

        <SettingsGroup title="データ" footer="ネタ帳・レシピ・記録・お客さんのメニューなどを、1 つのファイルにします（写真は入りません）。自動の控えは無いので、月に 1 回くらい、2 人それぞれで押しておくと安心です">
          <BackupRow />
        </SettingsGroup>

        <SettingsGroup title="ヘルプ">
          <SettingsRow icon="🔰" title="LaRa の案内をもう一度見る" onClick={() => { resetOnboarding(); nav(paths.home) }} />
          <SettingsRow icon="📱" title="ホーム画面に追加するには" to={paths.settingsInstall} />
          {/* 案内が出ないとき・いちばん新しい版か知りたいときに。新しい版があれば入れかえて、無ければ、そのまま開きなおす */}
          <SettingsRow icon="✨" title="アプリを新しくする" sub={update === 'newer' ? '新しい版があります。入れかえて、開きなおします' : update === 'latest' ? 'いまの版が、いちばん新しいです' : '新しい版があれば、入れかえて開きなおします'} onClick={startUpdate} />
        </SettingsGroup>

        <Card padded={false} className="overflow-hidden">
          <SettingsRow title="ログアウト" danger onClick={() => setLeaving(true)} />
        </Card>
        <p className="-mt-3 text-center text-[12px] text-muted">{user?.email ?? ''}</p>
      </div>
      <Confirm open={leaving} onClose={() => setLeaving(false)} title="ログアウトしますか？" body={saving ? 'まだ保存の途中のものがあるよ。いまログアウトすると、消えてしまうかもしれないよ。' : 'もう一度使うときは、メールアドレスとパスワードでログインします'} confirmLabel="ログアウト" danger onConfirm={() => signOut()} />
    </div>
  )
}
