// Layout v3 (decisions §86): Chats' list panel (folders with their tasks, and
// loose tasks) and Ctrl K search. The screens moved to the icon column
// (Rail.tsx) and Settings (Settings.tsx); every screen stays reachable.
import { useEffect, useMemo, useRef, useState } from 'react'

import type { AgentDef, Approval, EngineState, Task } from '../../shared/protocol'
import { folderName } from './format'
import { MORE_ITEMS, SETTINGS_GROUPS, type IconName } from './frame-lib'
import { age, groupTasks } from './layout-lib'
import type { View } from './state'
import { Icon } from './ui'

/** The screens Ctrl K finds by name, beyond More and Settings' pages. */
const SCREENS: { view: View; title: string; icon: IconName }[] = [
  { view: { kind: 'start' }, title: 'Chats', icon: 'tasks' },
  { view: { kind: 'automations' }, title: 'Automations', icon: 'calendar' },
  { view: { kind: 'automations', part: 'recordings' }, title: 'Recordings', icon: 'video' },
  { view: { kind: 'apps' }, title: 'Apps', icon: 'app' },
  { view: { kind: 'documents' }, title: 'Library · Documents', icon: 'library' },
  { view: { kind: 'artifacts' }, title: 'Artifacts', icon: 'file' },
  { view: { kind: 'approvals' }, title: 'Approvals', icon: 'shield' },
  { view: { kind: 'addons' }, title: 'Marketplace', icon: 'store' },
  { view: { kind: 'settings' }, title: 'Settings', icon: 'gear' },
  { view: { kind: 'keys' }, title: 'Keys', icon: 'shield' }
]

export function Sidebar({
  view,
  tasks,
  approvals,
  engine,
  onView,
  onNew
}: {
  view: View
  tasks: Task[]
  approvals: Approval[]
  engine: EngineState
  onView(view: View): void
  onNew(): void
}): React.JSX.Element {
  const taskId = view.kind === 'task' ? view.id : null
  const { folders, loose } = groupTasks(tasks, engine.folders)
  const needs = new Set(approvals.map((a) => a.taskId))
  // Ages tick over once a minute.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const row = (on: boolean): string => (on ? 'nav on' : 'nav')
  const taskRow = (t: Task, nested: boolean): React.JSX.Element => (
    <button
      key={t.id}
      className={`${row(taskId === t.id)}${nested ? ' nav-task' : ''}`}
      onClick={() => onView({ kind: 'task', id: t.id })}
      title={t.title}
    >
      <span className="nav-text">
        {t.title}
        {t.syncedFrom && <span className="muted"> · from {t.syncedFrom}</span>}
      </span>
      {needs.has(t.id) || t.status === 'waiting' ? (
        <span className="dot dot-needs" aria-label="Needs you" />
      ) : t.status === 'running' ? (
        <span className="dot dot-running" aria-label="Working" />
      ) : t.status === 'error' ? (
        <span className="dot dot-error" aria-label="Error" />
      ) : (
        <span className="age">{age(t.updatedAt, now)}</span>
      )}
    </button>
  )

  return (
    <nav className="side" aria-label="Chats">
      <button className="new-task" onClick={onNew}>
        <Icon name="plus" /> New task <kbd>Ctrl N</kbd>
      </button>

      <div className="side-scroll">
        <p className="label">
          Folders
          <button
            className="icon-btn label-btn"
            aria-label="Allow a folder"
            title="Allow a folder"
            onClick={() => void window.titan117.addFolder()}
          >
            <Icon name="plus" />
          </button>
        </p>
        {folders.length === 0 && <p className="hint">None yet. Titan can&apos;t see any files.</p>}
        {folders.map(({ folder, tasks: inside }) => (
          <div key={folder} className="folder-group">
            <div className="folder" title={folder}>
              <Icon name="folder" />
              <span className="nav-text">{folderName(folder)}</span>
              <button
                className="icon-btn folder-x"
                aria-label={`Stop allowing ${folder}`}
                title="Stop allowing this folder"
                onClick={() => void window.titan117.removeFolder(folder)}
              >
                <Icon name="x" />
              </button>
            </div>
            {inside.map((t) => taskRow(t, true))}
          </div>
        ))}

        <p className="label">
          Tasks
          <button
            className="icon-btn label-btn"
            aria-label="New task"
            title="New task"
            onClick={onNew}
          >
            <Icon name="plus" />
          </button>
        </p>
        {tasks.length === 0 && <p className="hint">No tasks yet.</p>}
        {loose.map((t) => taskRow(t, false))}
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
