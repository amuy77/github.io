import { useState } from 'react'
import type { QueryClient, QueryKey, UseQueryResult } from '@tanstack/react-query'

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

/**
 * 書きかえる画面を開いていいか。開くのは、いま読んだものからだけ（端末に残っていた古い中身や「まだ無い」から始めると、保存で本物を上書きしてしまう）。
 * 一度ひらいたら、あとで読み直しに失敗しても閉じない（書きかけを捨てない）。of: 何を開いているか（日付・レシピの番号など）
 */
export function useEditGate(q: Pick<UseQueryResult, 'isSuccess' | 'isError' | 'isFetching' | 'isStale' | 'dataUpdatedAt'>, of = ''): 'open' | 'wait' | 'failed' {
  const now = () => ({ of, since: Date.now(), open: false })
  const [gate, setGate] = useState(now)
  const same = gate.of === of
  // 「この画面で読んだか」は、部品の isFetchedAfterMount では見ない（書きかえを元に戻しただけでも、読んだことになる）
  const fresh = same && q.isSuccess && (!q.isStale || q.dataUpdatedAt >= gate.since)
  if (!same) setGate(now)
  else if (fresh && !gate.open) setGate({ ...gate, open: true })
  return fresh || (same && gate.open) ? 'open' : q.isError && !q.isFetching ? 'failed' : 'wait'
}

/**
 * 残してある中身の一部だけを書きかえる（まだ読んでいなければ、何もしない）。「いつ読んだか」は進めない: 進めると、古い中身がいま読んだものに見えて、useEditGate が開いてしまう。
 * 返ってくるのは、元に戻す手（保存に失敗したとき用）
 */
export function patchData<T>(qc: QueryClient, key: QueryKey, fn: (old: T) => T): () => void {
  const s = qc.getQueryState<T>(key)
  if (s?.data === undefined) return () => {}
  const { data, dataUpdatedAt: updatedAt } = s
  qc.setQueryData<T>(key, fn(data), { updatedAt })
  return () => { qc.setQueryData<T>(key, data, { updatedAt }) }
}
