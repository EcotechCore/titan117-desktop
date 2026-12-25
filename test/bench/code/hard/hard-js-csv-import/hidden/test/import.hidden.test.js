import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../src/summary.js'

test('a doubled quote inside quotes is one quote', () => {
  const out = summarize('name,amount\n"Ana ""the baker"" Pop",3\n')
  assert.deepEqual(out.names, ['Ana "the baker" Pop'])
  assert.equal(out.total, 3)
})
test('Windows line ends and blank lines; line numbers count the blank ones', () => {
  const out = summarize('name,amount\r\nAna,1\r\n\r\n,2\r\nDan,x\r\n\r\nIon,2.25\r\n')
  assert.deepEqual(out.names, ['Ana', 'Ion'])
  assert.equal(out.count, 2)
  assert.equal(out.total, 3.25)
  assert.deepEqual(out.errors, [
    { line: 4, reason: 'no name' },
    { line: 5, reason: 'bad amount' }
  ])
})
test('headers in any case, with spaces, and in any order', () => {
  const out = summarize(' AMOUNT , Name \n7,Ana\n0.5,Dan')
  assert.deepEqual(out.names, ['Ana', 'Dan'])
  assert.equal(out.total, 7.5)
  assert.deepEqual(out.errors, [])
})
test('a comma as the decimal sign, and spaces around a value', () => {
  const out = summarize('name,amount\nAna,"12,50"\n Dan , 1.25 \nIon,')
  assert.deepEqual(out.names, ['Ana', 'Dan'])
  assert.equal(out.total, 13.75)
  assert.deepEqual(out.errors, [{ line: 4, reason: 'bad amount' }])
})
test('a plain file is read as before', () => {
  assert.deepEqual(summarize('name,amount\nAna,1.1\nDan,2.2'), {
    count: 2,
    total: 3.3,
    names: ['Ana', 'Dan'],
    errors: []
  })
})
