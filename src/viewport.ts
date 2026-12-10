import { useEffect, useState } from 'react'

/**
 * The part of the page that is actually visible. When the keyboard opens, iOS shrinks it and
 * scrolls the page under it; the sheet follows it so it stays put right above the keyboard.
 */
export function useVisibleViewport() {
  const read = () => {
    const vv = window.visualViewport
    return { top: vv?.offsetTop ?? 0, height: vv?.height ?? window.innerHeight }
  }
  const [v, setV] = useState(read)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setV(read())
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return { ...v, keyboard: window.innerHeight - v.height > 120 }
}

/** While the sheet is open the page behind it must not scroll (iOS scrolls it to reach an input). */
export function useLockPageScroll() {
  useEffect(() => {
    const els = [document.documentElement, document.body]
    const prev = els.map((el) => el.style.overflow)
    els.forEach((el) => (el.style.overflow = 'hidden'))
    return () => els.forEach((el, i) => (el.style.overflow = prev[i]))
  }, [])
}
