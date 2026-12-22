// Colours for code blocks in answers (decisions §108.4). Shiki (MIT) reads the code as
// text and returns coloured pieces; the chat draws them as its own elements, so no HTML
// is made from an answer here either. Loaded only when a code block is on screen, one
// language at a time. A language we don't carry, or very long code, stays plain.
import type { HighlighterCore } from 'shiki/core'

import type { Theme } from './theme-lib'

/** One coloured piece of a line. */
export interface CodePiece {
  text: string
  color?: string
  italic?: boolean
  bold?: boolean
}

/** A fence's language word → the language we carry, and its name on the block. */
const KNOWN: Record<string, { id: string; name: string }> = {}
const add = (id: string, name: string, ...words: string[]): void => {
  for (const w of [id, ...words]) KNOWN[w] = { id, name }
}
add('typescript', 'TypeScript', 'ts', 'mts', 'cts')
add('javascript', 'JavaScript', 'js', 'mjs', 'cjs', 'node')
add('tsx', 'TSX')
add('jsx', 'JSX')
add('json', 'JSON', 'jsonc', 'json5')
add('python', 'Python', 'py')
add('shellscript', 'Shell', 'bash', 'sh', 'shell', 'zsh', 'console')
add('powershell', 'PowerShell', 'ps1', 'pwsh', 'ps')
add('html', 'HTML', 'htm')
add('css', 'CSS')
add('sql', 'SQL')
add('yaml', 'YAML', 'yml')
add('markdown', 'Markdown', 'md')
add('diff', 'Diff', 'patch')
add('rust', 'Rust', 'rs')
add('go', 'Go', 'golang')
add('java', 'Java')
add('c', 'C', 'h')
add('cpp', 'C++', 'c++', 'cc', 'hpp')
add('csharp', 'C#', 'cs', 'c#')
add('php', 'PHP')
add('ruby', 'Ruby', 'rb')
add('swift', 'Swift')
add('kotlin', 'Kotlin', 'kt')
add('toml', 'TOML')
add('xml', 'XML', 'svg')
add('docker', 'Dockerfile', 'dockerfile')

// Written out one by one so the bundler makes each a file of its own, fetched when needed.
const LOAD: Record<string, () => Promise<unknown>> = {
  typescript: () => import('shiki/langs/typescript.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  shellscript: () => import('shiki/langs/shellscript.mjs'),
  powershell: () => import('shiki/langs/powershell.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  csharp: () => import('shiki/langs/csharp.mjs'),
  php: () => import('shiki/langs/php.mjs'),
  ruby: () => import('shiki/langs/ruby.mjs'),
  swift: () => import('shiki/langs/swift.mjs'),
  kotlin: () => import('shiki/langs/kotlin.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  docker: () => import('shiki/langs/docker.mjs')
}

const THEME: Record<Theme, string> = { light: 'github-light', dark: 'github-dark' }

/** Longer code than this stays plain: colouring it would hold the window up. */
export const MAX_COLOURED = 20_000

/** The language's name for the top of a code block; the fence's own word when we don't know it. */
export function languageName(lang: string | undefined): string {
  const word = (lang ?? '').trim().toLowerCase()
  if (!word) return 'Code'
  return KNOWN[word]?.name ?? word.slice(0, 24)
}

/** Whether a fence's language is one we can colour. */
export function canColour(lang: string | undefined, code: string): boolean {
  return !!KNOWN[(lang ?? '').trim().toLowerCase()] && code.length <= MAX_COLOURED
}

let core: Promise<HighlighterCore> | null = null
const loading = new Map<string, Promise<void>>()

function highlighter(): Promise<HighlighterCore> {
  core ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, light, dark] =
      await Promise.all([
        import('shiki/core'),
        import('shiki/engine/javascript'),
        import('shiki/themes/github-light.mjs'),
        import('shiki/themes/github-dark.mjs')
      ])
    return createHighlighterCore({
      themes: [light.default, dark.default],
      langs: [],
      // Plain JavaScript patterns: no WebAssembly, which the window's policy doesn't allow.
      engine: createJavaScriptRegexEngine({ forgiving: true })
    })
  })()
  return core
}

/**
 * The code as coloured lines, or null when it stays plain (a language we don't carry, code
 * too long, or the colours failed to load). Never throws.
 */
export async function colourCode(
  code: string,
  lang: string | undefined,
  theme: Theme
): Promise<CodePiece[][] | null> {
  if (!canColour(lang, code)) return null
  const { id } = KNOWN[(lang ?? '').trim().toLowerCase()]
  try {
    const h = await highlighter()
    if (!loading.has(id))
      loading.set(
        id,
        LOAD[id]().then((m) => h.loadLanguage((m as { default: never }).default))
      )
    await loading.get(id)
    const lines = h.codeToTokensBase(code, { lang: id, theme: THEME[theme] })
    return lines.map((line) =>
      line.map((t) => ({
        text: t.content,
        color: t.color,
        italic: !!((t.fontStyle ?? 0) & 1),
        bold: !!((t.fontStyle ?? 0) & 2)
      }))
    )
  } catch {
    loading.delete(id)
    return null
  }
}
