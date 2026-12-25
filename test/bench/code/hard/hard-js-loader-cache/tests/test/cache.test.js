import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LoaderCache } from '../src/cache.js'

test('a load that failed is tried again the next time', async () => {
  let up = false
  let calls = 0
  const cache = new LoaderCache(async (key) => {
    calls++
    if (!up) throw new Error('The service is down')
    return key + '!'
  })
  await assert.rejects(cache.get('a'), /down/)
  up = true
  assert.equal(await cache.get('a'), 'a!')
  assert.equal(calls, 2)
})
