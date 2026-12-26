import type { HTMLAttributes } from 'react'
import { cx } from '@/lib/cx'
import { softNodes } from '@/lib/softNodes'

/** 言葉の途中で折れない文。長い文・せまいところの見出しは、これで包む */
export function Soft({ as: As = 'span', className, children, ...rest }: HTMLAttributes<HTMLElement> & { as?: 'span' | 'p' | 'li' | 'h2' | 'h3' | 'dt' | 'dd'; [data: `data-${string}`]: unknown }) {
  return <As className={cx('soft', className)} {...rest}>{softNodes(children)}</As>
}
