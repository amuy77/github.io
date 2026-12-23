import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { MEMORY_CHARS, MEMORY_MAX } from '../../../supabase/functions/_shared/laraMemory'

// LaRa が家族のことを知りたがる: 「あまいのとしょっぱいの、どっちがすき？」。ひと押しで答えると、覚える（Claude は呼ばない。0 円）。
//  - 覚えたことは lara_memories へ。相談の返事にも、毎日の新しいひとりごとにも使われる（だから、答えるほど LaRa のことばが変わっていく）
//  - 1 問ごとに 1 件ふやすと、覚えられる数がすぐいっぱいになるので、「ゆうまのこと: ◯◯・◯◯」と 1 件にまとめて足していく
//  - 義務にしない: 1 日 1 問まで。答えなくても、「ひみつ」でもいい
//  - 答えたことは、次の日からひとりごとに出てくる。もう 1 人の家族には「彩加はね」「甘いもの派なんだって」と教える（LaRa は 1 匹の家族なので）

export interface QuizChoice {
  /** ボタンの言葉 */
  label: string
  /** 覚えること（「{you}のこと: 」のうしろに並ぶ） */
  note: string
  /** 答えたときの LaRa の返事 */
  reply: string
  /** 次の日からの、本人へのひとりごと（覚えていることが伝わるように） */
  later: string
}
export interface Quiz { id: string; ask: string; known: RegExp; choices: QuizChoice[] }

const c = (label: string, note: string, reply: string, later: string): QuizChoice => ({ label, note, reply, later })
/** {you} は、いま話している家族の呼び名。known は、もう知っているとみなす言葉（会話で覚えていたら聞かない。ほかの問いの答えとは重ならないように: quiz.test.ts） */
export const QUIZZES: Quiz[] = [
  { id: 'taste', ask: 'ねえ、あまいのとしょっぱいの、どっちがすき？', known: /甘いもの|しょっぱい|甘党/, choices: [
    c('あまいの', '甘いもの派', 'LaRa もだよ。…おやつ、わけっこね', 'あまいにおいがしたから、{you}をよびにきたの'),
    c('しょっぱいの', 'しょっぱいもの派', 'おせんべい派だ。ぽりぽり', 'おせんべい、{you}のぶん、とっといたよ'),
    c('どっちも', '甘いものもしょっぱいものも好き', 'ずるい。…でも、わかるの', 'あまい、しょっぱい、あまい。{you}ごっこなの')] },
  { id: 'coffee', ask: 'コーヒーって、どんなのがすき？', known: /深煎り|浅煎り|中煎り|ラテ|コーヒーが好き/, choices: [
    c('にがいの', '苦めのコーヒーが好き', 'おとなだ…。LaRa は、においだけでいいの', 'にがいコーヒーのにおい。{you}のにおいだね'),
    c('すっきり', '酸味のあるすっきりしたコーヒーが好き', 'くだものみたいなの、あるよね', 'すっきりコーヒー、{you}がすきなやつだ'),
    c('ミルク入り', 'ミルクの入ったコーヒーが好き', 'まろやか派。ひげ、しろくなるよ', 'ミルク、あわあわにしたら、{you}よろこぶかな')] },
  { id: 'clock', ask: '{you}って、朝と夜、どっちが元気？', known: /朝型|夜型/, choices: [
    c('朝', '朝型', 'じゃあ、朝いちばんのお日さま係だね', '朝の{you}、きらきらしてるよね'),
    c('夜', '夜型', 'LaRa とおなじ…って言いたいけど、ねちゃうの', '夜の{you}、なんだか楽しそうなの'),
    c('ねむい', 'いつも眠い', 'なかまだ。いっしょに、ごろんしよ', '{you}、いまもねむい？ LaRa はねむいよ')] },
  { id: 'season', ask: '春夏秋冬だと、いつがすき？', known: /(春|(?<!日向)夏|秋|冬)が(いちばん)?好き/, choices: [
    c('春', '春が好き', 'お花、かぞえるのがいそがしい季節だね', '春になったら、{you}とお花見するの'),
    c('夏', '夏が好き', 'かき氷。…かき氷。…かき氷', '夏の海、{you}といっしょに見たいな'),
    c('秋', '秋が好き', 'おいもの季節だ。ほくほく', 'おいもやけたら、{you}にはんぶんあげるね'),
    c('冬', '冬が好き', 'くっつくと、あったかいもんね', 'さむい日は、{you}のとなりがいいの')] },
  { id: 'place', ask: 'いくなら、海と山、どっちがいい？', known: /(海|山)(派|が好き)/, choices: [
    c('海', '海派', 'ここ、海のとなりだよ。よかったね', '波の音、{you}もすきなんだよね'),
    c('山', '山派', 'やっほー、ってするんだよね。したいな', 'いつか、{you}と山でやっほーするの')] },
  { id: 'pet', ask: 'ねこ派？ いぬ派？ …それとも？', known: /ねこ派|猫派|いぬ派|犬派/, choices: [
    c('ねこ', 'ねこ派', 'LaRa、耳がねこっぽいって言われるの', 'にゃあ。…{you}、いまの LaRa だよ'),
    c('いぬ', 'いぬ派', 'しっぽなら、LaRa もふれるよ。ほら', 'わん。…{you}、いまの LaRa だよ'),
    c('LaRa', 'ねこでもいぬでもなく LaRa 派', 'えっ。…もう一回、言って？', '{you}は LaRa 派なの。えへへ')] },
  { id: 'cake', ask: 'ケーキ、ひとつえらぶなら、どれ？', known: /ケーキ/, choices: [
    c('チョコ', 'ケーキはチョコ系が好き', 'ほっぺに、チョコつけるタイプだ', 'チョコのとこ、{you}にゆずってもいいよ'),
    c('くだもの', 'ケーキはくだもの系が好き', 'てっぺんのいちご、どうする派？', 'いちごのてっぺん、{you}のだから見てるだけ'),
    c('チーズ', 'ケーキはチーズ系が好き', 'しっとりだ。…おなかすいた', 'チーズケーキの夢みたの。{you}もいたよ')] },
  { id: 'pudding', ask: 'プリンは、かためと、とろとろ、どっち？', known: /プリン/, choices: [
    c('かため', 'プリンは固めが好き', 'ぷるん、じゃなくて、どん。だね', 'どん、としたプリン。{you}のだ'),
    c('とろとろ', 'プリンはとろとろが好き', 'のめちゃうやつだ', 'とろとろプリン、{you}にはスプーンいらないね')] },
  { id: 'spicy', ask: 'からいのって、へいき？', known: /辛い|辛口|から党/, choices: [
    c('すき', '辛いものが好き', 'つよい…。LaRa、にげる準備するね', '{you}、からいの食べても、火ふかないの'),
    c('ちょっとなら', '辛いものは少しなら平気', 'ちょっとの、ちょっとって、どれくらい？', 'からいの、{you}にはちょっとだけだよ'),
    c('にがて', '辛いものが苦手', 'なかま。お水、ふたつね', 'からいのは、{you}と LaRa はパスなの')] },
  { id: 'holiday', ask: 'おやすみの日は、なにしたい？', known: /休みの日|休日/, choices: [
    c('おでかけ', '休みの日は出かけたい', 'おべんとう、もった？ LaRa ももった？', 'つぎのおでかけ、{you}のかばんに入るね'),
    c('おうち', '休みの日は家でのんびりしたい', 'ごろごろの達人だ。でしいりします', '{you}とごろごろする日、まだかな'),
    c('食べ歩き', '休みの日は食べ歩きしたい', 'それ、おしごと？ あそび？ どっちも？', 'おいしいお店、{you}とさがしにいくの')] },
  { id: 'fruit', ask: 'くだもの、いちばんは、どれ？', known: /くだものは|(日向夏|マンゴー|いちご)が(いちばん)?好き/, choices: [
    c('日向夏', 'くだものは日向夏が好き', 'しろいとこも、おいしいんだよね', '日向夏のにおい。{you}、いた？'),
    c('マンゴー', 'くだものはマンゴーが好き', 'お日さまの味だ…', 'マンゴーみたいな夕やけ。{you}に見せたいな'),
    c('いちご', 'くだものはいちごが好き', 'へたのぼうし、かわいいよね', 'いちごのへた、{you}のぼうしにする？')] },
  { id: 'breakfast', ask: '朝ごはん、なに食べる？', known: /朝ごはん|朝食/, choices: [
    c('パン', '朝ごはんはパン派', 'カモメに、とられないようにね', 'パンやけたよ。…って、{you}に言いたいの'),
    c('ごはん', '朝ごはんはごはん派', 'おみそしるの湯気、すきだよ', 'ほかほかごはん。{you}の朝のにおい'),
    c('ぬいちゃう', '朝ごはんは食べないことが多い', 'えっ。…おなか、鳴らない？', '{you}、きょうは朝ごはん、食べた？')] },
  { id: 'texture', ask: 'さくさくと、もちもち、とろとろ。どれ？', known: /さくさく|もちもち/, choices: [
    c('さくさく', 'さくさくの食感が好き', 'いい音するやつだ。さく。さく', 'さくさくの音。{you}、どこかで食べてる？'),
    c('もちもち', 'もちもちの食感が好き', 'LaRa のほっぺも、もちもちだよ', 'もちもちは、{you}と LaRa のほっぺなの'),
    c('とろとろ', 'とろとろの食感が好き', 'とろけるの、とくいだよ', 'とろとろのもの見ると、{you}思い出すの')] },
  { id: 'bread', ask: 'パンは、かためと、ふわふわ、どっち？', known: /パンは|ハード系/, choices: [
    c('かため', 'パンはハード系が好き', 'ばりって音、すきそう', 'ばりばりのパン、{you}ならかてるね'),
    c('ふわふわ', 'パンはふわふわが好き', 'まくらにしても、いいよね', 'ふわふわパンで、{you}とおひるねしたいな')] },
  { id: 'job', ask: 'お店のしごとで、いちばんすきなのは？', known: /お店の仕事では/, choices: [
    c('つくる', 'お店の仕事では作るのがいちばん好き', '手、いいにおいするもんね', '作ってるときの{you}、かっこいいの'),
    c('おもてなし', 'お店の仕事ではおもてなしがいちばん好き', 'いらっしゃいませ、LaRa にもやって？', '{you}のいらっしゃいませ、すきだな'),
    c('考える', 'お店の仕事では考えるのがいちばん好き', 'うーん、の顔、LaRa まねできるよ', '{you}、また、うーんの顔してる？')] },
  { id: 'dream', ask: 'お店で、いちばんたのしみなのって、なに？', known: /楽しみ/, choices: [
    c('お客さんの顔', 'お店でいちばん楽しみなのはお客さんの笑顔', 'LaRa も、ならんでお出むかえするね', 'お客さんのえがお、{you}とかぞえるの'),
    c('新しいお菓子', 'お店でいちばん楽しみなのは新しいお菓子', 'あじみ係、ここにいるよ', '新しいお菓子、{you}の頭の中にあるんだって'),
    c('家族ではたらく', 'お店でいちばん楽しみなのは家族で働くこと', '…LaRa も、家族だよ？', '{you}とはたらくの。LaRa、かんばん係')] },
  { id: 'ice', ask: 'アイス、なに味にする？', known: /アイス/, choices: [
    c('バニラ', 'アイスはバニラが好き', 'まっしろ。くもの味だね', 'くも見てたら、{you}のバニラに見えたの'),
    c('チョコ', 'アイスはチョコが好き', '夜の色だ。…ぺろ', 'チョコアイス、{you}よりさきにとけちゃう'),
    c('さっぱり', 'アイスはさっぱり系が好き', 'しゃりしゃり。波の音みたい', 'しゃりしゃりのアイス、{you}とはんぶんこ')] },
  { id: 'rain', ask: '雨の日って、すき？', known: /雨の日/, choices: [
    c('すき', '雨の日が好き', '屋根の音、いっしょにきこ', '雨ふったら、{you}、うれしい？'),
    c('にがて', '雨の日は苦手', 'じゃあ LaRa が、てるてるぼうずになるね', '晴れますように。{you}のぶんもね')] },
  { id: 'sleepy', ask: 'ねむいとき、どうする？', known: /眠いとき|眠いと/, choices: [
    c('ねる', '眠いときはすなおに寝る', 'えらい。それが、いちばんえらい', '{you}、ねむくなったら、LaRa のとなりね'),
    c('コーヒー', '眠いときはコーヒーを飲む', 'においだけで、おきちゃうね', '{you}のコーヒー、ねむけとたたかってるの'),
    c('がまん', '眠いときはがまんする', 'がんばりやさんだ。…ちょっとだけ、ねよ？', '{you}、がまんしてない？ ねてもいいよ')] },
  { id: 'mint', ask: 'チョコミントって、すき？', known: /ミント/, choices: [
    c('すき', 'チョコミントが好き', 'すーっとするやつだ。すー', 'すーっとする風。{you}の、チョコミントだ'),
    c('にがて', 'チョコミントは苦手', 'はみがきの味、って言うひと？', 'ミントの葉っぱ、{you}には見せないでおくね')] },
  { id: 'herb', ask: 'パクチーって、食べられる？', known: /パクチー/, choices: [
    c('すき', 'パクチーが好き', 'もりもりの森だね', 'パクチーの森で、{you}をさがしたの'),
    c('にがて', 'パクチーは苦手', 'LaRa も、くんくんして、にげたの', 'パクチーきたら、{you}とにげるの')] },
  { id: 'drink', ask: 'コーヒーじゃないなら、なに飲む？', known: /お茶|紅茶|ジュース/, choices: [
    c('お茶', 'コーヒー以外ならお茶が好き', 'ずずー。…しずかだね', 'お茶いれたら、{you}よぶね'),
    c('紅茶', 'コーヒー以外なら紅茶が好き', 'こゆび、たてる派？', '紅茶の色、{you}の夕がたの色だね'),
    c('ジュース', 'コーヒー以外ならジュースが好き', 'ストロー、2 本さそ', 'ジュース、{you}のとなりで飲みたいな')] },
]
/** 「ひみつ」と言われたとき */
export const SECRET_LABEL = 'ひみつ'

/** 聞いた記録（この端末だけ）。day: 最後に聞いた日・a: 答えた日（「ひみつ」と、元に戻したものも。もう聞かない） */
export interface QuizBook { day: string; a: Record<string, string> }
export const QUIZ_KEY = 'lara.talk.quiz'
export function readQuiz(): QuizBook {
  try {
    const v = JSON.parse(localStorage.getItem(QUIZ_KEY) ?? 'null') as Partial<QuizBook> | null
    return { day: typeof v?.day === 'string' ? v.day : '', a: Object.fromEntries(Object.entries(v?.a && typeof v.a === 'object' ? v.a : {}).filter(([, x]) => typeof x === 'string')) }
  } catch { return { day: '', a: {} } }
}
const write = (b: QuizBook) => { try { localStorage.setItem(QUIZ_KEY, JSON.stringify(b)) } catch { /* 覚えられなくても、また聞くだけ */ } }
/** 今日の 1 問を聞いた */
export const noteQuizAsked = (day: string) => write({ ...readQuiz(), day })
export function noteQuizAnswer(id: string, day: string) { const b = readQuiz(); write({ ...b, a: { ...b.a, [id]: day } }) }

const fill = (s: string, you: string) => s.replaceAll('{you}', you)
export const quizText = (q: Quiz, you: string) => fill(q.ask, you)
const headOf = (you: string) => `${you}のこと: `

/** 次に聞くこと。もう答えたもの・会話で知っていることは聞かない。覚えられる数がいっぱいに近いときも聞かない */
export function pickQuiz(book: QuizBook, day: string, you: string, rows: readonly LaraMemoryRow[], r: () => number = Math.random): Quiz | null {
  if (!you || book.day === day || rows.length > MEMORY_MAX - 30) return null
  const mine = rows.filter((m) => m.kind === 'person' && m.text.includes(you)).flatMap((m) => m.text.replace(headOf(you), '').split('・'))
  const left = QUIZZES.filter((q) => !book.a[q.id] && !mine.some((t) => q.known.test(t) || q.choices.some((x) => t === x.note)))
  return left[Math.floor(r() * left.length)] ?? null
}

/** 覚え方: 「{you}のこと: 」の 1 件にまとめて足す（id の行を text に書きかえる）。長くなりすぎるなら、新しい 1 件 */
export function noteInto(rows: readonly LaraMemoryRow[], you: string, note: string): { id?: string; before?: string; text: string } {
  const head = headOf(you)
  const row = rows.find((m) => m.kind === 'person' && m.text.startsWith(head) && [...m.text].length + [...note].length + 1 <= MEMORY_CHARS)
  return row ? { id: row.id, before: row.text, text: `${row.text}・${note}` } : { text: head + note }
}

/** ほかの家族のことを教える言い方（「甘いもの派なんだって」「いつも眠いんだって」） */
const heard = (note: string) => `${note}${/[いるむ]$/.test(note) ? '' : 'な'}んだって`
const SAY_MAX = 22

/**
 * 覚えていることから作る、ひとりごと。いま話している人（you）のことは本人に、ほかの家族（others）のことは「彩加はね」と教える。
 * 覚えたこと（lara_memories）から毎回作るので、「忘れる」と言わなくなる。今日答えたばかりのことは、まだ言わない
 */
export function knownLines(rows: readonly LaraMemoryRow[], you: string, others: readonly string[], book: QuizBook, day: string): string[][] {
  const notesOf = (name: string) => rows.filter((m) => m.kind === 'person' && m.text.startsWith(headOf(name))).flatMap((m) => m.text.slice(headOf(name).length).split('・'))
  const mine = you ? notesOf(you).flatMap((n) => QUIZZES.flatMap((q) => (book.a[q.id] === day ? [] : q.choices.filter((x) => x.note === n).map((x) => [fill(x.later, you)])))) : []
  const theirs = others.filter((o) => o && o !== you).flatMap((o) => notesOf(o).filter((n) => QUIZZES.some((q) => q.choices.some((x) => x.note === n)) && [...heard(n)].length <= SAY_MAX).map((n) => [`${o}はね`, heard(n)]))
  return [...mine, ...theirs]
}
