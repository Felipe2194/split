import { useMemo, useRef, useState } from 'react'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { AddFriendDialog, type NewFriend } from './AddFriend'
import { Avatar } from './Avatar'
import {
  FIRST_RUN,
  ME,
  SEED_EXPENSES,
  SEED_FRIENDS,
  balances,
  billMessage,
  billTransfers,
  dayLabel,
  loadExpenses,
  formatAmountInput,
  parseMoney,
  spentBy,
  totalOf,
  money,
  settle,
  sharesOf,
  uid,
  usePersisted,
  type Expense,
  type Friend,
  type Payment,
  type Person,
} from './data'
import { shareText } from './share'
import { GooFilter, SplitSheet } from './SplitSheet'
import { Welcome } from './Welcome'
import { CURRENCIES, CURRENCY_CHOICE, LANG_CHOICE, LOCALE, plural, saveRegional, t, type Lang } from './i18n'
import { useInstall } from './install'

type View = 'gastos' | 'cuentas' | 'amigos'
const ICONS = ['🍽️', '☕', '🍕', '🍺', '🛒', '🚕', '🏠', '🎟️', '✈️', '🎁']

export default function App() {
  const [expenses, setExpenses] = usePersisted<Expense[]>('split.v3.expenses', FIRST_RUN ? [] : loadExpenses(SEED_EXPENSES))
  const [friends, setFriends] = usePersisted<Friend[]>('split.v2.friends', FIRST_RUN ? [] : SEED_FRIENDS)
  const [payments, setPayments] = usePersisted<Payment[]>('split.v2.payments', [])
  // Who uses this phone. Phones from before the name was asked keep their data and are asked once.
  const [myName, setMyName] = usePersisted<string>('split.name', '')
  const [renaming, setRenaming] = useState(false)
  const [view, setView] = useState<View>('gastos')
  const [splitting, setSplitting] = useState<Expense | null>(null)
  const [adding, setAdding] = useState(false)
  const [addingFriend, setAddingFriend] = useState(false)
  /** Set while the split sheet waits to hear who was added. */
  const friendWaiter = useRef<((ids: string[]) => void) | null>(null)

  /** Adds people (skipping names already in the group) and returns everyone's id. */
  const addFriends = (list: NewFriend[]) => {
    const ids: string[] = []
    const next = [...friends]
    for (const f of list) {
      const same = next.find((x) => x.name.toLowerCase() === f.name.toLowerCase())
      if (same) {
        ids.push(same.id)
        continue
      }
      const nf: Friend = { id: uid(), name: f.name, phone: f.phone, hue: Math.floor(Math.random() * 360) }
      next.push(nf)
      ids.push(nf.id)
    }
    setFriends(next)
    const added = next.length - friends.length
    if (added) toast.success(added === 1 ? t('{name} se sumó al grupo', { name: list[0].name }) : t('Se sumaron {n} amigos', { n: added }))
    friendWaiter.current?.(ids)
    friendWaiter.current = null
  }

  const people = useMemo(() => [ME, ...friends.map((f) => f.id)], [friends])
  const person = (id: string): Person => (id === ME ? ME : (friends.find((f) => f.id === id) ?? { id, name: '?', hue: 0 }))
  const nameOf = (id: string) => (id === ME ? t('Vos') : (friends.find((f) => f.id === id)?.name ?? '?'))
  const whoPaid = (e: Expense) => {
    const ids = [...new Set(e.contributions.map((c) => c.person))]
    if (ids.length <= 1) return ids[0] === ME ? t('Pagaste vos') : t('Pagó {name}', { name: nameOf(ids[0] ?? e.payer) })
    const names = ids.map(nameOf)
    return t('Pusieron {names}', { names: new Intl.ListFormat(LOCALE, { type: 'conjunction' }).format(names) })
  }

  const bal = useMemo(() => balances(people, expenses, payments), [people, expenses, payments])
  const transfers = useMemo(() => settle(bal), [bal])
  const total = expenses.reduce((s, e) => s + totalOf(e), 0)
  const mine = Math.round(bal[ME] ?? 0)

  if (!myName)
    return (
      <>
        <GooFilter />
        <Welcome
          onDone={(name) => {
            setMyName(name)
            setTimeout(() => toast.success(t('¡Hola, {name}!', { name }), { description: friends.length ? t('Tus cuentas siguen acá') : t('Empezá sumando a tus amigos') }), 300)
          }}
        />
        <GlassToaster gather={false} side="top" align="center" title={t('Avisos')} labels={{ less: t('Ver menos'), clear: t('Borrar') }} />
      </>
    )

  return (
    <div className="relative isolate mx-auto min-h-dvh max-w-[480px] pt-[max(1rem,env(safe-area-inset-top))] pb-36 text-white">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-[radial-gradient(70%_100%_at_50%_0%,rgba(124,58,237,.32),rgba(124,58,237,.08)_55%,transparent_80%)]" />
      <GooFilter />

      <header className="flex items-center gap-3 px-5 pt-2">
        <button onClick={() => setRenaming(true)} aria-label={t('Tu nombre: {name}. Cambiar', { name: myName })} className="rounded-full transition active:scale-90">
          <Avatar friend={ME} size={40} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="bg-linear-to-r from-white to-violet-300 bg-clip-text text-[26px] leading-tight font-extrabold tracking-tight text-transparent">Split</h1>
          <p className="truncate text-[12px] text-white/40">{t('Hola, {name}', { name: myName })}</p>
        </div>
        <button onClick={() => setRenaming(true)} aria-label={t('Ajustes')} className="grid size-10 place-items-center rounded-full text-white/55 transition active:scale-90 active:bg-white/10">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </header>

      <section className="mx-5 mt-5 grid grid-cols-2 gap-3">
        <Stat
          label={mine > 0 ? t('Te deben') : mine < 0 ? t('Debés') : t('Tu saldo')}
          value={money(Math.abs(mine))}
          tone={mine > 0 ? 'text-violet-300' : mine < 0 ? 'text-rose-400' : ''}
          hint={mine === 0 ? t('Estás a mano') : t('Ver en Cuentas')}
        />
        <Stat label={t('Gasto del grupo')} value={money(total)} hint={plural(expenses.length, '{n} gasto', '{n} gastos')} />
      </section>

      <div className="mt-5 px-5">
        <GlassTabs
          aria-label={t('Sección')}
          value={view}
          onValueChange={(v) => setView(v as View)}
          className="w-full [&>[role=radio]]:flex-1"
          highlightClassName="bg-linear-to-b from-violet-500 to-violet-700 shadow-[0_4px_16px_-4px_rgba(139,92,246,.7)]"
          options={[
            { value: 'gastos', label: t('Gastos') },
            { value: 'cuentas', label: `${t('Cuentas')}${transfers.length ? ` · ${transfers.length}` : ''}` },
            { value: 'amigos', label: t('Amigos') },
          ]}
        />
      </div>

      {view === 'gastos' && <InstallBanner />}

      {view === 'gastos' && (
        <ul className="mt-3">
          {expenses.length === 0 && <Empty>{t('Cargá el primer gasto con el botón de abajo.')}</Empty>}
          {expenses.map((e) => {
            const split = e.participants.length > 1
            return (
              <li key={e.id}>
                <button onClick={() => setSplitting(e)} className={`flex w-full items-center gap-3.5 px-5 py-3 text-left transition-opacity active:bg-white/[.04] ${e.settled ? 'opacity-60' : ''}`}>
                  <div className="relative">
                    <div className="grid size-12 place-items-center rounded-full bg-white/[.06] text-[22px] ring-1 ring-white/[.06]">{e.icon}</div>
                    <Avatar friend={person(e.payer)} size={20} className="absolute -right-1 -bottom-1 ring-2 ring-[#09080d]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{e.title}</p>
                    <p className="truncate text-[13px] text-white/45">
                      {whoPaid(e)} · {dayLabel(e.date)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="text-[16px] font-bold tabular-nums">{money(totalOf(e))}</span>
                    {e.settled ? (
                      <SettledChip />
                    ) : split ? (
                      <div className="flex items-center gap-1">
                        <div className="flex -space-x-1.5">
                          {e.participants.slice(0, 4).map((id) => (
                            <Avatar key={id} friend={person(id)} size={18} className="ring-2 ring-[#09080d]" />
                          ))}
                        </div>
                        <span className="text-[12px] text-white/45">{t('{amount} c/u', { amount: money(sharesOf(e)[e.participants[e.participants.length - 1]]) })}</span>
                      </div>
                    ) : (
                      <span className="flex h-7 items-center gap-1 rounded-full bg-linear-to-b from-violet-500 to-violet-700 pr-3 pl-2.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(139,92,246,.8)]">
                        <Plus size={11} /> {t('Dividir')}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {view === 'cuentas' && (
        <Accounts
          people={people}
          bal={bal}
          transfers={transfers}
          payments={payments}
          expenses={expenses}
          onOpen={setSplitting}
          myName={myName}
          person={person}
          nameOf={nameOf}
          onPaid={(x) => {
            setPayments((ps) => [{ id: uid(), ...x, date: Date.now() }, ...ps])
            toast.success(t('Transferencia registrada'), { description: `${nameOf(x.from)} → ${nameOf(x.to)} · ${money(x.amount)}` })
          }}
          onUndo={(id) => setPayments((ps) => ps.filter((p) => p.id !== id))}
        />
      )}

      {view === 'amigos' && (
        <Friends
          friends={friends}
          setFriends={setFriends}
          bal={bal}
          expenses={expenses}
          onAdd={() => setAddingFriend(true)}
          onReset={() => {
            setExpenses([])
            setFriends([])
            setPayments([])
            setView('gastos')
            toast.success(t('Listo, empezás de cero'), { description: t('Sumá a tus amigos desde la pestaña Amigos') })
          }}
        />
      )}

      {/* Only on Gastos, and gone while a sheet is open: the sheets' glass buttons would refract it from behind. */}
      {view === 'gastos' && !splitting && !adding && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex animate-[rise_.3s_ease-out] justify-center pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <GlassButton size="xl" material="tinted" className="pointer-events-auto bg-violet-600 text-white shadow-[0_10px_40px_-8px_rgba(139,92,246,.75)]" onClick={() => setAdding(true)} icon={<Plus size={16} />} iconPosition="start">
            {t('Nuevo gasto')}
          </GlassButton>
        </div>
      )}

      <NewExpense
        open={adding}
        onOpenChange={setAdding}
        people={people}
        person={person}
        nameOf={nameOf}
        onSave={(e, thenSplit) => {
          setExpenses((es) => [e, ...es])
          setView('gastos')
          if (thenSplit) setTimeout(() => setSplitting(e), 350)
        }}
      />

      {splitting && (
        <SplitSheet
          key={splitting.id}
          expense={splitting}
          people={people}
          person={person}
          nameOf={nameOf}
          myName={myName}
          onClose={() => setSplitting(null)}
          onSave={async (next) => {
            await new Promise((r) => setTimeout(r, 500))
            const saved: Expense = { ...splitting, ...next, settled: undefined }
            setExpenses((es) => es.map((x) => (x.id === saved.id ? saved : x)))
            const n = next.participants.length
            setTimeout(
              () =>
                toast.success(n > 1 ? t('Cuenta dividida') : t('Gasto guardado'), {
                  description: n > 1 ? t('{total} entre {n} · {each} c/u', { total: money(totalOf(saved)), n, each: money(sharesOf(saved)[next.participants[n - 1]]) }) : saved.title,
                }),
              420,
            )
          }}
          onSettle={(settled) => {
            const id = splitting.id
            const mark = (v: boolean) => setExpenses((es) => es.map((x) => (x.id === id ? { ...x, settled: v ? Date.now() : undefined } : x)))
            mark(settled)
            if (settled)
              toast.success(t('Cuenta saldada'), {
                description: t('{title} ya no cuenta en los saldos', { title: splitting.title }),
                action: { label: t('Deshacer'), onAction: () => mark(false) },
              })
          }}
          onAddFriends={() =>
            new Promise<string[]>((resolve) => {
              friendWaiter.current = resolve
              setAddingFriend(true)
            })
          }
          onDelete={() => {
            const gone = splitting
            setExpenses((es) => es.filter((x) => x.id !== gone.id))
            toast(t('Cuenta eliminada'), { description: gone.title, action: { label: t('Deshacer'), onAction: () => setExpenses((es) => [gone, ...es]) } })
          }}
        />
      )}

      <AddFriendDialog
        open={addingFriend}
        onOpenChange={(o) => {
          setAddingFriend(o)
          // Closed without adding anyone: let the sheet stop waiting.
          if (!o)
            setTimeout(() => {
              friendWaiter.current?.([])
              friendWaiter.current = null
            }, 0)
        }}
        onAdd={addFriends}
        friends={friends}
      />

      <SettingsDialog open={renaming} onOpenChange={setRenaming} name={myName} onSave={setMyName} />

      <GlassToaster gather={false} side="top" align="center" title={t('Avisos')} labels={{ less: t('Ver menos'), clear: t('Borrar') }} />
    </div>
  )
}

/** Invites to install Split: a button on Android, the two taps to do on iPhone. Hidden once installed or dismissed. */
function InstallBanner() {
  const how = useInstall()
  const [dismissed, setDismissed] = usePersisted('split.installHint', false)
  if (how.kind === 'none' || dismissed) return null
  return (
    <div className="mx-5 mt-4 flex animate-rise items-center gap-3 rounded-3xl bg-linear-to-br from-violet-600/30 to-fuchsia-500/10 p-3.5 ring-1 ring-violet-300/20">
      <img src="/icon-192.png" alt="" className="size-11 shrink-0 rounded-[12px]" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold">{t('Instalá Split en tu teléfono')}</p>
        <p className="text-[12px] leading-snug text-white/55">
          {how.kind === 'ios' ? (
            <>
              {t('Tocá')} <ShareIcon small /> {t('Compartir y después “Agregar a inicio”.')}
            </>
          ) : (
            t('Se abre como una app y funciona sin conexión.')
          )}
        </p>
      </div>
      {how.kind === 'prompt' && (
        <button onClick={how.install} className="h-8 shrink-0 rounded-full bg-violet-500 px-3.5 text-[13px] font-semibold text-white active:scale-95">
          {t('Instalar')}
        </button>
      )}
      <button onClick={() => setDismissed(true)} aria-label={t('Ahora no')} className="grid size-7 shrink-0 place-items-center rounded-full text-white/40 active:bg-white/10">
        <svg width="10" height="10" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M2 2l8 8M10 2l-8 8" />
        </svg>
      </button>
    </div>
  )
}

const LANG_NAMES: Record<Lang, string> = { es: 'Español', en: 'English', pt: 'Português' }

/** Your name, plus the language and currency when the phone's own aren't the right ones. */
function SettingsDialog({ open, onOpenChange, name, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; name: string; onSave: (n: string) => void }) {
  const [value, setValue] = useState(name)
  const [lang, setLang] = useState<Lang | ''>(LANG_CHOICE)
  const [currency, setCurrency] = useState(CURRENCY_CHOICE)
  const ok = value.trim().length > 0
  const currencyName = (() => {
    const names = new Intl.DisplayNames(LOCALE, { type: 'currency' })
    return (c: string) => `${names.of(c) ?? c} (${c})`
  })()
  const field = 'mt-1.5 h-11 w-full appearance-none rounded-2xl bg-white/10 px-4 text-[16px] text-white outline-none'
  return (
    <GlassDialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setValue(name)
          setLang(LANG_CHOICE)
          setCurrency(CURRENCY_CHOICE)
        }
        onOpenChange(o)
      }}
    >
      <GlassDialogContent tint={0.9}>
        <GlassDialogTitle>{t('Ajustes')}</GlassDialogTitle>
        <GlassDialogDescription>{t('Tu nombre es como aparecés en los mensajes que mandás al grupo.')}</GlassDialogDescription>
        <label className="mt-4 block text-[13px] text-white/50">
          {t('Tu nombre')}
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={30}
            autoCapitalize="words"
            placeholder={t('Tu nombre')}
            className={`${field} placeholder:text-white/35`}
          />
        </label>
        <label className="mt-3 block text-[13px] text-white/50">
          {t('Idioma')}
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang | '')} className={field}>
            <option value="">{t('Como el teléfono')}</option>
            {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
              <option key={l} value={l}>
                {LANG_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="mt-3 block text-[13px] text-white/50">
          {t('Moneda')}
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={field}>
            <option value="">{t('Como el teléfono')}</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {currencyName(c)}
              </option>
            ))}
          </select>
        </label>
        <GlassDialogFooter>
          <GlassDialogClose>{t('Cancelar')}</GlassDialogClose>
          <GlassDialogClose
            variant="solid"
            className="!bg-violet-600"
            disabled={!ok}
            onClick={() => {
              if (!ok) return
              onSave(value.trim().replace(/\s+/g, ' '))
              if (lang !== LANG_CHOICE || currency !== CURRENCY_CHOICE) setTimeout(() => saveRegional(lang, currency), 150)
            }}
          >
            {t('Guardar')}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

function Accounts({
  people,
  bal,
  transfers,
  payments,
  expenses,
  person,
  nameOf,
  onPaid,
  onUndo,
  onOpen,
  myName,
}: {
  people: string[]
  bal: Record<string, number>
  transfers: { from: string; to: string; amount: number }[]
  payments: Payment[]
  expenses: Expense[]
  person: (id: string) => Person
  nameOf: (id: string) => string
  onPaid: (t: { from: string; to: string; amount: number }) => void
  onUndo: (id: string) => void
  onOpen: (e: Expense) => void
  myName: string
}) {
  const [scope, setScope] = useState<'todos' | 'juntadas'>('todos')
  const [open, setOpen] = useState<string | null>(null)
  // The group reads these messages, so you go by your name instead of "Vos".
  const named = (id: string) => (id === ME ? myName : nameOf(id))
  const max = Math.max(1, ...people.map((id) => Math.abs(bal[id] ?? 0)))
  const outings = expenses.filter((e) => e.participants.length > 1)
  const shareAll = () =>
    shareText([t('Split · Cómo quedamos a mano con todos'), '', ...transfers.map((x) => t('• {from} le transfiere {amount} a {to}', { from: named(x.from), amount: money(x.amount), to: named(x.to) }))].join('\n'))

  return (
    <div className="mt-4">
      <div className="px-5">
        <GlassTabs
          aria-label={t('Ver cuentas')}
          size="sm"
          value={scope}
          onValueChange={(v) => setScope(v as 'todos' | 'juntadas')}
          highlightClassName="bg-white/15"
          options={[
            { value: 'todos', label: t('Con todos') },
            { value: 'juntadas', label: `${t('Por juntada')}${outings.length ? ` · ${outings.length}` : ''}` },
          ]}
        />
      </div>

      {scope === 'todos' ? (
        <>
          <SectionTitle className="mt-5">{t('Saldos')}</SectionTitle>
          <ul className="px-5">
            {people.map((id) => {
              const v = Math.round(bal[id] ?? 0)
              return (
                <li key={id} className="flex items-center gap-3 py-2">
                  <Avatar friend={person(id)} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[15px] font-semibold">{nameOf(id)}</p>
                      <p className={`text-[14px] font-bold tabular-nums ${v > 0 ? 'text-violet-300' : v < 0 ? 'text-rose-400' : 'text-white/35'}`}>
                        {v === 0 ? t('A mano') : t(v > 0 ? (id === ME ? 'Te deben {amount}' : 'Le deben {amount}') : id === ME ? 'Debés {amount}' : 'Debe {amount}', { amount: money(Math.abs(v)) })}
                      </p>
                    </div>
                    <div className="relative mt-1.5 h-1.5 rounded-full bg-white/[.06]">
                      <div
                        className={`absolute top-0 h-full rounded-full transition-all duration-500 ${v >= 0 ? 'left-1/2 bg-linear-to-r from-violet-500 to-fuchsia-400' : 'right-1/2 bg-rose-400/80'}`}
                        style={{ width: `${(Math.abs(v) / max) * 50}%` }}
                      />
                      <div className="absolute top-[-2px] left-1/2 h-2.5 w-px bg-white/20" />
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <SectionTitle className="mt-6">{t('Para quedar a mano')}</SectionTitle>
          {transfers.length === 0 ? (
            <p className="px-5 py-6 text-center text-[15px] text-white/40">{t('Todos están a mano 🎉')}</p>
          ) : (
            <TransferList transfers={transfers} person={person} nameOf={nameOf} onPaid={onPaid} />
          )}
          {transfers.length > 0 && (
            <div className="mx-5 mt-4">
              <GlassButton size="lg" material="tinted" className="w-full bg-violet-600 text-white" icon={<ShareIcon />} iconPosition="start" onClick={shareAll}>
                {t('Compartir en el grupo')}
              </GlassButton>
            </div>
          )}

          {payments.length > 0 && (
            <>
              <SectionTitle className="mt-6">{t('Transferencias hechas')}</SectionTitle>
              <ul className="px-5">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2 text-[14px]">
                    <span className="grid size-6 place-items-center rounded-full bg-violet-500/20 text-[12px] text-violet-300">✓</span>
                    <span className="flex-1 truncate text-white/80">
                      {nameOf(p.from)} → {nameOf(p.to)} · <b className="text-white tabular-nums">{money(p.amount)}</b>
                    </span>
                    <span className="text-[12px] text-white/30">{dayLabel(p.date)}</span>
                    <button onClick={() => onUndo(p.id)} className="text-[13px] font-medium text-white/40 active:text-white">
                      {t('Deshacer')}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <>
          <p className="px-5 pt-4 pb-2 text-[13px] text-white/40">{t('Cada juntada por separado: tocá una para ver quién le pasa a quién y mandarlo al grupo.')}</p>
          {outings.length === 0 && <p className="px-8 py-12 text-center text-[15px] text-white/40">{t('Todavía no dividiste ninguna cuenta.')}</p>}
          <ul className="flex flex-col gap-2.5 px-5">
            {outings.map((e) => {
              const ts = billTransfers(e)
              const expanded = open === e.id
              return (
                <li key={e.id} className={`overflow-hidden rounded-3xl bg-white/[.04] ring-1 transition ${expanded ? 'ring-violet-400/30' : 'ring-white/[.06]'}`}>
                  <button onClick={() => setOpen(expanded ? null : e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={expanded}>
                    <div className="grid size-11 shrink-0 place-items-center rounded-full bg-white/[.06] text-[20px]">{e.icon}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{e.title}</p>
                      <p className="truncate text-[12px] text-white/45">
                        {dayLabel(e.date)} · {plural(e.participants.length, '{n} persona', '{n} personas')} · {money(totalOf(e))}
                      </p>
                    </div>
                    {e.settled ? (
                      <SettledChip />
                    ) : (
                      <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap text-violet-300">
                        {plural(ts.length, '{n} pase', '{n} pases')}
                      </span>
                    )}
                    <svg width="12" height="12" viewBox="0 0 12 12" className={`shrink-0 text-white/30 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M2.5 4.5L6 8l3.5-3.5" />
                    </svg>
                  </button>
                  {expanded && (
                    <div className="animate-rise px-4 pb-4">
                      {ts.length === 0 ? (
                        <p className="py-2 text-[14px] text-white/45">{t('Nadie le debe nada a nadie en esta juntada.')}</p>
                      ) : (
                        <ul className="border-t border-white/[.06] pt-1">
                          {ts.map((x) => (
                            <li key={`${x.from}-${x.to}`} className="flex items-center gap-2 py-1.5 text-[14px]">
                              <Avatar friend={person(x.from)} size={24} />
                              <span className="truncate font-medium">{nameOf(x.from)}</span>
                              <Arrow />
                              <Avatar friend={person(x.to)} size={24} />
                              <span className="truncate font-medium">{nameOf(x.to)}</span>
                              <span className="ml-auto pl-2 font-bold whitespace-nowrap tabular-nums">{money(x.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-3 flex gap-2">
                        <GlassButton material="tinted" pull={false} className="flex-1 bg-violet-600 text-white" icon={<ShareIcon />} iconPosition="start" onClick={() => shareText(billMessage(e, named))}>
                          {t('Enviar al grupo')}
                        </GlassButton>
                        <GlassButton material="tinted" pull={false} className="bg-[#241e33] text-white" onClick={() => onOpen(e)}>
                          {t('Ver cuenta')}
                        </GlassButton>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

function TransferList({
  transfers,
  person,
  nameOf,
  onPaid,
}: {
  transfers: { from: string; to: string; amount: number }[]
  person: (id: string) => Person
  nameOf: (id: string) => string
  onPaid: (t: { from: string; to: string; amount: number }) => void
}) {
  return (
    <ul className="mx-5 overflow-hidden rounded-3xl bg-white/[.04] ring-1 ring-white/[.06]">
      {transfers.map((x) => (
        <li key={`${x.from}-${x.to}`} className="flex items-center gap-3 border-b border-white/[.06] px-4 py-3 last:border-0">
          <div className="flex items-center">
            <Avatar friend={person(x.from)} size={34} />
            <Arrow className="mx-0.5" />
            <Avatar friend={person(x.to)} size={34} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-white/80">
              {nameOf(x.from)} → {nameOf(x.to)}
            </p>
            <p className="text-[16px] font-bold tabular-nums">{money(x.amount)}</p>
          </div>
          <button onClick={() => onPaid(x)} className="h-8 rounded-full bg-white/10 px-3.5 text-[13px] font-semibold text-white ring-1 ring-white/10 transition active:scale-90 active:bg-violet-600">
            {t('Hecho')}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Arrow({ className = '' }: { className?: string }) {
  return (
    <svg width="18" height="10" viewBox="0 0 22 12" className={`shrink-0 text-white/35 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 6h17M14 1.5L19 6l-5 4.5" />
    </svg>
  )
}

function SettledChip() {
  return (
    <span className="flex h-6 items-center gap-1 rounded-full bg-violet-500/15 px-2 text-[12px] font-semibold whitespace-nowrap text-violet-300">
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
      {t('Saldada')}
    </span>
  )
}

function Stat({ label, value, hint, tone = '' }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="rounded-3xl bg-white/[.04] p-4 ring-1 ring-white/[.06]">
      <p className="text-[13px] font-medium text-white/50">{label}</p>
      <p className={`mt-1 text-[24px] leading-tight font-extrabold tracking-tight tabular-nums ${tone}`}>{value}</p>
      <p className="mt-0.5 text-[12px] text-white/35">{hint}</p>
    </div>
  )
}

function SectionTitle({ children, className = '' }: { children: string; className?: string }) {
  return <h2 className={`px-5 pb-1 text-[13px] font-semibold tracking-[.12em] text-violet-300/60 uppercase ${className}`}>{children}</h2>
}

function Empty({ children }: { children: string }) {
  return <li className="px-8 py-16 text-center text-[15px] text-white/40">{children}</li>
}

function ShareIcon({ small = false }: { small?: boolean }) {
  return (
    <svg width={small ? 13 : 17} height={small ? 13 : 17} className={small ? 'inline -translate-y-px text-violet-300' : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v6.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V12" />
    </svg>
  )
}

function Plus({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 1.5v9M1.5 6h9" />
    </svg>
  )
}

function Friends({
  friends,
  setFriends,
  bal,
  expenses,
  onAdd,
  onReset,
}: {
  friends: Friend[]
  setFriends: (f: Friend[]) => void
  bal: Record<string, number>
  expenses: Expense[]
  onAdd: () => void
  onReset: () => void
}) {
  const [confirmReset, setConfirmReset] = useState(false)
  const [query, setQuery] = useState('')
  const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const shown = friends.filter((f) => fold(f.name).includes(fold(query.trim())) || (f.phone ?? '').replace(/\D/g, '').includes(query.replace(/\D/g, '') || '\u0000'))
  return (
    <div className="mt-3">
      <button onClick={onAdd} className="mx-5 mb-1 flex h-12 w-[calc(100%-2.5rem)] items-center justify-center gap-2 rounded-2xl bg-white/[.06] text-[15px] font-semibold text-white ring-1 ring-violet-400/25 transition active:scale-[.98] active:bg-violet-600">
        <Plus size={13} /> {t('Agregar amigo')}
      </button>
      {friends.length > 4 && (
        <label className="mx-5 mt-3 flex h-11 items-center gap-2 rounded-2xl bg-white/[.06] px-3.5 ring-1 ring-white/[.06] focus-within:ring-violet-400/40">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-white/40" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" placeholder={t('Buscar amigo')} enterKeyHint="search" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-white/35" />
        </label>
      )}
      {query && shown.length === 0 && <p className="px-5 pt-6 text-center text-[14px] text-white/40">{t('Nadie se llama así en tu grupo.')}</p>}
      <ul>
        {shown.map((f) => {
          const v = Math.round(bal[f.id] ?? 0)
          const used = expenses.some((e) => e.payer === f.id || e.participants.includes(f.id) || spentBy(e, f.id) > 0)
          const paid = expenses.reduce((s, e) => s + spentBy(e, f.id), 0)
          return (
            <li key={f.id} className="flex items-center gap-3.5 px-5 py-3">
              <Avatar friend={f} size={48} />
              <div className="flex-1">
                <p className="text-[16px] font-semibold">{f.name}</p>
                {f.phone && <p className="text-[12px] text-white/35">{f.phone}</p>}
                <p className="text-[13px] text-white/45">
                  {t('Pagó {amount}', { amount: money(paid) })} ·{' '}
                  <span className={v > 0 ? 'text-violet-300' : v < 0 ? 'text-rose-400' : ''}>{v === 0 ? t('a mano') : v > 0 ? t('le deben {amount}', { amount: money(v) }) : t('debe {amount}', { amount: money(-v) })}</span>
                </p>
              </div>
              <button
                onClick={() => (used ? toast(t('Tiene gastos cargados'), { description: t('Eliminá o editá esos gastos primero') }) : setFriends(friends.filter((x) => x.id !== f.id)))}
                className={`text-[13px] font-medium ${used ? 'text-white/20' : 'text-white/45 active:text-rose-400'}`}
                aria-label={t('Quitar a {name}', { name: f.name })}
              >
                {t('Quitar')}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mx-5 mt-8 border-t border-white/[.06] pt-6 text-center">
        <GlassButton material="tinted" pull={false} className="bg-white/[.07] text-rose-400" onClick={() => setConfirmReset(true)}>
          {t('Empezar de cero')}
        </GlassButton>
        <p className="mt-2 text-[12px] text-white/35">{t('Borra los ejemplos y todo lo cargado en este teléfono.')}</p>
      </div>

      <GlassDialog alert open={confirmReset} onOpenChange={setConfirmReset}>
        <GlassDialogContent tint={0.9}>
          <GlassDialogTitle>{t('¿Empezar de cero?')}</GlassDialogTitle>
          <GlassDialogDescription>{t('Se borran todas las cuentas, los amigos y las transferencias guardadas en este teléfono. No se puede deshacer.')}</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>{t('Cancelar')}</GlassDialogClose>
            <GlassDialogClose variant="destructive" onClick={onReset}>
              {t('Borrar todo')}
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}

function NewExpense({
  open,
  onOpenChange,
  people,
  person,
  nameOf,
  onSave,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  people: string[]
  person: (id: string) => Person
  nameOf: (id: string) => string
  onSave: (e: Expense, thenSplit: boolean) => void
}) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [icon, setIcon] = useState(ICONS[0])
  const [payer, setPayer] = useState<string>(ME)
  const value = parseMoney(amount)
  const valid = title.trim() && value > 0
  const save = (thenSplit: boolean) => {
    if (!valid) return
    onSave({ id: uid(), title: title.trim(), icon, payer, participants: [payer], contributions: [{ id: uid(), person: payer, amount: value, note: title.trim() }], date: Date.now() }, thenSplit)
    setTitle('')
    setAmount('')
    setPayer(ME)
  }
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent tint={0.88}>
        <GlassDialogTitle>{t('Nueva cuenta')}</GlassDialogTitle>
        <GlassDialogDescription>{t('¿Quién pagó primero y cuánto? Después sumás lo que puso cada uno.')}</GlassDialogDescription>
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-x-1.5 gap-y-2">
            {people.map((id) => (
              <button key={id} type="button" onClick={() => setPayer(id)} className="flex w-11 shrink-0 flex-col items-center gap-1" aria-pressed={payer === id}>
                <Avatar friend={person(id)} size={36} className={`transition ${payer === id ? 'outline-2 outline-offset-2 outline-violet-400' : 'opacity-50'}`} />
                <span className={`text-[11px] ${payer === id ? 'font-semibold' : 'text-white/50'}`}>{nameOf(id)}</span>
              </button>
            ))}
          </div>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('¿Qué se pagó? Ej: Estadía en la casa')} className="h-11 rounded-2xl bg-white/10 px-4 text-[16px] outline-none placeholder:text-white/35" />
          <input value={amount} onChange={(e) => setAmount(formatAmountInput(e.target.value))} placeholder={money(240000)} inputMode="decimal" className="h-11 rounded-2xl bg-white/10 px-4 text-[16px] font-semibold tabular-nums outline-none placeholder:text-white/35" />
          <div className="flex flex-wrap gap-1.5">
            {ICONS.map((i) => (
              <button key={i} type="button" onClick={() => setIcon(i)} className={`grid size-9 place-items-center rounded-full text-[18px] transition ${icon === i ? 'scale-110 bg-violet-500/35' : 'bg-white/[.06]'}`}>
                {i}
              </button>
            ))}
          </div>
        </div>
        <GlassDialogFooter>
          <GlassDialogClose onClick={() => save(false)} disabled={!valid}>
            {t('Solo guardar')}
          </GlassDialogClose>
          <GlassDialogClose variant="solid" className="!bg-violet-600" onClick={() => save(true)} disabled={!valid}>
            {t('Dividir')}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
