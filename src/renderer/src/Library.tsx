// Layout v3 (decisions §86.8): the Library. Its list panel (the folders, the
// agents that made something, and the full screens it replaces) and its sheet
// with three tabs: Documents (folders and recent files, each with Ask about
// it), Made by agents (artifacts as cards with the agent's face) and Skills
// (the skill library of §81: revisions, "Edited by you", Try). Ask about it
// and Try only fill the message box: neither sends anything or starts a task.
// What each tab lists is worked out in library-lib.ts.
import { useCallback, useEffect, useState } from 'react'

import type { AgentDef, Artifact, DocFolderStatus, DocHit, DocRecent } from '../../shared/protocol'
import type { SkillLibraryEntry } from '../../shared/skill-library'
import { useMinute } from './automations-data'
import type { EngineClient } from './engine'
import { folderName } from './format'
import {
  askAbout,
  documentCount,
  fileBadge,
  folderCards,
  LIBRARY_TABS,
  madeByAgents,
  madeCards,
  recentRows,
  shortWhen,
  revisionBy,
  skillRows,
  type LibraryTab,
  type SkillRow
} from './library-lib'
import type { View } from './state'
import type { IconName } from './frame-lib'
import { Eyes, Icon } from './ui'

type LibView = Extract<View, { kind: 'library' | 'documents' | 'artifacts' }>

interface LibraryData {
  folders: DocFolderStatus[]
  recent: DocRecent[]
  artifacts: Artifact[]
  skills: SkillLibraryEntry[] | null
  agents: AgentDef[]
  loaded: boolean
}

const EMPTY: LibraryData = {
  folders: [],
  recent: [],
  artifacts: [],
  skills: null,
  agents: [],
  loaded: false
}

/** Everything the Library shows, read again when the engine says something changed. */
function useLibrary(
  client: EngineClient | null,
  changed: number,
  onProblem: (error: unknown) => void
): LibraryData {
  const [data, setData] = useState<LibraryData>(EMPTY)
  useEffect(() => {
    if (!client) return
    let live = true
    const docs = client
      .get<{ folders: DocFolderStatus[]; recent?: DocRecent[] }>('/v1/documents')
      .catch((error) => {
        onProblem(error)
        return { folders: [], recent: [] }
      })
    const made = client.get<{ artifacts: Artifact[] }>('/v1/artifacts').catch((error) => {
      onProblem(error)
      return { artifacts: [] }
    })
    // An engine without the skill library leaves the Skills tab saying so.
    const skills = client
      .get<{ skills: SkillLibraryEntry[] }>('/v1/skill-library')
      .then((r) => r.skills)
      .catch(() => null)
    const agents = client
      .get<{ agents: AgentDef[] }>('/v1/agents')
      .then((r) => r.agents)
      .catch(() => [])
    void Promise.all([docs, made, skills, agents]).then(([d, m, s, a]) => {
      if (live)
        setData({
          folders: d.folders,
          recent: d.recent ?? [],
          artifacts: m.artifacts,
          skills: s,
          agents: a,
          loaded: true
        })
    })
    return () => {
      live = false
    }
  }, [client, changed, onProblem])
  return data
}

function libView(view: LibView): { tab: LibraryTab; folder: string | null; agent: string | null } {
  if (view.kind !== 'library') return { tab: 'documents', folder: null, agent: null }
  return { tab: view.tab ?? 'documents', folder: view.folder ?? null, agent: view.agent ?? null }
}

// ---------- the list panel ----------

export function LibraryPanel({
  client,
  changed,
  allowed,
  view,
  colorOf,
  onView,
  onProblem
}: {
  client: EngineClient | null
  changed: number
  /** The allowed folders, from the engine's state. */
  allowed: string[]
  view: LibView
  colorOf(agent: string): string
  onView(next: View): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const data = useLibrary(client, changed, onProblem)
  const { tab, folder, agent } = libView(view)
  const cards = folderCards(allowed, data.folders)
  const makers = madeByAgents(data.artifacts)
  const onLibrary = view.kind === 'library'

  return (
    <nav className="side lb-panel" aria-label="Library">
      <h1 className="panel-title">Library</h1>
      <div className="side-scroll lb-panel-scroll">
        <p className="lb-panel-head">Folders</p>
        {cards.length === 0 && (
          <p className="lb-panel-empty">
            No folders allowed yet.{' '}
            <button className="link" onClick={() => void window.titan117.addFolder()}>
              Allow a folder…
            </button>
          </p>
        )}
        {cards.length > 0 && (
          <PanelRow
            icon="library"
            title="All documents"
            sub={`${documentCount(data.folders)} read`}
            sel={onLibrary && tab === 'documents' && !folder}
            onClick={() => onView({ kind: 'library', tab: 'documents' })}
          />
        )}
        {cards.map((f) => (
          <PanelRow
            key={f.path}
            icon="folder"
            title={f.name}
            sub={f.sub}
            hint={f.path}
            dim={!f.on}
            sel={onLibrary && tab === 'documents' && folder === f.path}
            onClick={() =>
              f.on
                ? onView({ kind: 'library', tab: 'documents', folder: f.path })
                : onView({ kind: 'documents' })
            }
          />
        ))}

        {makers.length > 0 && <p className="lb-panel-head">Made by</p>}
        {makers.map((m) => (
          <button
            key={m.agent}
            className={onLibrary && tab === 'made' && agent === m.agent ? 'lb-prow sel' : 'lb-prow'}
            aria-current={onLibrary && tab === 'made' && agent === m.agent ? 'page' : undefined}
            onClick={() => onView({ kind: 'library', tab: 'made', agent: m.agent })}
          >
            <span className="lb-ptile lb-ptile-face" aria-hidden="true">
              <Eyes name={m.agent} color={colorOf(m.agent)} state="idle" size="chip" still />
            </span>
            <span className="lb-prow-text">
              <span className="lb-prow-title">{m.agent}</span>
              <span className="lb-prow-sub">{m.count === 1 ? '1 thing' : `${m.count} things`}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="lb-panel-foot">
        <p className="lb-panel-head">Full screens</p>
        <PanelRow
          icon="folder"
          compact
          title="Folder reading"
          sub="Which folders Titan reads"
          sel={view.kind === 'documents'}
          onClick={() => onView({ kind: 'documents' })}
        />
        <PanelRow
          icon="file"
          compact
          title="All artifacts"
          sub="Versions, export and sharing"
          sel={view.kind === 'artifacts'}
          onClick={() => onView({ kind: 'artifacts' })}
        />
        <PanelRow
          icon="book"
          compact
          title="Skill pins"
          sub="In Settings › Skills"
          onClick={() => onView({ kind: 'skills' })}
        />
      </div>
    </nav>
  )
}

function PanelRow({
  icon,
  title,
  sub,
  hint,
  sel = false,
  dim = false,
  compact = false,
  onClick
}: {
  icon: IconName
  title: string
  sub: string
  hint?: string
  sel?: boolean
  dim?: boolean
  /** One line, its sub as the tooltip (the panel's foot). */
  compact?: boolean
  onClick(): void
}): React.JSX.Element {
  return (
    <button
      className={`lb-prow${sel ? ' sel' : ''}${compact ? ' compact' : ''}`}
      aria-current={sel ? 'page' : undefined}
      title={compact ? sub : hint}
      onClick={onClick}
    >
      <span className={dim ? 'lb-ptile dim' : 'lb-ptile'} aria-hidden="true">
        <Icon name={icon} />
      </span>
      <span className="lb-prow-text">
        <span className="lb-prow-title">{title}</span>
        {!compact && <span className="lb-prow-sub">{sub}</span>}
      </span>
    </button>
  )
}

// ---------- the sheet ----------

export function LibraryView({
  client,
  changed,
  allowed,
  view,
  colorOf,
  onView,
  onAsk,
  onTry,
  onOpenArtifact,
  onProblem
}: {
  client: EngineClient | null
  changed: number
  allowed: string[]
  view: Extract<View, { kind: 'library' }>
  colorOf(agent: string): string
  onView(next: View): void
  /** Put words in the message box. Never sends them. */
  onAsk(words: string): void
  /** Put a skill's example in the message box for this agent. Never sends it. */
  onTry(agent: string, sentence: string): void
  onOpenArtifact(id: string): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const data = useLibrary(client, changed, onProblem)
  const { tab, folder, agent } = libView(view)
  const [query, setQuery] = useState('')
  const now = useMinute()

  const made = madeCards(data.artifacts, { query: '', agent: null })
  const counts: Record<LibraryTab, number | null> = {
    documents: data.loaded ? documentCount(data.folders) : null,
    made: data.loaded ? made.cards.length : null,
    skills: data.skills ? data.skills.length : null
  }

  return (
    <div className="lb-screen">
      <div className="lb-page">
        <header className="lb-head">
          <div className="lb-head-text">
            <h1 className="lb-title">Library</h1>
            <p className="lb-lead">
              What you and your agents keep: documents, things they made, and the skills they
              follow.
            </p>
          </div>
          <label className="lb-search">
            <Icon name="search" />
            <input
              value={query}
              placeholder="Search the library"
              aria-label="Search the library"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setQuery('')
              }}
            />
          </label>
        </header>

        <div className="lb-tabs" role="tablist" aria-label="Library">
          {LIBRARY_TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={t.id === tab}
              className={t.id === tab ? 'lb-tab on' : 'lb-tab'}
              onClick={() => onView({ kind: 'library', tab: t.id })}
            >
              {t.label}
              {counts[t.id] !== null && <span className="lb-tab-count">{counts[t.id]}</span>}
            </button>
          ))}
        </div>

        {data.loaded && tab === 'documents' && (
          <DocumentsTab
            key={folder ?? ''}
            client={client}
            data={data}
            allowed={allowed}
            folder={folder}
            query={query}
            now={now}
            onView={onView}
            onAsk={onAsk}
            onProblem={onProblem}
          />
        )}
        {data.loaded && tab === 'made' && (
          <MadeTab
            artifacts={data.artifacts}
            agent={agent}
            query={query}
            now={now}
            colorOf={colorOf}
            onView={onView}
            onOpen={onOpenArtifact}
          />
        )}
        {data.loaded && tab === 'skills' && (
          <SkillsTab data={data} query={query} onView={onView} onTry={onTry} />
        )}
      </div>
    </div>
  )
}

function DocumentsTab({
  client,
  data,
  allowed,
  folder,
  query,
  now,
  onView,
  onAsk,
  onProblem
}: {
  client: EngineClient | null
  data: LibraryData
  allowed: string[]
  folder: string | null
  query: string
  now: number
  onView(next: View): void
  onAsk(words: string): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const cards = folderCards(allowed, data.folders)
  const rows = recentRows(data.recent, { folder, query })
  const anyOn = cards.some((c) => c.on)
  const [hits, setHits] = useState<{ query: string; hits: DocHit[] } | null>(null)
  const [searching, setSearching] = useState(false)
  const q = query.trim()

  const searchInside = useCallback(async () => {
    if (!client || !q) return
    setSearching(true)
    try {
      const r = await client.send<{ hits: DocHit[] }>('POST', '/v1/documents/search', {
        query: q
      })
      setHits({
        query: q,
        hits: folder
          ? r.hits.filter((h) => h.folder.toLowerCase() === folder.toLowerCase())
          : r.hits
      })
    } catch (error) {
      onProblem(error)
    } finally {
      setSearching(false)
    }
  }, [client, q, folder, onProblem])

  if (cards.length === 0)
    return (
      <div className="lb-panel-in lb-empty">
        <p>
          <b>No folders yet.</b> Allow a folder and turn on reading, and Titan reads its PDFs, Word,
          Excel and PowerPoint files and emails, so you can ask about them. Everything stays on this
          laptop.
        </p>
        <button className="btn btn-primary" onClick={() => void window.titan117.addFolder()}>
          <Icon name="folder" /> Allow a folder…
        </button>
      </div>
    )

  return (
    <div className="lb-panel-in lb-docs">
      {!folder && (
        <div className="lb-folders">
          {cards.map((f) => (
            <button
              key={f.path}
              className={f.on ? 'lb-folder' : 'lb-folder off'}
              title={f.path}
              onClick={() =>
                f.on
                  ? onView({ kind: 'library', tab: 'documents', folder: f.path })
                  : onView({ kind: 'documents' })
              }
            >
              <span className="lb-folder-tile" aria-hidden="true">
                <Icon name="folder" />
              </span>
              <span className="lb-folder-text">
                <span className="lb-folder-name">{f.name}</span>
                <span className="lb-folder-sub">
                  {f.sub}
                  {!f.on && <span className="lb-turn-on"> · Turn on</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      <section className="lb-section">
        <div className="lb-section-head">
          <h2 className="lb-h2">{folder ? `Recent in ${folderName(folder)}` : 'Recent'}</h2>
          {folder && (
            <button
              className="lb-chip"
              onClick={() => onView({ kind: 'library', tab: 'documents' })}
              aria-label="Show every folder"
            >
              All folders <Icon name="x" />
            </button>
          )}
        </div>
        {!anyOn && (
          <p className="lb-note">
            None of these folders is read yet.{' '}
            <button className="link" onClick={() => onView({ kind: 'documents' })}>
              Turn on reading
            </button>{' '}
            and their files show here.
          </p>
        )}
        {anyOn && rows.length === 0 && (
          <p className="lb-note">
            {q
              ? 'No file name matches. Search inside the documents instead?'
              : 'Nothing read here yet.'}
          </p>
        )}
        {rows.length > 0 && (
          <div className="lb-list">
            {rows.map((d) => (
              <div key={d.path} className="lb-doc">
                <span className={`lb-ext ${d.tone}`} aria-hidden="true">
                  {d.ext}
                </span>
                <span className="lb-doc-text">
                  <span className="lb-doc-name" title={d.path}>
                    {d.name}
                  </span>
                  <span className="lb-doc-where">{d.where}</span>
                </span>
                <span className="lb-when">{shortWhen(d.modifiedAt, now)}</span>
                <button className="lb-btn" onClick={() => onAsk(askAbout(d))}>
                  Ask about it
                </button>
              </div>
            ))}
          </div>
        )}
        {anyOn && q && (
          <div className="lb-inside">
            <button className="lb-btn" disabled={searching} onClick={() => void searchInside()}>
              <Icon name="search" />
              {searching ? 'Searching…' : `Search inside the documents for “${q}”`}
            </button>
          </div>
        )}
        {hits && hits.query === q && (
          <div className="lb-hits">
            {hits.hits.length === 0 && <p className="lb-note">Nothing inside the documents.</p>}
            {hits.hits.length > 0 && (
              <div className="lb-list">
                {hits.hits.map((h, i) => {
                  const badge = fileBadge(h.file)
                  return (
                    <div key={`${h.path}#${h.page}#${i}`} className="lb-doc lb-hit">
                      <span className={`lb-ext ${badge.tone}`} aria-hidden="true">
                        {badge.ext}
                      </span>
                      <span className="lb-doc-text">
                        <span className="lb-doc-name" title={h.path}>
                          {h.file} <span className="lb-hit-label">{h.label}</span>
                        </span>
                        <span className="lb-hit-text">{h.text.slice(0, 220)}</span>
                      </span>
                      <button
                        className="lb-btn"
                        onClick={() => onAsk(askAbout({ file: h.file, folder: h.folder }))}
                      >
                        Ask about it
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

function MadeTab({
  artifacts,
  agent,
  query,
  now,
  colorOf,
  onView,
  onOpen
}: {
  artifacts: Artifact[]
  agent: string | null
  query: string
  now: number
  colorOf(agent: string): string
  onView(next: View): void
  onOpen(id: string): void
}): React.JSX.Element {
  const { cards, yours } = madeCards(artifacts, { query, agent })
  return (
    <div className="lb-panel-in lb-made-wrap">
      {agent && (
        <div className="lb-section-head">
          <h2 className="lb-h2">Made by {agent}</h2>
          <button
            className="lb-chip"
            onClick={() => onView({ kind: 'library', tab: 'made' })}
            aria-label="Show every agent's"
          >
            Every agent <Icon name="x" />
          </button>
        </div>
      )}
      {cards.length === 0 && (
        <p className="lb-note">
          {query.trim()
            ? 'Nothing made by an agent matches.'
            : 'Nothing yet. When an agent makes a document, a table, a chart or a page, it shows here.'}
        </p>
      )}
      {cards.length > 0 && (
        <div className="lb-made">
          {cards.map((c) => {
            const color = c.agent ? colorOf(c.agent) : '#80868b'
            return (
              <button
                key={c.id}
                className="lb-card"
                style={{ '--c': color } as React.CSSProperties}
                onClick={() => onOpen(c.id)}
              >
                <span className={`lb-preview ${c.kind}`} aria-hidden="true">
                  <span className="lb-pv-line" />
                  <span className="lb-pv-line short" />
                  <span className="lb-pv-box" />
                </span>
                <span className="lb-card-foot">
                  {c.agent ? (
                    <span className="lb-face" aria-hidden="true">
                      <Eyes name={c.agent} color={color} state="idle" size="chip" still />
                    </span>
                  ) : (
                    <span className="lb-face lb-face-none" aria-hidden="true">
                      <Icon name="file" />
                    </span>
                  )}
                  <span className="lb-card-text">
                    <span className="lb-card-title">{c.title}</span>
                    <span className="lb-card-sub">
                      {c.sub} · {shortWhen(c.updatedAt, now)}
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {yours > 0 && !agent && (
        <p className="lb-note">
          {yours === 1 ? 'One you made yourself is' : `${yours} you made yourself are`} in{' '}
          <button className="link" onClick={() => onView({ kind: 'artifacts' })}>
            All artifacts
          </button>
          .
        </p>
      )}
    </div>
  )
}

function SkillsTab({
  data,
  query,
  onView,
  onTry
}: {
  data: LibraryData
  query: string
  onView(next: View): void
  onTry(agent: string, sentence: string): void
}): React.JSX.Element {
  const [open, setOpen] = useState<string | null>(null)
  if (!data.skills)
    return (
      <p className="lb-panel-in lb-note">
        This version of the engine can&apos;t show the skill library yet.
      </p>
    )
  const rows = skillRows(data.skills, data.agents, query)
  return (
    <div className="lb-panel-in lb-skills-wrap">
      {rows.length === 0 && (
        <p className="lb-note">
          {query.trim()
            ? 'No skill matches.'
            : 'No skills yet. After a task you are likely to repeat, Titan offers to save how it did it.'}
        </p>
      )}
      {rows.length > 0 && (
        <div className="lb-list">
          {rows.map((s) => (
            <SkillItem
              key={s.name}
              skill={s}
              open={open === s.name}
              onToggle={() => setOpen(open === s.name ? null : s.name)}
              onTry={onTry}
            />
          ))}
        </div>
      )}
      <p className="lb-note">
        Move an agent to another revision, or edit one agent&apos;s copy, in{' '}
        <button className="link" onClick={() => onView({ kind: 'skills' })}>
          Settings › Skills
        </button>
        .
      </p>
    </div>
  )
}

function day(at: number): string {
  return at
    ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : 'before revisions'
}

function SkillItem({
  skill: s,
  open,
  onToggle,
  onTry
}: {
  skill: SkillRow
  open: boolean
  onToggle(): void
  onTry(agent: string, sentence: string): void
}): React.JSX.Element {
  return (
    <div className={open ? 'lb-skill open' : 'lb-skill'}>
      <div className="lb-skill-row">
        <span className="lb-skill-tile" aria-hidden="true">
          <Icon name="book" />
        </span>
        <button className="lb-skill-main" aria-expanded={open} onClick={onToggle}>
          <span className="lb-skill-line">
            <strong className="lb-skill-name">{s.name}</strong>
            <span className="lb-tag">{s.rev}</span>
            {s.edited && (
              <span
                className="lb-tag mine"
                title={
                  s.editedFor.length
                    ? `You edited the copy for ${s.editedFor.join(', ')}`
                    : 'You saved the newest revision yourself'
                }
              >
                Edited by you
              </span>
            )}
          </span>
          <span className="lb-skill-desc">{s.desc || 'No description.'}</span>
        </button>
        <span className="lb-when">{s.used}</span>
        <button
          className="lb-btn"
          disabled={!s.example}
          title={
            s.example
              ? `Puts “${s.example}” in the message box for ${s.tryAgent}. Nothing is sent.`
              : 'This skill has no example sentence yet (add one in Settings › Skills).'
          }
          onClick={() => onTry(s.tryAgent, s.example)}
        >
          Try
        </button>
      </div>
      {open && (
        <div className="lb-skill-more">
          {s.example && (
            <p className="lb-skill-example">
              <span className="lb-more-head">Example</span> “{s.example}”
            </p>
          )}
          <div className="lb-more-cols">
            <div>
              <p className="lb-more-head">Revisions</p>
              {s.revisions.length === 0 && (
                <p className="lb-more-line">None: it came with an add-on.</p>
              )}
              {s.revisions.map((r) => (
                <p key={r.revision} className="lb-more-line">
                  <b>Revision {r.revision}</b> · {day(r.savedAt)}
                  {r.source ? ` · ${revisionBy(r.source)}` : ''}
                </p>
              ))}
            </div>
            <div>
              <p className="lb-more-head">Agents</p>
              {s.agents.length === 0 && <p className="lb-more-line">No agent uses it yet.</p>}
              {s.agents.map((a) => (
                <p key={a.agent} className="lb-more-line">
                  <b>{a.agent}</b> · revision {a.revision}
                  {a.pinned !== null ? ', pinned' : ', follows the newest'}
                  {a.edited ? ', your edited copy' : ''}
                  {a.behind ? ' (a newer one exists)' : ''}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
