/**
 * Language servers for the coding engine (decisions §109, batch 3): with one
 * running, a change comes back with the problems it caused (a type error, a
 * missing import) in the same step, so the engine fixes them before it goes on.
 *
 * OpenCode's own list of servers stays off, every one of them: started its
 * way, a server gets OpenCode's whole environment (its server password and
 * the task's bridge token), and its TypeScript server is installed from npm
 * without asking. A server here is one the laptop or the project already
 * has; nothing is downloaded. We name the program, OpenCode starts it with
 * the `OPENCODE_` variables blanked, and the user is asked first, as for a
 * command: a language server runs the project's own code (compiler plugins,
 * build scripts).
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

import { findProgram } from './own-tools'

export type LanguageServerId = 'typescript' | 'pyright' | 'gopls' | 'rust'

export interface LanguageServer {
  /** OpenCode's own name for the server: ours replaces it and keeps its way of finding a project's root. */
  id: LanguageServerId
  /** For the user: "TypeScript". */
  language: string
  /** The program's short name, shown on the approval and remembered for "always". */
  program: string
  /** What OpenCode runs: full paths, no shell. */
  command: string[]
  /** What the server is told when it starts (where the project's TypeScript is, which Python). */
  initialization?: Record<string, unknown>
}

/**
 * Every server OpenCode 1.19.6 knows (`packages/opencode/src/lsp/server.ts`),
 * each switched off in its config. Check this list on every OpenCode upgrade:
 * a server it doesn't name would start OpenCode's own way. The contract
 * tests fail if OpenCode starts a server we didn't name.
 */
export const OPENCODE_SERVER_IDS = [
  'deno',
  'typescript',
  'vue',
  'eslint',
  'oxlint',
  'biome',
  'gopls',
  'ruby-lsp',
  'ty',
  'pyright',
  'elixir-ls',
  'zls',
  'csharp',
  'razor',
  'fsharp',
  'sourcekit-lsp',
  'rust',
  'clangd',
  'svelte',
  'astro',
  'jdtls',
  'kotlin-ls',
  'yaml-ls',
  'lua-ls',
  'php intelephense',
  'prisma',
  'dart',
  'ocaml-lsp',
  'bash',
  'terraform',
  'texlab',
  'dockerfile',
  'gleam',
  'clojure-lsp',
  'nixd',
  'tinymist',
  'haskell-language-server',
  'julials'
] as const

export interface Finder {
  /** A program on the user's PATH (full path), or null. */
  program(name: string): Promise<string | null>
  exists(path: string): boolean
  home: string
  platform: NodeJS.Platform
}

const defaultFinder = (): Finder => ({
  program: (name) => findProgram(name),
  exists: existsSync,
  home: homedir(),
  platform: process.platform
})

const isShim = (path: string): boolean => /\.(cmd|bat|ps1)$/i.test(path)

/**
 * How to start a tool that npm installed: OpenCode starts a program directly, and on
 * Windows npm's command is a `.cmd` script that can't be started that way. Beside the
 * script sits the package itself, so the answer is Node with the package's own file.
 */
async function nodeTool(
  finder: Finder,
  found: string,
  pkgFile: string[]
): Promise<string[] | null> {
  if (!isShim(found)) return [found]
  const script = join(dirname(found), 'node_modules', ...pkgFile)
  if (!finder.exists(script)) return null
  const node = await finder.program('node')
  return node && !isShim(node) ? [node, script] : null
}

/**
 * The servers this project can use now. `folders` (real paths): the folder
 * the job works in, then the project's root.
 */
export async function findLanguageServers(
  folders: string[],
  finder: Finder = defaultFinder()
): Promise<LanguageServer[]> {
  const dirs = [...new Set(folders)]
  const has = (...names: string[]): boolean =>
    dirs.some((dir) => names.some((name) => finder.exists(join(dir, name))))
  const firstIn = (...parts: string[]): string | null => {
    for (const dir of dirs) if (finder.exists(join(dir, ...parts))) return join(dir, ...parts)
    return null
  }
  const exe = finder.platform === 'win32' ? '.exe' : ''
  const found: LanguageServer[] = []

  // TypeScript and JavaScript: the project's own TypeScript, and a server from the project or the laptop.
  const tsserver = firstIn('node_modules', 'typescript', 'lib', 'tsserver.js')
  if (tsserver) {
    const cli = ['typescript-language-server', 'lib', 'cli.mjs']
    const local = firstIn('node_modules', ...cli)
    let command: string[] | null
    if (local) {
      const node = await finder.program('node')
      command = node && !isShim(node) ? [node, local] : null
    } else {
      const global = await finder.program('typescript-language-server')
      command = global ? await nodeTool(finder, global, cli) : null
    }
    if (command)
      found.push({
        id: 'typescript',
        language: 'TypeScript',
        program: 'typescript-language-server',
        command: [...command, '--stdio'],
        initialization: { tsserver: { path: tsserver } }
      })
  }

  // Python: Pyright from the project's environment or the laptop.
  if (
    has(
      'pyproject.toml',
      'setup.py',
      'setup.cfg',
      'requirements.txt',
      'Pipfile',
      'pyrightconfig.json'
    )
  ) {
    const bin = finder.platform === 'win32' ? 'Scripts' : 'bin'
    const inEnv =
      firstIn('.venv', bin, `pyright-langserver${exe}`) ??
      firstIn('venv', bin, `pyright-langserver${exe}`)
    const global = inEnv ? null : await finder.program('pyright-langserver')
    const command = inEnv
      ? [inEnv]
      : global
        ? await nodeTool(finder, global, ['pyright', 'langserver.index.js'])
        : null
    if (command) {
      const python = firstIn('.venv', bin, `python${exe}`) ?? firstIn('venv', bin, `python${exe}`)
      found.push({
        id: 'pyright',
        language: 'Python',
        program: 'pyright-langserver',
        command: [...command, '--stdio'],
        ...(python ? { initialization: { pythonPath: python } } : {})
      })
    }
  }

  // Go and Rust: their own servers, where the user's editor or toolchain put them.
  const native = async (name: string, fallback: string): Promise<string | null> => {
    const onPath = await finder.program(name)
    if (onPath && !isShim(onPath)) return onPath
    return finder.exists(fallback) ? fallback : null
  }
  if (has('go.mod', 'go.work')) {
    const gopls = await native('gopls', join(finder.home, 'go', 'bin', `gopls${exe}`))
    if (gopls) found.push({ id: 'gopls', language: 'Go', program: 'gopls', command: [gopls] })
  }
  if (has('Cargo.toml')) {
    const analyzer = await native(
      'rust-analyzer',
      join(finder.home, '.cargo', 'bin', `rust-analyzer${exe}`)
    )
    if (analyzer)
      found.push({
        id: 'rust',
        language: 'Rust',
        program: 'rust-analyzer',
        command: [analyzer]
      })
  }
  return found
}

/**
 * OpenCode's `lsp` setting: every server of its own off, ours on. `blank`:
 * the names of the variables a server must not get (OpenCode hands a server
 * its own environment with these laid over it).
 */
export function lspConfig(
  servers: LanguageServer[],
  blank: string[]
): false | Record<string, unknown> {
  if (!servers.length) return false
  const config: Record<string, unknown> = {}
  for (const id of OPENCODE_SERVER_IDS) config[id] = { disabled: true }
  const env = Object.fromEntries(blank.map((name) => [name, '']))
  for (const server of servers)
    config[server.id] = {
      command: server.command,
      env,
      ...(server.initialization ? { initialization: server.initialization } : {})
    }
  return config
}
