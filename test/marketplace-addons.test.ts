// Our marketplace's first set (decisions §86.15): every folder under
// marketplace-addons/ is a future repository. Each titan.json must parse with
// its page, each agent file must parse, and an agent's skills must be its own
// skill files, so "Comes with" never names a skill that isn't there.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { parseAgent } from '../src/engine/lib/agents'
import {
  addonSkillNames,
  parseAddonManifest,
  type AddonManifest
} from '../src/shared/addon-manifest'
import { shelfItems } from '../src/shared/market-shelf'

const ROOT = join(__dirname, '..', 'marketplace-addons')
const folders = readdirSync(ROOT).filter((f) => statSync(join(ROOT, f)).isDirectory())

function read(folder: string): { raw: Record<string, unknown>; manifest: AddonManifest } {
  const raw = JSON.parse(readFileSync(join(ROOT, folder, 'titan.json'), 'utf8'))
  const parsed = parseAddonManifest(raw)
  if (!parsed.ok) throw new Error(`${folder}: ${parsed.error}`)
  return { raw, manifest: parsed.manifest }
}

const baseName = (path: string): string => (path.split('/').pop() ?? '').replace(/\.md$/, '')

describe('marketplace-addons: the first set', () => {
  it('has 27 agents, 1 workflow and 12 skills', () => {
    const types = folders.map((f) => read(f).manifest.type)
    expect(types.filter((t) => t === 'agent')).toHaveLength(27)
    expect(types.filter((t) => t === 'workflow')).toHaveLength(1)
    expect(types.filter((t) => t === 'skill')).toHaveLength(12)
    expect(folders).toHaveLength(40)
  })

  it.each(folders)('%s: titan.json parses, named after its folder, with a README', (folder) => {
    const { manifest } = read(folder)
    expect(manifest.name).toBe(folder)
    expect(manifest.license).toBe('MIT')
    expect(existsSync(join(ROOT, folder, 'README.md'))).toBe(true)
  })

  it.each(folders)('%s: its page is whole and nothing in it is cut', (folder) => {
    const { raw, manifest } = read(folder)
    if (manifest.type === 'workflow') {
      // A workflow has no page (the parser would refuse one).
      expect(raw.page).toBeUndefined()
      expect(manifest.page).toBeNull()
      return
    }
    const page = manifest.page
    expect(page).not.toBeNull()
    if (!page) return
    expect(page.category).not.toBeNull()
    for (const field of ['reads', 'gives', 'never'] as const)
      expect(page[field].length, field).toBeGreaterThanOrEqual(1)
    // The parser cuts a long line and drops an empty one: what's written is what shows.
    const written = raw.page as Record<string, unknown>
    for (const field of ['reads', 'gives', 'never', 'worksWith'] as const)
      expect(page[field], field).toEqual(written[field] ?? [])
  })

  it.each(folders)(
    '%s: every skill it lists is a file, and every skill file is listed',
    (folder) => {
      const { manifest } = read(folder)
      for (const path of manifest.skills)
        expect(existsSync(join(ROOT, folder, path)), path).toBe(true)
      const dir = join(ROOT, folder, 'skills')
      const files = existsSync(dir) ? readdirSync(dir).map((f) => `skills/${f}`) : []
      expect([...manifest.skills].sort()).toEqual(files.sort())
      if (manifest.type === 'skill') expect(manifest.skills.length).toBeGreaterThanOrEqual(1)
    }
  )

  it.each(folders.filter((f) => read(f).manifest.type === 'agent'))(
    '%s: the agent file parses and its skills are its own skill files',
    (folder) => {
      const { manifest } = read(folder)
      const agent = parseAgent(readFileSync(join(ROOT, folder, manifest.agent ?? ''), 'utf8'))
      expect(agent.name).not.toBe('')
      expect([...agent.skills].sort()).toEqual(manifest.skills.map(baseName).sort())
      // The page's category is the agent's team.
      expect(manifest.page?.category).toBe(agent.team?.toLowerCase())
      expect(agent.manager).toBe(false)
    }
  )

  it('gives every skill file a name of its own, across the whole set', () => {
    const names = folders.flatMap((f) => read(f).manifest.skills.map(baseName))
    expect(new Set(names).size).toBe(names.length)
    expect(names).toHaveLength(56)
  })

  it('shows on the shelf as the listing would send it', () => {
    const commit = 'a'.repeat(40)
    const listing = folders.map((folder) => {
      const { manifest: m } = read(folder)
      return {
        fullName: `titan117-addons/${m.name}`,
        name: m.name,
        type: m.type,
        title: m.title,
        description: m.description,
        version: m.version,
        license: m.license,
        commit,
        verified: true,
        verifiedCommit: commit,
        page: m.page,
        comesWith: addonSkillNames(m.skills)
      }
    })
    const items = shelfItems(listing)
    expect(items).toHaveLength(folders.length)
    const bookkeeper = items.find((i) => i.name === 'bookkeeper')
    expect(bookkeeper?.page).toEqual(read('bookkeeper').manifest.page)
    expect(bookkeeper?.comesWith).toEqual(['Receipt sorting', 'Monthly close'])
  })
})
