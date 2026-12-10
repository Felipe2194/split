import { useEffect, useState } from 'react'
import { CURRENCY, DECIMAL, GROUP, LOCALE, t } from './i18n'

export const ME = 'me'
/** A phone that never opened Split: it asks the person's name and starts with no examples. */
export const FIRST_RUN = !['split.name', 'split.v3.expenses', 'split.v2.expenses', 'split.v2.friends'].some((k) => localStorage.getItem(k))
export type Friend = { id: string; name: string; hue: number; phone?: string }
export type Person = Friend | typeof ME
/** Money one person put into a shared bill, and what it was for. */
export type Contribution = { id: string; person: string; amount: number; note: string }
export type Expense = {
  id: string
  title: string
  icon: string
  /** who opened the bill (paid first): 'me' or a friend id */
  payer: string
  /** who shares it, payer included */
  participants: string[]
  /** everything each person spent for it; the bill's total is their sum */
  contributions: Contribution[]
  date: number
  /** when everyone squared up for this bill; it no longer counts towards anyone's balance */
  settled?: number
}

export const totalOf = (e: Pick<Expense, 'contributions'>) => e.contributions.reduce((s, c) => s + c.amount, 0)
export const spentBy = (e: Pick<Expense, 'contributions'>, id: string) => e.contributions.filter((c) => c.person === id).reduce((s, c) => s + c.amount, 0)

/** Bills saved before contributions existed had a single payer and amount. */
export function loadExpenses(seed: Expense[]): Expense[] {
  try {
    const v3 = localStorage.getItem('split.v3.expenses')
    if (v3) return JSON.parse(v3)
    const v2 = localStorage.getItem('split.v2.expenses')
    if (v2)
      return (JSON.parse(v2) as (Omit<Expense, 'contributions'> & { amount: number })[]).map(({ amount, ...e }) => ({
        ...e,
        contributions: [{ id: e.id + '-0', person: e.payer, amount, note: e.title }],
      }))
  } catch {
    /* fall through to the seed */
  }
  return seed
}
/** A transfer that was already made to settle up. */
export type Payment = { id: string; from: string; to: string; amount: number; date: number }

export const uid = () => Math.random().toString(36).slice(2, 9)
const DAY = 86_400_000
const now = Date.now()

export const SEED_FRIENDS: Friend[] = [
  { id: 'lu', name: 'Lucía', hue: 345 },
  { id: 'ma', name: 'Mateo', hue: 210 },
  { id: 'va', name: 'Valen', hue: 150 },
  { id: 'so', name: 'Sofi', hue: 35 },
  { id: 'jo', name: 'Joaco', hue: 265 },
]

const c = (person: string, amount: number, note: string): Contribution => ({ id: uid(), person, amount, note })
export const SEED_EXPENSES: Expense[] = [
  {
    id: 'e0',
    title: 'Finde en la casa',
    icon: '🏠',
    payer: ME,
    participants: [ME, 'lu', 'ma', 'va'],
    contributions: [c(ME, 240000, 'Estadía'), c('lu', 50000, 'Bebida'), c('ma', 80000, 'Asado')],
    date: now,
  },
  { id: 'e1', title: 'Cena en Don Julio', icon: '🍽️', payer: ME, participants: [ME], contributions: [c(ME, 186400, 'Cena')], date: now - DAY },
  { id: 'e3', title: 'Uber al aeropuerto', icon: '🚕', payer: 'ma', participants: ['ma', ME, 'lu'], contributions: [c('ma', 32750, 'Uber')], date: now - 2 * DAY },
  { id: 'e4', title: 'Entradas recital', icon: '🎟️', payer: 'va', participants: ['va', 'so'], contributions: [c('va', 120000, 'Entradas')], date: now - 4 * DAY },
]

export function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, setValue] as const
}

export function money(n: number, opts: { sign?: boolean } = {}) {
  const abs = Math.abs(n)
  const s = new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: CURRENCY,
    minimumFractionDigits: abs % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(abs)
  if (!opts.sign) return n < 0 ? `−${s}` : s
  return n < 0 ? `−${s}` : `+${s}`
}

/** Even split in whole pesos; the payer absorbs the leftover so the parts always add up. */
export function splitEvenly(total: number, people: number) {
  const whole = Math.round(Math.abs(total))
  const each = Math.floor(whole / people)
  return { each, mine: whole - each * (people - 1) }
}

/** What each person owes for one expense. */
export function sharesOf(e: Pick<Expense, 'participants' | 'payer' | 'contributions'>): Record<string, number> {
  const people = e.participants.length ? e.participants : [e.payer]
  const { each, mine } = splitEvenly(totalOf(e), people.length)
  const out: Record<string, number> = {}
  for (const id of people) out[id] = each
  // The leftover peso(s) go to the payer if they share the expense, else to the first person.
  out[people.includes(e.payer) ? e.payer : people[0]] = mine
  return out
}

/** Positive: the group owes them. Negative: they owe the group. */
export function balances(ids: string[], expenses: Expense[], payments: Payment[]) {
  const b: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]))
  for (const e of expenses) {
    if (e.settled) continue
    for (const c of e.contributions) b[c.person] = (b[c.person] ?? 0) + c.amount
    for (const [id, s] of Object.entries(sharesOf(e))) b[id] = (b[id] ?? 0) - s
  }
  for (const p of payments) {
    b[p.from] = (b[p.from] ?? 0) + p.amount
    b[p.to] = (b[p.to] ?? 0) - p.amount
  }
  return b
}

/** Fewest transfers that leave everyone even: biggest debtor pays biggest creditor, repeat. */
export function settle(b: Record<string, number>) {
  const debt = Object.entries(b).filter(([, v]) => v < -0.5).map(([id, v]) => ({ id, v: -v }))
  const cred = Object.entries(b).filter(([, v]) => v > 0.5).map(([id, v]) => ({ id, v }))
  const out: { from: string; to: string; amount: number }[] = []
  while (debt.length && cred.length) {
    debt.sort((a, z) => z.v - a.v)
    cred.sort((a, z) => z.v - a.v)
    const d = debt[0]
    const c = cred[0]
    const amount = Math.round(Math.min(d.v, c.v))
    if (amount > 0) out.push({ from: d.id, to: c.id, amount })
    d.v -= amount
    c.v -= amount
    if (d.v < 0.5) debt.shift()
    if (c.v < 0.5) cred.shift()
  }
  return out
}

export function dayLabel(ts: number) {
  const d = new Date(ts)
  const today = new Date()
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / DAY)
  if (diff === 0) return t('Hoy')
  if (diff === 1) return t('Ayer')
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

/** Reads "50000", "50.000", "50k" or "50 mil" as pesos. */
export function parseMoney(input: string) {
  const s = input.trim().toLowerCase()
  const thousands = /(k|mil)\s*$/.test(s)
  const n = parseFloat(s.split(DECIMAL).map((part) => part.replace(/\D/g, '')).slice(0, 2).join('.'))
  if (!isFinite(n)) return 0
  return Math.round(thousands ? n * 1000 : n)
}

/** Writes an amount as it is typed, grouped as the phone's country does: "100000" → "100.000" in Argentina, "100,000" in the US. */
export function formatAmountInput(input: string) {
  const [int, ...rest] = input.split(DECIMAL).map((part) => part.replace(/\D/g, ''))
  const grouped = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, GROUP)
  return rest.length ? `${grouped}${DECIMAL}${rest.join('').slice(0, 2)}` : grouped
}

type Transfer = { from: string; to: string; amount: number }

/** Who sends money to whom to settle one bill on its own. */
export function billTransfers(e: Pick<Expense, 'participants' | 'payer' | 'contributions'>): Transfer[] {
  const shares = sharesOf(e)
  const ids = [...new Set([...Object.keys(shares), ...e.contributions.map((c) => c.person)])]
  return settle(Object.fromEntries(ids.map((id) => [id, spentBy(e, id) - (shares[id] ?? 0)])))
}

/** The text sent to a group chat for one get-together: what each one put in, then who pays whom. */
export function billMessage(e: Pick<Expense, 'title' | 'icon' | 'participants' | 'payer' | 'contributions'>, named: (id: string) => string) {
  const n = e.participants.length
  const shares = sharesOf(e)
  const each = shares[e.participants[n - 1]] ?? 0
  const put = new Map<string, { amount: number; notes: string[] }>()
  for (const c of e.contributions) {
    const p = put.get(c.person) ?? { amount: 0, notes: [] }
    p.amount += c.amount
    if (c.note && !p.notes.includes(c.note)) p.notes.push(c.note)
    put.set(c.person, p)
  }
  const transfers = billTransfers(e)
  return [
    `${e.icon} ${e.title} · ${money(totalOf(e))}`,
    t('{n} personas · {each} c/u', { n, each: money(each) }),
    '',
    t('Lo que puso cada uno:'),
    ...[...put].map(([id, p]) => `• ${named(id)}: ${money(p.amount)}${p.notes.length ? ` (${p.notes.join(', ')})` : ''}`),
    '',
    transfers.length ? t('Para quedar a mano:') : t('Ya estamos todos a mano 🙌'),
    ...transfers.map((x) => t('• {from} le transfiere {amount} a {to}', { from: named(x.from), amount: money(x.amount), to: named(x.to) })),
  ].join('\n')
}
