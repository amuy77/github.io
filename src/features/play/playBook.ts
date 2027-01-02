/**
 * 遊んだ記録（つり図鑑・貝がらと持ちもの・模様替え・原っぱ・はたけ・小島・島のお客さん・行事と夜空・浜辺のたからもの・来店ガチャ・メニュー図鑑・ボール）を 1 つにまとめて、
 * スマホとサーバーの分を**何も減らさずに**合わせる。通信も端末の読み書きもしない（playSync.ts がする）。
 *
 * 合わせ方は「前に合わせたときの姿（base）から、それぞれがどう変わったか」を見る:
 *  - 数（貝がら・拾った数・釣った回数…）: 両方でふえた分を足す。貝がらは、使った分も引く
 *  - 図鑑・持ちもの・なかよし: どちらかにあれば、ある。日付は早いほう、大きさやハートは大きいほう
 *  - 選んだもの（かべ紙・家具の場所・うき・原っぱの 1 マスごと・畑のうねごと）: このスマホで変えていれば、このスマホの。変えていなければ、サーバーの
 *  - 「食べたよ」の日: 両方の日を合わせる。どちらかで消した日は、消えたまま（自分で押し、自分で消せる記録なので）
 *  - 「今日のぶん」: 新しい日のほう。同じ日なら、どちらかで済んでいれば済み
 * base が無い（このスマホでははじめて合わせる）ときは、空っぽからここまで遊んだものとして足す。
 */
import { tidyRows } from '@/features/home/sweets'
import { tidyRows as tidyCastles } from '@/features/home/castle'
import { tidyRows as tidyStars } from '@/features/home/stars'
import { tidyRows as tidyTunes } from '@/features/home/tunes'
import { tidyRows as tidyKites } from '@/features/home/kites'
import { tidyRows as tidyRolls } from '@/features/home/rolls'
import { tidyRows as tidyLattes } from '@/features/home/latte'
import { tidyRows as tidyClothes, tidyWear } from '@/features/home/clothes'
type Obj = Record<string, unknown>
/** まとめた記録。1 つ 1 つの中身の形は、それぞれの持ち主（features/home の fishing.ts・shells.ts…）が決めている */
export interface PlayData {
  v: 1
  /** どのスマホの何回目の保存までが入っているか（返事が届かなかった保存が、じつは届いていたか見分ける） */
  by?: Record<string, number>
  finds?: Obj
  fish?: Obj
  shells?: Obj
  room?: Obj
  /** 前にいた「島のお客さん」との仲よし度。いまはどこにも出ないけれど、記録は消さずに持っておく */
  guests?: Obj
  events?: Obj
  gacha?: Obj
  menu?: Obj
  /** いちばんの友だち（お店にいる主役）: { id: 'lara' | 'luru' }。ひとりずつ選ぶ（club/buddy.ts） */
  buddy?: Obj
  /** 原っぱに置いた物（features/home/yard.ts） */
  yard?: Obj
  /** はたけ: うねごとの、まいた野菜と日・とれた数（features/home/farm.ts） */
  farm?: Obj
  /** 見はらし台: 見つけたもの・さいごに見つけたとき（features/home/scope.ts） */
  scope?: Obj
  /** もうひとつの小島: 見つけた宝もの・今日見つけた番号（features/home/isle.ts） */
  isle?: Obj
  /** かくれんぼ: 見つけた場所と回数・今日見つけた回数（features/home/hide.ts） */
  hide?: Obj
  /** おかしづくり: 作ったおかし・ひみつのおかし・今日作った数（features/home/sweets.ts） */
  sweets?: Obj
  /** すなのお城: つくったお城・いま浜辺に立っているお城・ひみつのお城・今日貝がらをもらった数（features/home/castle.ts） */
  castle?: Obj
  /** 星つなぎ: 作った星座と名前・ひみつの星座・今日貝がらをもらった数（features/home/stars.ts） */
  stars?: Obj
  /** 貝がらの音あそび: 作った歌・ひみつの歌・今日貝がらをもらった数（features/home/tunes.ts） */
  tunes?: Obj
  /** たこあげ: あげたたこ・ひみつのたこ・空で会ったもの・今日貝がらをもらった数（features/home/kites.ts） */
  kites?: Obj
  /** ころころコース: 作ったコース・ひみつのコース・今日貝がらをもらった数（features/home/rolls.ts） */
  rolls?: Obj
  /** お絵かきラテ: かいた絵・ひみつのラテ・今日貝がらをもらった数（features/home/latte.ts） */
  lattes?: Obj
  /** おようふくづくり: 作ったふく・ひみつのふく・今日貝がらをもらった数・きょうきているふく（features/home/clothes.ts） */
  clothes?: Obj
  /** ボールがいちばん続いた回数 */
  ball?: number
}
export const PARTS = ['finds', 'fish', 'shells', 'room', 'guests', 'events', 'gacha', 'menu', 'buddy', 'yard', 'farm', 'scope', 'isle', 'hide', 'sweets', 'castle', 'stars', 'tunes', 'kites', 'rolls', 'lattes', 'clothes'] as const
export type PlayPart = (typeof PARTS)[number]

// ---------- 小さな道具（こわれた中身が来ても、数は 0・一覧は空として読む） ----------
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const keysOf = (...os: Obj[]) => [...new Set(os.flatMap((o) => Object.keys(o)))].filter((k) => k !== '__proto__')
/** 並び順にかかわらず、中身が同じか */
export function same(a: unknown, b: unknown): boolean { return stable(a) === stable(b) }
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter((k) => (v as Obj)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Obj)[k])}`).join(',')}}`
  return JSON.stringify(v ?? null)
}

type Three = [local: Obj, base: Obj, remote: Obj]
const at = ([l, b, r]: Three, k: string): Three => [obj(l[k]), obj(b[k]), obj(r[k])]
/** ふえるだけの数 */
const grown = (l: unknown, b: unknown, r: unknown) => num(r) + Math.max(0, num(l) - num(b))
/** ふえたり使ったりする数（貝がら） */
const balance = (l: unknown, b: unknown, r: unknown) => Math.max(0, num(r) + num(l) - num(b))
const counts = (t: Three): Obj => Object.fromEntries(keysOf(t[0], t[2]).map((k) => [k, grown(t[0][k], t[1][k], t[2][k])] as const).filter(([, n]) => n > 0))
/** 早い日・遅い日（YYYY-MM-DD は、文字のまま比べられる） */
const early = (a: unknown, b: unknown) => { const x = str(a), y = str(b); return x && y ? (x < y ? x : y) : x ?? y }
const late = (a: unknown, b: unknown) => { const x = str(a), y = str(b); return x && y ? (x > y ? x : y) : x ?? y }
const dates = (l: Obj, r: Obj, pick: typeof early): Obj => Object.fromEntries(keysOf(l, r).map((k) => [k, pick(l[k], r[k])] as const).filter(([, d]) => d))
/** 選んだもの: このスマホで変えていれば、それ */
const chosen = <T>(l: T, b: T, r: T): T => (same(l, b) ? r : l)
/** 「今日のぶん」を、どちらの日で数えるか */
const dayOf = (l: unknown, r: unknown) => { const day = late(l, r); return { day, l: str(l) === day, r: str(r) === day } }

const MERGE: Record<PlayPart, (t: Three) => Obj> = {
  // お店側は、服の図かん（見た服と、はじめて見た日）もここに入る（features/home/album.ts）
  finds: (t) => ({
    treasures: counts(at(t, 'treasures')), pickedOn: late(t[0].pickedOn, t[2].pickedOn),
    ...(t[0].outfits || t[2].outfits ? { outfits: dates(obj(t[0].outfits), obj(t[2].outfits), early) } : {}),
  }),
  fish: (t) => {
    const [l, , r] = t, [cl, cb, cr] = at(t, 'caught'), d = dayOf(l.day, r.day)
    const caught = Object.fromEntries(keysOf(cl, cr).map((id) => {
      const a = obj(cl[id]), b = obj(cb[id]), c = obj(cr[id]), best = Math.max(num(a.best), num(c.best))
      return [id, { n: Math.max(1, grown(a.n, b.n, c.n)), best: best || null, first: early(a.first, c.first) ?? '' }]
    }))
    const today = (k: string) => Math.max(d.l ? num(l[k]) : 0, d.r ? num(r[k]) : 0)
    return { caught, day: d.day, used: today('used'), more: today('more'), taught: !!l.taught || !!r.taught }
  },
  shells: ([l, b, r]) => {
    const d = dayOf(l.day, r.day), today = (k: string) => (d.l && !!l[k]) || (d.r && !!r[k])
    return {
      n: balance(l.n, b.n, r.n), owned: dates(obj(l.owned), obj(r.owned), early),
      off: chosen(list(l.off), list(b.off), list(r.off)), float: chosen(str(l.float), str(b.float), str(r.float)),
      day: d.day, find: today('find'), visit: today('visit'), bait: today('bait'), seen: !!l.seen || !!r.seen,
    }
  },
  room: ([l, b, r]) => ({
    wall: chosen(str(l.wall), str(b.wall), str(r.wall)), floor: chosen(str(l.floor), str(b.floor), str(r.floor)), rug: chosen(str(l.rug), str(b.rug), str(r.rug)),
    spots: chosen(obj(l.spots), obj(b.spots), obj(r.spots)),
  }),
  guests: ([l, , r]) => {
    const hl = obj(l.hearts), hr = obj(r.hearts), tl = obj(l.today), tr = obj(r.today), d = dayOf(tl.day, tr.day)
    // 同じ日なら、もうかなえた・聞いたほう
    const rank = (t: Obj) => (t.done ? 2 : t.heard ? 1 : 0)
    return {
      hearts: Object.fromEntries(keysOf(hl, hr).map((k) => [k, Math.max(num(hl[k]), num(hr[k]))])),
      met: dates(obj(l.met), obj(r.met), early), gifts: dates(obj(l.gifts), obj(r.gifts), early),
      today: !d.day ? null : d.l && d.r ? (rank(tl) >= rank(tr) ? tl : tr) : d.l ? tl : tr,
    }
  },
  events: (t) => {
    const [l, b, r] = t, d = dayOf(l.driftDay, r.driftDay)
    return {
      seen: dates(obj(l.seen), obj(r.seen), early), gifts: dates(obj(l.gifts), obj(r.gifts), early), said: dates(obj(l.said), obj(r.said), late),
      wishes: grown(l.wishes, b.wishes, r.wishes), wishNight: late(l.wishNight, r.wishNight), drift: counts(at(t, 'drift')),
      driftDay: d.day, driftTaken: [...new Set([...(d.l ? list(l.driftTaken) : []), ...(d.r ? list(r.driftTaken) : [])])].sort(),
    }
  },
  // 来店ガチャ: たくさん回したほう。何回目に何が出るかは決まっているので、2 台で別々に回しても、同じ回は同じもの
  gacha: ([l, , r]) => { const b = num(l.n) >= num(r.n) ? l : r; return { n: num(b.n), dup: !!b.dup, recent: list(b.recent).slice(0, 6) } },
  // メニュー図鑑: 品ごとの「食べた日」。前に合わせたときにあって、いま片方に無い日は、消した日
  menu: (t) => {
    const [l, b, r] = at(t, 'ate')
    return { ate: Object.fromEntries(keysOf(l, r).map((id) => {
      const [x, y, z] = [obj(l[id]), obj(b[id]), obj(r[id])], [dl, db, dr] = [list(x.days), list(y.days), list(z.days)]
      const days = [...new Set([...dl, ...dr])].filter((d) => (dl.includes(d) && dr.includes(d)) || !db.includes(d)).sort()
      return [id, { ...z, ...x, days }] as const
    }).filter(([, e]) => e.days.length > 0)) }
  },
  // 選んだ友だち: このスマホで変えていれば、それ。名前は、ここでは確かめない（あとの版で友だちが増えても、古い版が消さないように。読むときに club/buddy.ts が確かめる）
  buddy: ([l, b, r]) => { const id = chosen(str(l.id), str(b.id), str(r.id)); return id ? { id } : {} },
  // 原っぱ: マスごとに見る。このスマホで置いた・動かした・しまったマスは、このスマホの。2 台で置いて重なったら、見せるときに外す（yard.ts の yardShown）
  yard: (t) => {
    const [l, b, r] = at(t, 'put')
    return { put: Object.fromEntries(keysOf(l, b, r).map((k) => [k, chosen(l[k] ?? null, b[k] ?? null, r[k] ?? null)] as const).filter(([, p]) => p !== null)) }
  },
  // はたけ: うねは、このスマホでまいた・とったうねなら、このスマホの。とれた数は両方でふえた分を足して、日付は早いほう
  farm: (t) => {
    const [l, b, r] = at(t, 'beds'), [gl, gb, gr] = at(t, 'got')
    return {
      beds: Object.fromEntries(keysOf(l, b, r).map((k) => [k, chosen(l[k] ?? null, b[k] ?? null, r[k] ?? null)] as const).filter(([, p]) => p !== null)),
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
      odd: dates(obj(t[0].odd), obj(t[2].odd), early),
    }
  },
  // 見はらし台: 見つけた数は両方でふえた分を足して、はじめての日は早いほう。「さいごに見つけたもの」は、あとのほう
  scope: (t) => {
    const [gl, gb, gr] = at(t, 'seen'), l = obj(t[0].last), r = obj(t[2].last)
    return {
      seen: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
      last: [l, r].filter((x) => str(x.at)).sort((a, b) => (str(a.at)! < str(b.at)! ? 1 : -1))[0] ?? null,
    }
  },
  // 小島: 見つけた数は両方でふえた分を足して、はじめての日は早いほう。今日の番号は、新しい日のほう（同じ日なら、どちらかで見つけていれば見つけた）
  isle: (t) => {
    const [gl, gb, gr] = at(t, 'got'), l = str(t[0].day), r = str(t[2].day), day = [l, r].filter((d): d is string => !!d).sort().at(-1) ?? null
    const nums = (v: unknown, d: string | null) => (day && d === day && Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [])
    return {
      day, found: [...new Set([...nums(t[0].found, l), ...nums(t[2].found, r)])].sort((a, b) => a - b),
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
    }
  },
  // かくれんぼ: 見つけた数は両方でふえた分を足して、はじめての日は早いほう。今日の回数は、新しい日のほう（同じ日なら、両方でふえた分を足す）
  hide: (t) => {
    const [gl, gb, gr] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0)
    return {
      day, n: grown(n(t[0]), n(t[1]), n(t[2])),
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
    }
  },
  // すなのお城: 作ったお城は、どちらのものも残す（同じお城は、あとからさわったほう）。浜辺に立っているのは、あとから決めたほう
  castle: (t) => {
    const [gl, gb, gr] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    const stand = num(t[0].curT) >= num(t[2].curT) ? t[0] : t[2], cur = str(stand.cur) ?? null, list = tidyCastles([...rows(t[2]), ...rows(t[0])], cur)
    return {
      day, n: grown(n(t[0]), n(t[1]), n(t[2])), cur: list.some((x) => x.id === cur) ? cur : null, curT: num(stand.curT), list,
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
    }
  },
  // 星つなぎ: 作った星座は、どちらで作ったものも残す（名前は、あとからつけたほう）
  stars: (t) => {
    const [gl, gb, gr] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    return {
      day, n: grown(n(t[0]), n(t[1]), n(t[2])), list: tidyStars([...rows(t[2]), ...rows(t[0])]),
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
    }
  },
  // 貝がらの音あそび: 作った歌は、どちらで作ったものも残す
  tunes: (t) => {
    const [gl, gb, gr] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    return {
      day, n: grown(n(t[0]), n(t[1]), n(t[2])), list: tidyTunes([...rows(t[2]), ...rows(t[0])]),
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
    }
  },
  // たこあげ: あげたたこは、どちらであげたものも残す（同じたこは、あたらしいほうだけ）。会ったものの数も、足し合わせる
  kites: (t) => {
    const seen = (key: string) => { const [l, b, r] = at(t, key); return Object.fromEntries(keysOf(l, r).map((id) => { const [x, y, z] = [obj(l[id]), obj(b[id]), obj(r[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })) }
    const day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    return { day, n: grown(n(t[0]), n(t[1]), n(t[2])), list: tidyKites([...rows(t[2]), ...rows(t[0])]), got: seen('got'), met: seen('met') }
  },
  // ころころコース: 作ったコースは、どちらで作ったものも残す（同じコースは、あたらしいほうだけ）
  rolls: (t) => {
    const [l, b, r] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    const got = Object.fromEntries(keysOf(l, r).map((id) => { const [x, y, z] = [obj(l[id]), obj(b[id]), obj(r[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] }))
    return { day, n: grown(n(t[0]), n(t[1]), n(t[2])), list: tidyRolls([...rows(t[2]), ...rows(t[0])]), got }
  },
  // お絵かきラテ: かいた絵は、どちらでかいたものも残す（かいた順。しまっておける長さまで）
  lattes: (t) => {
    const [l, b, r] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    const got = Object.fromEntries(keysOf(l, r).map((id) => { const [x, y, z] = [obj(l[id]), obj(b[id]), obj(r[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] }))
    return { day, n: grown(n(t[0]), n(t[1]), n(t[2])), list: tidyLattes([...rows(t[2]), ...rows(t[0])]), got }
  },
  // おようふくづくり: 作ったふくは、どちらで作ったものも残す。きているふくは、あとからえらんだほう
  clothes: (t) => {
    const [l, b, r] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    const got = Object.fromEntries(keysOf(l, r).map((id) => { const [x, y, z] = [obj(l[id]), obj(b[id]), obj(r[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] }))
    const wear = [tidyWear(t[0].wear), tidyWear(t[2].wear)].flatMap((w) => w ?? []).sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1)).at(-1) ?? null
    return { day, n: grown(n(t[0]), n(t[1]), n(t[2])), list: tidyClothes([...rows(t[2]), ...rows(t[0])]), got, wear }
  },
  // おかしづくり: 作ったおかしは、どちらで作ったものも残す（作った順。しまっておける数まで）。作った数と、ひみつのおかしは、かくれんぼと同じ足し方
  sweets: (t) => {
    const [gl, gb, gr] = at(t, 'got'), day = [str(t[0].day), str(t[2].day)].filter((d): d is string => !!d).sort().at(-1) ?? null
    const n = (o: Obj) => (day && o.day === day ? num(o.n) : 0), rows = (o: Obj) => (Array.isArray(o.list) ? o.list : [])
    const made = tidyRows([...rows(t[2]), ...rows(t[0])])
    return {
      day, n: grown(n(t[0]), n(t[1]), n(t[2])), all: Math.max(grown(t[0].all, t[1].all, t[2].all), made.length), list: made,
      got: Object.fromEntries(keysOf(gl, gr).map((id) => { const [x, y, z] = [obj(gl[id]), obj(gb[id]), obj(gr[id])]; return [id, { n: Math.max(1, grown(x.n, y.n, z.n)), first: early(x.first, z.first) ?? '' }] })),
    }
  },
}

/**
 * このスマホ（local）とサーバー（remote）を合わせる。base は、前に合わせたときの姿。
 * local に無い部分（このスマホでまだ遊んでいない・読めなかった）は、サーバーのまま。新しいアプリが足した知らない部分も、消さずに残す
 */
export function mergePlay(local: Omit<PlayData, 'v'>, base: PlayData | null, remote: PlayData | null): PlayData {
  const out: PlayData & Obj = { ...(remote ?? {}), v: 1 }
  for (const p of PARTS) {
    const l = local[p]
    // この版が知らない項目があっても、消さずに残す
    if (l) out[p] = { ...obj(remote?.[p]), ...l, ...MERGE[p]([obj(l), obj(base?.[p]), obj(remote?.[p])]) }
  }
  const ball = Math.max(num(local.ball), num(remote?.ball))
  if (ball) out.ball = ball
  return fitPlay(out)
}

/** サーバーの表の決まりは 60000 バイトまで（octet_length(data::text)）。こえると保存をことわられて、だまって記録が止まるので、その手前で整える */
export const PLAY_ROOM = 56_000
/** いっぱいになっても、遊びごとに残す数。それでも入りきらないときだけ、つぎの数まで */
const KEEP_ROWS = [6, 3]
/** Postgres が jsonb を文字にしたときの大きさ（「: 」「, 」に、すき間が入る） */
export function jsonbBytes(v: unknown): number {
  if (Array.isArray(v)) return 2 + v.reduce<number>((n, x) => n + jsonbBytes(x), 0) + Math.max(0, v.length - 1) * 2
  if (!v || typeof v !== 'object') return new TextEncoder().encode(JSON.stringify(v ?? null)).length
  const all = Object.entries(v).filter(([, x]) => x !== undefined)
  return 2 + all.reduce((n, [k, x]) => n + jsonbBytes(k) + 2 + jsonbBytes(x), 0) + Math.max(0, all.length - 1) * 2
}
/**
 * 全部の遊びの作品（おかし・お城・星座・歌・たこ・コース・ラテ・ふく）を合わせて、大きくなりすぎたら、いちばん場所をとっている遊びの、いちばん古いものから外す。
 * 図かん（ひみつ・数・はじめての日）・貝がら・食べたものは、へらさない。いま浜辺に立っているお城（cur）も、外さない。
 * どのスマホで合わせても同じ答えになるので、外したものが行ったり来たりしない
 */
export function fitPlay<T extends Omit<PlayData, 'v'>>(d: T, room = PLAY_ROOM): T {
  let over = jsonbBytes(d) - room
  if (over <= 0) return d
  const lists = PARTS.flatMap((p) => {
    const o = obj(d[p]), rows = Array.isArray(o.list) ? o.list.map((r: unknown) => ({ r, size: jsonbBytes(r) + 2 })) : []
    return rows.length ? [{ p, o, rows, size: rows.reduce((n, x) => n + x.size, 0) }] : []
  })
  for (const keep of KEEP_ROWS) while (over > 0) {
    const big = lists.filter((l) => l.rows.length > keep).reduce<(typeof lists)[number] | null>((a, l) => (a && a.size >= l.size ? a : l), null)
    if (!big) break
    const [out] = big.rows.splice(big.rows.findIndex((x) => obj(x.r).id !== (big.o.cur ?? null)), 1)
    big.size -= out.size; over -= out.size
  }
  return { ...d, ...Object.fromEntries(lists.map((l) => [l.p, { ...l.o, list: l.rows.map((x) => x.r) }])) }
}

/**
 * べつべつに遊んでいた島を、はじめてひとつにするときの「前の姿」。
 * 数や図鑑は両方の分を足せばよいけれど、置き方は 1 つしか選べない。先にあったほう（サーバー）の部屋・かざり・うきを残して、
 * 原っぱと畑は、サーバーで空いているところにだけ、このスマホの分を足す（持ちものは、どちらの分も無くならない）
 */
export function joinBase(local: Omit<PlayData, 'v'>, remote: PlayData): PlayData {
  const taken = (l: unknown, r: unknown) => Object.fromEntries(Object.entries(obj(l)).filter(([k]) => obj(r)[k] !== undefined))
  const base: PlayData = { v: 1 }
  const room = obj(remote.room), mine = obj(local.shells), theirs = obj(remote.shells)
  if (['wall', 'floor', 'rug'].some((k) => str(room[k])) || Object.keys(obj(room.spots)).length) base.room = obj(local.room)
  base.shells = { ...(list(theirs.off).length ? { off: mine.off } : {}), ...(str(theirs.float) ? { float: mine.float } : {}) }
  base.yard = { put: taken(obj(local.yard).put, obj(remote.yard).put) }
  base.farm = { beds: taken(obj(local.farm).beds, obj(remote.farm).beds) }
  return base
}

/** 中身だけを比べる（だれの何回目の保存か、は見ない） */
export const samePlay = (a: PlayData | null, b: PlayData | null) => same({ ...a, by: undefined }, { ...b, by: undefined })

/** サーバーから届いたもの。形がちがえば null（この版では読めないもの = 上書きもしない） */
export const isPlay = (v: unknown): v is PlayData => !!v && typeof v === 'object' && !Array.isArray(v) && (v as Obj).v === 1

// ---------- 前に合わせた姿と、返事を待っている保存 ----------
export interface PlayMark {
  /** このスマホの名前（でたらめな文字。だれのスマホかは分からない） */
  dev: string
  /** このスマホから何回保存したか */
  n: number
  /** 前に合わせたときの、サーバーの姿と、その番号（書くたびに 1 ふえる） */
  base: PlayData | null
  rev: number
  /** 送ったけれど、返事がまだの保存（送った順） */
  sent: { n: number; data: PlayData }[]
}
export const newMark = (dev: string): PlayMark => ({ dev, n: 0, base: null, rev: 0, sent: [] })
/** サーバーの記録を見て、返事が届かなかった保存がじつは届いていたら、それを base にする（同じ貝がらを 2 回足さないため） */
export function settle(m: PlayMark, remote: PlayData | null): PlayMark {
  const got = num(obj(remote?.by)[m.dev]), hit = m.sent.find((s) => s.n === got)
  return { ...m, base: hit ? hit.data : m.base, sent: hit ? m.sent.filter((s) => s.n > got) : m.sent }
}
/** by に覚えておくスマホの数（入りきらない分は忘れる） */
const DEVICES = 8
export function stampBy(remote: PlayData | null, dev: string, n: number): Record<string, number> {
  const rest = Object.entries(obj(remote?.by)).filter(([k, v]) => k !== dev && num(v) > 0) as [string, number][]
  return Object.fromEntries([...rest.slice(-(DEVICES - 1)), [dev, n]])
}
