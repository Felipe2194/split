import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { GlassActionButton, GlassBadge, GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator, GlassSlideToConfirm } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { Avatar } from './Avatar'
import { shareText } from './share'
import { ME, billMessage, formatAmountInput, money, parseMoney, settle, sharesOf, spentBy, totalOf, uid, type Contribution, type Expense, type Person } from './data'

type Pt = { x: number; y: number }
type Drag = { id: string; from: 'row' | 'bill'; x: number; y: number; sx: number; sy: number; moved: boolean }
type Leaving = { id: string; x: number; y: number; r: number }

const SPRING = 'cubic-bezier(.34,1.45,.55,1)'
const NOTES = ['🍖 Asado', '🍺 Bebida', '🛒 Súper', '🧊 Hielo', '⛽ Nafta', '🏠 Estadía']

/** Bubble radius and offsets (from the bill's centre) for n people, the payer first. */
function layout(n: number, room: number): { r: number; pts: Pt[] } {
  let r = n === 1 ? 66 : n === 2 ? 54 : n === 3 ? 46 : n === 4 ? 42 : n === 5 ? 38 : 35
  // Shrink to the room left: a row is ~2.2 radii tall, a ring of 4+ ~6.4.
  r = Math.min(r, room / (n >= 4 ? 6.4 : 2.2))
  const d = r * 2.08
  if (n === 1) return { r, pts: [{ x: 0, y: 0 }] }
  if (n === 2) return { r, pts: [{ x: -d / 2, y: 0 }, { x: d / 2, y: 0 }] }
  if (n === 3) return { r, pts: [{ x: 0, y: 0 }, { x: -d, y: 0 }, { x: d, y: 0 }] }
  const m = n - 1
  const pts: Pt[] = [{ x: 0, y: 0 }]
  for (let k = 0; k < m; k++) {
    const a = ((-90 + (k * 360) / m) * Math.PI) / 180
    pts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d })
  }
  return { r, pts }
}

/**
 * The part of the page that is actually visible. When the keyboard opens, iOS shrinks it and
 * scrolls the page under it; the sheet follows it so it stays put right above the keyboard.
 */
function useVisibleViewport() {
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
function useLockPageScroll() {
  useEffect(() => {
    const els = [document.documentElement, document.body]
    const prev = els.map((el) => el.style.overflow)
    els.forEach((el) => (el.style.overflow = 'hidden'))
    return () => els.forEach((el, i) => (el.style.overflow = prev[i]))
  }, [])
}

const ARENA_MAX = 280
const ARENA_MIN = 110

export function SplitSheet({
  expense,
  people: everyone,
  person,
  nameOf,
  myName,
  onClose,
  onSave,
  onDelete,
  onAddFriends,
  onSettle,
}: {
  expense: Expense
  /** everyone in the group, 'me' included */
  people: string[]
  person: (id: string) => Person
  nameOf: (id: string) => string
  /** How you appear in messages to the group (inside the app you are "Vos"). */
  myName: string
  onClose: () => void
  onSave: (next: Pick<Expense, 'participants' | 'contributions'>) => Promise<void>
  onDelete: () => void
  /** Opens the add-friend flow; resolves with the ids of whoever was added. */
  onAddFriends: () => Promise<string[]>
  /** Marks the bill as squared up (or opens it again). */
  onSettle: (settled: boolean) => void
}) {
  const payer = expense.payer
  const [shown, setShown] = useState(false)
  const [selected, setSelected] = useState<string[]>(() => expense.participants.filter((id) => id !== payer && everyone.includes(id)))
  const [contribs, setContribs] = useState<Contribution[]>(expense.contributions)
  const [editing, setEditing] = useState<string | null>(null)
  // A bill already split opens as its summary; editing it again is a deliberate step.
  const [mode, setMode] = useState<'summary' | 'edit'>(expense.participants.length > 1 ? 'summary' : 'edit')
  const fromSummary = useRef(mode === 'summary')
  const summary = mode === 'summary'
  const [settled, setSettled] = useState(!!expense.settled)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [entering, setEntering] = useState<Record<string, Pt>>({})
  const [leaving, setLeaving] = useState<Leaving[]>([])
  const [center, setCenter] = useState<Pt>({ x: 190, y: 220 })
  const sheetRef = useRef<HTMLDivElement>(null)
  const arenaRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const vp = useVisibleViewport()
  useLockPageScroll()
  const [arenaH, setArenaH] = useState(ARENA_MAX)

  const ids = [payer, ...selected]
  const bill = { payer, participants: ids, contributions: contribs }
  const total = totalOf(bill)
  const shares = sharesOf(bill)
  const net = (id: string) => spentBy(bill, id) - (shares[id] ?? 0)
  const row = everyone.filter((id) => id !== payer)
  // Who sends money to whom to settle this bill alone.
  const transfers = settle(Object.fromEntries(ids.map((id) => [id, net(id)])))
  const compact = vp.keyboard
  /** Typing with the keyboard up: the bubbles give way to a strip of everyone's result. */
  const strip = compact && !!editing
  const fingerprint = (ps: string[], cs: Contribution[]) =>
    JSON.stringify([[...ps].sort(), cs.map((c) => [c.person, c.amount, c.note]).sort()])
  const dirty = fingerprint(ids, contribs) !== fingerprint(expense.participants, expense.contributions)
  const discard = () => {
    setSelected(expense.participants.filter((id) => id !== payer && everyone.includes(id)))
    setContribs(expense.contributions)
    setEditing(null)
    setMode('summary')
  }

  // The bubbles get whatever height the visible screen leaves after everything else in the sheet.
  useLayoutEffect(() => {
    const s = sheetRef.current
    const a = arenaRef.current
    if (!s || !a) return
    const rest = s.scrollHeight - a.offsetHeight
    // The summary scrolls instead of squeezing its bubbles below a readable size.
    const want = Math.round(Math.max(summary ? 250 : ARENA_MIN, Math.min(ARENA_MAX, vp.height - 16 - rest)))
    if (Math.abs(want - arenaH) > 2) setArenaH(want)
  })

  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    return () => cancelAnimationFrame(id)
  }, [])

  const close = useCallback(() => {
    setShown(false)
    setTimeout(onClose, 380)
  }, [onClose])

  // Keep the bill's centre measured as the sheet changes shape (editor, keyboard, rotation).
  useLayoutEffect(() => {
    const measure = () => {
      const s = sheetRef.current?.getBoundingClientRect()
      const a = arenaRef.current?.getBoundingClientRect()
      if (s && a) setCenter({ x: a.left - s.left + a.width / 2, y: a.top - s.top + (sheetRef.current?.scrollTop ?? 0) + a.height / 2 })
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (sheetRef.current) ro.observe(sheetRef.current)
    return () => ro.disconnect()
  }, [])

  const toLocal = (e: { clientX: number; clientY: number }): Pt => {
    const s = sheetRef.current!.getBoundingClientRect()
    return { x: e.clientX - s.left, y: e.clientY - s.top }
  }

  const overBill = (p: Pt) => {
    const a = arenaRef.current!.getBoundingClientRect()
    const s = sheetRef.current!.getBoundingClientRect()
    const top = a.top - s.top
    return p.y > top - 10 && p.y < top + a.height + 10
  }

  const add = (id: string, at?: Pt) => {
    if (selected.includes(id)) return
    if (at) {
      setEntering((e) => ({ ...e, [id]: at }))
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          setEntering((e) => {
            const { [id]: _, ...rest } = e
            return rest
          }),
        ),
      )
    }
    setSelected((s) => [...s, id])
    navigator.vibrate?.(8)
  }

  /** Taking someone off the bill also takes off what they spent. */
  const remove = (id: string, at: Pt, r: number) => {
    setSelected((s) => s.filter((x) => x !== id))
    setContribs((cs) => cs.filter((c) => c.person !== id))
    if (editing === id) setEditing(null)
    setLeaving((l) => [...l, { id, ...at, r }])
    setTimeout(() => setLeaving((l) => l.filter((x) => x.id !== id)), 260)
    navigator.vibrate?.(5)
  }

  const startDrag = (e: RPointerEvent, id: string, from: Drag['from']) => {
    if (summary) return
    if ((e.target as HTMLElement).closest('input')) return
    e.preventDefault()
    const p = toLocal(e)
    setDrag({ id, from, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false })
  }

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      const p = toLocal(e)
      setDrag({ ...d, ...p, moved: d.moved || Math.hypot(p.x - d.sx, p.y - d.sy) > 6 })
    }
    const up = (e: PointerEvent) => {
      const d = dragRef.current
      setDrag(null)
      if (!d) return
      const p = toLocal(e)
      if (d.from === 'row') {
        if (!d.moved) selected.includes(d.id) ? setEditing(d.id) : add(d.id)
        else if (overBill(p)) add(d.id, p)
      } else if (!d.moved) {
        setEditing((cur) => (cur === d.id ? null : d.id))
      } else if (d.id !== payer && !overBill(p)) {
        remove(d.id, p, r)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  })

  const { r, pts } = layout(ids.length, arenaH)
  const slotOf = (id: string): Pt => {
    const i = ids.indexOf(id)
    return { x: center.x + pts[i].x, y: center.y + pts[i].y }
  }

  type Bubble = { id: string; x: number; y: number; r: number; still: boolean; on?: boolean; leaving?: boolean }
  const bubbles: Bubble[] = ids.map((id) => {
    const dragged = drag?.from === 'bill' && drag.id === id && drag.moved && id !== payer
    const e = entering[id]
    const p = dragged ? { x: drag!.x, y: drag!.y } : (e ?? slotOf(id))
    return { id, ...p, r: editing === id ? r * 1.12 : r, still: dragged || !!e, on: true }
  })
  if (drag?.from === 'row' && drag.moved && !selected.includes(drag.id)) {
    bubbles.push({ id: drag.id, x: drag.x, y: drag.y, r: overBill(drag) ? r : 30, still: true })
  }
  for (const l of leaving) bubbles.push({ ...l, still: true, leaving: true })

  const boxStyle = (b: Bubble) => ({
    width: b.r * 2,
    height: b.r * 2,
    transform: `translate(${b.x - b.r}px, ${b.y - b.r}px)`,
    transition: b.still ? 'width .25s, height .25s' : `transform .6s ${SPRING}, width .5s ${SPRING}, height .5s ${SPRING}`,
  })

  const each = shares[ids[ids.length - 1]] ?? 0

  return (
    <div className="fixed inset-x-0 z-40" style={{ top: vp.top, height: vp.height }} role="dialog" aria-modal="true" aria-label={`Dividir ${expense.title}`}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[3px] transition-opacity duration-300" style={{ opacity: shown ? 1 : 0 }} onClick={close} />
      <div
        ref={sheetRef}
        className={`absolute inset-x-2 mx-auto max-w-[440px] rounded-[44px] bg-[#110f17] bg-[radial-gradient(90%_45%_at_50%_0%,rgba(124,58,237,.22),transparent_70%)] ring-1 ring-violet-300/[.12] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white shadow-2xl select-none ${summary ? 'touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:none]' : 'touch-none overflow-hidden'}`}
        style={{
          bottom: 8,
          maxHeight: vp.height - 16,
          paddingBottom: compact ? 12 : undefined,
          transform: shown ? 'translateY(0)' : 'translateY(110%)',
          transition: `transform ${shown ? '.55s' : '.35s'} ${shown ? SPRING : 'cubic-bezier(.4,0,1,1)'}`,
        }}
      >
        {/* Goo: white circles blurred together and thresholded into one liquid body */}
        <div className="pointer-events-none absolute inset-0 transition-opacity duration-200" style={{ filter: 'url(#goo)', opacity: strip ? 0 : 1 }}>
          {bubbles.map((b) => (
            <div key={b.id + (b.leaving ? '-out' : '')} className={`absolute top-0 left-0 rounded-full bg-[#f4f1ff] ${b.leaving ? 'animate-pop' : ''}`} style={boxStyle(b)} />
          ))}
        </div>

        <div className={`relative flex items-start justify-between gap-3 px-6 ${compact ? 'pt-4' : 'pt-6'}`}>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-white/45">
              {expense.icon} {expense.title}
            </p>
            <div className="flex items-center gap-2">
              <h2 key={total} className="animate-tick text-[26px] leading-tight font-bold tracking-tight tabular-nums">
                {money(total)}
              </h2>
              {settled && summary && <GlassBadge dotColor="#a78bfa">Saldada</GlassBadge>}
            </div>
            {!compact && (
              <p className="text-[13px] text-white/45">
                {summary
                  ? `${money(each)} cada uno · ${ids.length} personas`
                  : ids.length > 1
                    ? `${money(each)} cada uno · tocá una burbuja`
                    : 'Arrastrá quiénes participan'}
              </p>
            )}
          </div>
          <button onClick={close} aria-label="Cerrar" className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/70 active:scale-90">
            <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M2 2l8 8M10 2l-8 8" />
            </svg>
          </button>
        </div>

        <div ref={arenaRef} style={{ height: strip ? 0 : arenaH, transition: `height .45s ${SPRING}` }} />
        {strip && (
          <div className="relative flex animate-rise gap-2 overflow-x-auto px-5 pt-3 [scrollbar-width:none]">
            {ids.map((id) => {
              const n = Math.round(net(id))
              return (
                <button
                  key={id}
                  ref={editing === id ? (el) => el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) : undefined}
                  // Keep the amount field focused so the keyboard stays up while switching person.
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => setEditing(id)}
                  className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-1 text-[13px] font-semibold tabular-nums transition ${editing === id ? 'bg-white text-black' : 'bg-white/[.08] text-white'}`}
                >
                  <Avatar friend={person(id)} size={26} />
                  <span className={n > 0 ? (editing === id ? 'text-violet-600' : 'text-violet-300') : ''}>
                    {n > 0 ? 'recibe ' : n < 0 ? 'pone ' : ''}
                    {n === 0 ? 'a mano' : money(Math.abs(n))}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {/* Labels ride on top of the goo, unfiltered, on the same springs */}
        <div className="pointer-events-none absolute inset-0 transition-opacity duration-200" style={{ opacity: strip ? 0 : 1, visibility: strip ? 'hidden' : undefined }}>
          {bubbles.map((b) => {
            const n = b.on ? Math.round(net(b.id)) : 0
            const spent = b.on ? spentBy(bill, b.id) : 0
            return (
              <div
                key={b.id + (b.leaving ? '-out' : '')}
                className={`absolute top-0 left-0 flex flex-col items-center justify-center text-black ${b.leaving ? 'animate-pop' : ''} ${b.on && !b.leaving && !summary ? 'pointer-events-auto cursor-pointer' : ''}`}
                style={boxStyle(b)}
                onPointerDown={b.on && !b.leaving ? (e) => startDrag(e, b.id, 'bill') : undefined}
              >
                {!b.on ? (
                  <Avatar friend={person(b.id)} size={b.r * 1.5} />
                ) : (
                  <>
                    {b.id === ME ? (
                      <span className="font-semibold text-black/60" style={{ fontSize: b.r * 0.22, lineHeight: 1.1 }}>
                        Vos
                      </span>
                    ) : (
                      <Avatar friend={person(b.id)} size={b.r * 0.4} />
                    )}
                    <span key={n} className={`animate-tick font-bold tracking-tight tabular-nums ${n > 0 ? 'text-violet-600' : ''}`} style={{ fontSize: b.r * 0.28, lineHeight: 1.15 }}>
                      {n === 0 ? '✓' : money(Math.abs(n))}
                    </span>
                    <span className="font-medium text-black/40" style={{ fontSize: Math.max(8.5, b.r * 0.2), lineHeight: 1.1 }}>
                      {n > 0 ? 'recibe' : n < 0 ? 'pone' : 'a mano'}
                    </span>
                    {/* The summary lists what each one spent below; small bubbles have no room for it. */}
                    {spent > 0 && !summary && b.r >= 38 && (
                      <span className="mt-px rounded-full bg-black/[.06] px-1.5 font-semibold whitespace-nowrap text-black/55 tabular-nums" style={{ fontSize: Math.max(8, b.r * 0.18), lineHeight: 1.5 }}>
                        gastó {money(spent)}
                      </span>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>

        {editing ? (
          <Editor
            id={editing}
            net={Math.round(net(editing))}
            compact={compact}
            name={editing === ME ? 'Vos' : nameOf(editing)}
            avatar={person(editing)}
            items={contribs.filter((c) => c.person === editing)}
            canRemove={editing !== payer && !compact}
            onAdd={(amount, note) => setContribs((cs) => [...cs, { id: uid(), person: editing, amount, note }])}
            onDelete={(cid) => setContribs((cs) => cs.filter((c) => c.id !== cid))}
            onRemovePerson={() => remove(editing, slotOf(editing), r)}
            onDone={() => setEditing(null)}
          />
        ) : (
          <>
            {transfers.length > 0 && (
              <div className="relative mx-5 mb-4 rounded-3xl bg-white/[.06] px-4 py-3">
                <p className="pb-1 text-[11px] font-semibold tracking-wide text-white/40 uppercase">Quién le pasa a quién</p>
                {transfers.map((t) => (
                  <div key={`${t.from}-${t.to}`} className="flex items-center gap-2 py-1 text-[14px]">
                    <Avatar friend={person(t.from)} size={22} className={t.from === ME ? 'ring-1 ring-white/30' : ''} />
                    <span className="truncate font-medium">{nameOf(t.from)}</span>
                    <svg width="16" height="10" viewBox="0 0 22 12" className="shrink-0 text-white/40" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 6h17M14 1.5L19 6l-5 4.5" />
                    </svg>
                    <Avatar friend={person(t.to)} size={22} className={t.to === ME ? 'ring-1 ring-white/30' : ''} />
                    <span className="truncate font-medium">{nameOf(t.to)}</span>
                    <span key={t.amount} className="ml-auto animate-tick pl-2 font-bold whitespace-nowrap tabular-nums">{money(t.amount)}</span>
                  </div>
                ))}
              </div>
            )}
            {summary ? (
              <div className="relative px-5">
                <div className="mb-4 max-h-44 touch-auto overflow-y-auto rounded-3xl bg-white/[.06] px-4 py-3">
                  <p className="pb-1 text-[11px] font-semibold tracking-wide text-white/40 uppercase">Qué gastó cada uno</p>
                  {contribs.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 py-1 text-[14px]">
                      <Avatar friend={person(c.person)} size={22} className={c.person === ME ? 'ring-1 ring-white/30' : ''} />
                      <span className="truncate font-medium">{nameOf(c.person)}</span>
                      <span className="truncate text-white/45">· {c.note}</span>
                      <span className="ml-auto pl-2 font-semibold whitespace-nowrap tabular-nums">{money(c.amount)}</span>
                    </div>
                  ))}
                </div>
                {settled ? (
                  <GlassButton
                    size="lg"
                    material="tinted"
                    pull={false}
                    className="w-full bg-[#241e33] text-white"
                    onClick={() => {
                      setSettled(false)
                      onSettle(false)
                    }}
                  >
                    Reabrir cuenta
                  </GlassButton>
                ) : (
                  <GlassActionButton
                    size="lg"
                    material="tinted"
                    className="w-full bg-violet-600 text-white"
                    pendingLabel="Saldando…"
                    successLabel="¡Cuenta saldada!"
                    icon={<Check />}
                    onAction={async () => {
                      await new Promise((r) => setTimeout(r, 700))
                      onSettle(true)
                      setTimeout(() => setSettled(true), 900)
                    }}
                  >
                    Marcar como saldada
                  </GlassActionButton>
                )}
                <GlassButtonGroup aria-label="Acciones de la cuenta" size="lg" material="tinted" className="mt-3 w-full bg-[#241e33] text-white">
                  <GlassButtonGroupItem
                    className="flex-1"
                    onClick={() => shareText(billMessage({ ...expense, participants: ids, contributions: contribs }, (id) => (id === ME ? myName : nameOf(id))))}
                  >
                    <Share /> Enviar
                  </GlassButtonGroupItem>
                  <GlassButtonGroupSeparator />
                  <GlassButtonGroupItem className="flex-1" onClick={() => setMode('edit')}>
                    <Pencil /> Editar
                  </GlassButtonGroupItem>
                  <GlassButtonGroupSeparator />
                  <GlassButtonGroupItem className="flex-1 text-rose-400" onClick={() => setConfirmDelete(true)}>
                    <Trash /> Eliminar
                  </GlassButtonGroupItem>
                </GlassButtonGroup>
              </div>
            ) : (
            <>
            <div className="relative flex flex-wrap justify-center gap-x-1.5 gap-y-3 px-3 pt-1 pb-5">
              {row.map((id) => {
                const on = selected.includes(id)
                const lifted = drag?.from === 'row' && drag.id === id && drag.moved && !on
                return (
                  <button
                    key={id}
                    onPointerDown={(e) => startDrag(e, id, 'row')}
                    className="flex w-[50px] touch-none flex-col items-center gap-1.5 outline-none"
                    aria-pressed={on}
                    aria-label={on ? `Cargar lo que gastó ${nameOf(id)}` : `Sumar a ${nameOf(id)}`}
                  >
                    <div className="relative transition-opacity" style={{ opacity: lifted ? 0.15 : 1 }}>
                      <Avatar friend={person(id)} size={46} className={on ? 'ring-2 ring-violet-400 ring-offset-2 ring-offset-[#110f17]' : id === ME ? 'ring-1 ring-white/30' : ''} />
                      {on && (
                        <span className="absolute -right-0.5 -bottom-0.5 grid size-[18px] place-items-center rounded-full bg-violet-500 text-white ring-2 ring-[#110f17]">
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2 5.2l2 2L8 3" />
                          </svg>
                        </span>
                      )}
                    </div>
                    <span className={`text-[11px] ${on ? 'text-white' : 'text-white/45'}`}>{nameOf(id)}</span>
                  </button>
                )
              })}
              <button
                onClick={async () => {
                  const added = await onAddFriends()
                  if (added.length) setSelected((s) => [...s, ...added.filter((id) => id !== payer && !s.includes(id))])
                }}
                className="flex w-[50px] flex-col items-center gap-1.5 outline-none"
                aria-label="Agregar amigo"
              >
                <span className="grid size-[46px] place-items-center rounded-full border-[1.5px] border-dashed border-white/30 text-white/60 active:bg-white/10">
                  <svg width="16" height="16" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M6 1.5v9M1.5 6h9" />
                  </svg>
                </span>
                <span className="text-[11px] text-white/45">Agregar</span>
              </button>
            </div>

            <div className="relative px-5">
              {total > 0 && (dirty || !fromSummary.current) ? (
                <GlassSlideToConfirm
                  key={`${ids.join()}|${total}`}
                  size="lg"
                  className="w-full"
                  fillClassName="bg-violet-500 text-white"
                  pendingLabel="Guardando"
                  successLabel="Listo"
                  onConfirm={async () => {
                    await onSave({ participants: ids, contributions: contribs })
                    close()
                  }}
                >
                  {ids.length > 1 ? `Deslizá para dividir entre ${ids.length}` : 'Deslizá para guardar'}
                </GlassSlideToConfirm>
              ) : (
                <div className="flex h-14 items-center justify-center rounded-full bg-white/[.06] text-[15px] font-medium text-white/35">
                  {total > 0 ? 'Sin cambios todavía' : 'Cargá al menos un gasto'}
                </div>
              )}
              {fromSummary.current ? (
                <button onClick={discard} className="mx-auto mt-3 block text-[13px] font-medium text-white/35 active:text-white/70">
                  {dirty ? 'Descartar cambios' : 'Volver al resumen'}
                </button>
              ) : (
                <div className="mt-3 flex justify-center">
                  <GlassButton
                    size="sm"
                    material="tinted"
                    pull={false}
                    className="bg-[#241e33] px-4 text-rose-400"
                    icon={<Trash />}
                    iconPosition="start"
                    onClick={() => setConfirmDelete(true)}
                  >
                    Eliminar cuenta
                  </GlassButton>
                </div>
              )}
            </div>
            </>
            )}
          </>
        )}
      </div>

      <GlassDialog alert open={confirmDelete} onOpenChange={setConfirmDelete}>
        <GlassDialogContent tint={0.92}>
          <GlassDialogTitle>¿Eliminar “{expense.title}”?</GlassDialogTitle>
          <GlassDialogDescription>Se borra la cuenta con todo lo que gastó cada uno ({money(total)}). Vas a poder deshacerlo por unos segundos.</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancelar</GlassDialogClose>
            <GlassDialogClose
              variant="destructive"
              onClick={() => {
                onDelete()
                close()
              }}
            >
              Eliminar
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}

const Check = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
)
const Share = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v6.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V12" />
  </svg>
)
const Pencil = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M11 2.5l2.5 2.5L5.5 13H3v-2.5z" />
  </svg>
)
const Trash = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 8.5h6.6l.7-8.5" />
  </svg>
)

/** What one person spent for the bill: a list they can add to and trim. */
function Editor({
  id,
  net,
  compact,
  name,
  avatar,
  items,
  canRemove,
  onAdd,
  onDelete,
  onRemovePerson,
  onDone,
}: {
  id: string
  /** what they end up putting in (negative) or getting back (positive) */
  net: number
  compact: boolean
  name: string
  avatar: Person
  items: Contribution[]
  canRemove: boolean
  onAdd: (amount: number, note: string) => void
  onDelete: (id: string) => void
  onRemovePerson: () => void
  onDone: () => void
}) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const value = parseMoney(amount)
  const spent = items.reduce((s, c) => s + c.amount, 0)

  // The same field serves whoever is picked, so the keyboard stays up between people.
  useEffect(() => {
    setAmount('')
    setNote('')
  }, [id])

  const submit = () => {
    if (value <= 0) return
    onAdd(value, note.trim() || 'Gasto')
    setAmount('')
    setNote('')
    inputRef.current?.focus()
  }

  return (
    <div className={`relative animate-rise touch-auto px-4 select-text ${compact ? 'pt-2' : 'pt-3'}`}>
      <div className="rounded-[30px] bg-white/[.07] p-4">
        <div className="flex items-center gap-3">
          <Avatar friend={avatar} size={36} className={avatar === ME ? 'ring-1 ring-white/30' : ''} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{name === 'Vos' ? 'Lo que gastaste vos' : `Lo que gastó ${name}`}</p>
            <p className="text-[12px] text-white/45 tabular-nums">
              {spent ? `Gastó ${money(spent)}` : 'Nada todavía'} ·{' '}
              <span key={net} className={`inline-block animate-tick font-semibold ${net > 0 ? 'text-violet-300' : net < 0 ? 'text-white/80' : ''}`}>
                {net > 0 ? `recibe ${money(net)}` : net < 0 ? `pone ${money(-net)}` : 'a mano'}
              </span>
            </p>
          </div>
          <button onClick={onDone} className="h-8 rounded-full bg-violet-500 px-4 text-[13px] font-semibold text-white active:scale-95">
            Listo
          </button>
        </div>

        {items.length > 0 && (
          <ul className={`mt-3 overflow-y-auto ${compact ? 'max-h-[74px]' : 'max-h-28'}`}>
            {items.map((c) => (
              <li key={c.id} className="flex items-center gap-2 border-t border-white/[.06] py-2 text-[14px]">
                <span className="flex-1 truncate text-white/80">{c.note}</span>
                <span className="font-semibold tabular-nums">{money(c.amount)}</span>
                <button onPointerDown={(e) => e.preventDefault()} onClick={() => onDelete(c.id)} aria-label={`Borrar ${c.note}`} className="grid size-6 place-items-center rounded-full text-white/40 active:bg-white/10">
                  <svg width="9" height="9" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M2 2l8 8M10 2l-8 8" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            ref={inputRef}
            autoFocus
            value={amount}
            onChange={(e) => setAmount(formatAmountInput(e.target.value))}
            inputMode="decimal"
            enterKeyHint="done"
            placeholder="$ 50.000"
            aria-label="Monto"
            className="h-11 w-[38%] min-w-0 rounded-2xl bg-white/10 px-3 text-[16px] font-semibold text-white tabular-nums outline-none placeholder:text-white/30 focus:bg-white/15"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="¿En qué?"
            aria-label="En qué"
            className="h-11 min-w-0 flex-1 rounded-2xl bg-white/10 px-3 text-[16px] text-white outline-none placeholder:text-white/30 focus:bg-white/15"
          />
          <button type="submit" disabled={value <= 0} aria-label="Agregar" onPointerDown={(e) => e.preventDefault()} className="grid size-11 shrink-0 place-items-center rounded-2xl bg-violet-500 text-white transition active:scale-90 disabled:opacity-30">
            <svg width="14" height="14" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 1.5v9M1.5 6h9" />
            </svg>
          </button>
        </form>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {NOTES.map((n) => (
            <button
              key={n}
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                const label = n.slice(n.indexOf(' ') + 1)
                // With an amount typed, the chip adds it right away: "50000" + Bebida.
                if (value > 0) {
                  onAdd(value, label)
                  setAmount('')
                  setNote('')
                } else {
                  setNote(label)
                  inputRef.current?.focus()
                }
              }}
              className={`h-7 shrink-0 rounded-full px-2.5 text-[12px] font-medium transition ${note === n.slice(n.indexOf(' ') + 1) ? 'bg-violet-500 text-white' : 'bg-white/[.08] text-white/70'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      {canRemove && (
        <button onClick={onRemovePerson} className="mx-auto mt-3 block text-[13px] font-medium text-white/35 active:text-red-400">
          Sacar de la cuenta
        </button>
      )}
    </div>
  )
}

/** Mounted once: the SVG filter that turns overlapping circles into liquid. */
export function GooFilter() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <filter id="goo" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="11" result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" />
        </filter>
      </defs>
    </svg>
  )
}
