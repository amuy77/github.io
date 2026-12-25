import { describe, expect, it } from 'vitest'
import { contactHref, shopInfoOf, sinceLabel, TALK_TERMS, TERMS, termsOf } from './terms'

const FULL = { VITE_CLUB_ADDRESS: '宮崎県宮崎市○○ 1-2-3', VITE_CLUB_OWNER: '山田 花子', VITE_CLUB_CONTACT: 'hello@example.com', VITE_CLUB_TERMS_SINCE: '2027-04-01' }

describe('お約束に出す、お店のこと', () => {
  it('4 つそろっていれば出す', () => {
    expect(shopInfoOf(FULL)).toEqual({ address: '宮崎県宮崎市○○ 1-2-3', owner: '山田 花子', contact: 'hello@example.com', since: '2027-04-01' })
    expect(shopInfoOf({ ...FULL, VITE_CLUB_OWNER: '  山田 花子 ' })?.owner).toBe('山田 花子')
  })
  it('1 つでも欠けていたら、出さない（書きかけを見せない）', () => {
    expect(shopInfoOf({})).toBeNull()
    for (const k of Object.keys(FULL) as (keyof typeof FULL)[]) {
      expect(shopInfoOf({ ...FULL, [k]: undefined }), k).toBeNull()
      expect(shopInfoOf({ ...FULL, [k]: '   ' }), k).toBeNull()
    }
  })
  it('日付の形がちがう・本当には無い日は、出さない', () => {
    for (const since of ['2027/04/01', '2027-4-1', '4 月 1 日', '2027-02-30', '2027-13-01', '2027-04-01T00:00']) expect(shopInfoOf({ ...FULL, VITE_CLUB_TERMS_SINCE: since }), since).toBeNull()
    expect(shopInfoOf({ ...FULL, VITE_CLUB_TERMS_SINCE: '2028-02-29' })).not.toBeNull()
  })
  it('いつからかは、読みやすい形で', () => {
    expect(sinceLabel('2027-04-01')).toBe('2027 年 4 月 1 日から')
    expect(sinceLabel('2027-12-24')).toBe('2027 年 12 月 24 日から')
  })
})

describe('問い合わせ先', () => {
  it('メールアドレスと https のアドレスは、押せる', () => {
    expect(contactHref('hello@example.com')).toBe('mailto:hello@example.com')
    expect(contactHref('https://lin.ee/abc123')).toBe('https://lin.ee/abc123')
  })
  it('ほかは、字のまま（あぶないアドレスにしない）', () => {
    for (const c of ['090-1234-5678', 'お店のカウンターまで', 'javascript:alert(1)', 'http://example.com', 'a@b', 'x@y.z <b>', 'https://a.example/ "x"']) expect(contactHref(c), c).toBeNull()
  })
})

describe('お約束の本文', () => {
  it('受け取らないもの・家族に見えるもの・消し方を、言っている', () => {
    const all = TERMS.flatMap((t) => t.lines).join('\n')
    expect(all).toContain('メールアドレス・電話番号・LINE のトーク・LINE の友だちの一覧は、受け取りません')
    // お店の友だち: 受け取るのは「だれとだれ」だけ・見えるのは呼び名だけ・お店には出ない・いつでもはずせる
    expect(all).toContain('「お店の友だち」でつながった相手（だれとだれが友だちか、だけ。お店で、合言葉でつないだときだけ）')
    expect(all).toContain('おたがいの呼び名だけが見えます')
    expect(all).toContain('だれとだれが友だちかは、お店の画面には出ません')
    expect(all).toContain('そのページでいつでもはずせます（相手には知らせません。相手の画面からも消えます）')
    // 「今いるよ」「行くよ」: 自分で出したときだけ・選んだ友だちにだけ・時間で消える・取り消せる
    expect(all).toContain('「今いるよ」「行くよ」を出したときの、その知らせ（いること・行く日だけ。時間は受け取りません。時間がたつと見えなくなり、そのあとデータベースからも消します）')
    expect(all).toContain('ご自分で出したときだけ、「見せる」をオンにした友だちにだけ見えます')
    expect(all).toContain('「今いるよ」は 2 時間、「行くよ」はその日のおわりに消えます。お店の画面には出ません')
    expect(all).toContain('「今いるよ」「行くよ」は、「お店の友だち」のページでいつでも取り消せます。「見せる」をオフにすると、その友だちには見えなくなります')
    // 伝言: 受け取るのは言葉の番号だけ・見えるのはその友だちだけ・お店には出ない・取り消せる
    expect(all).toContain('友だちにあずけた伝言（えらんだ言葉と絵の番号だけ。文字は打てないので、文は受け取りません）')
    expect(all).toContain('読んだかどうかは、あずけた人に知らせません。お店の画面には出ません')
    expect(all).toContain('あずけた伝言は、「お店の友だち」のページでいつでも取り消せます。友だちをはずすと、伝言も消えます')
    expect(all).toContain('家族のだれかが来た日が見えます')
    expect(all).toContain('「退会する」を押すと、会員証・スタンプ・遊んだ記録が全部消えます')
    // スマホのない子: 受け取るのは呼び名・「食べたよ」・えらんだ友だちだけ・だれに見えるか・消し方
    expect(all).toContain('誕生日や年は、受け取りません')
    expect(all).toContain('入れた人と、「家族のカード」でつながった人に見えます。お店の画面には出ません')
    expect(all).toContain('その子の「食べたよ」・えらんだ友だち（おうちの人が入れたときだけ。')
    // 「お店の人に教える」: オンにした人の分だけ・会員証を読んだ日だけ・3 つまで・子どもの分はおうちの人・いつでもやめられる
    expect(all).toContain('設定の「お店の人に教える」をオンにした人の分だけ、会員証を読んでもらった日に、その人のよく食べる品（3 つまで）が、お店の画面に出ます。日付や回数は、出ません')
    expect(all).toContain('お子さんの分は、おうちの人がオンにしたときだけ、呼び名といっしょに出ます。はじめは、オフです')
    expect(all).toContain('「お店の人に教える」は、設定でいつでもオフにできます')
    // お客さんのようす: 来た日・時刻・「食べたよ」を、名前なしの数にまとめること
    expect(all).toContain('お店に来た日（スタンプ。押した時刻も）')
    expect(all).toContain('名前なしの数（曜日ごと・時間ごとの来店の数、また来てくれた家族の数、分け方ごとの家族の数など）にまとめて、お店づくりの参考にします。まとめた数に、呼び名や会員番号は入りません')
    expect(all).toContain('自分が入れたお子さんの呼び名・「食べたよ」・えらんだ友だちも、いっしょに消えます')
    expect(TERMS.map((t) => t.title)).toEqual(['受け取るもの', '使いみち', '見る・直す・消す', 'お子さんへ'])
  })
  it('まだ始めていないこと（会話）や、AI という言葉は、書いていない', () => {
    const all = TERMS.flatMap((t) => [t.title, ...t.lines]).join('\n')
    expect(all).not.toMatch(/AI|会話|チャット/)
  })
  it('会話を始めたら、会話の分を足す: AI が答える・どこへ送るか・お店の人は読めない・だれにも知らせない', () => {
    expect(termsOf(false)).toBe(TERMS)
    expect(termsOf(true).map((t) => t.title)).toEqual(['受け取るもの', '使いみち', 'LaRa とのお話', '見る・直す・消す', 'お子さんへ'])
    const all = TALK_TERMS.lines.join('\n')
    expect(all).toContain('LaRa は AI です')
    expect(all).toMatch(/Anthropic.*30 日間、保管されます/)
    expect(all).toContain('お店の人も読めません')
    expect(all).toContain('おうちの人やお店に知らせることはありません')
    expect(all).toContain('見守りのサービスではありません')
    // 言いすぎない: 「どこにも残らない」「必ず守る」とは書かない
    expect(all).not.toMatch(/どこにも残|必ず守|安心/)
  })
})
