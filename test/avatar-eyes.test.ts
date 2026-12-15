import { describe, expect, it } from 'vitest'

import { BotEngine } from '../src/renderer/src/avatar/bloub/engine'
import { EXPRESSION_BY_ID } from '../src/renderer/src/avatar/bloub/expressions'
import { faceOf, finishOf } from '../src/renderer/src/avatar/look'

/** How far an eye's own corners reach from the origin, in viewBox units. The body is radius 100. */
function reach(d: string, matrix: string): number {
  const parts = matrix
    .slice(matrix.indexOf('(') + 1, matrix.indexOf(')'))
    .split(',')
    .map(Number)
  const [a, b, c, d0, e, f] = parts
  const pts = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))
  let max = 0
  for (let p = 0; p < pts.length; p += 2) {
    const x = pts[p]!
    const y = pts[p + 1]!
    max = Math.max(max, Math.hypot(a! * x + c! * y + e!, b! * x + d0! * y + f!))
  }
  return max
}

describe('agent avatars', () => {
  it('draws the reference eyes inside the body', () => {
    const engine = new BotEngine(100, 'idle', null, EXPRESSION_BY_ID.get('colere') ?? null)
    const frame = engine.sample(0.4)
    expect(frame.eyes.length).toBe(2)
    const furthest = Math.max(...frame.eyes.map((eye) => reach(eye.d, eye.matrix)))
    expect(furthest).toBeLessThan(100)
    for (const eye of frame.eyes) expect(eye.d).toContain('A')
  })

  it('gives Titan the angry circle and other agents their own face', () => {
    expect(faceOf('Titan').expression?.id).toBe('colere')
    expect(faceOf('Titan').radii).toBeNull()
    expect(finishOf('Titan')).toBe('flat')
    const seo = faceOf('SEO agent')
    expect(seo.expression).not.toBeNull()
    expect(seo.radii?.length).toBe(64)
    const names = ['Researcher', 'Writer', 'Folder agent', 'Builder', 'QA tester', 'SEO agent']
    expect(new Set(names.map((name) => finishOf(name))).size).toBeGreaterThan(1)
    expect(new Set(names.map((name) => faceOf(name).radii?.[0])).size).toBeGreaterThan(1)
  })
})
