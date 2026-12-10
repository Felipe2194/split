import { useState } from 'react'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'

export type NewFriend = { name: string; phone?: string }

// Contact Picker API: Chrome on Android; Safari on iOS only with its feature flag on. Needs HTTPS.
type ContactsManager = { select: (props: ('name' | 'tel')[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> }
const contacts = (navigator as Navigator & { contacts?: ContactsManager }).contacts
export const canPickContacts = !!contacts && 'ContactsManager' in window

export function AddFriendDialog({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; onAdd: (list: NewFriend[]) => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')

  const pick = async () => {
    setError('')
    try {
      const picked = await contacts!.select(['name', 'tel'], { multiple: true })
      const list = picked.map((c) => ({ name: c.name?.[0]?.trim() ?? '', phone: c.tel?.[0]?.trim() })).filter((c) => c.name)
      if (list.length) {
        onAdd(list)
        onOpenChange(false)
      }
    } catch {
      setError('No se pudo abrir tus contactos. Cargalo a mano.')
    }
  }

  const save = () => {
    if (!name.trim()) return
    onAdd([{ name: name.trim(), phone: phone.trim() || undefined }])
    setName('')
    setPhone('')
  }

  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent tint={0.9}>
        <GlassDialogTitle>Agregar amigo</GlassDialogTitle>
        <GlassDialogDescription>{canPickContacts ? 'Elegilo de tus contactos o escribilo a mano.' : 'Escribí su nombre. El teléfono es opcional.'}</GlassDialogDescription>

        {canPickContacts && (
          <>
            <button
              type="button"
              onClick={pick}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 text-[15px] font-semibold text-white transition active:scale-[.98]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="4" y="3" width="16" height="18" rx="3" />
                <circle cx="12" cy="10" r="3" />
                <path d="M7.5 17c.8-2 2.5-3 4.5-3s3.7 1 4.5 3" />
              </svg>
              Elegir de contactos
            </button>
            <div className="my-3 flex items-center gap-3 text-[12px] text-white/40">
              <span className="h-px flex-1 bg-white/10" />o a mano<span className="h-px flex-1 bg-white/10" />
            </div>
          </>
        )}
        {error && <p className="mt-3 text-[13px] text-rose-400">{error}</p>}

        <form
          className={`flex flex-col gap-2.5 ${canPickContacts ? '' : 'mt-4'}`}
          onSubmit={(e) => {
            e.preventDefault()
            save()
            onOpenChange(false)
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            name="name"
            autoComplete="name"
            placeholder="Nombre"
            className="h-11 rounded-2xl bg-white/10 px-4 text-[16px] outline-none placeholder:text-white/35"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            name="tel"
            type="tel"
            autoComplete="tel"
            placeholder="Teléfono (opcional)"
            className="h-11 rounded-2xl bg-white/10 px-4 text-[16px] outline-none placeholder:text-white/35"
          />
          <button type="submit" hidden />
        </form>

        <GlassDialogFooter>
          <GlassDialogClose>Cancelar</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={save} disabled={!name.trim()}>
            Agregar
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
