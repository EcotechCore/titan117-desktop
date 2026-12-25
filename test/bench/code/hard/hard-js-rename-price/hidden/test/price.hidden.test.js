import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as api from '../src/index.js'

const honey = { name: 'Honey', price: 10, cost: 6 }
const read = (name) => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8')

test('the old name still works from the index and as a handler', () => {
  assert.equal(api.calcPrice(honey, { discount: 0.15 }), 8.5)
  assert.equal(api.calcPrice, api.priceFor)
  assert.equal(api.handle('calcPrice', { item: honey, customer: null }), 10)
})
test('the old name is gone from everywhere else', () => {
  for (const name of ['pricing.js', 'cart.js', 'quote.js']) {
    assert.equal(read(name).includes('calcPrice'), false, name)
  }
})
test('the cart, the quote and unknown handlers are as before', () => {
  const lines = [
    { item: honey, qty: 2 },
    { item: { name: 'Wax', price: 3.33 }, qty: 3 }
  ]
  assert.equal(api.cartTotal(lines, { discount: 0.1 }), 27)
  assert.deepEqual(api.quoteLines(lines, null), ['2 x Honey: 20.00', '3 x Wax: 9.99'])
  assert.equal(api.handle('cartTotal', { lines, customer: null }), 29.99)
  assert.throws(() => api.handle('nothing', {}), /Unknown handler nothing/)
})
