import { PageHeader, SectionTitle } from '@/components/ui/Page'
import { Soft } from '@/components/ui/Soft'
import { MascotSays } from '@/components/mascot/Mascot'
import { paths } from '@/app/routes'
import { bandCounts, HOUR_BANDS, statsFindings, statsSay, useClubStats, WEEKDAYS } from './stats'

/** 横棒 1 本ずつの行。数は、棒の右に文字でも出す（色や長さだけに、たよらない） */
function Bars({ rows, unit, label }: { rows: { name: string; sub?: string; n: number }[]; unit: string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <ul aria-label={label} className="flex flex-col gap-1.5 rounded-card border border-line bg-paper px-3 py-3">
      {rows.map((r) => (
        <li key={r.name} className="flex min-h-7 items-center gap-2 text-[14px]" data-testid="stats-bar">
          <span className="w-[5.5rem] shrink-0 leading-tight"><span className="font-bold">{r.name}</span>{r.sub && <span className="block text-[12px] text-muted">{r.sub}</span>}</span>
          <span className="flex h-3 min-w-0 flex-1 items-center" aria-hidden>
            {r.n > 0 && <span className="h-full min-w-[4px] rounded-r-[4px] bg-green-600" style={{ width: `${(r.n / max) * 100}%` }} />}
          </span>
          <span className="w-14 shrink-0 whitespace-nowrap text-right tabular-nums text-espresso-700">{r.n} {unit}</span>
        </li>
      ))}
    </ul>
  )
}

/** 大きい数 1 つと、その説明 */
function Tile({ title, value, unit, sub }: { title: string; value: number | string; unit: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-card border border-line bg-paper px-3 py-3" data-testid="stats-tile">
      <span className="text-[14px] leading-snug text-muted">{title}</span>
      <span className="text-[16px] font-bold leading-tight"><span className="font-display text-[28px] tabular-nums">{value}</span> {unit}</span>
      {sub && <span className="text-[13px] leading-snug text-muted">{sub}</span>}
    </div>
  )
}

/**
 * 設定 › お客さんのようす（お店側）: 来店と「食べたよ」を、名前なしの数で見る。
 * 出るのは数だけ（だれが来たか・だれが食べたかは、データベースの関数が返さない）。「食べたよ」からの数は、5 家族から
 */
export function ClubStatsPage() {
  const q = useClubStats(true, true)
  const s = q.data
  const findings = s ? statsFindings(s) : []
  const quiet = !!s && s.recent.visits === 0 && s.before.visits === 0 && s.again.families === 0

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <PageHeader title="お客さんのようす" back={paths.settings} />
      <div className="flex flex-col gap-4" data-testid="club-stats">
        <MascotSays size={56}><span data-testid="stats-says">{s ? statsSay(s) : q.isPending ? '数えているよ…' : q.isError ? 'いまは、読めなかったよ。電波のいいところで、もう一度ひらいてね。' : 'まだ準備中だよ。データベースの用意ができたら、ここに出るよ。'}</span></MascotSays>

        {s && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile title="会員の家族" value={s.families} unit="家族" sub={`さいきん ${s.days.recent} 日に ${s.joined} 家族ふえたよ`} />
              <Tile title={`さいきん ${s.days.recent} 日の来店`} value={s.recent.visits} unit="回" sub={`その前の ${s.days.recent} 日は ${s.before.visits} 回`} />
              <Tile title={`さいきん ${s.days.recent} 日に来た家族`} value={s.recent.families} unit="家族" sub={`その前の ${s.days.recent} 日は ${s.before.families} 家族`} />
              <Tile title="また来てくれた家族" value={s.again.twice} unit="家族" sub={`さいきん ${s.days.again} 日に来た ${s.again.families} 家族のうち`} />
            </div>

            {findings.length > 0 && (
              <section aria-label="ララが気づいたこと" className="flex flex-col gap-2" data-testid="stats-findings">
                <SectionTitle>💡 ララが気づいたこと</SectionTitle>
                <ul className="flex flex-col gap-1.5 rounded-card border border-line bg-paper px-4 py-3 text-[16px] leading-relaxed">
                  {findings.map((f) => <li key={f}>{f}</li>)}
                </ul>
              </section>
            )}

            {!quiet && (
              <>
                <section aria-label="曜日ごとの来店" className="flex flex-col gap-2">
                  <SectionTitle count={`さいきん ${s.days.week / 7} 週`}>📅 曜日ごとの来店</SectionTitle>
                  <Bars label="曜日ごとの来店の数" unit="回" rows={WEEKDAYS.map((w, i) => ({ name: `${w}曜日`, n: s.weekday[i] }))} />
                </section>

                <section aria-label="時間ごとの来店" className="flex flex-col gap-2">
                  <SectionTitle count={`さいきん ${s.days.week / 7} 週`}>🕒 時間ごとの来店</SectionTitle>
                  <Bars label="時間ごとの来店の数" unit="回" rows={bandCounts(s.hours).map((n, i) => ({ name: HOUR_BANDS[i].label, sub: HOUR_BANDS[i].sub, n }))} />
                  <Soft as="p" className="px-1 text-[13px] leading-relaxed text-muted">スタンプを押した時刻で数えているよ。</Soft>
                </section>
              </>
            )}

            <section aria-label="「食べたよ」の分け方" className="flex flex-col gap-2">
              <SectionTitle count={s.ateFamilies > 0 ? `${s.ateFamilies}家族` : undefined}>🍰 「食べたよ」の分け方</SectionTitle>
              {s.sections.length > 0
                ? <Bars label="分け方ごとの家族の数" unit="家族" rows={s.sections.map((x) => ({ name: x.label, n: x.families }))} />
                : <Soft as="p" className="rounded-card border border-line bg-paper px-4 py-3 text-[14px] leading-relaxed text-muted" data-testid="stats-ate-empty">同じ分け方に {s.min} 家族あつまったら、ここに出るよ。</Soft>}
              <Soft as="p" className="px-1 text-[13px] leading-relaxed text-muted">さいきん {s.days.ate} 日に「食べたよ」を押してくれた家族の数だよ。{s.min} 家族より少ない分け方は、出さないよ。</Soft>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
