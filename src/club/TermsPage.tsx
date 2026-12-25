import { Navigate } from 'react-router'
import { PageHeader } from '@/components/ui/Page'
import { MascotSays } from '@/components/mascot/Mascot'
import { CLUB_TALK } from './config'
import { contactHref, SHOP_INFO, sinceLabel, termsOf } from './terms'

/**
 * LaRa Club のお約束（何を受け取って、何に使うか）。ログインの前にも、あとにも読める。
 * お店のこと（住所・代表者・問い合わせ先）が決まるまでは、この画面は無い（terms.ts）
 */
export function TermsPage({ back }: { back: string }) {
  if (!SHOP_INFO) return <Navigate to="/" replace />
  const href = contactHref(SHOP_INFO.contact)
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="LaRa Club のお約束" back={back} />
      <MascotSays mood="idle" size={56}><span data-testid="terms-says">だいじなお約束だよ。おうちの人といっしょに読んでね。</span></MascotSays>

      {termsOf(CLUB_TALK).map((t, i) => (
        // id に見出しの字は使わない（すき間のある見出しだと、読み上げの名前が付かなくなる）
        <section key={t.title} aria-labelledby={`terms-h${i}`} className="flex flex-col gap-2 rounded-card border border-line bg-paper px-4 py-4 shadow-card">
          <h2 id={`terms-h${i}`} className="font-display text-[17px] font-bold">{t.title}</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-[16px] leading-relaxed marker:text-muted">
            {t.lines.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </section>
      ))}

      <section aria-labelledby="terms-shop" className="flex flex-col gap-2 rounded-card border border-line bg-paper px-4 py-4 shadow-card" data-testid="terms-shop">
        <h2 id="terms-shop" className="font-display text-[17px] font-bold">LaRa Cafe &amp; Sweets Lab</h2>
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 text-[16px] leading-relaxed">
          <dt className="text-muted">住所</dt><dd>{SHOP_INFO.address}</dd>
          <dt className="text-muted">代表</dt><dd>{SHOP_INFO.owner}</dd>
          <dt className="text-muted">問い合わせ先</dt>
          <dd className="break-all">{href ? <a href={href} className="inline-flex min-h-11 items-center font-bold text-green-600 underline underline-offset-4" {...(href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{SHOP_INFO.contact}</a> : SHOP_INFO.contact}</dd>
        </dl>
        <p className="text-[14px] text-muted" data-testid="terms-since">{sinceLabel(SHOP_INFO.since)}</p>
      </section>
    </div>
  )
}
