// An agent's answer with its Markdown shown (decisions §98): headings, lists, tables, code,
// bold and links. Built from markdown-lib's tree as React elements: no HTML is ever made from
// the answer, and only https links open (in the user's own browser, like Linked).
import { useEffect, useState } from 'react'

import { copyText } from './copy-lib'
import { colourCode, languageName, type CodePiece } from './highlight'
import { parseMarkdown, type Block, type Inline } from './markdown-lib'
import { currentTheme, onThemeChange } from './theme-lib'
import { Icon } from './ui'

/**
 * A code block (decisions §108.4): the language's name, Copy, and the code in colours when
 * we carry its language. The colours come as pieces of text and are drawn as elements here.
 */
function CodeBlock({ text, lang }: { text: string; lang?: string }): React.JSX.Element {
  const [lines, setLines] = useState<CodePiece[][] | null>(null)
  const [theme, setTheme] = useState(currentTheme)
  const [copied, setCopied] = useState(false)
  useEffect(() => onThemeChange(setTheme), [])
  useEffect(() => {
    let live = true
    // Null when the language isn't one we carry: the block stays plain.
    void colourCode(text, lang, theme).then((next) => live && setLines(next))
    return () => {
      live = false
    }
  }, [text, lang, theme])
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])
  const copy = (): void => {
    void copyText(text).then((ok) => ok && setCopied(true))
  }
  return (
    <div className="md-codeblock">
      <div className="md-codebar">
        <span className="md-codelang">{languageName(lang)}</span>
        <button className="md-codecopy" onClick={copy} aria-live="polite">
          <Icon name={copied ? 'check' : 'copy'} /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="md-pre">
        {lines
          ? lines.map((line, i) => (
              <span key={i}>
                {line.map((piece, k) => (
                  <span
                    key={k}
                    style={{
                      color: piece.color,
                      fontStyle: piece.italic ? 'italic' : undefined,
                      fontWeight: piece.bold ? 600 : undefined
                    }}
                  >
                    {piece.text}
                  </span>
                ))}
                {i < lines.length - 1 && '\n'}
              </span>
            ))
          : text}
      </pre>
    </div>
  )
}

function Inlines({ nodes }: { nodes: Inline[] }): React.JSX.Element {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.kind) {
          case 'text':
            return <span key={i}>{n.text}</span>
          case 'code':
            return (
              <code key={i} className="md-code">
                {n.text}
              </code>
            )
          case 'strong':
            return (
              <strong key={i}>
                <Inlines nodes={n.children} />
              </strong>
            )
          case 'em':
            return (
              <em key={i}>
                <Inlines nodes={n.children} />
              </em>
            )
          case 'link':
            return (
              <a key={i} href={n.url} target="_blank" rel="noreferrer" className="reply-link">
                <Inlines nodes={n.children} />
                {n.site && <span className="md-site"> ({n.site})</span>}
              </a>
            )
        }
      })}
    </>
  )
}

function BlockView({ block }: { block: Block }): React.JSX.Element {
  switch (block.kind) {
    case 'heading': {
      const H = (['h3', 'h4', 'h5'] as const)[block.level - 1]
      return (
        <H className={`md-h md-h${block.level}`}>
          <Inlines nodes={block.children} />
        </H>
      )
    }
    case 'paragraph':
      return (
        <p className="md-p">
          <Inlines nodes={block.children} />
        </p>
      )
    case 'quote':
      return (
        <blockquote className="md-quote">
          <Inlines nodes={block.children} />
        </blockquote>
      )
    case 'code':
      return <CodeBlock text={block.text} lang={block.lang} />
    case 'rule':
      return <hr className="md-rule" />
    case 'list': {
      const items = block.items.map((item, i) => (
        <li key={i}>
          <Inlines nodes={item} />
        </li>
      ))
      return block.ordered ? (
        <ol className="md-list md-ol" start={block.start}>
          {items}
        </ol>
      ) : (
        <ul className="md-list md-ul">{items}</ul>
      )
    }
    case 'table':
      return (
        <div className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {block.head.map((h, i) => (
                  <th key={i} style={{ textAlign: block.align[i] }}>
                    <Inlines nodes={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((c, i) => (
                    <td key={i} style={{ textAlign: block.align[i] }}>
                      <Inlines nodes={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
  }
}

export function Markdown({ text }: { text: string }): React.JSX.Element {
  return (
    <div className="md">
      {parseMarkdown(text).map((block, i) => (
        <BlockView key={i} block={block} />
      ))}
    </div>
  )
}
