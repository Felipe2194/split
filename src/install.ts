import { useEffect, useState } from 'react'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

// Chrome (Android) offers installing once; the event can come before React mounts, so it is caught here.
let deferred: InstallPrompt | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPrompt
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((l) => l())
  })
}

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** How this phone can install Split: a button (Android), steps to follow (iPhone), or nothing (already installed, or a computer). */
export function useInstall() {
  const [, rerender] = useState(0)
  useEffect(() => {
    const l = () => rerender((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  if (isStandalone()) return { kind: 'none' as const }
  if (deferred)
    return {
      kind: 'prompt' as const,
      install: async () => {
        const d = deferred
        if (!d) return
        await d.prompt()
        await d.userChoice
        deferred = null
        listeners.forEach((l) => l())
      },
    }
  if (isIOS) return { kind: 'ios' as const }
  return { kind: 'none' as const }
}
