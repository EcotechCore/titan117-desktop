import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LoaderCache } from '../src/cache.js'

function counting() {
  const calls = []
  const load = async (key) => {
    calls.push(key)
    return key + calls.length
  }
  return { calls, load }
}

test('an entry is loaded again ttlSeconds after it was loaded, however often it is read', async () => {
  let time = 0
  const { calls, load } = counting()
  const cache = new LoaderCache(load, { ttlSeconds: 10, now: () => time })
  assert.equal(await cache.get('a'), 'a1')
  for (time = 2000; time < 10000; time += 2000) assert.equal(await cache.get('a'), 'a1')
  assert.equal(calls.length, 1)
  time = 10000
  assert.equal(await cache.get('a'), 'a2')
  time = 19999
  assert.equal(await cache.get('a'), 'a2')
  time = 20000
  assert.equal(await cache.get('a'), 'a3')
})
test('callers at the same moment share one load, and keys are apart', async () => {
  const { calls, load } = counting()
  const cache = new LoaderCache(load)
  const [one, two, other] = await Promise.all([cache.get('a'), cache.get('a'), cache.get('b')])
  assert.equal(one, two)
  assert.notEqual(one, other)
  assert.deepEqual(calls, ['a', 'b'])
})
test('callers at the same moment all see the failure, and the next call loads again', async () => {
  let calls = 0
  const cache = new LoaderCache(async () => {
    calls++
    if (calls === 1) throw new Error('Not yet')
    return 'ok'
  })
  const results = await Promise.allSettled([cache.get('a'), cache.get('a')])
  assert.deepEqual(
    results.map((r) => r.status),
    ['rejected', 'rejected']
  )
  assert.equal(calls, 1)
  assert.equal(await cache.get('a'), 'ok')
  assert.equal(await cache.get('a'), 'ok')
  assert.equal(calls, 2)
})
test('clear forgets everything', async () => {
  const { calls, load } = counting()
  const cache = new LoaderCache(load)
  await cache.get('a')
  cache.clear()
  await cache.get('a')
  assert.equal(calls.length, 2)
})
