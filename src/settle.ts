export type Transfer = { from: string; to: string; amount: number }

/**
 * Who pays whom to leave everyone even, given each person's balance
 * (positive: the group owes them; negative: they owe the group).
 *
 * Everyone who owes pays their whole part to one person: whoever put in the most (the biggest
 * creditor). Then that person passes each of the others who put in more than their share what
 * they are owed. So nobody who owes pays two people, and the ones who put in more settle among
 * themselves. On a tie for the biggest creditor, the first one in the list collects.
 */
export function settle(b: Record<string, number>): Transfer[] {
  const byAmount = (a: { v: number }, z: { v: number }) => z.v - a.v
  // Array.prototype.sort is stable, so ties keep the order of the people.
  const debt = Object.entries(b)
    .filter(([, v]) => v < -0.5)
    .map(([id, v]) => ({ id, v: -v }))
    .sort(byAmount)
  const cred = Object.entries(b)
    .filter(([, v]) => v > 0.5)
    .map(([id, v]) => ({ id, v }))
    .sort(byAmount)
  if (!debt.length || !cred.length) return []

  const [hub, ...others] = cred
  const out: Transfer[] = []
  for (const d of debt) {
    const amount = Math.round(d.v)
    if (amount > 0) out.push({ from: d.id, to: hub.id, amount })
  }
  for (const c of others) {
    const amount = Math.round(c.v)
    if (amount > 0) out.push({ from: hub.id, to: c.id, amount })
  }
  return out
}
