import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyEvents, emptyState } from '../src/ledger.js'
import { lowStock } from '../src/report.js'

const at = (day) => '2026-04-' + String(day).padStart(2, '0') + 'T12:00:00Z'

test('returned adds back and adjusted sets the level', () => {
  const state = applyEvents(emptyState(), [
    { id: 'a', type: 'received', sku: 'wax', qty: 4, at: at(1) },
    { id: 'b', type: 'sold', sku: 'wax', qty: 3, at: at(2) },
    { id: 'c', type: 'returned', sku: 'wax', qty: 2, at: at(3) },
    { id: 'd', type: 'adjusted', sku: 'jars', qty: 7, at: at(4) },
    { id: 'e', type: 'adjusted', sku: 'wax', qty: 10, at: at(5) }
  ])
  assert.deepEqual(state.levels, { wax: 10, jars: 7 })
})
test('a sale of more than there is is rejected and changes nothing', () => {
  const state = applyEvents(emptyState(), [
    { id: 'a', type: 'received', sku: 'wax', qty: 2, at: at(1) },
    { id: 'b', type: 'sold', sku: 'wax', qty: 3, at: at(2) },
    { id: 'c', type: 'sold', sku: 'wax', qty: 2, at: at(3) }
  ])
  assert.deepEqual(state.levels, { wax: 0 })
  assert.deepEqual(state.rejected, [{ id: 'b', reason: 'not enough stock' }])
  assert.deepEqual(state.seen, ['a', 'b', 'c'])
})
test('an unknown type is rejected', () => {
  const state = applyEvents(emptyState(), [
    { id: 'x', type: 'lost', sku: 'wax', qty: 1, at: at(1) }
  ])
  assert.deepEqual(state.levels, {})
  assert.deepEqual(state.rejected, [{ id: 'x', reason: 'unknown type' }])
  assert.deepEqual(state.seen, ['x'])
})
test('the same time keeps the order of arrival, and a repeat inside one call is skipped', () => {
  const state = applyEvents(emptyState(), [
    { id: 'b', type: 'adjusted', sku: 'wax', qty: 5, at: at(2) },
    { id: 'c', type: 'adjusted', sku: 'wax', qty: 9, at: at(2) },
    { id: 'a', type: 'received', sku: 'wax', qty: 1, at: at(1) },
    { id: 'a', type: 'received', sku: 'wax', qty: 1, at: at(3) }
  ])
  assert.deepEqual(state.levels, { wax: 9 })
  assert.deepEqual(state.seen, ['a', 'b', 'c'])
})
test('the state passed in is left as it was', () => {
  const start = applyEvents(emptyState(), [
    { id: 'a', type: 'received', sku: 'wax', qty: 2, at: at(1) }
  ])
  const copy = JSON.parse(JSON.stringify(start))
  applyEvents(start, [
    { id: 'b', type: 'sold', sku: 'wax', qty: 5, at: at(2) },
    { id: 'c', type: 'received', sku: 'jars', qty: 1, at: at(3) }
  ])
  assert.deepEqual(start, copy)
})
test('the low stock report still reads the state', () => {
  const state = applyEvents(emptyState(), [
    { id: 'a', type: 'received', sku: 'wax', qty: 2, at: at(1) },
    { id: 'b', type: 'received', sku: 'jars', qty: 9, at: at(1) }
  ])
  assert.deepEqual(lowStock(state, 3), ['wax'])
})
