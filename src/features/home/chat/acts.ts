import { LARA_ACTS as TALK_ACTS, type LaraAct as TalkAct } from '../../../../supabase/functions/_shared/laraActs'

/**
 * さそわれたら、LaRa が本当に始めること。farm・lookout・isle・hide は、アプリの中だけのさそい（「はたけに行こう」「見はらし台に行こう」「小島に行こう」「かくれんぼしよう」は、いつも端末で分かる）。
 * サーバーの LaRa には送らない: ためた返事の表（lara_replies の act）が、この名前を知らないので
 */
export const LARA_ACTS = { ...TALK_ACTS, farm: 'はたけに行って、やさいを見る', lookout: '見はらし台で、ぼうえんきょうをのぞく', isle: '小島で、たからさがしをする', hide: 'かくれんぼをする' } as const
export type LaraAct = TalkAct | 'farm' | 'lookout' | 'isle' | 'hide'

/** さそっている・頼んでいる言い方（「昨日、釣りしたよ」「釣りって楽しい？」では始めない） */
const INVITE = /(しよ|やろ|行こ|いこ|遊ぼ|あそぼ|見よ|みよ|拾お|ひろお|探そ|さがそ|出よ|でよ|帰ろ|かえろ|戻ろ|もどろ|入ろ|はいろ|おどろ|踊ろ|呼ぼ|よぼ|まこ|のぞこ|のぼろ|登ろ|ほろ|掘ろ|わたろ|渡ろ)(う|っ|ー|〜)?(か|よ|ね|な)?$|((釣り|つり|ダンス|さんぽ|散歩)して|行って|いって|戻って|もどって|帰って|かえって|入って|はいって|踊って|おどって|のぞいて|拾って|ひろって|探して|さがして|呼んで|よんで|けって|蹴って|ころがして|転がして|来て|きて|見せて|みせて)(よ|ね|ほしい|欲しい|くれる|ください|みて)?$|(し|行き|いき|見|み|あそび|遊び|拾い|ひろい|会い|あい|おどり|踊り|のぞき|のぼり|登り)たい(な|なあ|なー|ね|よ)?$/

/** 何にさそっているか。上から順に見る（「外で釣りしよう」は釣り） */
const TOPICS: [LaraAct, RegExp][] = [
  ['hide', /かくれんぼ|隠れんぼ|かくれよ|隠れよ/],
  ['fish', /釣り|つり(しよ|やろ|行|い|し|を|に)|魚(釣|つ)/],
  ['ball', /ボール|ぼーる|サッカー|さっかー|ラリー/],
  ['friend', /luru|ルル|るる/],
  ['sky', /夜空|星|花火|月(を|が)?(見|み)|流れ星/],
  ['isle', /小島|こじま|(たから|宝)(さがし|探し)|あなほり|穴掘り|ほろう|掘ろう/],
  ['treasure', /たからもの|宝物|宝探し|たからさがし|貝(がら|殻)?.{0,3}(拾|ひろ|探|さが)/],
  ['dance', /踊|おど[りろっ]|ダンス/],
  ['inside', /(お店|おみせ|中|なか|家|おうち)(の中)?(に|へ)?(戻|もど|帰|かえ|入|はい)/],
  ['lookout', /見(は|晴)らし|みはらし|ぼうえんきょう|望遠鏡|丘|おか(に|へ)(のぼ|登|行|い)/],
  ['farm', /はたけ|畑|(たね|種)(まき|をま)|水やり/],
  ['outside', /外|そと|浜辺|砂浜|海|庭|テラス|さんぽ|散歩/],
]

/**
 * 話しかけた言葉が「いっしょに◯◯しよう」なら、することの名前。いまできないこと（can に無いもの）や、さそいに見えないものは null
 * （null なら、いつもの返事へ。言い回しがもっと自由なさそいは、Claude が <do> で答える）
 */
export function inviteOf(input: string, can: readonly LaraAct[]): LaraAct | null {
  const t = input.trim().toLowerCase().normalize('NFKC').replace(/[\s\p{P}\p{S}]+/gu, '')
  if (!t || t.length > 20 || !INVITE.test(t)) return null
  // 小島は、いま行けるときだけ（きょうの分をぜんぶ見つけたあとの「たからさがししよう」は、浜辺のたからもの）
  const hit = TOPICS.find(([a, re]) => re.test(t) && (a !== 'isle' || can.includes('isle')))?.[0]
  // ただの「あそぼう」は、外にいればそのまま遊べることへ、お店の中なら外へ
  const act = hit ?? (/^(lara|ララ|らら)?(ちゃん)?(いっしょに|一緒に|なにか|何か)?(遊ぼ|あそぼ|遊びたい|あそびたい)/.test(t) ? (['outside', 'treasure', 'fish'] as const).find((a) => can.includes(a)) : undefined)
  return act && can.includes(act) ? act : null
}

/** すぐ送れる言葉。時間帯のあいさつ → いまいっしょにできること → いつものお願い、の順 */
export function suggestions(hour: number, can: readonly LaraAct[]): string[] {
  const greet = hour < 4 ? 'おやすみ' : hour < 11 ? 'おはよう' : hour < 17 ? '今なにしてたの？' : hour < 22 ? 'おつかれさま' : 'おやすみ'
  // 外にいるときの「お店に戻ろう」は、いつも選べるように先頭に（ほかにできることが多いと、4 つまでに入らない）
  const play: [LaraAct, string][] = [['inside', 'お店に戻ろう'], ['outside', '外で遊ぼう'], ['ball', 'ボールで遊ぼう'], ['sky', '夜空を見よう'], ['hide', 'かくれんぼしよう'], ['fish', '釣りしよう'], ['treasure', 'たからもの探そう'], ['farm', 'はたけに行こう'], ['lookout', '見はらし台に行こう'], ['isle', '小島に行こう'], ['friend', 'LuRu を呼んで'], ['dance', 'おどって']]
  return [greet, ...play.filter(([a]) => can.includes(a)).slice(0, 4).map(([, s]) => s), '今日の予定は？', '今日なにしよう？', '確認待ちある？', 'おすすめ教えて', 'ネタちょうだい', '相談したい']
}
