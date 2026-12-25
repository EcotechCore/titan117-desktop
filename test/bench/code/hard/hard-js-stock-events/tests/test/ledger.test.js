import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyEvents, emptyState } from '../src/ledger.js'

test('events are applied by their time, and an event seen before is skipped', () => {
  const first = applyEvents(emptyState(), [
    { id: 'e2', type: 'sold', sku: 'honey', qty: 2, at: '2026-03-02T10:00:00Z' },
    { id: 'e1', type: 'received', sku: 'honey', qty: 5, at: '2026-03-01T08:00:00Z' }
  ])
  assert.deepEqual(first.levels, { honey: 3 })
  assert.deepEqual(first.seen, ['e1', 'e2'])
  assert.deepEqual(first.rejected, [])

  const second = applyEvents(first, [
    { id: 'e2', type: 'sold', sku: 'honey', qty: 2, at: '2026-03-02T10:00:00Z' },
    { id: 'e3', type: 'sold', sku: 'honey', qty: 1, at: '2026-03-03T09:00:00Z' }
  ])
  assert.deepEqual(second.levels, { honey: 2 })
  assert.deepEqual(second.seen, ['e1', 'e2', 'e3'])
})
