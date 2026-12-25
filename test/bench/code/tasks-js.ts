// The coding benchmark's JavaScript tasks (decisions §109, batch 7). Each is a
// small project with a failing test, the request a user would write, and a
// reference fix that proves the task can be solved and the checker is right.
import type { BenchTask } from './types'

const pkg = JSON.stringify({ name: 'bench', type: 'module', private: true }, null, 2) + '\n'
const head = (names: string, from: string): string =>
  `import { test } from 'node:test'\nimport assert from 'node:assert/strict'\nimport { ${names} } from '${from}'\n\n`

export const JS_TASKS: BenchTask[] = [
  {
    id: 'js-cart-total',
    language: 'javascript',
    kind: 'bug',
    request:
      'The cart total is wrong: it ignores quantities and returns long decimals. An item without a qty counts once. Fix src/cart.js so the tests pass.',
    files: {
      'package.json': pkg,
      'src/cart.js': `export function cartTotal(items) {
  let total = 0
  for (const item of items) total += item.price
  return total
}
`
    },
    tests: {
      'test/cart.test.js':
        head('cartTotal', '../src/cart.js') +
        `test('counts quantities and rounds to cents', () => {
  assert.equal(cartTotal([{ price: 12.5, qty: 2 }, { price: 0.1, qty: 3 }]), 25.3)
})
test('an empty cart is zero', () => {
  assert.equal(cartTotal([]), 0)
})
`
    },
    hidden: {
      'test/cart.hidden.test.js':
        head('cartTotal', '../src/cart.js') +
        `test('a missing quantity counts as one', () => {
  assert.equal(cartTotal([{ price: 1.25 }, { price: 2, qty: 0 }]), 1.25)
})
`
    },
    solution: {
      'src/cart.js': `export function cartTotal(items) {
  let cents = 0
  for (const item of items) cents += item.price * 100 * (item.qty ?? 1)
  return Math.round(cents + 1e-6) / 100
}
`
    }
  },
  {
    id: 'js-slugify',
    language: 'javascript',
    kind: 'bug',
    request:
      'slugify in src/slug.js keeps accents and makes double dashes from repeated spaces. Fix it.',
    files: {
      'package.json': pkg,
      'src/slug.js': `export function slugify(text) {
  return text.trim().toLowerCase().replace(/ /g, '-')
}
`
    },
    tests: {
      'test/slug.test.js':
        head('slugify', '../src/slug.js') +
        `test('lower-case words joined by single dashes, without accents', () => {
  assert.equal(slugify('  Miere de Salcâm  BIO '), 'miere-de-salcam-bio')
})
`
    },
    hidden: {
      'test/slug.hidden.test.js':
        head('slugify', '../src/slug.js') +
        `test('punctuation becomes one dash, none at the ends', () => {
  assert.equal(slugify('Țuică, 50% -- nouă!'), 'tuica-50-noua')
})
`
    },
    solution: {
      'src/slug.js': `export function slugify(text) {
  return text
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
`
    }
  },
  {
    id: 'js-paginate',
    language: 'javascript',
    kind: 'bug',
    request:
      'paginate in src/paginate.js loses the last page when the items do not fill it, and page numbers should start at 1. Fix it.',
    files: {
      'package.json': pkg,
      'src/paginate.js': `export function paginate(items, page, size) {
  const pages = Math.floor(items.length / size)
  const start = page * size
  return { pages, items: items.slice(start, start + size) }
}
`
    },
    tests: {
      'test/paginate.test.js':
        head('paginate', '../src/paginate.js') +
        `const seven = [1, 2, 3, 4, 5, 6, 7]
test('the first page is page 1', () => {
  assert.deepEqual(paginate(seven, 1, 3), { pages: 3, items: [1, 2, 3] })
})
test('the last page holds what is left', () => {
  assert.deepEqual(paginate(seven, 3, 3), { pages: 3, items: [7] })
})
`
    },
    hidden: {
      'test/paginate.hidden.test.js':
        head('paginate', '../src/paginate.js') +
        `test('nothing gives no pages, and a page past the end is empty', () => {
  assert.deepEqual(paginate([], 1, 3), { pages: 0, items: [] })
  assert.deepEqual(paginate([1, 2, 3], 2, 3), { pages: 1, items: [] })
})
`
    },
    solution: {
      'src/paginate.js': `export function paginate(items, page, size) {
  const pages = Math.ceil(items.length / size)
  const start = (page - 1) * size
  return { pages, items: items.slice(start, start + size) }
}
`
    }
  },
  {
    id: 'js-deep-merge',
    language: 'javascript',
    kind: 'bug',
    request:
      'deepMerge in src/merge.js changes its first argument and crashes when a value is null. It must return a new object, merge nested objects, and replace arrays and null as plain values.',
    files: {
      'package.json': pkg,
      'src/merge.js': `export function deepMerge(a, b) {
  for (const key of Object.keys(b)) {
    if (typeof b[key] === 'object') a[key] = deepMerge(a[key], b[key])
    else a[key] = b[key]
  }
  return a
}
`
    },
    tests: {
      'test/merge.test.js':
        head('deepMerge', '../src/merge.js') +
        `test('merges nested objects without changing the inputs', () => {
  const a = { name: 'x', opts: { color: 'red', size: 1 } }
  const out = deepMerge(a, { opts: { size: 2 }, extra: true })
  assert.deepEqual(out, { name: 'x', opts: { color: 'red', size: 2 }, extra: true })
  assert.deepEqual(a, { name: 'x', opts: { color: 'red', size: 1 } })
})
test('null and arrays replace', () => {
  assert.deepEqual(deepMerge({ a: { b: 1 }, list: [1, 2] }, { a: null, list: [3] }), {
    a: null,
    list: [3]
  })
})
`
    },
    solution: {
      'src/merge.js': `const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

export function deepMerge(a, b) {
  const out = { ...a }
  for (const key of Object.keys(b)) {
    out[key] = plain(b[key]) && plain(a?.[key]) ? deepMerge(a[key], b[key]) : b[key]
  }
  return out
}
`
    }
  },
  {
    id: 'js-csv-line',
    language: 'javascript',
    kind: 'bug',
    request:
      'parseLine in src/csv.js splits on every comma. A field in double quotes may contain commas, and two double quotes inside it mean one. Fix it.',
    files: {
      'package.json': pkg,
      'src/csv.js': `export function parseLine(line) {
  return line.split(',')
}
`
    },
    tests: {
      'test/csv.test.js':
        head('parseLine', '../src/csv.js') +
        `test('plain fields', () => {
  assert.deepEqual(parseLine('a,b,,d'), ['a', 'b', '', 'd'])
})
test('quoted fields keep commas and doubled quotes', () => {
  assert.deepEqual(parseLine('1,"Popescu, Ion","said ""hi""",x'), [
    '1',
    'Popescu, Ion',
    'said "hi"',
    'x'
  ])
})
`
    },
    solution: {
      'src/csv.js': `export function parseLine(line) {
  const out = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      out.push(field)
      field = ''
    } else field += c
  }
  out.push(field)
  return out
}
`
    }
  },
  {
    id: 'js-add-months',
    language: 'javascript',
    kind: 'bug',
    request:
      'addMonths in src/dates.js gives 3 March for 31 January plus one month. It should stop at the last day of the shorter month. Dates are "YYYY-MM-DD" strings.',
    files: {
      'package.json': pkg,
      'src/dates.js': `export function addMonths(date, months) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10)
}
`
    },
    tests: {
      'test/dates.test.js':
        head('addMonths', '../src/dates.js') +
        `test('an ordinary day', () => {
  assert.equal(addMonths('2026-03-15', 2), '2026-05-15')
})
test('the end of a long month stops at the end of a short one', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29')
})
`
    },
    hidden: {
      'test/dates.hidden.test.js':
        head('addMonths', '../src/dates.js') +
        `test('across a year, and backwards', () => {
  assert.equal(addMonths('2026-11-30', 3), '2027-02-28')
  assert.equal(addMonths('2026-03-31', -1), '2026-02-28')
})
`
    },
    solution: {
      'src/dates.js': `export function addMonths(date, months) {
  const d = new Date(date + 'T00:00:00Z')
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return d.toISOString().slice(0, 10)
}
`
    }
  },
  {
    id: 'js-lru-cache',
    language: 'javascript',
    kind: 'feature',
    request:
      'Write the LruCache class in src/lru.js: new LruCache(capacity), get(key) (undefined when missing), set(key, value) and a size getter. When it is full, set drops the entry used longest ago; get counts as a use.',
    files: {
      'package.json': pkg,
      'src/lru.js': `export class LruCache {
  constructor(capacity) {
    this.capacity = capacity
  }
}
`
    },
    tests: {
      'test/lru.test.js':
        head('LruCache', '../src/lru.js') +
        `test('drops the entry used longest ago', () => {
  const cache = new LruCache(2)
  cache.set('a', 1)
  cache.set('b', 2)
  assert.equal(cache.get('a'), 1)
  cache.set('c', 3)
  assert.equal(cache.get('b'), undefined)
  assert.equal(cache.get('a'), 1)
  assert.equal(cache.get('c'), 3)
  assert.equal(cache.size, 2)
})
`
    },
    hidden: {
      'test/lru.hidden.test.js':
        head('LruCache', '../src/lru.js') +
        `test('setting a key again updates it and counts as a use', () => {
  const cache = new LruCache(2)
  cache.set('a', 1)
  cache.set('b', 2)
  cache.set('a', 10)
  cache.set('c', 3)
  assert.equal(cache.get('a'), 10)
  assert.equal(cache.get('b'), undefined)
  assert.equal(cache.size, 2)
})
`
    },
    solution: {
      'src/lru.js': `export class LruCache {
  constructor(capacity) {
    this.capacity = capacity
    this.map = new Map()
  }

  get size() {
    return this.map.size
  }

  get(key) {
    if (!this.map.has(key)) return undefined
    const value = this.map.get(key)
    this.map.delete(key)
    this.map.set(key, value)
    return value
  }

  set(key, value) {
    this.map.delete(key)
    this.map.set(key, value)
    if (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value)
  }
}
`
    }
  },
  {
    id: 'js-version-compare',
    language: 'javascript',
    kind: 'bug',
    request:
      'compareVersions in src/version.js says 1.10.0 is older than 1.9.0. Compare the numbers as numbers; a missing part counts as 0. It returns -1, 0 or 1.',
    files: {
      'package.json': pkg,
      'src/version.js': `export function compareVersions(a, b) {
  if (a === b) return 0
  return a < b ? -1 : 1
}
`
    },
    tests: {
      'test/version.test.js':
        head('compareVersions', '../src/version.js') +
        `test('numbers, not text', () => {
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1)
  assert.equal(compareVersions('2.0.0', '10.0.0'), -1)
})
test('a missing part is zero', () => {
  assert.equal(compareVersions('1.2', '1.2.0'), 0)
  assert.equal(compareVersions('1.2', '1.2.1'), -1)
})
`
    },
    solution: {
      'src/version.js': `export function compareVersions(a, b) {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d !== 0) return d < 0 ? -1 : 1
  }
  return 0
}
`
    }
  },
  {
    id: 'js-retry',
    language: 'javascript',
    kind: 'bug',
    request:
      'retry in src/retry.js should call the async function up to `times` times and return its first result; after the last failure it throws that last error. Right now it returns a promise it never waits for and tries once too often.',
    files: {
      'package.json': pkg,
      'src/retry.js': `export async function retry(fn, times) {
  let last
  for (let i = 0; i <= times; i++) {
    try {
      return fn(i)
    } catch (error) {
      last = error
    }
  }
  throw last
}
`
    },
    tests: {
      'test/retry.test.js':
        head('retry', '../src/retry.js') +
        `test('returns the first success', async () => {
  let calls = 0
  const out = await retry(async () => {
    calls++
    if (calls < 3) throw new Error('not yet')
    return 'ok'
  }, 5)
  assert.equal(out, 'ok')
  assert.equal(calls, 3)
})
test('gives up after the given number of tries, with the last error', async () => {
  let calls = 0
  await assert.rejects(
    retry(async () => {
      calls++
      throw new Error('fail ' + calls)
    }, 3),
    /fail 3/
  )
  assert.equal(calls, 3)
})
`
    },
    solution: {
      'src/retry.js': `export async function retry(fn, times) {
  let last
  for (let i = 0; i < times; i++) {
    try {
      return await fn(i)
    } catch (error) {
      last = error
    }
  }
  throw last
}
`
    }
  },
  {
    id: 'js-invoice-vat',
    language: 'javascript',
    kind: 'multi-file',
    request:
      'Invoice totals are a cent off on some lines. VAT must be rounded to cents on each line (half up), then the lines are added. The rounding lives in src/tax.js; src/invoice.js uses it. Fix it where it belongs.',
    files: {
      'package.json': pkg,
      'src/tax.js': `export const VAT = 0.19

export function vatOf(net) {
  return Math.floor(net * VAT * 100) / 100
}
`,
      'src/invoice.js': `import { vatOf } from './tax.js'

export function invoice(lines) {
  let net = 0
  let vat = 0
  for (const line of lines) {
    const amount = line.price * line.qty
    net += amount
    vat += vatOf(amount)
  }
  return { net, vat, total: net + vat }
}
`
    },
    tests: {
      'test/invoice.test.js':
        head('invoice', '../src/invoice.js') +
        `test('VAT is rounded half up on each line, and sums stay in cents', () => {
  const out = invoice([
    { price: 0.5, qty: 1 },
    { price: 10.1, qty: 3 }
  ])
  assert.deepEqual(out, { net: 30.8, vat: 5.86, total: 36.66 })
})
`
    },
    solution: {
      'src/tax.js': `export const VAT = 0.19

export function vatOf(net) {
  return Math.round(net * VAT * 100 + 1e-6) / 100
}
`,
      'src/invoice.js': `import { vatOf } from './tax.js'

const cents = (n) => Math.round(n * 100 + 1e-6) / 100

export function invoice(lines) {
  let net = 0
  let vat = 0
  for (const line of lines) {
    const amount = cents(line.price * line.qty)
    net = cents(net + amount)
    vat = cents(vat + vatOf(amount))
  }
  return { net, vat, total: cents(net + vat) }
}
`
    }
  },
  {
    id: 'js-query-string',
    language: 'javascript',
    kind: 'bug',
    request:
      'toQuery in src/query.js writes "undefined" into the address and does not encode special characters. Skip undefined and null, encode keys and values, and repeat the key for each item of an array.',
    files: {
      'package.json': pkg,
      'src/query.js': `export function toQuery(params) {
  return Object.keys(params)
    .map((key) => key + '=' + params[key])
    .join('&')
}
`
    },
    tests: {
      'test/query.test.js':
        head('toQuery', '../src/query.js') +
        `test('skips what is missing and encodes the rest', () => {
  assert.equal(toQuery({ q: 'a b&c', page: 2, sort: undefined, x: null }), 'q=a%20b%26c&page=2')
})
test('an array repeats its key', () => {
  assert.equal(toQuery({ tag: ['x', 'y z'] }), 'tag=x&tag=y%20z')
})
`
    },
    solution: {
      'src/query.js': `export function toQuery(params) {
  const parts = []
  for (const key of Object.keys(params)) {
    const value = params[key]
    if (value === undefined || value === null) continue
    for (const item of Array.isArray(value) ? value : [value])
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(item)))
  }
  return parts.join('&')
}
`
    }
  },
  {
    id: 'js-rename-function',
    language: 'javascript',
    kind: 'refactor',
    request:
      'Rename the function `calc` in src/price.js to `priceWithVat` everywhere it is used (src/order.js and src/report.js too). Nothing else changes; no function called `calc` may be left.',
    files: {
      'package.json': pkg,
      'src/price.js': `export function calc(net) {
  return Math.round(net * 119) / 100
}
`,
      'src/order.js': `import { calc } from './price.js'

export function orderTotal(lines) {
  return lines.reduce((sum, line) => sum + calc(line.net) * line.qty, 0)
}
`,
      'src/report.js': `import { calc } from './price.js'

export function priceList(items) {
  return items.map((item) => item.name + ': ' + calc(item.net).toFixed(2))
}
`
    },
    tests: {
      'test/price.test.js': `import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as price from '../src/price.js'
import { orderTotal } from '../src/order.js'
import { priceList } from '../src/report.js'

test('the function has its new name and the old one is gone', () => {
  assert.equal(price.priceWithVat(100), 119)
  assert.equal(price.calc, undefined)
  for (const file of ['price', 'order', 'report'])
    assert.doesNotMatch(readFileSync(new URL('../src/' + file + '.js', import.meta.url), 'utf8'), /\\bcalc\\b/)
})
test('everything that used it still works', () => {
  assert.equal(orderTotal([{ net: 10, qty: 2 }]), 23.8)
  assert.deepEqual(priceList([{ name: 'Honey', net: 20 }]), ['Honey: 23.80'])
})
`
    },
    solution: {
      'src/price.js': `export function priceWithVat(net) {
  return Math.round(net * 119) / 100
}
`,
      'src/order.js': `import { priceWithVat } from './price.js'

export function orderTotal(lines) {
  return lines.reduce((sum, line) => sum + priceWithVat(line.net) * line.qty, 0)
}
`,
      'src/report.js': `import { priceWithVat } from './price.js'

export function priceList(items) {
  return items.map((item) => item.name + ': ' + priceWithVat(item.net).toFixed(2))
}
`
    }
  },
  {
    id: 'js-emitter-once',
    language: 'javascript',
    kind: 'bug',
    request:
      'In src/emitter.js a listener added with once() makes the next listener get skipped when an event is emitted. Fix emit so every listener that was there when it started is called exactly once.',
    files: {
      'package.json': pkg,
      'src/emitter.js': `export class Emitter {
  constructor() {
    this.listeners = []
  }

  on(fn) {
    this.listeners.push(fn)
  }

  off(fn) {
    const at = this.listeners.indexOf(fn)
    if (at >= 0) this.listeners.splice(at, 1)
  }

  once(fn) {
    const wrapped = (value) => {
      this.off(wrapped)
      fn(value)
    }
    this.on(wrapped)
  }

  emit(value) {
    for (let i = 0; i < this.listeners.length; i++) this.listeners[i](value)
  }
}
`
    },
    tests: {
      'test/emitter.test.js':
        head('Emitter', '../src/emitter.js') +
        `test('a once listener does not make the next one get skipped', () => {
  const e = new Emitter()
  const seen = []
  e.once((v) => seen.push('once ' + v))
  e.on((v) => seen.push('always ' + v))
  e.emit(1)
  e.emit(2)
  assert.deepEqual(seen, ['once 1', 'always 1', 'always 2'])
})
`
    },
    solution: {
      'src/emitter.js': `export class Emitter {
  constructor() {
    this.listeners = []
  }

  on(fn) {
    this.listeners.push(fn)
  }

  off(fn) {
    const at = this.listeners.indexOf(fn)
    if (at >= 0) this.listeners.splice(at, 1)
  }

  once(fn) {
    const wrapped = (value) => {
      this.off(wrapped)
      fn(value)
    }
    this.on(wrapped)
  }

  emit(value) {
    for (const listener of [...this.listeners]) listener(value)
  }
}
`
    }
  },
  {
    id: 'js-flatten-depth',
    language: 'javascript',
    kind: 'feature',
    request:
      'Give flatten in src/flatten.js a second argument, depth: how many levels to flatten. Without it everything is flattened, as now; 0 returns a copy unchanged.',
    files: {
      'package.json': pkg,
      'src/flatten.js': `export function flatten(list) {
  const out = []
  for (const item of list) {
    if (Array.isArray(item)) out.push(...flatten(item))
    else out.push(item)
  }
  return out
}
`
    },
    tests: {
      'test/flatten.test.js':
        head('flatten', '../src/flatten.js') +
        `const nested = [1, [2, [3, [4]]]]
test('everything, when no depth is given', () => {
  assert.deepEqual(flatten(nested), [1, 2, 3, 4])
})
test('only as deep as asked', () => {
  assert.deepEqual(flatten(nested, 1), [1, 2, [3, [4]]])
  assert.deepEqual(flatten(nested, 2), [1, 2, 3, [4]])
  assert.deepEqual(flatten(nested, 0), nested)
})
`
    },
    solution: {
      'src/flatten.js': `export function flatten(list, depth = Infinity) {
  const out = []
  for (const item of list) {
    if (Array.isArray(item) && depth > 0) out.push(...flatten(item, depth - 1))
    else out.push(item)
  }
  return out
}
`
    }
  },
  {
    id: 'js-roman',
    language: 'javascript',
    kind: 'feature',
    request:
      'Write toRoman and fromRoman in src/roman.js for 1 to 3999. toRoman throws a RangeError outside that range; fromRoman throws an Error for text that is not a correctly written numeral (so "IIII" and "VX" are refused).',
    files: {
      'package.json': pkg,
      'src/roman.js': `export function toRoman(n) {
  throw new Error('not written yet')
}

export function fromRoman(text) {
  throw new Error('not written yet')
}
`
    },
    tests: {
      'test/roman.test.js':
        head('toRoman, fromRoman', '../src/roman.js') +
        `test('to and from', () => {
  for (const [n, r] of [[1, 'I'], [4, 'IV'], [9, 'IX'], [14, 'XIV'], [40, 'XL'], [1994, 'MCMXCIV'], [3999, 'MMMCMXCIX']]) {
    assert.equal(toRoman(n), r)
    assert.equal(fromRoman(r), n)
  }
})
test('refuses what is out of range or badly written', () => {
  assert.throws(() => toRoman(0), RangeError)
  assert.throws(() => toRoman(4000), RangeError)
  assert.throws(() => fromRoman('IIII'))
  assert.throws(() => fromRoman('VX'))
  assert.throws(() => fromRoman(''))
})
`
    },
    solution: {
      'src/roman.js': `const PAIRS = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I']
]

export function toRoman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new RangeError('1 to 3999 only')
  let out = ''
  for (const [value, letters] of PAIRS)
    while (n >= value) {
      out += letters
      n -= value
    }
  return out
}

export function fromRoman(text) {
  let n = 0
  let rest = text
  for (const [value, letters] of PAIRS)
    while (rest.startsWith(letters)) {
      n += value
      rest = rest.slice(letters.length)
    }
  if (!text || rest || n > 3999 || toRoman(n) !== text) throw new Error('not a Roman numeral')
  return n
}
`
    }
  },
  {
    id: 'js-stock-reserve',
    language: 'javascript',
    kind: 'multi-file',
    request:
      'Add reserving stock. In src/stock.js add reserve(sku, qty) to the Stock class: it lowers what is available and throws an Error with the message "Not enough stock for <sku>" when there is too little (nothing changes then). In src/orders.js make placeOrder reserve every line, and if one line fails, give back what the earlier lines reserved before the error goes on.',
    files: {
      'package.json': pkg,
      'src/stock.js': `export class Stock {
  constructor(levels) {
    this.levels = { ...levels }
  }

  available(sku) {
    return this.levels[sku] ?? 0
  }

  add(sku, qty) {
    this.levels[sku] = this.available(sku) + qty
  }
}
`,
      'src/orders.js': `export function placeOrder(stock, lines) {
  return { lines, status: 'placed' }
}
`
    },
    tests: {
      'test/orders.test.js': `import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Stock } from '../src/stock.js'
import { placeOrder } from '../src/orders.js'

test('reserve lowers what is available, and refuses more than there is', () => {
  const stock = new Stock({ honey: 5 })
  stock.reserve('honey', 2)
  assert.equal(stock.available('honey'), 3)
  assert.throws(() => stock.reserve('honey', 4), /Not enough stock for honey/)
  assert.equal(stock.available('honey'), 3)
})
test('an order reserves every line', () => {
  const stock = new Stock({ honey: 5, wax: 2 })
  const order = placeOrder(stock, [{ sku: 'honey', qty: 1 }, { sku: 'wax', qty: 2 }])
  assert.equal(order.status, 'placed')
  assert.equal(stock.available('honey'), 4)
  assert.equal(stock.available('wax'), 0)
})
test('an order that cannot be filled reserves nothing', () => {
  const stock = new Stock({ honey: 5, wax: 1 })
  assert.throws(
    () => placeOrder(stock, [{ sku: 'honey', qty: 3 }, { sku: 'wax', qty: 2 }]),
    /Not enough stock for wax/
  )
  assert.equal(stock.available('honey'), 5)
  assert.equal(stock.available('wax'), 1)
})
`
    },
    solution: {
      'src/stock.js': `export class Stock {
  constructor(levels) {
    this.levels = { ...levels }
  }

  available(sku) {
    return this.levels[sku] ?? 0
  }

  add(sku, qty) {
    this.levels[sku] = this.available(sku) + qty
  }

  reserve(sku, qty) {
    if (qty > this.available(sku)) throw new Error('Not enough stock for ' + sku)
    this.levels[sku] = this.available(sku) - qty
  }
}
`,
      'src/orders.js': `export function placeOrder(stock, lines) {
  const done = []
  try {
    for (const line of lines) {
      stock.reserve(line.sku, line.qty)
      done.push(line)
    }
  } catch (error) {
    for (const line of done) stock.add(line.sku, line.qty)
    throw error
  }
  return { lines, status: 'placed' }
}
`
    }
  }
]
