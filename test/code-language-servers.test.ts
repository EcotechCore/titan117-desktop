// Decisions §109, batch 3: language servers for the coding engine. Only a
// server the laptop or the project already has, started without OpenCode's
// password or the task's token, and only after the user allowed it.
import { mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  findLanguageServers,
  lspConfig,
  OPENCODE_SERVER_IDS,
  type Finder,
  type LanguageServer
} from '../src/engine/lib/code/language-servers'
import { opencodeConfig, type CodeRun, type CodingEngine } from '../src/engine/lib/code/opencode'
import { createCodeService } from '../src/engine/lib/code/service'
import type { Logger } from '../src/engine/lib/log'
import type { CallContext, OutsideAction, PermissionLayer } from '../src/engine/permissions'
import type { Router } from '../src/engine/router'
import type { Store } from '../src/engine/store'

const P = '/proj'

/** A laptop: which files exist and which programs are on the PATH. */
function laptop(
  files: string[],
  programs: Record<string, string>,
  platform: NodeJS.Platform = 'linux'
): Finder {
  const set = new Set(files.map((f) => join(f)))
  return {
    exists: (path) => set.has(join(path)),
    program: async (name) => programs[name] ?? null,
    home: '/home/u',
    platform
  }
}

describe('finding a language server the laptop or the project already has', () => {
  it('TypeScript: the project’s own server and TypeScript, run with Node', async () => {
    const found = await findLanguageServers(
      [P],
      laptop(
        [
          `${P}/node_modules/typescript/lib/tsserver.js`,
          `${P}/node_modules/typescript-language-server/lib/cli.mjs`
        ],
        { node: '/usr/bin/node' }
      )
    )
    expect(found).toEqual([
      {
        id: 'typescript',
        language: 'TypeScript',
        program: 'typescript-language-server',
        command: [
          '/usr/bin/node',
          join(P, 'node_modules/typescript-language-server/lib/cli.mjs'),
          '--stdio'
        ],
        initialization: {
          tsserver: { path: join(P, 'node_modules/typescript/lib/tsserver.js') }
        }
      }
    ])
  })

  it('TypeScript on Windows: npm’s .cmd can’t be started directly, so Node runs the package beside it', async () => {
    const npm = 'C:/Users/u/AppData/Roaming/npm'
    const found = await findLanguageServers(
      [P],
      laptop(
        [
          `${P}/node_modules/typescript/lib/tsserver.js`,
          `${npm}/node_modules/typescript-language-server/lib/cli.mjs`
        ],
        {
          'typescript-language-server': `${npm}/typescript-language-server.cmd`,
          node: 'C:/Program Files/nodejs/node.exe'
        },
        'win32'
      )
    )
    expect(found[0].command).toEqual([
      'C:/Program Files/nodejs/node.exe',
      join(npm, 'node_modules/typescript-language-server/lib/cli.mjs'),
      '--stdio'
    ])
  })

  it('nothing is used that isn’t there: no server, no project TypeScript, or no Node', async () => {
    const ts = `${P}/node_modules/typescript/lib/tsserver.js`
    const cli = `${P}/node_modules/typescript-language-server/lib/cli.mjs`
    // The project has TypeScript but no server anywhere: nothing is installed for it.
    expect(await findLanguageServers([P], laptop([ts], { node: '/usr/bin/node' }))).toEqual([])
    // A server on the laptop, but the project has no TypeScript of its own.
    expect(
      await findLanguageServers(
        [P],
        laptop([], { 'typescript-language-server': '/usr/bin/typescript-language-server' })
      )
    ).toEqual([])
    expect(await findLanguageServers([P], laptop([ts, cli], {}))).toEqual([])
    // A project of another language gets no server at all.
    expect(
      await findLanguageServers([P], laptop([`${P}/Gemfile`], { gopls: '/usr/bin/gopls' }))
    ).toEqual([])
  })

  it('Python, Go and Rust: from the project’s environment, the PATH, or where the toolchain puts them', async () => {
    const found = await findLanguageServers(
      [`${P}/svc`, P],
      laptop(
        [
          `${P}/pyproject.toml`,
          `${P}/.venv/bin/pyright-langserver`,
          `${P}/.venv/bin/python`,
          `${P}/svc/go.mod`,
          `${P}/Cargo.toml`,
          '/home/u/.cargo/bin/rust-analyzer'
        ],
        { gopls: '/usr/local/bin/gopls' }
      )
    )
    expect(found.map((s) => [s.id, s.command, s.initialization])).toEqual([
      [
        'pyright',
        [join(P, '.venv/bin/pyright-langserver'), '--stdio'],
        { pythonPath: join(P, '.venv/bin/python') }
      ],
      ['gopls', ['/usr/local/bin/gopls'], undefined],
      ['rust', [join('/home/u', '.cargo/bin/rust-analyzer')], undefined]
    ])
  })
})

const server: LanguageServer = {
  id: 'typescript',
  language: 'TypeScript',
  program: 'typescript-language-server',
  command: ['/usr/bin/node', '/p/cli.mjs', '--stdio'],
  initialization: { tsserver: { path: '/p/tsserver.js' } }
}

describe('OpenCode’s language server settings', () => {
  it('are off when no server was allowed', () => {
    expect(lspConfig([], ['OPENCODE_SERVER_PASSWORD'])).toBe(false)
    expect(opencodeConfig('http://127.0.0.1:1/v1', 'tok', 'file:///p.mjs').lsp).toBe(false)
  })

  it('switch every server of OpenCode’s own off and start ours without its secrets', () => {
    const config = lspConfig(
      [server],
      ['OPENCODE_SERVER_PASSWORD', 'OPENCODE_CONFIG_CONTENT']
    ) as Record<string, { disabled?: boolean; command?: string[]; env?: Record<string, string> }>
    expect(OPENCODE_SERVER_IDS).toHaveLength(38)
    for (const id of OPENCODE_SERVER_IDS)
      if (id !== 'typescript') expect(config[id]).toEqual({ disabled: true })
    expect(Object.keys(config)).toHaveLength(38)
    expect(config.typescript).toEqual({
      command: server.command,
      env: { OPENCODE_SERVER_PASSWORD: '', OPENCODE_CONFIG_CONTENT: '' },
      initialization: server.initialization
    })
  })

  it('the lsp tool (go to definition and the like) stays off; only problems after a change come back', () => {
    const config = opencodeConfig('http://127.0.0.1:1/v1', 'tok', 'file:///p.mjs', {
      servers: [server],
      blank: ['OPENCODE_SERVER_PASSWORD']
    }) as { permission: Record<string, unknown>; lsp: Record<string, unknown> }
    expect(config.permission.lsp).toBe('deny')
    expect(config.lsp.typescript).toBeTruthy()
  })
})

describe('a language server is asked about before it runs', () => {
  const gopls: LanguageServer = { id: 'gopls', language: 'Go', program: 'gopls', command: ['/g'] }

  function bench(allow: (program: string) => boolean): {
    repo: string
    runs: CodeRun[]
    asked: OutsideAction[]
    looked: number
    code: ReturnType<typeof createCodeService>
    ctx: CallContext
  } {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-code-lsp-')))
    const runs: CodeRun[] = []
    const asked: OutsideAction[] = []
    const state = { looked: 0 }
    const engine: CodingEngine = {
      async run(run) {
        runs.push(run)
        return { status: 'done', text: 'Done.', files: [] }
      },
      release: async () => undefined,
      shutdown: async () => undefined
    }
    const code = createCodeService({
      engine,
      router: { route: () => ({ source: 'local', model: 'm' }) } as unknown as Router,
      store: {
        getTask: () => ({ id: 't', model: 'local:m' }),
        log: () => undefined
      } as unknown as Store,
      permissions: {
        sawPrivate: () => undefined,
        isLocalOnly: () => false,
        decide: async (_ctx: CallContext, request: OutsideAction) => {
          asked.push(request)
          return allow(String(request.input.server))
            ? { allowed: true, approvedBy: 'you' }
            : { allowed: false, why: 'you denied it.' }
        }
      } as unknown as PermissionLayer,
      folders: () => ({ allowed: [repo], core: [] }),
      log: {} as Logger,
      languageServers: async () => {
        state.looked++
        return [server, gopls]
      }
    })
    const ctx: CallContext = {
      taskId: 't',
      agent: 'Titan',
      model: 'local:m',
      signal: new AbortController().signal
    }
    return {
      repo,
      runs,
      asked,
      get looked() {
        return state.looked
      },
      code,
      ctx
    }
  }

  it('each one like a command, with "always" kept for that server in that folder; a no means it doesn’t run', async () => {
    const b = bench((program) => program === 'gopls')
    await b.code.run(b.ctx, { folder: b.repo, request: 'Fix it', mode: 'build' })
    expect(b.asked.map((a) => [a.tool, a.input.server, a.assessment.risk])).toEqual([
      ['code_language_server', 'typescript-language-server', 'write'],
      ['code_language_server', 'gopls', 'write']
    ])
    expect(b.asked[0].assessment.summary).toContain('can run the project’s own code')
    expect(b.asked[0].assessment.standing).toEqual({
      folder: b.repo,
      command: 'language-server:typescript',
      label: 'Always allow the TypeScript language server in this folder'
    })
    expect(b.runs[0].languageServers?.map((s) => s.id)).toEqual(['gopls'])
  })

  it('once for a task: its coding session reads its settings when it starts', async () => {
    const b = bench(() => true)
    await b.code.run(b.ctx, { folder: b.repo, request: 'One', mode: 'build' })
    await b.code.run(b.ctx, { folder: b.repo, request: 'Two', mode: 'build' })
    expect(b.looked).toBe(1)
    expect(b.asked).toHaveLength(2)
    expect(b.runs[1].languageServers?.map((s) => s.id)).toEqual(['typescript', 'gopls'])
    // The task ended: the next one asks again (or "always" answers for it).
    await b.code.release('t')
    await b.code.run(b.ctx, { folder: b.repo, request: 'Three', mode: 'build' })
    expect(b.looked).toBe(2)
  })

  it('a review changes nothing, so it looks for none and starts none', async () => {
    const b = bench(() => true)
    await b.code.run(b.ctx, { folder: b.repo, request: 'Review', mode: 'plan', readOnly: true })
    expect(b.looked).toBe(0)
    expect(b.asked).toEqual([])
    expect(b.runs[0].languageServers).toEqual([])
  })
})
