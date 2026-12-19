// Agents' answers with their Markdown shown (decisions §98): a tree, never HTML.
import { describe, expect, it } from 'vitest'

import { parseInline, parseMarkdown } from '../src/renderer/src/markdown-lib'

describe('answers in Markdown', () => {
  it('reads bold, code and italics, and keeps raw HTML as text', () => {
    expect(parseInline('a **b** `c` *d* <img src=x onerror=alert(1)>')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'strong', children: [{ kind: 'text', text: 'b' }] },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'c' },
      { kind: 'text', text: ' ' },
      { kind: 'em', children: [{ kind: 'text', text: 'd' }] },
      { kind: 'text', text: ' <img src=x onerror=alert(1)>' }
    ])
  })

  it('links only https, and names the site when the words hide it', () => {
    expect(parseInline('[the law](https://www.anaf.ro/x)')).toEqual([
      {
        kind: 'link',
        url: 'https://www.anaf.ro/x',
        children: [{ kind: 'text', text: 'the law' }],
        site: 'anaf.ro'
      }
    ])
    // Not https: stays text, no link.
    expect(
      parseInline('[run](javascript:alert(1)) [x](http://a.b)').some((n) => n.kind === 'link')
    ).toBe(false)
    expect(parseInline('see https://titan117.com.')).toEqual([
      { kind: 'text', text: 'see ' },
      {
        kind: 'link',
        url: 'https://titan117.com',
        children: [{ kind: 'text', text: 'https://titan117.com' }],
        site: null
      },
      { kind: 'text', text: '.' }
    ])
  })

  it('reads headings, lists, quotes, code and rules', () => {
    const blocks = parseMarkdown(
      '# Totals\n\n- one\n- two\n\n1. first\n2. second\n\n> note\n\n```\nx = 1\n```\n\n---\nend'
    )
    expect(blocks.map((b) => b.kind)).toEqual([
      'heading',
      'list',
      'list',
      'quote',
      'code',
      'rule',
      'paragraph'
    ])
    expect(blocks[1]).toMatchObject({
      kind: 'list',
      ordered: false,
      items: [[{ text: 'one' }], [{ text: 'two' }]]
    })
    expect(blocks[2]).toMatchObject({ kind: 'list', ordered: true, start: 1 })
    expect(blocks[4]).toEqual({ kind: 'code', text: 'x = 1' })
  })

  it('reads a table with its alignment, and short rows', () => {
    const [table] = parseMarkdown('| Invoice | Amount |\n|---|---:|\n| 1101 | 1,250.00 |\n| 1102 |')
    expect(table).toMatchObject({ kind: 'table', align: ['left', 'right'] })
    if (table.kind !== 'table') throw new Error('not a table')
    expect(table.rows).toHaveLength(2)
    expect(table.rows[1][1]).toEqual([])
  })

  it('keeps a plain answer as one paragraph with its line breaks', () => {
    expect(parseMarkdown('Hello\nthere')).toEqual([
      { kind: 'paragraph', children: [{ kind: 'text', text: 'Hello\nthere' }] }
    ])
  })
})
