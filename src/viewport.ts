import { useEffect, useState } from 'react'

/**
 * The part of the page that is actually visible. When the keyboard opens, iOS shrinks it and
 * scrolls the page under it; the sheet follows it so it stays put right above the keyboard.
 */
export function useVisibleViewport() {
  const read = () => {
    const vv = window.visualViewport
    return { top: vv?.offsetTop ?? 0, height: vv?.height ?? window.innerHeight, safeTop: safeAreaTop() }
  }
  const [v, setV] = useState(read)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setV(read())
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    window.addEventListener('orientationchange', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [])
  return { ...v, keyboard: window.innerHeight - v.height > 120 }
}

/**
 * Height of the status bar area at the top (the notch or Dynamic Island) when the app runs full
 * screen. iOS blurs and fades whatever sits under it, so sheets must start below it.
 */
function safeAreaTop() {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top)'
  document.body.appendChild(probe)
  const top = parseFloat(getComputedStyle(probe).paddingTop) || 0
  probe.remove()
  return top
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
