import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../src/summary.js'

test('a name in quotes may hold a comma, and a bad amount is reported with its line', () => {
  const text = ['name,amount', '"Popescu, Ana",10.5', 'Dan,abc', 'Ion,4.5'].join('\n')
  assert.deepEqual(summarize(text), {
    count: 2,
    total: 15,
    names: ['Popescu, Ana', 'Ion'],
    errors: [{ line: 3, reason: 'bad amount' }]
  })
})
