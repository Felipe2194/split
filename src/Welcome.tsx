import { useState } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { t } from './i18n'

/** First launch: who is using the app, so messages to the group carry their name. */
export function Welcome({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState('')
  const ok = name.trim().length > 0
  const done = () => ok && onDone(name.trim().replace(/\s+/g, ' '))
  return (
    <div className="relative isolate mx-auto flex min-h-dvh max-w-[480px] flex-col px-7 pt-[max(4rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-white">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(70%_100%_at_50%_0%,rgba(124,58,237,.4),rgba(124,58,237,.1)_55%,transparent_80%)]" />

      <svg viewBox="0 0 200 120" className="mx-auto mt-6 w-44 animate-rise" aria-hidden>
        <defs>
          <linearGradient id="wb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4f1ff" />
            <stop offset="1" stopColor="#a78bfa" />
          </linearGradient>
        </defs>
        <g filter="url(#goo)" fill="url(#wb)">
          <circle cx="78" cy="60" r="42" />
          <circle cx="138" cy="60" r="30" />
        </g>
      </svg>

      <h1 className="mt-10 animate-rise text-[34px] leading-tight font-extrabold tracking-tight">
        {t('Dividí cuentas')}
        <br />
        <span className="bg-linear-to-r from-violet-300 to-fuchsia-300 bg-clip-text text-transparent">{t('sin hacer cuentas.')}</span>
      </h1>
      <p className="mt-3 animate-rise text-[16px] text-white/55">{t('Cargá lo que gastó cada uno y Split te dice quién le transfiere a quién.')}</p>

      <form
        className="mt-auto animate-rise pt-10"
        onSubmit={(e) => {
          e.preventDefault()
          done()
        }}
      >
        <label htmlFor="me-name" className="text-[13px] font-semibold tracking-[.12em] text-violet-300/70 uppercase">
          {t('¿Cómo te llamás?')}
        </label>
        <input
          id="me-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="given-name"
          autoCapitalize="words"
          enterKeyHint="go"
          maxLength={30}
          placeholder={t('Tu nombre')}
          className="mt-2 h-14 w-full rounded-2xl bg-white/[.07] px-4 text-[18px] font-semibold ring-1 ring-white/10 outline-none placeholder:font-normal placeholder:text-white/30 focus:ring-violet-400/50"
        />
        <p className="mt-2 text-[13px] text-white/40">{t('Así te van a ver tus amigos en los mensajes que mandes al grupo.')}</p>
        <GlassButton type="submit" size="xl" material="tinted" disabled={!ok} className="mt-6 w-full bg-violet-600 text-white">
          {t('Empezar')}
        </GlassButton>
      </form>
    </div>
  )
}
