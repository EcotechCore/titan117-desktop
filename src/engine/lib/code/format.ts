/**
 * Formatting after a coding job (decisions §109.4). OpenCode's own formatter
 * would run a project's programs without asking, so it stays off; this finds
 * the formatter the project already has and has set up, and builds one
 * command for the files the job changed. The code service runs it through
 * the shell rules, like any command. Nothing is installed and nothing is
 * downloaded: a formatter that isn't there is not used.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, isAbsolute, join, relative, resolve } from 'node:path'

import { isInsideFolder, realFolder } from '../folders'

export interface FormatPlan {
  /** The formatter's name, for the user and the model. */
  name: string
  /** Where the command runs. */
  cwd: string
  /** The whole command line, as shown in the approval. */
  command: string
  /** The files it is given, relative to `cwd`. */
  files: string[]
}

/** At most this many files in one command; the rest of a bigger job is left to the project's own script. */
export const MAX_FORMAT_FILES = 60

/** A program's path goes into the command line bare, so only a plain one does. */
const SAFE_NAME = /^[A-Za-z0-9_@.+/-]+$/
/**
 * A file's name goes in between single quotes, which PowerShell and sh both
 * read letter for letter (`app/[id]/page.tsx`, `my file.ts`). A name with a
 * quote, a `$`, a backtick or a control character is left out instead.
 */
const quotable = (name: string): boolean =>
  !/['"`$]/.test(name) && ![...name].some((c) => c.charCodeAt(0) < 32)

const PRETTIER_EXT = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
  '.jsonc',
  '.css',
  '.scss',
  '.less',
  '.html',
  '.vue',
  '.svelte',
  '.astro',
  '.md',
  '.mdx',
  '.yaml',
  '.yml',
  '.graphql'
])
const BIOME_EXT = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
  '.jsonc',
  '.css'
])
const PYTHON_EXT = new Set(['.py', '.pyi'])

function readJson(path: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

/** A package the folder lists as its own and has installed: its program, relative to the folder. */
function nodeProgram(dir: string, pkg: string, bin: string): string | null {
  const own = readJson(join(dir, 'package.json'))
  if (!own) return null
  const listed = ['dependencies', 'devDependencies'].some((key) => {
    const deps = own[key]
    return !!deps && typeof deps === 'object' && pkg in (deps as Record<string, unknown>)
  })
  if (!listed) return null
  const manifest = readJson(join(dir, 'node_modules', pkg, 'package.json'))
  const entry =
    typeof manifest?.bin === 'string'
      ? manifest.bin
      : manifest?.bin && typeof manifest.bin === 'object'
        ? (manifest.bin as Record<string, unknown>)[bin]
        : null
  if (typeof entry !== 'string') return null
  const program = `node_modules/${pkg}/${entry.replace(/^\.\//, '')}`
  return SAFE_NAME.test(program) && existsSync(join(dir, program)) ? program : null
}

/** The changed files that exist inside `dir`, relative to it, with plain names and a wanted ending. */
function filesIn(
  dir: string,
  repo: string,
  changed: string[],
  endings: Set<string>,
  taken: Set<string>
): string[] {
  const out = new Set<string>()
  for (const file of changed) {
    let absolute: string
    try {
      // The real file: a link that leads out of the project is not formatted.
      absolute = realFolder(isAbsolute(file) ? resolve(file) : resolve(repo, file))
    } catch {
      continue
    }
    if (taken.has(absolute) || !isInsideFolder(absolute, dir)) continue
    const name = relative(dir, absolute).replace(/\\/g, '/')
    if (!name || name.startsWith('..') || !quotable(name)) continue
    if (name.split('/').some((part) => part.startsWith('-'))) continue
    if (!endings.has(extname(name).toLowerCase())) continue
    try {
      if (!statSync(absolute).isFile()) continue
    } catch {
      continue
    }
    taken.add(absolute)
    out.add(name)
  }
  return [...out].sort()
}

/**
 * The formatters for the files a job changed: one command for each formatter
 * the project has, each file given to the first that takes its kind. Empty
 * when the project has none we know. `folders` (real paths): the folder the
 * job worked in, then the project's root.
 */
export function planFormat(repo: string, folders: string[], changed: string[]): FormatPlan[] {
  const plans: FormatPlan[] = []
  if (!changed.length) return plans
  const taken = new Set<string>()
  for (const dir of [...new Set(folders)]) {
    const candidates: { name: string; endings: Set<string>; command(): string | null }[] = [
      {
        name: 'Biome',
        endings: BIOME_EXT,
        command() {
          if (!existsSync(join(dir, 'biome.json')) && !existsSync(join(dir, 'biome.jsonc')))
            return null
          const program = nodeProgram(dir, '@biomejs/biome', 'biome')
          return program && `node ${program} format --write --no-errors-on-unmatched`
        }
      },
      {
        name: 'Prettier',
        endings: PRETTIER_EXT,
        command() {
          const program = nodeProgram(dir, 'prettier', 'prettier')
          return program && `node ${program} --write --ignore-unknown`
        }
      },
      {
        name: 'Ruff',
        endings: PYTHON_EXT,
        command() {
          const set =
            existsSync(join(dir, 'ruff.toml')) ||
            existsSync(join(dir, '.ruff.toml')) ||
            /^\[tool\.ruff[\].]/m.test(readText(join(dir, 'pyproject.toml')))
          return set ? 'ruff format' : null
        }
      },
      {
        name: 'Black',
        endings: PYTHON_EXT,
        command() {
          return /^\[tool\.black\]/m.test(readText(join(dir, 'pyproject.toml'))) ? 'black -q' : null
        }
      },
      {
        name: 'gofmt',
        endings: new Set(['.go']),
        command() {
          return existsSync(join(dir, 'go.mod')) ? 'gofmt -w' : null
        }
      }
    ]
    for (const candidate of candidates) {
      const command = candidate.command()
      if (!command) continue
      const files = filesIn(dir, repo, changed, candidate.endings, taken).slice(0, MAX_FORMAT_FILES)
      if (!files.length) continue
      plans.push({
        name: candidate.name,
        cwd: dir,
        command: `${command} ${files.map((f) => `'${f}'`).join(' ')}`,
        files
      })
    }
  }
  return plans
}
