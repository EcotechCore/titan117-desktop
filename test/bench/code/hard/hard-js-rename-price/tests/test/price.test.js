import { test } from 'node:test'
import assert from 'node:assert/strict'
import { priceFor } from '../src/pricing.js'
import * as api from '../src/index.js'

const honey = { name: 'Honey', price: 10, cost: 6 }

test('the price has its new name', () => {
  assert.equal(priceFor(honey, { discount: 0.15 }), 8.5)
  assert.equal(api.priceFor(honey, null), 10)
  assert.equal(api.handle('priceFor', { item: honey, customer: { discount: 0.5 } }), 6)
})
