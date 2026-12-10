import { useMemo, useRef, useState } from 'react'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { AddFriendDialog, type NewFriend } from './AddFriend'
import { Avatar } from './Avatar'
import {
  ME,
  MY_NAME,
  SEED_EXPENSES,
  SEED_FRIENDS,
  balances,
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
import { GooFilter, SplitSheet } from './SplitSheet'

type View = 'gastos' | 'cuentas' | 'amigos'
const ICONS = ['🍽️', '☕', '🍕', '🍺', '🛒', '🚕', '🏠', '🎟️', '✈️', '🎁']

export default function App() {
  const [expenses, setExpenses] = usePersisted<Expense[]>('split.v3.expenses', loadExpenses(SEED_EXPENSES))
  const [friends, setFriends] = usePersisted<Friend[]>('split.v2.friends', SEED_FRIENDS)
  const [payments, setPayments] = usePersisted<Payment[]>('split.v2.payments', [])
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
    if (added) toast.success(added === 1 ? `${list[0].name} se sumó al grupo` : `Se sumaron ${added} amigos`)
    friendWaiter.current?.(ids)
    friendWaiter.current = null
  }

  const people = useMemo(() => [ME, ...friends.map((f) => f.id)], [friends])
  const person = (id: string): Person => (id === ME ? ME : (friends.find((f) => f.id === id) ?? { id, name: '?', hue: 0 }))
  const nameOf = (id: string) => (id === ME ? 'Vos' : (friends.find((f) => f.id === id)?.name ?? '?'))
  const whoPaid = (e: Expense) => {
    const ids = [...new Set(e.contributions.map((c) => c.person))]
    if (ids.length <= 1) return ids[0] === ME ? 'Pagaste vos' : `Pagó ${nameOf(ids[0] ?? e.payer)}`
    const names = ids.map(nameOf)
    return `Pusieron ${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
  }

  const bal = useMemo(() => balances(people, expenses, payments), [people, expenses, payments])
  const transfers = useMemo(() => settle(bal), [bal])
  const total = expenses.reduce((s, e) => s + totalOf(e), 0)
  const mine = Math.round(bal[ME] ?? 0)

  return (
    <div className="mx-auto min-h-dvh max-w-[480px] bg-white pt-[max(1rem,env(safe-area-inset-top))] pb-36 text-[#111]">
      <GooFilter />

      <header className="flex items-center gap-3 px-5 pt-2">
        <Avatar friend={ME} size={40} />
        <h1 className="flex-1 text-[26px] font-extrabold tracking-tight">Split</h1>
      </header>

      <section className="mx-5 mt-5 grid grid-cols-2 gap-3">
        <Stat
          label={mine > 0 ? 'Te deben' : mine < 0 ? 'Debés' : 'Tu saldo'}
          value={money(Math.abs(mine))}
          tone={mine > 0 ? 'text-emerald-600' : mine < 0 ? 'text-rose-500' : ''}
          hint={mine === 0 ? 'Estás a mano' : 'Ver en Cuentas'}
        />
        <Stat label="Gasto del grupo" value={money(total)} hint={`${expenses.length} gasto${expenses.length === 1 ? '' : 's'}`} />
      </section>

      <div className="mt-5 px-5">
        <GlassTabs
          aria-label="Sección"
          value={view}
          onValueChange={(v) => setView(v as View)}
          className="w-full"
          options={[
            { value: 'gastos', label: 'Gastos' },
            { value: 'cuentas', label: `Cuentas${transfers.length ? ` · ${transfers.length}` : ''}` },
            { value: 'amigos', label: 'Amigos' },
          ]}
        />
      </div>

      {view === 'gastos' && (
        <ul className="mt-3">
          {expenses.length === 0 && <Empty>Cargá el primer gasto con el botón de abajo.</Empty>}
          {expenses.map((e) => {
            const split = e.participants.length > 1
            return (
              <li key={e.id}>
                <button onClick={() => setSplitting(e)} className={`flex w-full items-center gap-3.5 px-5 py-3 text-left transition-opacity active:bg-neutral-50 ${e.settled ? 'opacity-60' : ''}`}>
                  <div className="relative">
                    <div className="grid size-12 place-items-center rounded-full bg-neutral-100 text-[22px]">{e.icon}</div>
                    <Avatar friend={person(e.payer)} size={20} className="absolute -right-1 -bottom-1 ring-2 ring-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold">{e.title}</p>
                    <p className="truncate text-[13px] text-neutral-500">
                      {whoPaid(e)} · {dayLabel(e.date)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="text-[16px] font-bold tabular-nums">{money(totalOf(e))}</span>
                    {e.settled ? (
                      <span className="flex h-6 items-center gap-1 rounded-full bg-emerald-50 px-2 text-[12px] font-semibold text-emerald-600">
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M3.5 8.5l3 3 6-7" />
                        </svg>
                        Saldada
                      </span>
                    ) : split ? (
                      <div className="flex items-center gap-1">
                        <div className="flex -space-x-1.5">
                          {e.participants.slice(0, 4).map((id) => (
                            <Avatar key={id} friend={person(id)} size={18} className="ring-2 ring-white" />
                          ))}
                        </div>
                        <span className="text-[12px] text-neutral-500">{money(sharesOf(e)[e.participants[e.participants.length - 1]])} c/u</span>
                      </div>
                    ) : (
                      <span className="flex h-7 items-center gap-1 rounded-full bg-[#111] pr-3 pl-2.5 text-[13px] font-semibold text-white">
                        <Plus size={11} /> Dividir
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
          person={person}
          nameOf={nameOf}
          onPaid={(t) => {
            setPayments((ps) => [{ id: uid(), ...t, date: Date.now() }, ...ps])
            toast.success('Transferencia registrada', { description: `${nameOf(t.from)} → ${nameOf(t.to)} · ${money(t.amount)}` })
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
            toast.success('Listo, empezás de cero', { description: 'Sumá a tus amigos desde la pestaña Amigos' })
          }}
        />
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <GlassButton size="xl" className="pointer-events-auto" onClick={() => setAdding(true)} icon={<Plus size={16} />} iconPosition="start">
          Nuevo gasto
        </GlassButton>
      </div>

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
          onClose={() => setSplitting(null)}
          onSave={async (next) => {
            await new Promise((r) => setTimeout(r, 500))
            const saved: Expense = { ...splitting, ...next, settled: undefined }
            setExpenses((es) => es.map((x) => (x.id === saved.id ? saved : x)))
            const n = next.participants.length
            setTimeout(
              () =>
                toast.success(n > 1 ? 'Cuenta dividida' : 'Gasto guardado', {
                  description: n > 1 ? `${money(totalOf(saved))} entre ${n} · ${money(sharesOf(saved)[next.participants[n - 1]])} c/u` : saved.title,
                }),
              420,
            )
          }}
          onSettle={(settled) => {
            const id = splitting.id
            const mark = (v: boolean) => setExpenses((es) => es.map((x) => (x.id === id ? { ...x, settled: v ? Date.now() : undefined } : x)))
            mark(settled)
            if (settled)
              toast.success('Cuenta saldada', {
                description: `${splitting.title} ya no cuenta en los saldos`,
                action: { label: 'Deshacer', onAction: () => mark(false) },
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
            toast('Cuenta eliminada', { description: gone.title, action: { label: 'Deshacer', onAction: () => setExpenses((es) => [gone, ...es]) } })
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
      />

      <GlassToaster gather={false} side="top" align="center" title="Avisos" labels={{ less: 'Ver menos', clear: 'Borrar' }} />
    </div>
  )
}

function Accounts({
  people,
  bal,
  transfers,
  payments,
  person,
  nameOf,
  onPaid,
  onUndo,
}: {
  people: string[]
  bal: Record<string, number>
  transfers: { from: string; to: string; amount: number }[]
  payments: Payment[]
  person: (id: string) => Person
  nameOf: (id: string) => string
  onPaid: (t: { from: string; to: string; amount: number }) => void
  onUndo: (id: string) => void
}) {
  const max = Math.max(1, ...people.map((id) => Math.abs(bal[id] ?? 0)))
  const share = async () => {
    // The group reads this, so you go by your name instead of "Vos".
    const named = (id: string) => (id === ME ? MY_NAME : nameOf(id))
    const text = ['Split · Cómo quedamos a mano', ...transfers.map((t) => `• ${named(t.from)} le transfiere ${money(t.amount)} a ${named(t.to)}`)].join('\n')
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        toast.success('Resumen copiado', { description: 'Pegalo en el grupo' })
      }
    } catch {
      /* the person closed the share sheet */
    }
  }

  return (
    <div className="mt-4">
      <SectionTitle>Saldos</SectionTitle>
      <ul className="px-5">
        {people.map((id) => {
          const v = Math.round(bal[id] ?? 0)
          return (
            <li key={id} className="flex items-center gap-3 py-2">
              <Avatar friend={person(id)} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[15px] font-semibold">{nameOf(id)}</p>
                  <p className={`text-[14px] font-bold tabular-nums ${v > 0 ? 'text-emerald-600' : v < 0 ? 'text-rose-500' : 'text-neutral-400'}`}>
                    {v === 0 ? 'A mano' : `${v > 0 ? (id === ME ? 'Te deben' : 'Le deben') : id === ME ? 'Debés' : 'Debe'} ${money(Math.abs(v))}`}
                  </p>
                </div>
                <div className="relative mt-1.5 h-1.5 rounded-full bg-neutral-100">
                  <div
                    className={`absolute top-0 h-full rounded-full transition-all duration-500 ${v >= 0 ? 'left-1/2 bg-emerald-500' : 'right-1/2 bg-rose-400'}`}
                    style={{ width: `${(Math.abs(v) / max) * 50}%` }}
                  />
                  <div className="absolute top-[-2px] left-1/2 h-2.5 w-px bg-neutral-300" />
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      <SectionTitle className="mt-6">Para quedar a mano</SectionTitle>
      {transfers.length === 0 ? (
        <p className="px-5 py-6 text-center text-[15px] text-neutral-400">Todos están a mano 🎉</p>
      ) : (
        <ul className="mx-5 overflow-hidden rounded-3xl bg-neutral-100/80">
          {transfers.map((t) => (
            <li key={`${t.from}-${t.to}`} className="flex items-center gap-3 border-b border-white px-4 py-3 last:border-0">
              <div className="flex items-center">
                <Avatar friend={person(t.from)} size={34} />
                <svg width="22" height="12" viewBox="0 0 22 12" className="mx-0.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 6h17M14 1.5L19 6l-5 4.5" />
                </svg>
                <Avatar friend={person(t.to)} size={34} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">
                  {nameOf(t.from)} → {nameOf(t.to)}
                </p>
                <p className="text-[16px] font-bold tabular-nums">{money(t.amount)}</p>
              </div>
              <button onClick={() => onPaid(t)} className="h-8 rounded-full bg-[#111] px-3.5 text-[13px] font-semibold text-white transition active:scale-90">
                Hecho
              </button>
            </li>
          ))}
        </ul>
      )}
      {transfers.length > 0 && (
        <div className="mx-5 mt-4">
          <GlassButton size="lg" material="tinted" className="w-full bg-emerald-500 text-white" icon={<ShareIcon />} iconPosition="start" onClick={share}>
            Compartir en el grupo
          </GlassButton>
        </div>
      )}

      {payments.length > 0 && (
        <>
          <SectionTitle className="mt-6">Transferencias hechas</SectionTitle>
          <ul className="px-5">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 text-[14px]">
                <span className="grid size-6 place-items-center rounded-full bg-emerald-100 text-emerald-600">✓</span>
                <span className="flex-1 truncate">
                  {nameOf(p.from)} → {nameOf(p.to)} · <b className="tabular-nums">{money(p.amount)}</b>
                </span>
                <button onClick={() => onUndo(p.id)} className="text-[13px] font-medium text-neutral-400 active:text-neutral-700">
                  Deshacer
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, hint, tone = '' }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="rounded-3xl bg-neutral-100/80 p-4">
      <p className="text-[13px] font-medium text-neutral-500">{label}</p>
      <p className={`mt-1 text-[24px] leading-tight font-extrabold tracking-tight tabular-nums ${tone}`}>{value}</p>
      <p className="mt-0.5 text-[12px] text-neutral-400">{hint}</p>
    </div>
  )
}

function SectionTitle({ children, className = '' }: { children: string; className?: string }) {
  return <h2 className={`px-5 pb-1 text-[13px] font-semibold tracking-wide text-neutral-400 uppercase ${className}`}>{children}</h2>
}

function Empty({ children }: { children: string }) {
  return <li className="px-8 py-16 text-center text-[15px] text-neutral-400">{children}</li>
}

function ShareIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
  return (
    <div className="mt-3">
      <button onClick={onAdd} className="mx-5 mb-1 flex h-12 w-[calc(100%-2.5rem)] items-center justify-center gap-2 rounded-2xl bg-[#111] text-[15px] font-semibold text-white transition active:scale-[.98]">
        <Plus size={13} /> Agregar amigo
      </button>
      <ul>
        {friends.map((f) => {
          const v = Math.round(bal[f.id] ?? 0)
          const used = expenses.some((e) => e.payer === f.id || e.participants.includes(f.id) || spentBy(e, f.id) > 0)
          const paid = expenses.reduce((s, e) => s + spentBy(e, f.id), 0)
          return (
            <li key={f.id} className="flex items-center gap-3.5 px-5 py-3">
              <Avatar friend={f} size={48} />
              <div className="flex-1">
                <p className="text-[16px] font-semibold">{f.name}</p>
                {f.phone && <p className="text-[12px] text-neutral-400">{f.phone}</p>}
                <p className="text-[13px] text-neutral-500">
                  Pagó {money(paid)} ·{' '}
                  <span className={v > 0 ? 'text-emerald-600' : v < 0 ? 'text-rose-500' : ''}>{v === 0 ? 'a mano' : v > 0 ? `le deben ${money(v)}` : `debe ${money(-v)}`}</span>
                </p>
              </div>
              <button
                onClick={() => (used ? toast('Tiene gastos cargados', { description: 'Eliminá o editá esos gastos primero' }) : setFriends(friends.filter((x) => x.id !== f.id)))}
                className={`text-[13px] font-medium ${used ? 'text-neutral-300' : 'text-neutral-400 active:text-red-500'}`}
                aria-label={`Quitar a ${f.name}`}
              >
                Quitar
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mx-5 mt-8 border-t border-neutral-100 pt-6 text-center">
        <GlassButton material="tinted" pull={false} className="bg-neutral-100 text-rose-500" onClick={() => setConfirmReset(true)}>
          Empezar de cero
        </GlassButton>
        <p className="mt-2 text-[12px] text-neutral-400">Borra los ejemplos y todo lo cargado en este teléfono.</p>
      </div>

      <GlassDialog alert open={confirmReset} onOpenChange={setConfirmReset}>
        <GlassDialogContent tint={0.9}>
          <GlassDialogTitle>¿Empezar de cero?</GlassDialogTitle>
          <GlassDialogDescription>Se borran todas las cuentas, los amigos y las transferencias guardadas en este teléfono. No se puede deshacer.</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancelar</GlassDialogClose>
            <GlassDialogClose variant="destructive" onClick={onReset}>
              Borrar todo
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
        <GlassDialogTitle>Nueva cuenta</GlassDialogTitle>
        <GlassDialogDescription>¿Quién pagó primero y cuánto? Después sumás lo que puso cada uno.</GlassDialogDescription>
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-x-1.5 gap-y-2">
            {people.map((id) => (
              <button key={id} type="button" onClick={() => setPayer(id)} className="flex w-11 shrink-0 flex-col items-center gap-1" aria-pressed={payer === id}>
                <Avatar friend={person(id)} size={36} className={`transition ${payer === id ? 'ring-2 ring-[#111] ring-offset-2' : 'opacity-50'}`} />
                <span className={`text-[11px] ${payer === id ? 'font-semibold' : 'text-black/50'}`}>{nameOf(id)}</span>
              </button>
            ))}
          </div>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="¿Qué se pagó? Ej: Estadía en la casa" className="h-11 rounded-2xl bg-black/5 px-4 text-[16px] outline-none" />
          <input value={amount} onChange={(e) => setAmount(formatAmountInput(e.target.value))} placeholder="$ 240.000" inputMode="decimal" className="h-11 rounded-2xl bg-black/5 px-4 text-[16px] font-semibold tabular-nums outline-none" />
          <div className="flex flex-wrap gap-1.5">
            {ICONS.map((i) => (
              <button key={i} type="button" onClick={() => setIcon(i)} className={`grid size-9 place-items-center rounded-full text-[18px] transition ${icon === i ? 'scale-110 bg-black/10' : 'bg-black/[.03]'}`}>
                {i}
              </button>
            ))}
          </div>
        </div>
        <GlassDialogFooter>
          <GlassDialogClose onClick={() => save(false)} disabled={!valid}>
            Solo guardar
          </GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={() => save(true)} disabled={!valid}>
            Dividir
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
