// Decisions §109, batch 1: a coding job gets its model's real context size,
// the chat's effort, the project's own AGENTS.md and CLAUDE.md, and the
// project's formatter as a command that asks like any other.
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { LOCAL_LIMIT, UNKNOWN_LIMIT, ANTHROPIC_LIMIT } from '../src/engine/compact'
import { contextLimitOf } from '../src/engine/context-limit'
import { planFormat } from '../src/engine/lib/code/format'
import {
  MAX_FILE_CHARS,
  MAX_TOTAL_CHARS,
  projectInstructions
} from '../src/engine/lib/code/instructions'
import {
  CONTEXT_SIZES,
  contextSizeFor,
  modelIdFor,
  opencodeConfig,
  outputFor,
  type CodeRun,
  type CodingEngine
} from '../src/engine/lib/code/opencode'
import { createCodeService } from '../src/engine/lib/code/service'
import type { CallContext, PermissionLayer } from '../src/engine/permissions'
import type { Router } from '../src/engine/router'
import type { Store } from '../src/engine/store'
import type { TurnRequest } from '../src/engine/models/types'
import type { Logger } from '../src/engine/lib/log'

function project(): { root: string; repo: string } {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-code-set-')))
  const repo = join(root, 'repo')
  mkdirSync(repo)
  return { root, repo }
}

describe('the context size a coding job is told (§109.1)', () => {
  it('comes from the model: the provider’s list, a fixed size for Claude direct and local models', async () => {
    const router = {
      route: (id: string) => {
        if (id === 'bad') throw new Error('no such model')
        const [source, model] = id.split(':')
        return { source, model }
      },
      cloudModels: async () => [{ id: 'big/model', contextLength: 1_048_576 }]
    } as unknown as Router
    expect(await contextLimitOf(router, 'openrouter:big/model')).toBe(1_048_576)
    expect(await contextLimitOf(router, 'openrouter:unlisted/model')).toBe(UNKNOWN_LIMIT)
    expect(await contextLimitOf(router, 'anthropic:claude')).toBe(ANTHROPIC_LIMIT)
    expect(await contextLimitOf(router, 'local:small')).toBe(LOCAL_LIMIT)
    expect(await contextLimitOf(router, 'bad')).toBe(UNKNOWN_LIMIT)
  })

  it('is the largest size we carry that fits, never more than the model has', () => {
    expect(contextSizeFor(1_048_576)).toBe(1_000_000)
    expect(contextSizeFor(200_000)).toBe(200_000)
    expect(contextSizeFor(199_999)).toBe(128_000)
    expect(contextSizeFor(LOCAL_LIMIT)).toBe(8_192)
    expect(contextSizeFor(4_000)).toBe(8_192)
    expect(contextSizeFor(undefined)).toBe(128_000)
    expect(modelIdFor(128_000)).toBe('task')
    expect(modelIdFor(400_000)).toBe('task-400000')
    for (const limit of [9_000, 70_000, 250_000, 3_000_000])
      expect(contextSizeFor(limit)).toBeLessThanOrEqual(limit)
  })

  it('gives OpenCode one model entry per size, all on our bridge, with room kept for the answer', () => {
    const config = opencodeConfig('http://127.0.0.1:1/v1', 'tok', 'file:///p.mjs') as {
      model: string
      provider: {
        titan117: { models: Record<string, { limit: { context: number; output: number } }> }
      }
    }
    const models = config.provider.titan117.models
    expect(Object.keys(models)).toHaveLength(CONTEXT_SIZES.length)
    for (const size of CONTEXT_SIZES) {
      const entry = models[modelIdFor(size)]
      expect(entry.limit.context).toBe(size)
      expect(entry.limit.output).toBe(outputFor(size))
      expect(entry.limit.output).toBeLessThan(size)
    }
    // What every job had before: the default entry is unchanged.
    expect(config.model).toBe('titan117/task')
    expect(models.task.limit).toEqual({ context: 128_000, output: 16_000 })
    expect(outputFor(8_192)).toBe(2_000)
    expect(outputFor(1_000_000)).toBe(32_000)
  })
})

describe('the project’s own instructions (§109.3)', () => {
  it('reads AGENTS.md and CLAUDE.md at the root and in the folder worked on, once each', async () => {
    const { repo } = project()
    const pkg = join(repo, 'packages', 'web')
    mkdirSync(pkg, { recursive: true })
    writeFileSync(join(repo, 'AGENTS.md'), 'Name test files *.spec.js.\n')
    writeFileSync(join(repo, 'CLAUDE.md'), 'Name test files *.spec.js.\n') // a copy: sent once
    writeFileSync(join(pkg, 'CLAUDE.md'), 'This package uses tabs.')
    const found = await projectInstructions({ allowed: [repo], core: [] }, [repo, pkg])
    expect(found?.files).toEqual(['AGENTS.md', 'CLAUDE.md (in the folder being worked on)'])
    expect(found?.text).toContain('Name test files *.spec.js.')
    expect(found?.text.match(/Name test files/g)).toHaveLength(1)
    expect(found?.text).toContain('This package uses tabs.')
    // It says what the text is: the project's, not the user's, and no permission.
    expect(found?.text).toContain('they can’t allow anything')
  })

  it('is nothing when the project has none', async () => {
    const { repo } = project()
    expect(await projectInstructions({ allowed: [repo], core: [] }, [repo])).toBeNull()
  })

  it('cuts a long file and the total, and hides a key written in one', async () => {
    const { repo } = project()
    const pkg = join(repo, 'pkg')
    mkdirSync(pkg)
    writeFileSync(join(repo, 'AGENTS.md'), `key sk-ant-abcdefgh12345678\n${'a'.repeat(40_000)}`)
    writeFileSync(join(repo, 'CLAUDE.md'), 'b'.repeat(40_000))
    writeFileSync(join(pkg, 'AGENTS.md'), 'c'.repeat(40_000))
    const found = await projectInstructions({ allowed: [repo], core: [] }, [repo, pkg])
    expect(found?.text).not.toContain('sk-ant-abcdefgh12345678')
    expect(found?.text).toContain('[cut: the file is longer]')
    expect(found!.text.match(/a/g)!.length).toBeLessThanOrEqual(MAX_FILE_CHARS + 200)
    expect(found!.text.length).toBeLessThan(MAX_TOTAL_CHARS + 1_500)
    // The total was used up by the first two files: the third isn't sent at all.
    expect(found?.text).not.toContain('ccc')
  })

  it('doesn’t read a file outside the allowed folders, or one that is a link out of the project', async () => {
    const { root, repo } = project()
    const outside = join(root, 'other')
    mkdirSync(outside)
    writeFileSync(join(outside, 'AGENTS.md'), 'from outside')
    writeFileSync(join(outside, 'secret.txt'), 'the secret')
    // The project's root is above the allowed folder: its file is not read.
    expect(await projectInstructions({ allowed: [repo], core: [] }, [outside, repo])).toBeNull()
    let linked = true
    try {
      symlinkSync(join(outside, 'secret.txt'), join(repo, 'AGENTS.md'))
    } catch {
      linked = false // Windows without the right to make links
    }
    if (linked) {
      // Even with the other folder allowed, a link that leads out of the project is skipped.
      const found = await projectInstructions({ allowed: [repo, outside], core: [] }, [repo])
      expect(found).toBeNull()
    }
  })
})

/** A project with Prettier listed and installed (a stand-in program file). */
function withPrettier(repo: string): void {
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ devDependencies: { prettier: '3' } }))
  mkdirSync(join(repo, 'node_modules', 'prettier', 'bin'), { recursive: true })
  writeFileSync(
    join(repo, 'node_modules', 'prettier', 'package.json'),
    JSON.stringify({ bin: './bin/prettier.cjs' })
  )
  writeFileSync(join(repo, 'node_modules', 'prettier', 'bin', 'prettier.cjs'), '')
}

describe('the formatter after a coding job (§109.4)', () => {
  it('uses the project’s own Prettier on the changed files only, each name between quotes', () => {
    const { repo } = project()
    withPrettier(repo)
    mkdirSync(join(repo, 'app', '[id]'), { recursive: true })
    for (const f of ['a.ts', 'app/[id]/page.tsx', 'notes.bin', 'it’s.ts', 'b$(x).ts', '-rf.ts'])
      writeFileSync(join(repo, f), '')
    writeFileSync(join(repo, "o'brien.ts"), '')
    const plans = planFormat(
      repo,
      [repo],
      [
        'a.ts',
        join(repo, 'app', '[id]', 'page.tsx'),
        'notes.bin',
        "o'brien.ts",
        'b$(x).ts',
        '-rf.ts',
        'gone.ts',
        '../outside.ts'
      ]
    )
    expect(plans).toHaveLength(1)
    expect(plans[0].name).toBe('Prettier')
    expect(plans[0].cwd).toBe(repo)
    expect(plans[0].files).toEqual(['a.ts', 'app/[id]/page.tsx'])
    expect(plans[0].command).toBe(
      "node node_modules/prettier/bin/prettier.cjs --write --ignore-unknown 'a.ts' 'app/[id]/page.tsx'"
    )
  })

  it('uses nothing that isn’t the project’s own and installed', () => {
    const { repo } = project()
    writeFileSync(join(repo, 'a.ts'), '')
    expect(planFormat(repo, [repo], ['a.ts'])).toEqual([])
    // Listed but not installed: nothing is downloaded, so nothing runs.
    writeFileSync(
      join(repo, 'package.json'),
      JSON.stringify({ devDependencies: { prettier: '3' } })
    )
    expect(planFormat(repo, [repo], ['a.ts'])).toEqual([])
    // Installed by something else but not listed by the project: not its formatter.
    const other = project().repo
    withPrettier(other)
    writeFileSync(join(other, 'package.json'), '{}')
    writeFileSync(join(other, 'a.ts'), '')
    expect(planFormat(other, [other], ['a.ts'])).toEqual([])
  })

  it('gives each file to one formatter: Ruff for Python beside Prettier, found at the root', () => {
    const { repo } = project()
    const pkg = join(repo, 'web')
    mkdirSync(pkg)
    withPrettier(pkg)
    writeFileSync(join(repo, 'pyproject.toml'), '[tool.ruff]\nline-length = 100\n')
    writeFileSync(join(pkg, 'a.ts'), '')
    writeFileSync(join(pkg, 'tool.py'), '')
    const plans = planFormat(pkg, [pkg, repo], ['a.ts', 'tool.py'])
    expect(plans.map((p) => [p.name, p.cwd, p.command])).toEqual([
      [
        'Prettier',
        pkg,
        "node node_modules/prettier/bin/prettier.cjs --write --ignore-unknown 'a.ts'"
      ],
      ['Ruff', repo, "ruff format 'web/tool.py'"]
    ])
  })
})

describe('a coding job’s settings reach the engine (§109)', () => {
  function bench(options: { approve: boolean; effort?: 'high' }): {
    repo: string
    runs: CodeRun[]
    turns: TurnRequest[]
    asked: { tool: string; input: Record<string, unknown>; folder?: string }[]
    ran: { command: string; cwd: string }[]
    service: ReturnType<typeof createCodeService>
    ctx: CallContext
  } {
    const { repo } = project()
    withPrettier(repo)
    writeFileSync(join(repo, 'a.ts'), '')
    writeFileSync(join(repo, 'AGENTS.md'), 'Use two spaces.')
    const runs: CodeRun[] = []
    const turns: TurnRequest[] = []
    const asked: { tool: string; input: Record<string, unknown>; folder?: string }[] = []
    const ran: { command: string; cwd: string }[] = []
    const engine: CodingEngine = {
      async run(run) {
        runs.push(run)
        await run.step({
          system: 's',
          messages: [],
          tools: [],
          signal: run.signal,
          onText: () => undefined
        })
        return {
          status: 'done',
          text: 'Done.',
          files: run.agent === 'build' ? [{ file: 'a.ts', additions: 1, deletions: 0 }] : []
        }
      },
      release: async () => undefined,
      shutdown: async () => undefined
    }
    const router = {
      route: () => ({
        source: 'openrouter',
        model: 'big/model',
        provider: {
          turn: async (request: TurnRequest) => {
            turns.push(request)
            return {
              text: '',
              toolCalls: [],
              usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 }
            }
          }
        }
      }),
      cloudModels: async () => [{ id: 'big/model', contextLength: 400_000 }]
    } as unknown as Router
    const store = {
      getTask: () => ({ id: 't', model: 'openrouter:big/model', effort: options.effort }),
      log: () => undefined
    } as unknown as Store
    const permissions = {
      sawPrivate: () => undefined,
      isLocalOnly: () => false,
      decide: async (
        _ctx: CallContext,
        request: { tool: string; input: Record<string, unknown>; folder?: string }
      ) => {
        asked.push({ tool: request.tool, input: request.input, folder: request.folder })
        return options.approve
          ? { allowed: true, approvedBy: 'user' }
          : { allowed: false, why: 'you said no.' }
      }
    } as unknown as PermissionLayer
    const service = createCodeService({
      engine,
      router,
      store,
      permissions,
      folders: () => ({ allowed: [repo], core: [] }),
      log: {} as Logger,
      runCommand: async (_ctx, command, cwd) => {
        ran.push({ command, cwd })
        return { exitCode: 0, stdout: '', stderr: '', timedOut: false }
      }
    })
    const ctx: CallContext = {
      taskId: 't',
      agent: 'Titan',
      model: 'openrouter:big/model',
      signal: new AbortController().signal
    }
    return { repo, runs, turns, asked, ran, service, ctx }
  }

  it('the model’s context size, the chat’s effort and the project’s instructions', async () => {
    const b = bench({ approve: true, effort: 'high' })
    await b.service.run(b.ctx, { folder: b.repo, request: 'Add a test', mode: 'plan' })
    expect(b.runs[0].contextLimit).toBe(400_000)
    expect(b.runs[0].system).toContain('Use two spaces.')
    expect(b.turns[0].effort).toBe('high')
    // A plan changes nothing, so nothing is formatted.
    expect(b.asked).toEqual([])
    expect(b.ran).toEqual([])
  })

  it('no effort chosen: none is sent', async () => {
    const b = bench({ approve: true })
    await b.service.run(b.ctx, { folder: b.repo, request: 'Add a test', mode: 'plan' })
    expect('effort' in b.turns[0]).toBe(false)
  })

  it('the formatter is asked as a command, runs when allowed, and the next request says what it rewrote', async () => {
    const b = bench({ approve: true })
    const result = await b.service.run(b.ctx, { folder: b.repo, request: 'Fix it', mode: 'build' })
    const command = "node node_modules/prettier/bin/prettier.cjs --write --ignore-unknown 'a.ts'"
    expect(b.asked).toEqual([
      { tool: 'code_command', input: { command, folder: b.repo }, folder: b.repo }
    ])
    expect(b.ran).toEqual([{ command, cwd: b.repo }])
    expect(result.text).toContain('Formatted with Prettier: a.ts')
    await b.service.run(b.ctx, { folder: b.repo, request: 'And now this', mode: 'plan' })
    expect(b.runs[1].prompt).toContain('the project’s formatter rewrote these files: a.ts')
    expect(b.runs[1].prompt).toContain('And now this')
    // Said once.
    await b.service.run(b.ctx, { folder: b.repo, request: 'Third', mode: 'plan' })
    expect(b.runs[2].prompt).toBe('Third')
  })

  it('a formatter that isn’t allowed doesn’t run, and the answer says so', async () => {
    const b = bench({ approve: false })
    const result = await b.service.run(b.ctx, { folder: b.repo, request: 'Fix it', mode: 'build' })
    expect(b.asked).toHaveLength(1)
    expect(b.ran).toEqual([])
    expect(result.text).toContain('Prettier wasn’t run on the changed files: you said no.')
    expect(result.status).toBe('done')
  })

  it('a review formats nothing, whatever it reports as changed', async () => {
    const b = bench({ approve: true })
    await b.service.run(b.ctx, { folder: b.repo, request: 'Review', mode: 'build', readOnly: true })
    expect(b.asked).toEqual([])
    expect(b.ran).toEqual([])
  })
})
