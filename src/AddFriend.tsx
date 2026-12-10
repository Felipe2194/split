import { useEffect, useMemo, useRef, useState } from 'react'
import { GlassButton } from '@/components/liquid-glass'
import { toast } from '@/components/liquid-glass/glass-toast'
import { Avatar } from './Avatar'
import { usePersisted, type Friend } from './data'
import { type Contact, fold, matches, parseVCards } from './vcard'
import { LOCALE, plural, t } from './i18n'
import { isIOS } from './install'
import { useLockPageScroll, useVisibleViewport } from './viewport'

export type NewFriend = Contact

// Contact Picker API: Chrome on Android; Safari on iOS only with its feature flag on. Needs HTTPS.
type ContactsManager = { select: (props: ('name' | 'tel')[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> }
const contacts = (navigator as Navigator & { contacts?: ContactsManager }).contacts
export const canPickContacts = !!contacts && 'ContactsManager' in window
/** Chrome on Android shows the whole address book, searchable and multi-select: no file needed there. */
const nativeFirst = canPickContacts && !isIOS

/** How many rows to draw at once; typing narrows the rest down. */
const SHOWN = 120
const keyOf = (c: Contact) => `${c.name.toLowerCase()}|${c.phone ?? ''}`
const hueOf = (name: string) => [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7)

/** Full-screen picker: the imported address book to search and tick many at once, or a name typed by hand. */
export function AddFriendDialog({ open, onOpenChange, onAdd, friends }: { open: boolean; onOpenChange: (o: boolean) => void; onAdd: (list: NewFriend[]) => void; friends: Friend[] }) {
  return open ? <ContactsSheet onClose={() => onOpenChange(false)} onAdd={onAdd} friends={friends} /> : null
}

function ContactsSheet({ onClose, onAdd, friends }: { onClose: () => void; onAdd: (list: NewFriend[]) => void; friends: Friend[] }) {
  // The phone's address book, imported once from a .vcf file and kept only on this phone.
  const [agenda, setAgenda] = usePersisted<Contact[]>('split.agenda', [])
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Map<string, Contact>>(new Map())
  const [shown, setShown] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const vp = useVisibleViewport()
  useLockPageScroll()
  useEffect(() => {
    requestAnimationFrame(() => setShown(true))
  }, [])

  const inGroup = useMemo(() => new Set(friends.map((f) => fold(f.name))), [friends])
  const results = useMemo(() => agenda.filter((c) => matches(c, query)), [agenda, query])
  const typed = query.trim().replace(/\s+/g, ' ')
  const known = (name: string) => inGroup.has(fold(name)) || agenda.some((c) => fold(c.name) === fold(name)) || [...picked.values()].some((c) => fold(c.name) === fold(name))

  const toggle = (c: Contact) =>
    setPicked((m) => {
      const next = new Map(m)
      if (next.has(keyOf(c))) next.delete(keyOf(c))
      else next.set(keyOf(c), c)
      return next
    })

  const close = () => {
    setShown(false)
    setTimeout(onClose, 220)
  }

  const importFile = async (file: File) => {
    const list = parseVCards(await file.text())
    if (!list.length) {
      toast.error(t('No encontré contactos en ese archivo'), { description: t('Tiene que ser el .vcf exportado desde Contactos') })
      return
    }
    setAgenda(list)
    toast.success(t('{n} contactos importados', { n: list.length.toLocaleString(LOCALE) }), { description: t('Buscá y tocá a tus amigos para sumarlos') })
  }

  const pickFromPhone = async () => {
    try {
      const got = await contacts!.select(['name', 'tel'], { multiple: true })
      const list = got.map((c) => ({ name: c.name?.[0]?.trim() ?? '', phone: c.tel?.[0]?.replace(/[^\d+]/g, '') || undefined })).filter((c) => c.name)
      if (list.length) {
        onAdd(list)
        close()
      }
    } catch {
      toast.error(t('No se pudo abrir tus contactos'))
    }
  }

  const add = () => {
    if (!picked.size) return
    onAdd([...picked.values()])
    close()
  }

  const empty = agenda.length === 0
  const manualRow = typed && !known(typed) && (
    <Row
      contact={{ name: typed }}
      manual
      on={false}
      onClick={() => {
        toggle({ name: typed })
        setQuery('')
      }}
    />
  )
  const importLink = (label: string) => (
    <button onClick={() => fileRef.current?.click()} className="font-medium text-violet-300 active:text-white">
      {label}
    </button>
  )

  return (
    <div className="fixed inset-x-0 z-50" style={{ top: vp.top, height: vp.height }} role="dialog" aria-modal="true" aria-label={t('Agregar amigos')}>
      <div className="absolute inset-0 bg-black/60 transition-opacity duration-200" style={{ opacity: shown ? 1 : 0 }} onClick={close} />
      <div
        className={`absolute inset-x-0 bottom-0 mx-auto flex max-w-[480px] flex-col overflow-hidden bg-[#0d0b13] bg-[radial-gradient(90%_40%_at_50%_0%,rgba(124,58,237,.25),transparent_70%)] text-white ring-1 ring-violet-300/[.12] transition-transform duration-300 ease-out ${vp.keyboard ? 'top-0' : 'top-[max(env(safe-area-inset-top),12px)] rounded-t-[32px]'}`}
        style={{ transform: shown ? 'none' : 'translateY(100%)' }}
      >
        <div className="flex items-start gap-3 px-5 pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[22px] font-bold tracking-tight">{t('Agregar amigos')}</h2>
            <p className="text-[13px] text-white/45">
              {empty ? (
                t('Traé tu agenda una vez y elegí a todos juntos.')
              ) : (
                <>
                  {t('{n} contactos', { n: agenda.length.toLocaleString(LOCALE) })} · {importLink(t('Actualizar agenda'))}
                </>
              )}
            </p>
          </div>
          <button onClick={close} aria-label={t('Cerrar')} className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/70 active:scale-90">
            <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <path d="M2 2l8 8M10 2l-8 8" />
            </svg>
          </button>
        </div>

        <label className="mx-5 mt-4 flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-white/[.07] px-3.5 ring-1 ring-white/[.08] focus-within:ring-violet-400/50">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-white/40" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="words"
            placeholder={empty ? t('O escribí un nombre') : t('Buscar contacto o escribir un nombre')}
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-white/35"
          />
        </label>

        <div className="mt-2 min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pb-4">
          {/* Typing a name nobody has: offer it by hand, first when the agenda finds nothing, else after the matches. */}
          {(empty || results.length === 0) && manualRow}

          {empty && nativeFirst ? (
            <div className="mx-5 mt-3 rounded-3xl bg-white/[.04] p-5 ring-1 ring-white/[.06]">
              <p className="text-[17px] font-semibold">{t('Elegí desde tus contactos')}</p>
              <p className="mt-1 text-[14px] text-white/55">{t('Se abre tu agenda completa: buscá por nombre y marcá a todos los que quieras de una vez.')}</p>
              <GlassButton size="lg" material="tinted" pull={false} className="mt-4 w-full bg-violet-600 text-white" onClick={pickFromPhone}>
                {t('Abrir mis contactos')}
              </GlassButton>
              <p className="mt-3 text-center text-[12px] text-white/35">{t('¿No te funciona?')} {importLink(t('Importá la agenda como archivo .vcf'))}</p>
            </div>
          ) : empty ? (
            <div className="mx-5 mt-3 rounded-3xl bg-white/[.04] p-5 ring-1 ring-white/[.06]">
              <div className="grid size-12 place-items-center rounded-2xl bg-violet-500/20 text-violet-300">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="4" y="3" width="16" height="18" rx="3" />
                  <circle cx="12" cy="10" r="3" />
                  <path d="M7.5 17c.8-2 2.5-3 4.5-3s3.7 1 4.5 3" />
                </svg>
              </div>
              <p className="mt-3 text-[17px] font-semibold">{t('Todos tus contactos, para buscarlos acá')}</p>
              <p className="mt-1 text-[14px] text-white/55">{t('Exportá tu agenda una sola vez como archivo y elegila. Queda guardada solo en este teléfono.')}</p>
              <ol className="mt-3 flex flex-col gap-1.5 text-[14px] text-white/75">
                {[
                  ...(isIOS
                    ? ['Abrí la app Contactos', 'Tocá “Listas” arriba a la izquierda', 'Mantené apretado “Todos los contactos”', 'Exportar → Guardar en Archivos']
                    : ['Abrí la app Contactos', 'Menú → Ajustes o Administrar contactos', 'Exportar → guardá el archivo .vcf']),
                  'Volvé acá y tocá Importar agenda',
                ].map((s, i, all) => (
                  <li key={s} className="flex gap-2.5">
                    <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i === all.length - 1 ? 'bg-violet-500' : 'bg-white/10'}`}>{i + 1}</span>
                    {t(s)}
                  </li>
                ))}
              </ol>
              <GlassButton size="lg" material="tinted" pull={false} className="mt-4 w-full bg-violet-600 text-white" onClick={() => fileRef.current?.click()}>
                {t('Importar agenda')}
              </GlassButton>
              {canPickContacts && (
                <button onClick={pickFromPhone} className="mx-auto mt-3 block text-[14px] font-medium text-violet-300 active:text-white">
                  {t('O elegir algunos desde el teléfono')}
                </button>
              )}
            </div>
          ) : (
            <>
              {results.slice(0, SHOWN).map((c) => {
                const already = inGroup.has(fold(c.name))
                return <Row key={keyOf(c)} contact={c} on={picked.has(keyOf(c))} disabled={already} hint={already ? t('Ya está en tu grupo') : c.phone} onClick={() => toggle(c)} />
              })}
              {results.length > 0 && manualRow}
              {results.length > SHOWN && <p className="px-5 py-4 text-center text-[13px] text-white/35">{t('Y {n} más: escribí para encontrarlos.', { n: (results.length - SHOWN).toLocaleString(LOCALE) })}</p>}
              {query && results.length === 0 && <p className="px-5 py-6 text-center text-[14px] text-white/40">{t('No está en tu agenda: sumalo a mano tocando arriba.')}</p>}
              {!query && <p className="px-5 pt-3 text-center text-[12px] text-white/30">{t('¿Te falta alguien?')} {importLink(t('Actualizá la agenda'))}</p>}
            </>
          )}
        </div>

        {picked.size > 0 && (
          <div className="shrink-0 animate-rise border-t border-white/[.06] px-5 pt-3" style={{ paddingBottom: vp.keyboard ? 12 : 'max(1rem, env(safe-area-inset-bottom))' }}>
            <div className="mb-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {[...picked.values()].map((c) => (
                <button key={keyOf(c)} onClick={() => toggle(c)} aria-label={t('Quitar a {name}', { name: c.name })} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-violet-500/20 pr-2.5 pl-1 text-[13px] font-medium text-violet-100">
                  <Avatar friend={{ id: '', name: c.name, hue: hueOf(c.name) }} size={24} />
                  {c.name.split(' ')[0]}
                  <span className="text-violet-300/70">×</span>
                </button>
              ))}
            </div>
            <GlassButton size="lg" material="tinted" pull={false} className="w-full bg-violet-600 text-white" onClick={add}>
              {plural(picked.size, 'Agregar {n} amigo', 'Agregar {n} amigos')}
            </GlassButton>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".vcf,.vcard,text/vcard,text/x-vcard,text/directory"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) importFile(f)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}

function Row({ contact, hint, on, disabled, manual, onClick }: { contact: Contact; hint?: string; on: boolean; disabled?: boolean; manual?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={disabled} className="flex w-full items-center gap-3 px-5 py-2 text-left active:bg-white/[.04] disabled:opacity-40">
      {manual ? (
        <span className="grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-violet-300/50 text-[18px] text-violet-300">+</span>
      ) : (
        <Avatar friend={{ id: '', name: contact.name, hue: hueOf(contact.name) }} size={40} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-medium">{manual ? t('Agregar “{name}” a mano', { name: contact.name }) : contact.name}</span>
        {hint && <span className="block truncate text-[12px] text-white/40">{hint}</span>}
      </span>
      {!disabled && !manual && (
        <span className={`grid size-6 shrink-0 place-items-center rounded-full transition ${on ? 'bg-violet-500 text-white' : 'ring-[1.5px] ring-white/25'}`}>
          {on && (
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3.5 8.5l3 3 6-7" />
            </svg>
          )}
        </span>
      )}
    </button>
  )
}
