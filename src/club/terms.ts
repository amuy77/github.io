/**
 * LaRa Club の「お約束」（何を受け取って、何に使うか）。
 *
 * お店の住所・代表者・問い合わせ先・いつからかの 4 つがそろうまで、画面も入口も出さない（書きかけを、お客さんに見せない）。
 * 4 つは .env に入れる（どれも、お約束の画面にそのまま出る値）:
 *   VITE_CLUB_ADDRESS・VITE_CLUB_OWNER・VITE_CLUB_CONTACT（メールアドレスか https のアドレス）・VITE_CLUB_TERMS_SINCE（2027-04-01 の形）
 * 文を変えたら、docs/opening-todo.md の下書きも合わせる。
 */
export type ShopInfo = { address: string; owner: string; contact: string; since: string }
type Env = Partial<Record<'VITE_CLUB_ADDRESS' | 'VITE_CLUB_OWNER' | 'VITE_CLUB_CONTACT' | 'VITE_CLUB_TERMS_SINCE', string>>

/** 日付として本当にあるか（2027-02-30 のような日は、まちがい） */
function realDay(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

/** 4 つそろっていれば、お店のこと。1 つでも欠けていたら null（お約束は出さない） */
export function shopInfoOf(env: Env): ShopInfo | null {
  const address = env.VITE_CLUB_ADDRESS?.trim() ?? '', owner = env.VITE_CLUB_OWNER?.trim() ?? ''
  const contact = env.VITE_CLUB_CONTACT?.trim() ?? '', since = env.VITE_CLUB_TERMS_SINCE?.trim() ?? ''
  if (!address || !owner || !contact || !realDay(since)) return null
  return { address, owner, contact, since }
}

/** 問い合わせ先を押せるようにする先。メールアドレスと https のアドレスだけ（ほかは、字のまま出す） */
export function contactHref(contact: string): string | null {
  if (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(contact)) return `mailto:${contact}`
  if (/^https:\/\/[^\s<>"']+$/.test(contact)) return contact
  return null
}

/** 「2027 年 4 月 1 日から」 */
export function sinceLabel(since: string): string {
  const [y, m, d] = since.split('-').map(Number)
  return `${y} 年 ${m} 月 ${d} 日から`
}

export const SHOP_INFO: ShopInfo | null = shopInfoOf(import.meta.env)

/** お約束の本文。上から順に出す */
export const TERMS: { title: string; lines: string[] }[] = [
  {
    title: '受け取るもの',
    lines: [
      'LINE の名前（会員証の呼び名に使います）と、同じ人だと分かるための番号',
      'お店に来た日（スタンプ。押した時刻も）と、ごほうびを受け取った日',
      'LaRa のお店で遊んだ記録（貝がら・家具・つかまえた魚・えらんだ友だちなど）と、「食べたよ」を押した品',
      'スマホを持たないお子さんの呼び名と、その子の「食べたよ」・えらんだ友だち（おうちの人が入れたときだけ。本名でなくてかまいません。誕生日や年は、受け取りません）',
      '「お店の友だち」でつながった相手（だれとだれが友だちか、だけ。お店で、合言葉でつないだときだけ）',
      'メールアドレス・電話番号・LINE のトーク・LINE の友だちの一覧は、受け取りません',
    ],
  },
  {
    title: '使いみち',
    lines: [
      '会員証とスタンプ、アプリの中の遊びのためだけに使います。ほかの会社に売ったり、渡したりしません',
      'お店の画面に出るのは、呼び名・会員番号・来た日・ごほうびを渡した日です。遊んだ記録は、お店の画面には出ません',
      '「食べたよ」は、「何家族が食べたか」の数だけが、お店の画面に出ます（さいきん 90 日の分。5 家族より少ない品は出しません）。だれが・いつ食べたかは、出ません',
      '来た日とスタンプを押した時刻、「食べたよ」は、名前なしの数（曜日ごと・時間ごとの来店の数、また来てくれた家族の数、分け方ごとの家族の数など）にまとめて、お店づくりの参考にします。まとめた数に、呼び名や会員番号は入りません',
      '設定の「お店の人に教える」をオンにした人の分だけ、会員証を読んでもらった日に、その人のよく食べる品（3 つまで）が、お店の画面に出ます。日付や回数は、出ません。お子さんの分は、おうちの人がオンにしたときだけ、呼び名といっしょに出ます。はじめは、オフです',
      '「家族のカード」でつながった人には、おたがいの呼び名・会員番号と、家族のだれかが来た日が見えます。LaRa のお店で遊んだ記録も、家族でいっしょになります（「食べたよ」と、えらんだ友だちは、ひとりずつのままです）。いつでもぬけられます',
      'スマホを持たないお子さんの呼び名・「食べたよ」・えらんだ友だちは、入れた人と、「家族のカード」でつながった人に見えます。お店の画面には出ません（「食べたよ」は、上のとおり、家族の数に入るだけです。「お店の人に教える」をオンにした子の分は、上のとおりです）',
      '「お店の友だち」でつながった人には、おたがいの呼び名だけが見えます（お子さんの友だちには、お子さんの呼び名だけ）。会員番号・来た日・「食べたよ」は、見えません。お子さんの友だちは、入れた人と、「家族のカード」でつながった人にも見えます。だれとだれが友だちかは、お店の画面には出ません',
      'データは、Supabase というサービスに預けています',
    ],
  },
  {
    title: '見る・直す・消す',
    lines: [
      '呼び名は、設定で直せます',
      '「お店の人に教える」は、設定でいつでもオフにできます（オフにすると、すぐ、お店の画面に出なくなります）',
      'お子さんの呼び名は、「家族のカード」のページで直せます・消せます（消すと、その子の「食べたよ」と、えらんだ友だちも消えます）',
      '「お店の友だち」は、そのページでいつでもはずせます（相手には知らせません。相手の画面からも消えます）。退会すると、友だちのつながりも消えます',
      '「退会する」を押すと、会員証・スタンプ・遊んだ記録が全部消えます（自分が入れたお子さんの呼び名・「食べたよ」・えらんだ友だちも、いっしょに消えます）',
      '中身を知りたいとき・こまったときは、下の問い合わせ先まで',
    ],
  },
  {
    title: 'お子さんへ',
    lines: ['会員になるときは、おうちの人といっしょに登録してね'],
  },
]

/**
 * お客さんが LaRa と話せるようになったときに足す分（スイッチ CLUB_TALK が入っているときだけ出す。まだ始めていないことは、書かない）。
 * 「だれにも知らせない」は、店主の決めたこと（2026-12-24）。決まりが変わったら、ここも変える。
 * 出す前に、専門の人に見てもらう（外国の会社へ送ることの書き方も。docs/opening-todo.md）
 */
export const TALK_TERMS: { title: string; lines: string[] } = {
  title: 'LaRa とのお話',
  lines: [
    'LaRa は AI です。まちがえることもあります。体・アレルギー・薬・お金のことは、LaRa の言葉で決めないでください',
    '話した言葉は、返事を作るために、AI の会社（アメリカの Anthropic）に送ります。向こうで 30 日間、保管されます',
    '話の中身は、お店のデータベースには残しません。お店の人も読めません。残すのは、話した回数と、かかった費用の合計だけです',
    'アプリから、おうちの人やお店に知らせることはありません。つらい話のときは、まわりの大人に話すようにすすめて、電話できるところを案内します',
    'LaRa は、聞きまちがえることも、気づかないこともあります。見守りのサービスではありません',
    '名前（名字）・住んでいる所・学校の名前は、書かないでください',
    'いちばんの友だちに LuRu をえらんだときは、LuRu が答えます。上のことは、LuRu でも同じです',
  ],
}

/** 画面に出すお約束。会話を始めていれば、「使いみち」のあとに会話の分を足す */
export function termsOf(talk: boolean): { title: string; lines: string[] }[] {
  if (!talk) return TERMS
  const at = TERMS.findIndex((t) => t.title === '使いみち') + 1
  return [...TERMS.slice(0, at), TALK_TERMS, ...TERMS.slice(at)]
}
