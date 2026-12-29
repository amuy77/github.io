/** 戻ってきたとき・電波が戻ったとき: 前に確かめてから、これより短ければ、確かめない（行ったり来たりするたびに、通信しない） */
export const CHECK_GAP_MS = 60_000
/** 開いてから、はじめて確かめるまで（はじめの絵が出るのを、じゃましない） */
export const FIRST_CHECK_MS = 4_000
/** 開いたまま見ている間に、確かめる間かく */
export const OPEN_CHECK_MS = 5 * 60_000
/** 「更新」を押してから、新しい版の用意を待つ長さ。こえたら、そのまま開きなおす */
export const SWAP_WAIT_MS = 45_000
/** 入れかえを試したあと、これより短い間は、同じ案内をもう出さない（うまく入れかわらなかったときに、何度も出さない） */
export const TRIED_QUIET_MS = 10 * 60_000
const TRIED_KEY = 'lara.update.tried'

/** unknown: まだ確かめていない / latest: 開いているのが、いちばん新しい / newer: もっと新しい版が公開されている */
export type UpdateState = 'unknown' | 'latest' | 'newer'

let state: UpdateState = 'unknown'
let updating = false
const subs = new Set<() => void>()
const tell = () => { for (const f of subs) f() }
/** 画面から読むための置き場（useUpdate.ts） */
export const updateStore = {
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  state: () => state,
  updating: () => updating,
}
const setState = (s: UpdateState) => { if (s !== state) { state = s; tell() } }

const pageText = async (r: Response) => (r.ok ? r.text() : null)
/** 自分たちのページの目印（index.html の中の関数の名前）。お店の Wi-Fi のログイン画面などを、新しい版と見まちがえない */
const OURS = 'laraReopen'

/**
 * 公開されている版が、いま開いている版とちがうか。index.html を 2 つ読んで、見くらべる:
 * しまってある版（いま開いているもの）と、ネットの上のもの。アプリの中身が変われば、読みこむファイルの名前が変わるので、ちがいが出る。
 * 確かめられなかったら null（圏外・しまってある版から開いていない・自分たちのページでない）
 */
export async function newerPublished(base: string = import.meta.env.BASE_URL, get: typeof fetch = (u, o) => fetch(u, o)): Promise<boolean | null> {
  // しまってある版から開いていなければ（はじめて開いた・しまえないブラウザ）、いま開いたものが、いちばん新しい
  if (!navigator.serviceWorker?.controller) return null
  try {
    const [mine, live] = await Promise.all([
      get(`${base}index.html`).then(pageText),
      // ? を付けると、しまってある版を通らずに、ネットまで取りに行く
      get(`${base}index.html?fresh=${Date.now()}`, { cache: 'no-store' }).then(pageText),
    ])
    if (!mine || !live || !mine.includes(OURS) || !live.includes(OURS)) return null
    return mine !== live
  } catch { return null }
}

/**
 * 新しい版がないか、アプリのほうから確かめる: 開いてすぐ・開いたまま見ている間・戻ってきたとき・電波が戻ったとき。
 * ブラウザまかせにしない。手元の Chrome で確かめたこと（2026-12-29）:
 * - 3D のお店を描いている間、ブラウザは新しい版の確認を後回しにして、開いてから 1 分ほどたつまで取りに行かなかった（軽い画面なら 2 秒ほど）。
 *   お店を開いて 1 分たたずに閉じる使い方だと、いつまでも気づかない。
 * - アプリから急がせても（registration.update()）、同じだけ待たされる。しかも、待たされている間に開きなおすと、
 *   次の画面の登録まで、そのうしろで待たされた。だから、ここでは急がせない。
 * ここでするのは、ふつうの読みこみで見くらべること（newerPublished）だけ。ちがっていたら、案内を出す。
 * 新しい版を受け取って入れかえるのは、「更新」を押したとき（startUpdate）。ブラウザが先に受け取りおえていれば、入れかえは一瞬で終わる
 */
export function watchForUpdate(opts: { now?: () => number; newer?: () => Promise<boolean | null> } = {}) {
  const now = opts.now ?? Date.now, newer = opts.newer ?? (() => newerPublished())
  let last = -Infinity
  const check = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || now() - last < CHECK_GAP_MS) return
    last = now()
    // 確かめられなかったとき（圏外など）は、前に分かったことをそのままにして、次の機会にまた確かめる
    void newer().then((n) => { if (n === null) last = -Infinity; else setState(n ? 'newer' : 'latest') })
  }
  const first = setTimeout(check, FIRST_CHECK_MS), open = setInterval(check, OPEN_CHECK_MS)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  // やめる（案内の部品が、画面からはずれたとき）
  return () => { clearTimeout(first); clearInterval(open); document.removeEventListener('visibilitychange', check); window.removeEventListener('online', check) }
}

/** 入れかえを、少し前に試したところか（試してだめだったあと、同じ案内をくり返さない） */
export function triedLately(now: number = Date.now()): boolean {
  try {
    const at = Number(sessionStorage.getItem(TRIED_KEY))
    return at > 0 && now - at < TRIED_QUIET_MS
  } catch { return false }
}

/** 開きなおす。新しい版が届いていたら、入れかえてから（index.html の laraReopen）。wait: 新しい版の用意を待つ長さ（ミリ秒） */
export const reopen = (wait?: number) => { const f = (window as { laraReopen?: (wait?: number) => void }).laraReopen; if (f) f(wait); else location.reload() }

/**
 * 新しい版に入れかえる（案内の「更新」・設定の「アプリを新しくする」）。
 * まず、アプリをまるごとはずして、待つ画面にする（UpdateGate）。3D を描いたままだと、ブラウザが新しい版の受け取りを後回しにするので。
 * そのあと、新しい版を受け取って、入れかえて、開きなおす。新しい版が無いとき・時間切れのときは、そのまま開きなおす
 */
export function startUpdate() {
  if (updating) return
  try { sessionStorage.setItem(TRIED_KEY, String(Date.now())) } catch { /* しまえなくても、入れかえる */ }
  updating = true
  tell()
  setTimeout(() => reopen(SWAP_WAIT_MS), 50)
}

/** テスト用: 置き場を、はじめにもどす */
export function resetUpdateForTest() { state = 'unknown'; updating = false; try { sessionStorage.removeItem(TRIED_KEY) } catch { /* 無くてよい */ } tell() }
