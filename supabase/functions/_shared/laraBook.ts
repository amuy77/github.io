// LaRa の手元のノート（レシピ・ネタ）を、Claude に渡す形にする。
// 毎回ぜんぶを送ると高いうえに、長いメモは途中で切るしかなかった。
// そこで、いつも渡すのは「目次」だけにして、くわしい中身は LaRa が必要な分だけ道具（look）で開く。開いた中身は切らない。
// 通信もデータベースも使わない（src/features/ask/laraBook.test.ts で確かめている）

export type Ingredient = { name: string; amount: string }
export type BookRecipe = {
  id: string; title: string; genre_id: string | null; ingredients: Ingredient[]; steps: string[]; notes: string; rating: number | null
  family_id: string | null; variant_label: string; is_main: boolean; status: string; purpose?: string | null; price?: number | null; created_at: string; user_id?: string
}
export type BookClip = {
  id: string; type: string; title: string; note: string; shop_name: string | null; genre_id: string | null; tags: string[]; rating: number | null
  purpose?: string | null; created_at: string; user_id?: string
}
export type Ref = { type: 'recipe' | 'clip'; id: string; title: string }

/** 目次に並べる数の上限（新しいほうから）。あふれた分も、言葉で探せば見つかる */
const INDEX_CAP = 600
/** 道具 1 回で開く数の上限 */
export const LOOK_CAP = 12
/** 1 件の中身の上限（ふつうは届かない。貼り付けた長い文章で料金がふくらまないように） */
const ENTRY_CAP = 6000

const PURPOSE: Record<string, string> = { menu: 'お店のメニュー', idea: 'ためしたい', reference: 'お手本' }
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
/** 探すときのそろえ方: 全角半角・大文字小文字・ひらがなカタカナの違いを無くす */
export const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))

export interface Book {
  /** いつも渡す目次。同じデータなら、いつも 1 文字も変わらない（キャッシュが効く条件） */
  index: string
  refs: Record<string, Ref>
  codeOf: Map<string, string>
  /** 記号や言葉から、中身を開く */
  look(input: unknown): string
  /** 記号 1 つの中身 */
  entry(code: string): string
}

/** names は、お店の人の呼び名（user_id → 名前）。2 人以上いるときは、だれが書いたものかも目次に入れる */
export function makeBook(recipes: BookRecipe[], clips: BookClip[], genres: Map<string, string>, lastServed: Map<string, string>, names: Map<string, string> = new Map()): Book {
  const refs: Record<string, Ref> = {}
  const codeOf = new Map<string, string>()
  const entries = new Map<string, { full: string; hay: string; title: string }>()
  const byAge = <T extends { id: string; created_at: string }>(a: T, b: T) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
  const genre = (id: string | null) => (id ? genres.get(id) ?? '' : '')

  // 記号は「入れた順」。新しく足しても前の記号はずれない（会話の途中で [[C12]] の意味が変わらない・目次の前のほうが変わらない）
  const rs = [...recipes].sort(byAge)
  const cs = [...clips].sort(byAge)
  rs.forEach((r, i) => { const c = `R${i + 1}`; codeOf.set(r.id, c); refs[c] = { type: 'recipe', id: r.id, title: r.variant_label ? `${r.title}（${r.variant_label}）` : r.title } })
  cs.forEach((c, i) => { const k = `C${i + 1}`; codeOf.set(c.id, k); refs[k] = { type: 'clip', id: c.id, title: c.title || oneLine(c.note).slice(0, 30) || '（無題）' } })

  // だれが書いたか。いちばん多く書いた人の名前は、目次の頭に 1 回だけ（1 行ずつ書くと、その分だけ毎回の料金がふえる）。
  // 話している人で変わらないように書く（ふたりが同じ目次を使えば、片方が開いたキャッシュが、もう片方にも効く）
  const count = new Map<string, number>()
  if (names.size > 1) for (const { user_id } of [...rs, ...cs]) if (user_id) count.set(user_id, (count.get(user_id) ?? 0) + 1)
  const main = [...count].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0]?.[0]
  const nameOf = (id: string) => names.get(id) || 'お店の人'
  const by = (x: { user_id?: string }) => (main && x.user_id && x.user_id !== main ? `${nameOf(x.user_id)}が書いた` : '')
  const writer = (x: { user_id?: string }) => (main && x.user_id ? [`書いた人: ${nameOf(x.user_id)}`] : [])

  // --- レシピ: 同じ料理の版は並べる（古い→新しい）。料理の並びは、最初の版を入れた順
  const famKey = (r: BookRecipe) => r.family_id ?? r.id
  const families = new Map<string, BookRecipe[]>()
  for (const r of rs) { const k = famKey(r); const f = families.get(k); if (f) f.push(r); else families.set(k, [r]) }
  const recipeLines: string[] = []
  const oldest = Math.max(0, rs.length - INDEX_CAP)
  for (const fam of families.values()) {
    fam.forEach((r, i) => {
      const code = codeOf.get(r.id)!
      const ver = fam.length > 1 ? `${r.variant_label || `第${i + 1}版`}（${fam.length}版中${r.is_main ? '・採用中' : ''}${i === fam.length - 1 ? '・最新' : ''}）` : r.variant_label
      const head = [
        r.title, ver, PURPOSE[r.purpose ?? ''] ?? '', r.status === 'draft' ? '下書き' : '', genre(r.genre_id),
        r.rating ? `★${r.rating}/3` : '★まだ', r.price ? `${r.price}円` : '', lastServed.has(r.id) ? `最後に出した日 ${lastServed.get(r.id)}` : '', by(r),
      ].filter(Boolean).join('・')
      if (Number(code.slice(1)) > oldest) recipeLines.push(`${code} ${head}${r.ingredients.length ? `｜${r.ingredients.map((x) => x.name).join('、').slice(0, 160)}` : ''}`)
      const full = [
        `[[${code}]] レシピ ${head}`,
        ...writer(r),
        `材料: ${r.ingredients.map((x) => `${x.name}${x.amount ? ` ${x.amount}` : ''}`).join('、') || 'まだ書いていない'}`,
        `手順: ${r.steps.map((s, n) => `${n + 1}.${oneLine(s)}`).join(' ') || 'まだ書いていない'}`,
        r.notes.trim() ? `メモ: ${r.notes.trim()}` : '',
      ].filter(Boolean).join('\n')
      entries.set(code, { full, hay: fold(full), title: refs[code].title })
    })
  }

  // --- ネタ
  const clipLines: string[] = []
  const oldestClip = Math.max(0, cs.length - INDEX_CAP)
  cs.forEach((c, i) => {
    const code = `C${i + 1}`
    const title = refs[code].title
    const kind = c.type === 'idea' || c.purpose === 'idea' ? 'うちでやりたい' : 'よそで見た'
    const head = [title, kind, c.shop_name ?? '', genre(c.genre_id), c.type === 'idea' ? '' : c.rating ? `★${c.rating}/5` : '★まだ', c.tags.length ? c.tags.map((t) => `#${t}`).join(' ') : '', by(c)].filter(Boolean).join('・')
    const note = oneLine(c.note)
    const lead = (note.startsWith(title) ? note.slice(title.length).replace(/^[\s、。:：・-]+/, '') : note).slice(0, 60)
    if (i >= oldestClip) clipLines.push(`${code} ${head}${lead ? `｜${lead}` : ''}`)
    const full = [`[[${code}]] ネタ ${head}`, ...writer(c), c.note.trim() ? `メモ: ${c.note.trim()}` : 'メモ: なし'].join('\n')
    entries.set(code, { full, hay: fold(full), title })
  })

  const cut = (n: number, unit: string) => (n > 0 ? [`（古い ${n} ${unit}はここに無い。look の words で探せる）`] : [])
  const index = [
    ...(main ? [`家族みんなのノート。だれが書いたか書いていないものは、「${nameOf(main)}」が書いたもの。`, ''] : []),
    `# レシピの目次（${rs.length}品）`, '記号 名前・版・置き場所・ジャンル・★・値段・最後に出した日（無ければ、この 90 日は出した記録なし）｜材料の名前',
    ...cut(oldest, '品'), ...recipeLines, '',
    `# ネタの目次（${cs.length}件）`, '記号 名前・種類・店・ジャンル・★・#タグ｜メモの出だし',
    ...cut(oldestClip, '件'), ...clipLines,
  ].join('\n')

  const entry = (code: string) => {
    const e = entries.get(code)
    if (!e) return `[[${code}]] は無い`
    return e.full.length > ENTRY_CAP ? `${e.full.slice(0, ENTRY_CAP)}\n（長いので、ここまで。全部で ${e.full.length} 文字）` : e.full
  }

  function look(input: unknown): string {
    const q = (input && typeof input === 'object' ? input : {}) as { codes?: unknown; words?: unknown }
    const strings = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).filter((x): x is string => typeof x === 'string' && !!x.trim())
    const codes = [...new Set(strings(q.codes).map((c) => c.normalize('NFKC').toUpperCase().match(/[RC]\d+/)?.[0]).filter((c): c is string => !!c))]
    const words = [...new Set(strings(q.words).flatMap((w) => w.split(/[\s、,]+/)).map(fold).filter(Boolean))].slice(0, 8)
    if (!codes.length && !words.length) return '記号（codes）か、探す言葉（words）を渡してね。'
    const out: string[] = []
    const open = codes.slice(0, LOOK_CAP)
    out.push(...open.map(entry))
    if (codes.length > open.length) out.push(`（1 回に開けるのは ${LOOK_CAP} 個まで。まだ開いていない: ${codes.slice(LOOK_CAP).join(' ')}）`)
    if (words.length) {
      // たくさんの言葉に合うもの → 名前に入っているもの の順
      const hits = [...entries].filter(([c]) => !open.includes(c))
        .map(([c, e]) => ({ c, e, s: words.reduce((s, w) => s + (e.hay.includes(w) ? 10 : 0) + (fold(e.title).includes(w) ? 3 : 0), 0) }))
        .filter((x) => x.s > 0).sort((a, b) => b.s - a.s)
      const room = Math.max(0, LOOK_CAP - open.length)
      out.push(hits.length ? `「${words.join('」「')}」で見つかったもの: ${hits.length} 件` : `「${words.join('」「')}」は、レシピにもネタにも見つからなかった`)
      out.push(...hits.slice(0, room).map((h) => entry(h.c)))
      const rest = hits.slice(room)
      if (rest.length) out.push(`ほかに: ${rest.slice(0, 40).map((h) => `${h.c} ${h.e.title}`).join('、')}${rest.length > 40 ? ` …あと ${rest.length - 40} 件` : ''}`)
    }
    return out.join('\n\n')
  }

  return { index, refs, codeOf, look, entry }
}
