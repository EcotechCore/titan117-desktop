// The Learning screen (decisions §100.1), pinned in the icon column: what Titan knows, app
// notes, learned tasks, skills and past tasks, with one line of what it learned lately.
// Everything here stays on this laptop (§95): no sync, no team package, no remote command.
import { useCallback, useEffect, useState } from 'react'

import type { EngineClient } from './engine'
import { LearnedSection } from './Learned'
import {
  LATELY_LABEL,
  LATELY_TAB,
  LEARNING_TABS,
  notesByApp,
  type AppNoteView,
  type Lately,
  type LearningTab
} from './learning-lib'
import { Memories, Records } from './Memory'
import { SkillsView } from './Skills'
import { Icon } from './ui'

const MAX_NOTE = 300
const MAX_PER_APP = 10

export function LearningView({
  client,
  changed,
  tab,
  onTab,
  onTry,
  onOpenTask,
  onProblem
}: {
  client: EngineClient | null
  /** Bumped when the engine says memory, skills or records changed. */
  changed: Record<string, number>
  tab: LearningTab
  onTab(tab: LearningTab): void
  /** Skills' Try: puts the sentence in the message box. Never sends. */
  onTry(agent: string, sentence: string): void
  onOpenTask(id: string): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [lately, setLately] = useState<Lately | null>(null)
  const [open, setOpen] = useState(false)
  const stamp =
    (changed.memory ?? 0) + (changed.skills ?? 0) + (changed.records ?? 0) + (changed.agents ?? 0)
  useEffect(() => {
    client
      ?.get<{ lately: Lately }>('/v1/learning')
      .then((r) => setLately(r.lately))
      // An engine from before §100 has no such route: the line just isn't shown.
      .catch(() => setLately(null))
  }, [client, stamp, tab])

  return (
    <div className="list-view learn">
      <h1 className="view-title">Learning</h1>
      <p className="muted">
        What Titan learned from you and from the tasks it did. It all stays on this laptop; read,
        change or delete anything.
      </p>
      {lately && (
        <div className="learn-lately">
          <button
            className="learn-lately-line"
            aria-expanded={open}
            disabled={lately.things.length === 0}
            onClick={() => setOpen(!open)}
          >
            <Icon name="sparkles" />
            <span>{lately.line}</span>
            {lately.things.length > 0 && <Icon name="chevron" />}
          </button>
          {open && (
            <ul className="learn-lately-list">
              {lately.things.map((t) => (
                <li key={`${t.kind}:${t.id}`}>
                  <button className="learn-lately-item" onClick={() => onTab(LATELY_TAB[t.kind])}>
                    <span className="tag">{LATELY_LABEL[t.kind]}</span>
                    <span className="learn-lately-text">{t.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="segmented learn-tabs" role="tablist" aria-label="Learning">
        {LEARNING_TABS.map(({ id, label }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'seg on' : 'seg'}
            onClick={() => onTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'knows' && (
        <Memories client={client} changed={changed.memory ?? 0} onProblem={onProblem} />
      )}
      {tab === 'notes' && (
        <AppNotes client={client} changed={changed.memory ?? 0} onProblem={onProblem} />
      )}
      {tab === 'tasks' && (
        <LearnedSection
          client={client}
          changed={changed.automations ?? 0}
          onProblem={onProblem}
          onOpenTask={onOpenTask}
        />
      )}
      {tab === 'skills' && (
        <SkillsView
          bare
          client={client}
          changed={(changed.skills ?? 0) + (changed.agents ?? 0)}
          onTry={onTry}
          onProblem={onProblem}
        />
      )}
      {tab === 'past' && (
        <Records client={client} changed={changed.records ?? 0} onProblem={onProblem} />
      )}
    </div>
  )
}

/** App notes (decisions §100.2): only written here, by the user. */
function AppNotes({
  client,
  changed,
  onProblem
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [notes, setNotes] = useState<AppNoteView[] | null>(null)
  const [app, setApp] = useState('')
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)

  const load = useCallback(() => {
    client
      ?.get<{ notes: AppNoteView[] }>('/v1/app-notes')
      .then((r) => setNotes(r.notes))
      .catch(onProblem)
  }, [client, onProblem])
  useEffect(load, [load, changed])

  const said = (error: unknown): void =>
    setProblem(error instanceof Error ? error.message : 'That didn’t work. Try again.')

  async function add(): Promise<void> {
    if (!client || !app.trim() || !text.trim()) return
    setProblem(null)
    try {
      await client.send('POST', '/v1/app-notes', { app, text })
      setText('')
      load()
    } catch (error) {
      said(error)
    }
  }

  const groups = notesByApp(notes ?? [])
  return (
    <>
      <p className="muted">
        Short instructions for one app or site, in your words, for example “In Outlook, sign emails
        with ‘Best, Dani’”. Titan reads a note only while it works in that app or on that site.
        Notes never change what needs your yes. At most {MAX_PER_APP} an app, {MAX_NOTE} characters
        each; nothing that looks like a password or a key.
      </p>
      <div className="learn-note-add">
        <input
          className="search learn-note-app"
          placeholder="App or site, e.g. Outlook"
          aria-label="App or site"
          list="learn-note-apps"
          value={app}
          maxLength={80}
          onChange={(e) => setApp(e.target.value)}
        />
        <datalist id="learn-note-apps">
          {groups.map((g) => (
            <option key={g.app} value={g.label} />
          ))}
        </datalist>
        <input
          className="search learn-note-text"
          placeholder="The note"
          aria-label="Note"
          value={text}
          maxLength={MAX_NOTE}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()}
        />
        <button
          className="btn btn-primary"
          disabled={!app.trim() || !text.trim()}
          onClick={() => void add()}
        >
          Save note
        </button>
      </div>
      <p className="learn-note-count muted" aria-live="polite">
        {problem ? (
          <span className="learn-problem">{problem}</span>
        ) : (
          `${text.length} / ${MAX_NOTE}`
        )}
      </p>
      {notes?.length === 0 && (
        <p className="empty">No app notes yet. Write one above, for an app you use with Titan.</p>
      )}
      {groups.map((g) => (
        <section key={g.app} className="learn-note-group">
          <h2 className="section">
            {g.label}{' '}
            <span className="muted learn-note-of">
              {g.notes.length} of {MAX_PER_APP}
            </span>
          </h2>
          {g.notes.map((n) => (
            <div key={n.id} className="row">
              <span className="row-icon">
                <Icon name="pencil" />
              </span>
              <div className="row-main">
                {editing?.id === n.id ? (
                  <textarea
                    className="edit"
                    aria-label={`Edit the note for ${g.label}`}
                    maxLength={MAX_NOTE}
                    value={editing.text}
                    onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                  />
                ) : (
                  <p className="row-title">{n.text}</p>
                )}
              </div>
              {editing?.id === n.id ? (
                <>
                  <button
                    className="btn btn-primary"
                    onClick={() =>
                      client
                        ?.send('PUT', `/v1/app-notes/${n.id}`, { text: editing.text })
                        .then(() => {
                          setEditing(null)
                          setProblem(null)
                          load()
                        })
                        .catch(said)
                    }
                  >
                    Save
                  </button>
                  <button className="btn" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button className="btn" onClick={() => setEditing({ id: n.id, text: n.text })}>
                    Edit
                  </button>
                  <button
                    className="btn"
                    onClick={() =>
                      client?.send('DELETE', `/v1/app-notes/${n.id}`).then(load).catch(onProblem)
                    }
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          ))}
        </section>
      ))}
    </>
  )
}
