import { useEffect, useRef, type RefObject } from 'react'

/** いま、キーボードで選んでいるか（さいごの操作が、キーか・指か。字を書いているときのキーは、数えない） */
let byKeys = false
if (typeof document !== 'undefined') {
  // パネルが出てくる前から見ておく（かくれたボタンを、キーで押して始めたときも、わかるように）
  const note = (e: Event) => { byKeys = e.type === 'keydown' && !(e.target instanceof Element && e.target.closest('input, textarea')) }
  document.addEventListener('keydown', note, true)
  document.addEventListener('pointerdown', note, true)
}

/**
 * 遊びのパネル: キーボードで選んでいるときは、始まったとき・段が変わってボタンが入れかわったときに、
 * つづきのボタン（パネルの中の data-next）へ。指のときは動かさない。返すのは、パネルに付ける ref
 */
export function useKeyNext(on: boolean, step: string): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (on && byKeys) box.current?.querySelector<HTMLElement>('[data-next]')?.focus() }, [on, step])
  return box
}
