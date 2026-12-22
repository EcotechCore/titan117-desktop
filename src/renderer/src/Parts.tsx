// The visuals of a reply's parts (decisions §108.4): one table from a part's kind to the
// component that draws it. Every component is ours and is filled with checked data: no
// HTML from an agent, no picture fetched from the internet. A chart and a diagram are
// drawn here as SVG and shown as a picture, so nothing in them can run or reach out.
import { useEffect, useRef, useState } from 'react'

import { chartSvg } from '../../shared/artifact-html'
import { checkChoice, type Question } from '../../shared/chat-parts'
import type { Approval, Task } from '../../shared/protocol'
import { ChatAvatar } from './AvatarBuilder'
import { drawDiagram } from './artifact-lib'
import { useAvatars } from './avatar/avatars-client'
import { stateOf } from './avatar/look'
import { copyText } from './copy-lib'
import type { EngineClient } from './engine'
import { chartWords, tableText, type Part, type PartKind } from './parts-lib'
import { currentTheme, onThemeChange, type Theme } from './theme-lib'
import { Icon } from './ui'

/** What a part's component may use besides its own data. */
export interface PartContext {
  client: EngineClient | null
  taskId: string
  /** The parts of this chat handed to other agents (4.6). */
  handed: Task[]
  colorOf(agent: string): string
  onOpenArtifact?(id: string): void
  onOpenTask?(id: string): void
}

interface PartProps<K extends PartKind> {
  part: Extract<Part, { kind: K }>
  ctx: PartContext
}
type ViewOf<K extends PartKind> = (props: PartProps<K>) => React.JSX.Element | null

function useTheme(): Theme {
  const [theme, setTheme] = useState(currentTheme)
  useEffect(() => onThemeChange(setTheme), [])
  return theme
}

const svgUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }): React.JSX.Element {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <button
      className="md-codecopy"
      aria-live="polite"
      onClick={() => void copyText(text).then((ok) => ok && setCopied(true))}
    >
      <Icon name={copied ? 'check' : 'copy'} /> {copied ? 'Copied' : label}
    </button>
  )
}

function Thinking({ part }: PartProps<'thinking'>): React.JSX.Element | null {
  return (
    <details className="part part-thinking">
      <summary>
        <Icon name="brain" /> Thinking
      </summary>
      <p className="part-thinking-text">{part.text}</p>
    </details>
  )
}

function TablePart({ part }: PartProps<'table'>): React.JSX.Element | null {
  return (
    <figure className="part part-table">
      <figcaption className="part-bar">
        <span className="part-title">{part.title || 'Table'}</span>
        <CopyButton text={tableText(part.columns, part.rows)} />
      </figcaption>
      <div className="md-table-wrap">
        <table className="md-table">
          <thead>
            <tr>
              {part.columns.map((c, i) => (
                <th key={i}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {part.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, i) => (
                  <td key={i} style={typeof cell === 'number' ? { textAlign: 'right' } : undefined}>
                    {cell === null
                      ? ''
                      : typeof cell === 'number'
                        ? cell.toLocaleString('en-US')
                        : cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

function ChartPart({ part }: PartProps<'chart'>): React.JSX.Element | null {
  const theme = useTheme()
  return (
    <figure className="part part-chart">
      <img
        className="part-picture"
        src={svgUrl(chartSvg(part.chart, { theme }))}
        alt={chartWords(part.chart)}
      />
    </figure>
  )
}

/** Mermaid is large: it is loaded, and the diagram drawn, only once it is on screen. */
function DiagramPart({ part }: PartProps<'diagram'>): React.JSX.Element | null {
  const theme = useTheme()
  const box = useRef<HTMLElement>(null)
  // Without a way to tell what is on screen, it is drawn at once.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  const [drawn, setDrawn] = useState<{ key: string; url: string | null } | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el || seen) return
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true)
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [seen])
  const key = `${theme}:${part.source}`
  useEffect(() => {
    if (!seen) return
    let live = true
    drawDiagram(part.source, theme)
      .then((svg) => live && setDrawn({ key, url: svgUrl(svg) }))
      .catch(() => live && setDrawn({ key, url: null }))
    return () => {
      live = false
    }
  }, [seen, key, part.source, theme])
  const now = drawn?.key === key ? drawn : null
  return (
    <figure className="part part-diagram" ref={box}>
      <figcaption className="part-bar">
        <span className="part-title">{part.title || 'Diagram'}</span>
        <CopyButton text={part.source} label="Copy source" />
      </figcaption>
      {now?.url ? (
        <img className="part-picture" src={now.url} alt={part.title || 'A diagram'} />
      ) : now ? (
        // It couldn't be drawn: its source, as text.
        <pre className="md-pre">{part.source}</pre>
      ) : (
        <p className="part-wait">Drawing…</p>
      )}
    </figure>
  )
}

function TodoPart({ part }: PartProps<'todo'>): React.JSX.Element | null {
  const done = part.items.filter((i) => i.done).length
  return (
    <div className="part part-todo">
      <p className="part-bar">
        <span className="part-title">{part.title || 'To do'}</span>
        <span className="part-count">
          {done} of {part.items.length} done
        </span>
      </p>
      <ul className="part-todo-list">
        {part.items.map((item, i) => (
          <li key={i} className={item.done ? 'todo-item done' : 'todo-item'}>
            <span className="todo-mark" aria-hidden="true">
              {item.done && <Icon name="check" />}
            </span>
            <span className="todo-text">
              {item.text}
              <span className="sr-only">{item.done ? ' (done)' : ' (not done)'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A file of the laptop the task made, read through the engine. */
function useTaskFile(
  ctx: PartContext,
  route: 'image' | 'media',
  callId: string
): string | null | 'gone' {
  const [src, setSrc] = useState<string | null | 'gone'>(null)
  const { client, taskId } = ctx
  useEffect(() => {
    let live = true
    let made: string | null = null
    client
      ?.get<{ dataUrl: string }>(`/v1/tasks/${taskId}/${route}?call=${encodeURIComponent(callId)}`)
      .then((r) => {
        if (route === 'image') return live && setSrc(r.dataUrl)
        // The window plays media from its own memory only (blob:), never from an address.
        const [head, data] = r.dataUrl.split(',', 2)
        const bytes = Uint8Array.from(atob(data ?? ''), (c) => c.charCodeAt(0))
        const blob = new Blob([bytes], { type: /^data:([^;]+)/.exec(head)?.[1] ?? '' })
        made = URL.createObjectURL(blob)
        if (live) setSrc(made)
        else URL.revokeObjectURL(made)
      })
      .catch(() => live && setSrc('gone'))
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [client, taskId, route, callId])
  return src
}

function ImagePart({ part, ctx }: PartProps<'image'>): React.JSX.Element | null {
  const src = useTaskFile(ctx, 'image', part.callId)
  return src && src !== 'gone' ? (
    <img className="task-image" src={src} alt="The image this task made" />
  ) : null
}

function MediaPart({ part, ctx }: PartProps<'media'>): React.JSX.Element | null {
  const src = useTaskFile(ctx, 'media', part.callId)
  return (
    <figure className="part part-media">
      {src === 'gone' ? (
        <p className="part-wait">
          {part.name} can’t be played here: it was moved, or is larger than 40 MB.
        </p>
      ) : !src ? (
        <p className="part-wait">Loading {part.name}…</p>
      ) : part.media === 'video' ? (
        <video className="part-video" src={src} controls preload="metadata" />
      ) : (
        <audio className="part-audio" src={src} controls preload="metadata" />
      )}
      <figcaption className="part-caption">
        <Icon name={part.media === 'video' ? 'video' : 'speaker'} /> {part.name}
      </figcaption>
    </figure>
  )
}

const WHAT: Record<string, string> = {
  document: 'Document',
  page: 'Page',
  spreadsheet: 'Spreadsheet',
  chart: 'Chart',
  diagram: 'Diagram',
  slides: 'Slides'
}

function ArtifactPart({ part, ctx }: PartProps<'artifact'>): React.JSX.Element | null {
  return (
    <div className="made-card part-artifact">
      <Icon
        name={part.what === 'chart' ? 'chart' : part.what === 'spreadsheet' ? 'list' : 'file'}
      />
      <span className="made-text">
        <strong className="part-artifact-title">{part.title}</strong>
        <span className="part-artifact-what">
          {[WHAT[part.what], part.changed ? 'changed' : 'made'].filter(Boolean).join(' · ')}
        </span>
      </span>
      {ctx.onOpenArtifact && (
        <button className="btn" onClick={() => ctx.onOpenArtifact?.(part.artifactId)}>
          Open
        </button>
      )}
    </div>
  )
}

function SourcesPart({ part }: PartProps<'sources'>): React.JSX.Element | null {
  return (
    <div className="part part-sources">
      <p className="part-label">
        <Icon name="globe" />{' '}
        {part.sources.length === 1 ? '1 source' : `${part.sources.length} sources`}
      </p>
      <ul className="part-source-list">
        {part.sources.map((s) => (
          <li key={s.url}>
            <a className="part-source" href={s.url} target="_blank" rel="noreferrer" title={s.url}>
              <span className="part-source-host">{s.host}</span>
              <span className="part-source-title">{s.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function QuestionPart({ part }: PartProps<'question'>): React.JSX.Element | null {
  return (
    <div className="part part-asked">
      <p className="part-asked-q">
        <Icon name="help" /> {part.question.text}
      </p>
      <p className="part-asked-a">
        {part.answer ? `You answered: ${part.answer}` : 'You skipped this.'}
      </p>
    </div>
  )
}

const STATE: Record<Task['status'], string> = {
  running: 'Working',
  waiting: 'Needs you',
  done: 'Done',
  stopped: 'Stopped',
  error: 'Stopped with an error'
}

function HandedPart({ part, ctx }: PartProps<'handed'>): React.JSX.Element | null {
  const { agentAvatar } = useAvatars(ctx.client)
  // The tasks made for this hand-out: the ones started at or after it, an agent at a time.
  const pool = ctx.handed.filter((t) => t.createdAt >= part.at - 1000)
  const used = new Set<string>()
  return (
    <ul className="part part-handed">
      {part.briefs.map((b, i) => {
        const task = pool.find((t) => t.agent === b.agent && !used.has(t.id))
        if (task) used.add(task.id)
        return (
          <li key={i} className="handed-card">
            <ChatAvatar
              avatar={agentAvatar(b.agent)}
              agent={b.agent}
              agentColor={ctx.colorOf(b.agent)}
              state={task ? stateOf(task.status) : 'idle'}
            />
            <span className="handed-text">
              <span className="handed-name">
                {b.agent}
                <span className="handed-state"> · {task ? STATE[task.status] : 'Not started'}</span>
              </span>
              <span className="handed-brief">{b.brief}</span>
            </span>
            {task && ctx.onOpenTask && (
              <button className="btn" onClick={() => ctx.onOpenTask?.(task.id)}>
                Open
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** A part's kind to its visual. A kind that isn't here is not drawn: its words stay. */
const VIEWS: { [K in PartKind]: ViewOf<K> } = {
  thinking: Thinking,
  table: TablePart,
  chart: ChartPart,
  diagram: DiagramPart,
  todo: TodoPart,
  image: ImagePart,
  media: MediaPart,
  artifact: ArtifactPart,
  sources: SourcesPart,
  question: QuestionPart,
  handed: HandedPart
}

export function PartView({
  part,
  ctx
}: {
  part: Part
  ctx: PartContext
}): React.JSX.Element | null {
  const View = VIEWS[part.kind] as ViewOf<PartKind> | undefined
  return View ? <View part={part} ctx={ctx} /> : null
}

/**
 * A question an agent asks (decisions §108.6): options, a line for the user's own words,
 * Send and Skip. Choosing here answers the question and nothing else: it allows no action.
 */
export function QuestionCard({
  approval,
  question,
  client,
  onSkip
}: {
  approval: Approval
  question: Question
  client: EngineClient | null
  onSkip(): void
}): React.JSX.Element {
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const choice = { picked, other: other.trim() }
  const ready = checkChoice(question, choice).ok
  const toggle = (option: string): void =>
    setPicked((now) =>
      question.multi
        ? now.includes(option)
          ? now.filter((o) => o !== option)
          : [...now, option]
        : now.includes(option)
          ? []
          : [option]
    )
  const send = (): void => {
    if (!client || !ready || sending) return
    setSending(true)
    setProblem(null)
    client
      .send('POST', `/v1/approvals/${approval.id}`, { answer: 'approve', choice })
      .catch((e: unknown) => {
        setSending(false)
        setProblem(e instanceof Error ? e.message : 'The answer wasn’t sent.')
      })
  }
  return (
    <div className="approval question" role="group" aria-label="A question for you">
      <p className="approval-q">{question.multi ? 'Choose one or more:' : 'Choose one:'}</p>
      <p className="approval-what">{question.text}</p>
      <div className="question-options" role={question.multi ? 'group' : 'radiogroup'}>
        {question.options.map((option) => {
          const on = picked.includes(option)
          return (
            <button
              key={option}
              role={question.multi ? 'checkbox' : 'radio'}
              aria-checked={on}
              className={on ? 'question-option on' : 'question-option'}
              onClick={() => toggle(option)}
            >
              <span className="question-mark" aria-hidden="true">
                {on && <Icon name="check" />}
              </span>
              {option}
            </button>
          )
        })}
      </div>
      <input
        className="question-other"
        value={other}
        maxLength={500}
        placeholder="Or write your own answer"
        aria-label="Your own answer"
        onChange={(e) => setOther(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') send()
        }}
      />
      <div className="approval-actions">
        <button className="btn btn-primary" disabled={!ready || sending} onClick={send}>
          Send answer
        </button>
        <button className="btn" disabled={sending} onClick={onSkip}>
          Skip
        </button>
      </div>
      <p className="approval-note" role="status">
        {problem ?? 'Your answer tells the agent what you want. It allows nothing by itself.'}
      </p>
    </div>
  )
}
