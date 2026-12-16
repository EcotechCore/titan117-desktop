// The skill library with revisions (decisions §81): saving keeps the
// previous text, pins stay put, edited copies are left alone, and the
// skill file stays readable by name.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import type { Engine } from '../src/engine/lib/engine'
import { call, testEngine } from './helpers'

import { createSkillStore, skillLibraryRoute, SkillError } from '../src/engine/lib/skills'

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
function folder(): string {
  const d = mkdtempSync(join(tmpdir(), 't117-skills-'))
  dirs.push(d)
  return d
}

const save = (
  store: ReturnType<typeof createSkillStore>,
  body: string,
  extra: { example?: string; source?: string } = {}
): void =>
  void store.save({
    name: 'seo-brief',
    description: 'Write an SEO brief',
    body,
    source: extra.source ?? 'you',
    example: extra.example
  })

describe.each([
  ['in memory', () => null],
  ['in a folder', folder]
])('the skill library (%s)', (_label, where) => {
  it('keeps every saved text as a revision', () => {
    const store = createSkillStore(where())
    save(store, 'Step one.')
    save(store, 'Step one. Step two.')
    const entry = store.library().find((s) => s.name === 'seo-brief')!
    expect(entry.latest).toBe(2)
    expect(entry.revisions.map((r) => r.revision)).toEqual([2, 1])
    expect(store.revision('seo-brief', 1)?.body).toBe('Step one.')
    expect(store.get('seo-brief')?.body).toBe('Step one. Step two.')
  })

  it('does not make a revision when nothing changed', () => {
    const store = createSkillStore(where())
    save(store, 'Same.')
    save(store, 'Same.')
    expect(store.library()[0]!.latest).toBe(1)
  })

  it('leaves a pinned agent on its revision while another takes the new one', () => {
    const store = createSkillStore(where())
    save(store, 'Old steps.')
    store.pin('SEO agent', 'seo-brief', 1)
    save(store, 'New steps.')
    expect(store.forAgent('SEO agent', 'seo-brief')).toMatchObject({
      body: 'Old steps.',
      revision: 1,
      edited: false
    })
    // An agent with no pin follows the newest.
    expect(store.forAgent('Marketing agent', 'seo-brief')).toMatchObject({
      body: 'New steps.',
      revision: 2
    })
    // Pinning the marketing agent to the new revision; the SEO agent still stays.
    store.pin('Marketing agent', 'seo-brief', 2)
    save(store, 'Newer steps.')
    const pins = store.library()[0]!.pins
    expect(pins).toEqual([
      expect.objectContaining({ agent: 'Marketing agent', pinned: 2, revision: 2, behind: true }),
      expect.objectContaining({ agent: 'SEO agent', pinned: 1, revision: 1, behind: true })
    ])
    // Updating a pin, then letting it follow the newest.
    store.pin('SEO agent', 'seo-brief', 3)
    expect(store.forAgent('SEO agent', 'seo-brief')?.body).toBe('Newer steps.')
    store.pin('SEO agent', 'seo-brief', null)
    expect(store.library()[0]!.pins.map((p) => p.agent)).toEqual(['Marketing agent'])
  })

  it('leaves an edited copy alone when the skill is updated, and shows it as modified', () => {
    const store = createSkillStore(where())
    save(store, 'Base steps.')
    store.editCopy('SEO agent', 'seo-brief', { body: 'My own steps.' })
    save(store, 'Updated steps.')
    expect(store.forAgent('SEO agent', 'seo-brief')).toMatchObject({
      body: 'My own steps.',
      revision: 1,
      edited: true
    })
    expect(store.library()[0]!.pins[0]).toMatchObject({
      agent: 'SEO agent',
      edited: true,
      behind: true
    })
    // Moving it needs the edits dropped on purpose.
    expect(() => store.pin('SEO agent', 'seo-brief', 2)).toThrow(SkillError)
    store.pin('SEO agent', 'seo-brief', 2, { dropEdits: true })
    expect(store.forAgent('SEO agent', 'seo-brief')).toMatchObject({
      body: 'Updated steps.',
      edited: false
    })
  })

  it('refuses a revision that does not exist, an unknown skill and an empty agent', () => {
    const store = createSkillStore(where())
    save(store, 'Steps.')
    expect(() => store.pin('SEO agent', 'seo-brief', 9)).toThrow(/no revision 9/)
    expect(() => store.pin('SEO agent', 'nothing-here', 1)).toThrow(/no skill/)
    expect(() => store.pin('  ', 'seo-brief', 1)).toThrow(/Choose an agent/)
    expect(() => store.editCopy('SEO agent', 'seo-brief', { body: '  ' })).toThrow(/steps/)
  })

  it('keeps the example sentence across saves and without a new revision', () => {
    const store = createSkillStore(where())
    save(store, 'Steps.', { example: 'Write a brief for our pricing page' })
    store.setExample('seo-brief', 'Write a brief for the blog')
    save(store, 'Better steps.')
    const entry = store.library()[0]!
    expect(entry.example).toBe('Write a brief for the blog')
    expect(entry.latest).toBe(2)
  })

  it('forgets revisions and pins when the skill is deleted', () => {
    const store = createSkillStore(where())
    save(store, 'One.')
    save(store, 'Two.')
    store.pin('SEO agent', 'seo-brief', 1)
    store.remove('seo-brief')
    save(store, 'Fresh.')
    const entry = store.library()[0]!
    expect(entry.latest).toBe(1)
    expect(entry.pins).toEqual([])
  })

  it('keeps add-ons’ skills read-only', () => {
    const store = createSkillStore(where(), undefined, () => [
      {
        name: 'addon-skill',
        description: 'From an add-on',
        source: 'add-on',
        body: 'x',
        updatedAt: 1
      }
    ])
    expect(store.library()[0]).toMatchObject({ name: 'addon-skill', addon: true, latest: 0 })
    expect(() => store.pin('SEO agent', 'addon-skill', 1)).toThrow(/add-on/)
    expect(store.forAgent('SEO agent', 'addon-skill')?.body).toBe('x')
  })

  it('redacts secrets in an edited copy and the example', () => {
    const store = createSkillStore(where())
    save(store, 'Steps.')
    store.editCopy('SEO agent', 'seo-brief', { body: 'Use sk-or-v1-abcdefghijklmnop to call.' })
    store.setExample('seo-brief', 'Try sk-or-v1-abcdefghijklmnop')
    expect(store.forAgent('SEO agent', 'seo-brief')?.body).not.toContain('abcdefghijklmnop')
    expect(store.library()[0]!.example).not.toContain('abcdefghijklmnop')
  })
})

describe('the skill files on disk', () => {
  it('keep the newest text readable by name, with revisions beside it', () => {
    const dir = folder()
    const store = createSkillStore(dir)
    save(store, 'First.', { example: 'Brief me' })
    save(store, 'Second.')
    const file = readFileSync(join(dir, 'seo-brief.md'), 'utf8')
    expect(file).toMatch(/^---\nname: seo-brief\n/)
    expect(file).toContain('example: Brief me')
    expect(file.trim().endsWith('Second.')).toBe(true)
    // Only skill files at the top: the library folder is not a skill.
    expect(readdirSync(dir).sort()).toEqual(['.library', 'seo-brief.md'])
    expect(store.list().map((s) => s.name)).toEqual(['seo-brief'])
    expect(Object.keys(store.list()[0]!).sort()).toEqual([
      'body',
      'description',
      'name',
      'source',
      'updatedAt'
    ])
  })

  it('treats a skill from before revisions as revision 1 and keeps a hand edit', () => {
    const dir = folder()
    writeFileSync(
      join(dir, 'seo-brief.md'),
      '---\nname: seo-brief\ndescription: Old\nsource: you\nupdated: 2026-01-01T00:00:00.000Z\n---\n\nOld steps.\n'
    )
    const store = createSkillStore(dir)
    expect(store.library()[0]!.latest).toBe(1)
    store.pin('SEO agent', 'seo-brief', 1)
    save(store, 'New steps.')
    expect(store.forAgent('SEO agent', 'seo-brief')?.body).toBe('Old steps.')
    // Edited by hand outside the app: the next save keeps that text too.
    writeFileSync(
      join(dir, 'seo-brief.md'),
      readFileSync(join(dir, 'seo-brief.md'), 'utf8').replace('New steps.', 'Hand steps.')
    )
    save(store, 'Saved steps.')
    expect(store.library()[0]!.revisions.map((r) => r.revision)).toEqual([4, 3, 2, 1])
    expect(store.revision('seo-brief', 3)?.body).toBe('Hand steps.')
  })

  it('reads a broken pins file as no pins', () => {
    const dir = folder()
    const store = createSkillStore(dir)
    save(store, 'Steps.')
    writeFileSync(join(dir, '.library', 'pins.json'), '{not json')
    expect(store.library()[0]!.pins).toEqual([])
    store.pin('SEO agent', 'seo-brief', 1)
    expect(store.library()[0]!.pins).toHaveLength(1)
  })
})

describe('the Skills screen routes', () => {
  it('list, pin, edit a copy, drop it and set the example', () => {
    const store = createSkillStore(null)
    save(store, 'One.')
    save(store, 'Two.')
    const route = (method: string, path: string, body?: unknown): unknown =>
      skillLibraryRoute(store, method, path.split('/'), body)
    expect(route('GET', 'skill-library')).toMatchObject({
      skills: [{ name: 'seo-brief', latest: 2 }]
    })
    expect(route('GET', 'skill-library/seo-brief/revisions/1')).toMatchObject({
      revision: { body: 'One.' }
    })
    route('POST', 'skill-library/seo-brief/pin', { agent: 'SEO agent', revision: 1 })
    route('POST', 'skill-library/seo-brief/copy', { agent: 'Writer', body: 'Mine.' })
    route('POST', 'skill-library/seo-brief/example', { example: 'Brief the pricing page' })
    expect(store.library()[0]).toMatchObject({ example: 'Brief the pricing page' })
    expect(store.forAgent('Writer', 'seo-brief')?.edited).toBe(true)
    route('POST', 'skill-library/seo-brief/drop-copy', { agent: 'Writer' })
    expect(store.forAgent('Writer', 'seo-brief')?.edited).toBe(false)
    expect(route('GET', 'memory')).toBeNull()
    expect(route('DELETE', 'skill-library/seo-brief/pin')).toBeNull()
    expect(() => route('GET', 'skill-library/seo-brief/revisions/7')).toThrow(SkillError)
  })
})

describe('the Skills screen’s agent rows', () => {
  it('lists agents that name the skill as following the newest, and pinned ones as pinned', async () => {
    const { agentsForSkill } = await import('../src/renderer/src/skills-lib')
    const rows = agentsForSkill(
      {
        name: 'seo-brief',
        latest: 3,
        pins: [
          {
            agent: 'SEO agent',
            pinned: 1,
            revision: 1,
            edited: false,
            editedAt: null,
            behind: true
          }
        ]
      },
      [
        { name: 'Writer', skills: ['seo-brief'] },
        { name: 'SEO agent', skills: ['seo-brief'] },
        { name: 'Researcher', skills: [] }
      ]
    )
    expect(rows.map((r) => [r.agent, r.pinned, r.revision])).toEqual([
      ['SEO agent', 1, 1],
      ['Writer', null, 3]
    ])
  })
})

describe('the skill library through the local API', () => {
  let engine: Engine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  it('keeps the SEO agent on revision 1 while the Marketing agent takes revision 2', async () => {
    engine = await testEngine()
    const put = (body: string): Promise<unknown> =>
      call(engine!, 'PUT', '/v1/skills/seo-brief', { description: 'SEO brief', body })
    await put('Old steps.')
    expect(
      (
        await call(engine, 'POST', '/v1/skill-library/seo-brief/pin', {
          agent: 'SEO agent',
          revision: 1
        })
      ).status
    ).toBe(200)
    await put('New steps.')
    await call(engine, 'POST', '/v1/skill-library/seo-brief/pin', {
      agent: 'Marketing agent',
      revision: 2
    })
    const { body } = await call(engine, 'GET', '/v1/skill-library')
    expect(body.skills[0].latest).toBe(2)
    expect(
      body.skills[0].pins.map((p: { agent: string; revision: number }) => [p.agent, p.revision])
    ).toEqual([
      ['Marketing agent', 2],
      ['SEO agent', 1]
    ])
    const seo = await call(
      engine,
      'GET',
      `/v1/skill-library/seo-brief/agents/${encodeURIComponent('SEO agent')}`
    )
    expect(seo.body.skill.body).toBe('Old steps.')
    // A bad pin is the user's to fix: a 400, not a crash.
    const bad = await call(engine, 'POST', '/v1/skill-library/seo-brief/pin', {
      agent: 'SEO agent',
      revision: 9
    })
    expect(bad.status).toBe(400)
    // Without the engine's token, nothing.
    const response = await fetch(`http://127.0.0.1:${engine.port}/v1/skill-library`)
    expect(response.status).toBe(401)
  })
})
