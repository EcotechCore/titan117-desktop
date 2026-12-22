// A small Markdown reader for agents' answers (decisions §98). Answers are untrusted text, so
// this never makes HTML: it returns a tree that Markdown.tsx turns into React elements, and
// raw HTML stays text. Links keep the window's rule (links-lib.ts): only https opens, and a
// link whose words differ from its address also shows the site's name.
import { splitLinks } from './links-lib'

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong'; children: Inline[] }
  | { kind: 'em'; children: Inline[] }
  | { kind: 'link'; url: string; children: Inline[]; site: string | null }

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; children: Inline[] }
  | { kind: 'paragraph'; children: Inline[] }
  | { kind: 'list'; ordered: boolean; start: number; items: Inline[][] }
  | { kind: 'quote'; children: Inline[] }
  /** `lang`: the word after the fence, lower case, when there is one (decisions §108.4). */
  | { kind: 'code'; text: string; lang?: string }
  | { kind: 'table'; head: Inline[][]; rows: Inline[][][]; align: ('left' | 'right' | 'center')[] }
  | { kind: 'rule' }

/** Bare https addresses in plain text become links (the old behaviour). */
function textWithLinks(text: string): Inline[] {
  return splitLinks(text).map((piece) =>
    'url' in piece
      ? { kind: 'link', url: piece.url, children: [{ kind: 'text', text: piece.url }], site: null }
      : { kind: 'text', text: piece.text }
  )
}

function siteOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

const INLINE =
  /`([^`\n]+)`|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|(?<![\w*])\*([^*\n]+?)\*(?![\w*])|(?<![\w_])_([^_\n]+?)_(?![\w_])/g

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push(...textWithLinks(text.slice(last, at)))
    if (m[1] !== undefined) out.push({ kind: 'code', text: m[1] })
    else if (m[2] !== undefined || m[3] !== undefined)
      out.push({ kind: 'strong', children: parseInline(m[2] ?? m[3]) })
    else if (m[4] !== undefined && m[5] !== undefined) {
      const words = m[4]
      const url = m[5]
      const site = siteOf(url)
      out.push({
        kind: 'link',
        url,
        children: parseInline(words).filter((c) => c.kind !== 'link'),
        site: words.trim() === url || !site || words.includes(site) ? null : site
      })
    } else out.push({ kind: 'em', children: parseInline(m[6] ?? m[7]) })
    last = at + m[0].length
  }
  if (last < text.length) out.push(...textWithLinks(text.slice(last)))
  return out
}

const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/

function cells(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
}

const BULLET = /^\s{0,3}[-*+]\s+(.*)$/
const NUMBER = /^\s{0,3}(\d{1,9})[.)]\s+(.*)$/
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const FENCE = /^\s{0,3}(```|~~~)/
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0
  let para: string[] = []
  const flush = (): void => {
    if (para.length) blocks.push({ kind: 'paragraph', children: parseInline(para.join('\n')) })
    para = []
  }
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      flush()
      i++
      continue
    }
    const fence = FENCE.exec(line)
    if (fence) {
      flush()
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++])
      i++
      const lang = /^[A-Za-z0-9#+._-]{1,24}/.exec(line.trim().slice(fence[1].length).trim())?.[0]
      blocks.push({
        kind: 'code',
        text: body.join('\n'),
        ...(lang ? { lang: lang.toLowerCase() } : {})
      })
      continue
    }
    const heading = HEADING.exec(line)
    if (heading) {
      flush()
      const level = Math.min(3, heading[1].length) as 1 | 2 | 3
      blocks.push({ kind: 'heading', level, children: parseInline(heading[2]) })
      i++
      continue
    }
    if (RULE.test(line) && !para.length) {
      blocks.push({ kind: 'rule' })
      i++
      continue
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush()
      const head = cells(line)
      const align = cells(lines[i + 1]).map((c) =>
        c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left'
      ) as ('left' | 'right' | 'center')[]
      i += 2
      const rows: Inline[][][] = []
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        const row = cells(lines[i])
        rows.push(head.map((_, c) => parseInline(row[c] ?? '')))
        i++
      }
      blocks.push({ kind: 'table', head: head.map((h) => parseInline(h)), rows, align })
      continue
    }
    const bullet = BULLET.exec(line)
    const number = NUMBER.exec(line)
    if (bullet || number) {
      flush()
      const ordered = !bullet
      const items: Inline[][] = []
      const start = number ? Number(number[1]) : 1
      while (i < lines.length) {
        const b = BULLET.exec(lines[i])
        const n = NUMBER.exec(lines[i])
        const m = ordered ? n : b
        if (m) {
          items.push(parseInline(ordered ? m[2] : m[1]))
          i++
        } else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) {
          // A wrapped line of the item above.
          const prev = items[items.length - 1]
          prev.push({ kind: 'text', text: ' ' }, ...parseInline(lines[i].trim()))
          i++
        } else break
      }
      blocks.push({ kind: 'list', ordered, start, items })
      continue
    }
    if (/^\s{0,3}>/.test(line)) {
      flush()
      const body: string[] = []
      while (i < lines.length && /^\s{0,3}>/.test(lines[i]))
        body.push(lines[i++].replace(/^\s{0,3}>\s?/, ''))
      blocks.push({ kind: 'quote', children: parseInline(body.join('\n')) })
      continue
    }
    para.push(line)
    i++
  }
  flush()
  return blocks
}
