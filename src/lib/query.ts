import type { UseQueryResult } from '@tanstack/react-query'

type Q = Pick<UseQueryResult, 'isPending' | 'fetchStatus' | 'isError' | 'data'>

/**
 * まだ一度も読めていない（読んでいる途中か、圏外で待っている）。
 * `isLoading` は、圏外で待っているあいだ false になる。それで分けると、読めていないだけなのに「まだ空っぽだよ」「見つからなかったよ」と言ってしまう
 */
export const isWaiting = (q: Pick<Q, 'isPending' | 'fetchStatus'>) => q.isPending && q.fetchStatus !== 'idle'

/** 読めなくて、前に読んだものも無い。前に読んだものがあれば、読み直しに失敗しても、それを見せる */
export const isFailed = (q: Pick<Q, 'isError' | 'data'>) => q.isError && q.data === undefined

/** いまは中身が分からない（圏外で待っている・失敗した）。数や「まだ無いよ」を言わないために使う */
export const isUnreadable = (q: Q) => isFailed(q) || (q.isPending && q.fetchStatus === 'paused')
