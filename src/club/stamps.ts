/** スタンプカード 1 枚のマスの数 */
export const CARD_SIZE = 10

/**
 * これまでのスタンプの数から、いま見せるカード。
 * 10 個目を押した日は「いっぱいのカード」を見せ、次の 1 個から新しいカードになる
 */
export function stampCard(total: number): { cardNo: number; filled: number } {
  if (total <= 0) return { cardNo: 1, filled: 0 }
  return { cardNo: Math.floor((total - 1) / CARD_SIZE) + 1, filled: ((total - 1) % CARD_SIZE) + 1 }
}

/** カードの半分。お店からは何も渡さないけれど、アプリの中の LaRa がお祝いする */
export const CARD_HALF = CARD_SIZE / 2

/** 日本時間の今日（YYYY-MM-DD）。スタンプは日本時間で 1 日 1 個 */
export const jstDay = (nowMs: number): string => new Date(nowMs + 9 * 3600_000).toISOString().slice(0, 10)

/** 会員証の上で LaRa が言うひとこと */
export function cardLine(o: { total: number; stampedToday: boolean }): string {
  const { filled } = stampCard(o.total)
  if (o.total <= 0) return 'お店でこの会員証を見せてね。スタンプを押すよ。'
  if (o.stampedToday) {
    if (filled === CARD_SIZE) return 'カードがいっぱいになったよ。うれしいな。'
    return filled === CARD_HALF ? `${CARD_HALF} 個になったよ。もう、はんぶん。ばんざーい。` : '今日も来てくれて、ありがとう。'
  }
  if (filled === CARD_SIZE) return '次に来たら、新しいカードになるよ。'
  return `あと ${CARD_SIZE - filled} 個で、このカードがいっぱいだよ。`
}
