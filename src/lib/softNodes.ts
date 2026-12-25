import { Children, cloneElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { soft } from './phrases'

/** 中の文字に、折ってよいところのしるしを入れる。太字などのかざりの中も見る（ボタンや部品の中は、さわらない） */
export function softNodes(children: ReactNode): ReactNode {
  // 「あと {n} 個」のように、とぎれた文字は、つなげてから分ける
  const joined: ReactNode[] = []
  Children.forEach(children, (c) => {
    const last = joined.length - 1
    if (typeof c === 'number') c = String(c)
    if (typeof c === 'string' && typeof joined[last] === 'string') joined[last] += c
    else joined.push(c)
  })
  return Children.map(joined, (c) => {
    if (typeof c === 'string') return soft(c)
    if (isValidElement(c) && (c.type === Fragment || c.type === 'span' || c.type === 'b' || c.type === 'strong')) {
      const el = c as ReactElement<{ children?: ReactNode }>
      return el.props.children === undefined ? el : cloneElement(el, undefined, softNodes(el.props.children))
    }
    return c
  })
}
