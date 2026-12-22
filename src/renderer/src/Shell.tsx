// Layout v3 (decisions §86): Chats' list panel (§86.5: search, All and Needs
// you, each folder as a card of tasks, loose tasks in their own) and Ctrl K
// search. What it lists is worked out in chats-lib.ts. The screens moved to the icon column
// (Rail.tsx) and Settings (Settings.tsx); every screen stays reachable.
import { CHAT_DRAG } from './split-lib'
import { useEffect, useMemo, useRef, useState } from 'react'

import type {
  AgentDef,
  Approval,
  ApprovalAnswer,
  CloudModel,
  EngineState,
  Task,
  TaskUsage
} from '../../shared/protocol'
import { chatList, chatUse, needsReview, type ChatRow, type ChatsTab } from './chats-lib'
import { folderName } from './format'
import { MORE_ITEMS, SETTINGS_GROUPS, type IconName } from './frame-lib'
import { age, tokensLabel } from './layout-lib'
import type { View } from './state'
import type { EngineClient } from './engine'
import { ChatAvatar } from './AvatarBuilder'
import { useAvatars } from './avatar/avatars-client'
import { Icon } from './ui'

/** The small context ring's length (r 6.5). */
const RING = 2 * Math.PI * 6.5

/** The screens Ctrl K finds by name, beyond More and Settings' pages. */
const SCREENS: { view: View; title: string; icon: IconName }[] = [
  { view: { kind: 'start' }, title: 'Chats', icon: 'tasks' },
  { view: { kind: 'automations' }, title: 'Automations', icon: 'calendar' },
  { view: { kind: 'recordings' }, title: 'Recordings', icon: 'video' },
  { view: { kind: 'apps' }, title: 'Apps', icon: 'app' },
  { view: { kind: 'library' }, title: 'Library', icon: 'library' },
  { view: { kind: 'library', tab: 'made' }, title: 'Library · Made by agents', icon: 'library' },
  { view: { kind: 'library', tab: 'skills' }, title: 'Library · Skills', icon: 'library' },
  { view: { kind: 'documents' }, title: 'Folder reading', icon: 'folder' },
  { view: { kind: 'artifacts' }, title: 'All artifacts', icon: 'file' },
  { view: { kind: 'approvals' }, title: 'Approvals', icon: 'shield' },
  { view: { kind: 'marketplace' }, title: 'Marketplace', icon: 'store' },
  {
    view: { kind: 'marketplace', shelf: 'connectors' },
    title: 'Marketplace · Connectors',
    icon: 'plug'
  },
  {
    view: { kind: 'marketplace', shelf: 'templates' },
    title: 'Marketplace · App templates',
    icon: 'app'
  },
  { view: { kind: 'addons' }, title: 'Add-ons', icon: 'store' },
  { view: { kind: 'settings' }, title: 'Settings', icon: 'gear' },
  { view: { kind: 'keys' }, title: 'Keys', icon: 'shield' }
]

export function ChatsPanel({
  view,
  tasks,
  approvals,
  lastTexts,
  usage = {},
  cloud = [],
  engine = null,
  folders,
  colorOf,
  onView,
  onNew,
  onAnswer,
  onBeside,
  client = null
}: {
  /** Open a chat beside the one shown (the split view); without it, a chat just opens. */
  onBeside?(id: string): void
  /** For the faces the user chose for chats (kept on this laptop). */
  client?: EngineClient | null
  view: View
  tasks: Task[]
  approvals: Approval[]
  lastTexts: Record<string, string>
  /** What each chat used (decisions §102.9), and what is needed to say it. */
  usage?: Record<string, TaskUsage>
  cloud?: CloudModel[]
  engine?: EngineState | null
  folders: string[]
  colorOf(agent: string): string
  onView(view: View): void
  onNew(): void
  onAnswer(id: string, answer: ApprovalAnswer): void
}): React.JSX.Element {
  const taskId = view.kind === 'task' ? view.id : null
  const { avatarOf, agentAvatar } = useAvatars(client)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<ChatsTab>('all')
  const [closed, setClosed] = useState<Set<string>>(() => new Set())
  const list = chatList({ tasks, approvals, folders, lastTexts, query, tab })
  const searching = query.trim() !== ''
  // Ages tick over once a minute.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const open = (id: string): void => onView({ kind: 'task', id })
  const beside = (id: string): void => (onBeside ? onBeside(id) : open(id))
  const toggle = (key: string): void =>
    setClosed((was) => {
      const next = new Set(was)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const taskRow = ({ task: t, line, approvals: waiting }: ChatRow): React.JSX.Element => {
    const use = chatUse(t, usage[t.id], cloud, engine)
    const context = use.percent !== null ? `${use.percent}%` : `${tokensLabel(use.tokens)} tokens`
    return (
      <div key={t.id} className="chat-item">
        <button
          className={taskId === t.id ? 'chat-row on' : 'chat-row'}
          aria-current={taskId === t.id ? 'page' : undefined}
          onClick={(e) => (e.ctrlKey || e.metaKey ? beside(t.id) : open(t.id))}
          // Dragged into the middle, a chat opens beside the others (decisions §109, batch 6).
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData(CHAT_DRAG, t.id)
            e.dataTransfer.effectAllowed = 'copy'
          }}
          title={`${t.title}\nDrag it into the chat, or Ctrl-click, to open it beside`}
        >
          <span className="chat-face">
            <ChatAvatar
              avatar={avatarOf(t.id, t.agent)}
              agent={t.agent}
              agentColor={colorOf(t.agent)}
            />
            {waiting.length > 0 && (
              <span className="chat-count" aria-label={`${waiting.length} waiting for you`}>
                {waiting.length}
              </span>
            )}
          </span>
          <span className="chat-main">
            <span className="chat-top">
              <strong className="chat-title">{t.title}</strong>
              {t.status === 'running' ? (
                <span className="dot dot-running" aria-label="Working" />
              ) : t.status === 'error' ? (
                <span className="dot dot-error" aria-label="Error" />
              ) : (
                <span className="chat-time">{age(t.updatedAt, now)}</span>
              )}
            </span>
            <span className="chat-line">
              {line ||
                (t.syncedFrom ? `From ${t.syncedFrom}` : t.status === 'running' ? 'Working…' : ' ')}
            </span>
            <span
              className="chat-use"
              title={`Context: ${use.percent !== null ? `${use.percent}% full` : `about ${tokensLabel(use.tokens)} tokens`} · Cost so far: ${use.cost} · Model: ${use.model} · ${use.agents.length > 1 ? 'Agents' : 'Agent'}: ${use.agents.join(', ')}`}
            >
              <span className={`chat-ctx ctx-${use.level}`}>
                <svg className="ctx-ring" viewBox="0 0 18 18" aria-hidden="true">
                  <circle className="ctx-ring-track" cx="9" cy="9" r="6.5" />
                  <circle
                    className="ctx-ring-fill"
                    cx="9"
                    cy="9"
                    r="6.5"
                    strokeDasharray={RING}
                    strokeDashoffset={RING * (1 - (use.percent ?? 0) / 100)}
                  />
                </svg>
                {context}
              </span>
              <span className="chat-use-cost">{use.cost}</span>
              <span className="chat-use-model">{use.model}</span>
              {use.agents.length > 1 ? (
                // Several agents worked here (decisions §108.2): their faces, three at most.
                <span className="chat-use-agents chat-use-faces" aria-label={use.agents.join(', ')}>
                  {use.agents.slice(0, 3).map((name) => (
                    <ChatAvatar
                      key={name}
                      avatar={agentAvatar(name)}
                      agent={name}
                      agentColor={colorOf(name)}
                    />
                  ))}
                  {use.agents.length > 3 && <span>+{use.agents.length - 3}</span>}
                </span>
              ) : (
                <span className="chat-use-agents">{use.agents.join(', ')}</span>
              )}
            </span>
          </span>
        </button>
        {tab === 'needs' &&
          waiting.map((a) => (
            <div key={a.id} className="chat-approval" role="group" aria-label="Approval needed">
              <p className="chat-approval-what">
                <Icon name="shield" />
                <span>{a.summary}</span>
              </p>
              <div className="chat-approval-actions">
                {needsReview(a) ? (
                  <button className="btn btn-primary btn-small" onClick={() => open(a.taskId)}>
                    Review
                  </button>
                ) : (
                  <button
                    className="btn btn-primary btn-small"
                    onClick={() => onAnswer(a.id, 'approve')}
                  >
                    Approve
                  </button>
                )}
                <button className="btn btn-small" onClick={() => onAnswer(a.id, 'deny')}>
                  {a.tool === 'ask_user' ? 'Skip' : 'Deny'}
                </button>
              </div>
            </div>
          ))}
      </div>
    )
  }

  return (
    <nav className="side chats" aria-label="Chats">
      <div className="chats-find">
        <label className="panel-search chats-search">
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search tasks"
            aria-label="Search tasks"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('')
            }}
          />
        </label>
        <button
          className="chats-new"
          aria-label="New task (Ctrl N)"
          title="New task (Ctrl N)"
          onClick={onNew}
        >
          <Icon name="plus" />
        </button>
      </div>

      <div className="chats-tabs" role="tablist" aria-label="Which tasks">
        <button
          role="tab"
          aria-selected={tab === 'all'}
          className={tab === 'all' ? 'chats-tab on' : 'chats-tab'}
          onClick={() => setTab('all')}
        >
          All
        </button>
        <button
          role="tab"
          aria-selected={tab === 'needs'}
          className={tab === 'needs' ? 'chats-tab on' : 'chats-tab'}
          onClick={() => setTab('needs')}
        >
          Needs you
          {list.needsCount > 0 && <span className="count">{list.needsCount}</span>}
        </button>
        <span className="chats-tabs-fill" />
        <button
          className="icon-btn"
          aria-label="Allow a folder"
          title="Allow a folder"
          onClick={() => void window.titan117.addFolder()}
        >
          <Icon name="folder" />
        </button>
      </div>

      <div className="side-scroll chats-scroll">
        {list.nothingMatches && (
          <p className="hint chats-empty">
            {searching
              ? 'No task matches.'
              : tab === 'needs'
                ? 'Nothing is waiting for you.'
                : tasks.length === 0
                  ? 'No tasks yet.'
                  : ''}
          </p>
        )}
        {list.cards.map((card) => {
          const key = card.folder ?? ':loose'
          const shut = closed.has(key) && !searching
          return (
            <section key={key} className="chat-card" aria-label={card.title}>
              <header className="chat-card-head" title={card.folder ?? undefined}>
                <button
                  className="chat-card-toggle"
                  aria-expanded={!shut}
                  onClick={() => toggle(key)}
                >
                  <Icon name={card.folder ? 'folder' : 'tasks'} />
                  <span className="nav-text">{card.title}</span>
                  {shut && <span className="chat-card-n">{card.rows.length}</span>}
                  <Icon name={shut ? 'forward' : 'chevron'} />
                </button>
                {card.folder && (
                  <button
                    className="icon-btn folder-x"
                    aria-label={`Stop allowing ${card.folder}`}
                    title="Stop allowing this folder"
                    onClick={() => void window.titan117.removeFolder(card.folder!)}
                  >
                    <Icon name="x" />
                  </button>
                )}
              </header>
              {!shut && card.rows.length === 0 && (
                <p className="hint chat-card-empty">No tasks here yet.</p>
              )}
              {!shut && card.rows.map(taskRow)}
            </section>
          )
        })}
        {folders.length === 0 && tab === 'all' && !searching && (
          <p className="hint chats-empty">
            No folder allowed yet, so Titan can&apos;t see any files.{' '}
            <button className="link" onClick={() => void window.titan117.addFolder()}>
              Allow a folder
            </button>
          </p>
        )}
      </div>
    </nav>
  )
}

interface Hit {
  key: string
  title: string
  hint: string
  icon: IconName
  go(): void
}

/** Ctrl K: tasks, screens, agents and folders, by name. Only what's on this laptop. */
export function Palette({
  tasks,
  agents,
  folders,
  onView,
  onAgent,
  onClose
}: {
  tasks: Task[]
  agents: AgentDef[]
  folders: string[]
  onView(view: View): void
  onAgent(name: string): void
  onClose(): void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const everything = useMemo<Hit[]>(() => {
    const settings = SETTINGS_GROUPS.flatMap((g) =>
      g.entries.map((e) => ({ view: e.view, title: e.label, icon: e.icon }))
    )
    const seen = new Set<string>()
    const screens: Hit[] = [...SCREENS, ...MORE_ITEMS, ...settings]
      .filter((s) => !seen.has(s.title) && !!seen.add(s.title))
      .map((s) => ({
        key: `view:${s.title}`,
        title: s.title,
        hint: settings.some((x) => x.title === s.title) ? 'Settings' : 'Screen',
        icon: s.icon,
        go: () => onView(s.view)
      }))
    return [
      ...tasks
        .filter((t) => !t.parentId)
        .map<Hit>((t) => ({
          key: `task:${t.id}`,
          title: t.title,
          hint: `Task · ${t.agent}`,
          icon: 'tasks',
          go: () => onView({ kind: 'task', id: t.id })
        })),
      ...screens,
      ...agents.map<Hit>((a) => ({
        key: `agent:${a.id}`,
        title: a.name,
        hint: 'Agent · new task',
        icon: 'users',
        go: () => onAgent(a.name)
      })),
      ...folders.map<Hit>((f) => ({
        key: `folder:${f}`,
        title: folderName(f),
        hint: 'Folder · show in Explorer',
        icon: 'folder',
        go: () => void window.titan117.files.reveal(f).catch(() => undefined)
      }))
    ]
  }, [tasks, agents, folders, onView, onAgent])

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = everything
    .filter((h) => words.every((w) => `${h.title} ${h.hint}`.toLowerCase().includes(w)))
    .slice(0, 12)
  const at = Math.min(index, Math.max(0, hits.length - 1))

  function choose(hit: Hit | undefined): void {
    if (!hit) return
    onClose()
    hit.go()
  }

  return (
    <div className="palette-back" onMouseDown={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-label="Search everything"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <input
          ref={input}
          className="palette-input"
          placeholder="Search tasks, screens, agents and folders"
          aria-label="Search everything"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex(Math.min(at + 1, hits.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex(Math.max(at - 1, 0))
            } else if (e.key === 'Enter') choose(hits[at])
          }}
        />
        <div className="palette-list" role="listbox">
          {hits.length === 0 && <p className="hint">Nothing matches.</p>}
          {hits.map((h, i) => (
            <button
              key={h.key}
              role="option"
              aria-selected={i === at}
              className={i === at ? 'palette-hit on' : 'palette-hit'}
              onMouseEnter={() => setIndex(i)}
              onClick={() => choose(h)}
            >
              <Icon name={h.icon} />
              <span className="nav-text">{h.title}</span>
              <span className="faint">{h.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
