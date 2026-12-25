// Run with: npm test (node's own test runner; nothing to install).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settle, type Transfer } from '../src/settle.ts'

/** Each person's balance after the transfers; everyone should end at 0. */
function after(b: Record<string, number>, ts: Transfer[]) {
  const left = { ...b }
  for (const t of ts) {
    left[t.from] += t.amount
    left[t.to] -= t.amount
  }
  return left
}

function assertEven(b: Record<string, number>, ts: Transfer[]) {
  for (const [id, v] of Object.entries(after(b, ts))) assert.equal(v, 0, `${id} should end even, ends at ${v}`)
}

function assertNoDebtorPaysTwo(b: Record<string, number>, ts: Transfer[]) {
  for (const [id, v] of Object.entries(b)) {
    if (v < 0) assert.ok(ts.filter((t) => t.from === id).length <= 1, `${id} pays more than one person`)
  }
}

test('the pizza bill: everyone pays Eduardo, and Eduardo passes Yoana her part', () => {
  // ARS 337,000 among 6: ARS 56,166 each, Eduardo opened the bill and takes the leftover 4 pesos.
  const b = {
    eduardo: 250_000 - 56_170,
    camila: -56_166,
    gon: -56_166,
    julian: -56_166,
    agus: 15_000 - 56_166,
    yoana: 72_000 - 56_166,
  }
  const ts = settle(b)
  assert.deepEqual(ts, [
    { from: 'camila', to: 'eduardo', amount: 56_166 },
    { from: 'gon', to: 'eduardo', amount: 56_166 },
    { from: 'julian', to: 'eduardo', amount: 56_166 },
    { from: 'agus', to: 'eduardo', amount: 41_166 },
    { from: 'eduardo', to: 'yoana', amount: 15_834 },
  ])
  assertEven(b, ts)
  assertNoDebtorPaysTwo(b, ts)
})

test('three people put in more: the biggest one collects and passes the other two their part', () => {
  const b = { ana: 60_000, beto: 25_000, caro: 5_000, dani: -30_000, eli: -30_000, fede: -30_000 }
  const ts = settle(b)
  assert.deepEqual(ts, [
    { from: 'dani', to: 'ana', amount: 30_000 },
    { from: 'eli', to: 'ana', amount: 30_000 },
    { from: 'fede', to: 'ana', amount: 30_000 },
    { from: 'ana', to: 'beto', amount: 25_000 },
    { from: 'ana', to: 'caro', amount: 5_000 },
  ])
  assertEven(b, ts)
  assertNoDebtorPaysTwo(b, ts)
})

test('one person paid everything: everyone pays them', () => {
  const b = { me: 90_000, lu: -30_000, ma: -30_000, va: -30_000 }
  const ts = settle(b)
  assert.deepEqual(ts, [
    { from: 'lu', to: 'me', amount: 30_000 },
    { from: 'ma', to: 'me', amount: 30_000 },
    { from: 'va', to: 'me', amount: 30_000 },
  ])
})

test('a tie for who put in the most: the first one in the list collects', () => {
  const b = { lu: 20_000, ma: 20_000, va: -20_000, so: -20_000 }
  const ts = settle(b)
  assert.deepEqual(ts, [
    { from: 'va', to: 'lu', amount: 20_000 },
    { from: 'so', to: 'lu', amount: 20_000 },
    { from: 'lu', to: 'ma', amount: 20_000 },
  ])
  assertEven(b, ts)
})

test('nobody owes anything: no transfers, and leftovers under half a peso are ignored', () => {
  assert.deepEqual(settle({}), [])
  assert.deepEqual(settle({ me: 0, lu: 0 }), [])
  assert.deepEqual(settle({ me: 0.4, lu: -0.4 }), [])
})

test('random groups always end even, and nobody who owes pays two people', () => {
  let seed = 42
  const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31)
  for (let round = 0; round < 500; round++) {
    const n = 2 + Math.floor(rand() * 9)
    const values = Array.from({ length: n - 1 }, () => Math.round((rand() - 0.5) * 200_000))
    values.push(-values.reduce((s, v) => s + v, 0))
    const b = Object.fromEntries(values.map((v, i) => [`p${i}`, v]))
    const ts = settle(b)
    assertEven(b, ts)
    assertNoDebtorPaysTwo(b, ts)
    for (const t of ts) assert.ok(t.amount > 0)
  }
})
