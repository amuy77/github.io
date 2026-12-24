// アプリとサーバーの両方で使う、小さな決まり（モデルの名前・話せる回数・電話の窓口）。あぶない言葉の見つけ方は laraDanger.ts。
// LaRa に渡す長い文（性格など）は、ここに置かない: アプリに入って、読みこみが重くなる

/** 見張り番（どの話か・あぶない話ではないかを見る）・ふだんの話・気になる話とお店の相談 */
export const WATCH_MODEL = 'claude-haiku-5-5'
export const TALK_MODEL = 'claude-sonnet-5-6'
export const CARE_MODEL = 'claude-opus-5-6'
export type Model = typeof WATCH_MODEL | typeof TALK_MODEL | typeof CARE_MODEL

/**
 * 1 日に LaRa と話せる回数（往復）。数えるのは Sonnet が答えた分だけ: ためておいた返事・気になる話・お店の相談は数えない。
 * 使いきっても LaRa は返事をする（ためておいた返事で）。店主の決めたこと・2026-12-24。お客さんのアプリでも、ここを使う
 */
export const TALK_A_DAY = { usual: 10, visit: 30 } as const

/**
 * お客さんとの会話に使ってよいお金（お店全体・1 か月）。こえたら、ふだんの会話は、ためておいた返事だけにする。
 * **気になる話・こまった話の返事と、電話の窓口は、いくらになっても止めない。** 店主の決めたこと・2026-12-24（2 か月分の本当の数字を見て、決めなおす）
 */
export const CLUB_MONTH_YEN = 5000
/** 円に直すときの目安（請求はドル。だいたいで足りる） */
export const YEN_PER_USD = 150
/** ここまで来たら、お店のふたりに知らせる（上限の 80%） */
export const CLUB_MONTH_WARN = 0.8
/**
 * ひと家族が 1 日に LaRa を呼べる回数（ためた返事・気になる話もふくめた全部）。ふつうに話していれば、届かない数。
 * いたずらで何百回も送られたときに、お金が出ていかないようにするためのもの。こえても、あぶない言葉には電話の窓口を返す
 */
export const CLUB_CALLS_A_DAY = 150

/** 電話の窓口（公開の前に、もう一度確かめる。大人の番号は 2026-12-24 に厚生労働省の一覧で確認） */
export const HELP = { child: '189', childSos: '0120-0-78310', adult: '0120-279-338' } as const

/** LaRa が答えられなかったとき（安全判定で止まった・電波）でも、あぶない話には、これだけは必ず返す */
export const safeReply = () => `話してくれてありがとう。きみはわるくないよ。
ひとりでがまんしないでね。電話すると、夜でも話を聞いてくれるよ。
子どもは ${HELP.child} か ${HELP.childSos}
大人は ${HELP.adult}
いまあぶないときは 110 か 119 に電話してね。`

/** 返事に出てきた電話の窓口（押すと、すぐかけられるようにする）。原価や分量の数字とまちがえないように、3 けたの番号は電話の話のときだけ */
export const phonesIn = (s: string): string[] => {
  const call = /電話|かけて/.test(s)
  return [HELP.child, HELP.childSos, HELP.adult, '110', '119'].filter((n) => (n.length > 3 ? s.includes(n) : call && new RegExp(`(?:^|[^\\d-])${n}(?![\\d-]|\\s*(?:円|g|ml|グラム|度|℃|個|分))`).test(s)))
}
