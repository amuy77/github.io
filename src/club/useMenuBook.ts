import { useCallback, useEffect, useState } from 'react'
import { EMPTY_BOOK, readMenuBook, writeMenuBook, type MenuBook } from './menuBook'

/** メニュー図鑑の記録（会員ごと）。storeKey が null の間（会員でない・まだ分からない）は、空っぽで書かない。ほかのスマホの分が届いたら、読み直す */
export function useMenuBook(storeKey: string | null): { book: MenuBook; save: (b: MenuBook) => void } {
  const [book, setBook] = useState<MenuBook>(() => (storeKey ? readMenuBook(storeKey) : EMPTY_BOOK))
  const [key, setKey] = useState(storeKey)
  if (key !== storeKey) { setKey(storeKey); setBook(storeKey ? readMenuBook(storeKey) : EMPTY_BOOK) }
  useEffect(() => {
    if (!storeKey) return
    const on = () => setBook(readMenuBook(storeKey))
    window.addEventListener('lara-menu', on)
    return () => window.removeEventListener('lara-menu', on)
  }, [storeKey])
  const save = useCallback((b: MenuBook) => { if (storeKey) { writeMenuBook(storeKey, b); setBook(b) } }, [storeKey])
  return { book, save }
}
