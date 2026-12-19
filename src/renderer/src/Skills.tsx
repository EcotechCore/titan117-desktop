// The Skills screen (decisions §81): every skill, its revisions, which agent
// is on which revision, moving a pin, an agent's own edited copy, and Try.
// Try only puts the example sentence in the message box: it never sends it
// and never starts a task.
import { useCallback, useEffect, useState } from 'react'

import type { AgentDef } from '../../shared/protocol'
import type {
  AgentSkillPin,
  AgentSkillText,
  SkillLibraryEntry,
  SkillRevision
} from '../../shared/skill-library'
import type { EngineClient } from './engine'
import { agentsForSkill } from './skills-lib'
import { Icon } from './ui'

function day(at: number): string {
  return at
    ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : 'before revisions'
}

const path = (name: string, ...rest: string[]): string =>
  ['/v1/skill-library', name, ...rest].map((p, i) => (i ? encodeURIComponent(p) : p)).join('/')

export function SkillsView({
  client,
  changed,
  onTry,
  onProblem,
  bare
}: {
  /** Inside the Learning screen's Skills tab (decisions §100.1): no title of its own. */
  bare?: boolean
  client: EngineClient | null
  /** Bumped when the engine says skills or agents changed. */
  changed: number
  /** Put the sentence in the message box for this agent. Never sends it. */
  onTry(agent: string, sentence: string): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [skills, setSkills] = useState<SkillLibraryEntry[] | null>(null)
  const [agents, setAgents] = useState<AgentDef[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  const load = useCallback(() => {
    client
      ?.get<{ skills: SkillLibraryEntry[] }>('/v1/skill-library')
      .then((r) => {
        setSkills(r.skills)
        setMissing(false)
      })
      .catch(() => setMissing(true))
    client
      ?.get<{ agents: AgentDef[] }>('/v1/agents')
      .then((r) => setAgents(r.agents))
      .catch(onProblem)
  }, [client, onProblem])
  useEffect(load, [load, changed])

  return (
    <div className={bare ? undefined : 'list-view'}>
      {!bare && <h1 className="view-title">Skills</h1>}
      <p className="muted">
        The steps your agents follow. Each save keeps the earlier text as a revision. An agent
        pinned to a revision stays on it until you move it; one with no pin follows the newest.
      </p>
      {missing && (
        <p className="empty">This version of the engine can&apos;t show the skill library yet.</p>
      )}
      {skills?.length === 0 && (
        <p className="empty">
          No skills yet. After a task you are likely to repeat, Titan offers to save how it did it.
        </p>
      )}
      {skills?.map((s) => (
        <SkillRow
          // A new example from the engine starts the row's field afresh.
          key={`${s.name}\n${s.example}`}
          skill={s}
          agents={agents}
          open={open === s.name}
          onToggle={() => setOpen(open === s.name ? null : s.name)}
          client={client}
          onTry={onTry}
          onChanged={load}
          onProblem={onProblem}
        />
      ))}
    </div>
  )
}

function SkillRow({
  skill: s,
  agents,
  open,
  onToggle,
  client,
  onTry,
  onChanged,
  onProblem
}: {
  skill: SkillLibraryEntry
  agents: AgentDef[]
  open: boolean
  onToggle(): void
  client: EngineClient | null
  onTry(agent: string, sentence: string): void
  onChanged(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const rows = agentsForSkill(s, agents)
  const [example, setExample] = useState(s.example)
  const [shown, setShown] = useState<SkillRevision | null>(null)
  const [adding, setAdding] = useState('')
  const post = (what: string, body: unknown): void =>
    void client?.send('POST', path(s.name, what), body).then(onChanged).catch(onProblem)
  const tryAgent = rows[0]?.agent ?? 'Titan'

  return (
    <div className="row row-stack skill-lib">
      <div className="row-line">
        <span className="row-icon">
          <Icon name="book" />
        </span>
        <div className="row-main">
          <p className="row-title">
            {s.description} <span className="tag mono">{s.name}.md</span>
            {s.addon ? (
              <span className="tag">from an add-on</span>
            ) : (
              <span className="tag">revision {s.latest}</span>
            )}
          </p>
          <p className="muted">
            Written by {s.source} · {day(s.updatedAt)}
            {rows.length > 0 && ` · ${rows.length} agent${rows.length === 1 ? '' : 's'}`}
          </p>
        </div>
        <button
          className="btn"
          disabled={!s.example}
          title={s.example ? `Puts “${s.example}” in the message box` : 'Add an example first'}
          onClick={() => onTry(tryAgent, s.example)}
        >
          Try
        </button>
        <button className="btn" aria-expanded={open} onClick={onToggle}>
          {open ? 'Close' : 'Open'}
        </button>
      </div>

      {open && (
        <div className="skill-lib-body">
          {s.addon ? (
            <p className="muted">
              This skill comes with an add-on, so it has no revisions here. Save it as your own
              skill to keep revisions of it.
            </p>
          ) : (
            <>
              <section aria-label="Example sentence">
                <h3>Example to try</h3>
                <div className="add-row">
                  <input
                    className="search"
                    aria-label={`Example sentence for ${s.name}`}
                    placeholder="A sentence you would type to use this skill"
                    value={example}
                    maxLength={300}
                    onChange={(e) => setExample(e.target.value)}
                  />
                  <button
                    className="btn"
                    disabled={example.trim() === s.example}
                    onClick={() => post('example', { example })}
                  >
                    Save example
                  </button>
                </div>
              </section>

              <section aria-label="Agents">
                <h3>Agents</h3>
                {rows.length === 0 && (
                  <p className="muted">No agent lists this skill. Every agent can still read it.</p>
                )}
                {rows.map((p) => (
                  <AgentPin
                    key={p.agent}
                    skill={s}
                    pin={p}
                    client={client}
                    onTry={onTry}
                    onChanged={onChanged}
                    onProblem={onProblem}
                  />
                ))}
                <div className="add-row">
                  <select
                    aria-label={`Pin another agent to ${s.name}`}
                    value={adding}
                    onChange={(e) => setAdding(e.target.value)}
                  >
                    <option value="">Pin another agent…</option>
                    {agents
                      .filter((a) => !rows.some((r) => r.agent === a.name))
                      .map((a) => (
                        <option key={a.id} value={a.name}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                  <button
                    className="btn"
                    disabled={!adding}
                    onClick={() => {
                      post('pin', { agent: adding, revision: s.latest })
                      setAdding('')
                    }}
                  >
                    Pin to revision {s.latest}
                  </button>
                </div>
              </section>

              <section aria-label="Revisions">
                <h3>Revisions</h3>
                <ul className="skill-revs">
                  {s.revisions.map((r) => (
                    <li key={r.revision}>
                      <span className="mono">{r.revision}</span>
                      <span>
                        {r.description}
                        {r.revision === s.latest && <span className="tag">newest</span>}
                      </span>
                      <span className="muted">
                        {r.source} · {day(r.savedAt)}
                      </span>
                      <button
                        className="btn"
                        onClick={() =>
                          shown?.revision === r.revision
                            ? setShown(null)
                            : client
                                ?.get<{ revision: SkillRevision }>(
                                  path(s.name, 'revisions', String(r.revision))
                                )
                                .then((x) => setShown(x.revision))
                                .catch(onProblem)
                        }
                      >
                        {shown?.revision === r.revision ? 'Hide' : 'Read'}
                      </button>
                    </li>
                  ))}
                </ul>
                {shown && (
                  <pre
                    className="skill-text"
                    aria-label={`Revision ${shown.revision} of ${s.name}`}
                  >
                    {shown.body}
                  </pre>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function AgentPin({
  skill: s,
  pin: p,
  client,
  onTry,
  onChanged,
  onProblem
}: {
  skill: SkillLibraryEntry
  pin: AgentSkillPin
  client: EngineClient | null
  onTry(agent: string, sentence: string): void
  onChanged(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [editing, setEditing] = useState<string | null>(null)
  const post = (what: string, body: unknown): Promise<void> =>
    (client?.send('POST', path(s.name, what), body) ?? Promise.resolve())
      .then(onChanged)
      .catch(onProblem)

  const state = p.edited
    ? `Its own edited copy, from revision ${p.revision}`
    : p.pinned === null
      ? `Follows the newest (revision ${p.revision})`
      : `Pinned to revision ${p.pinned}`

  return (
    <div className="skill-pin" data-agent={p.agent}>
      <div className="row-line">
        <div className="row-main">
          <p className="row-title">
            {p.agent}
            {p.edited && (
              <span className="tag tag-modified">
                <Icon name="file" /> modified
              </span>
            )}
            {p.behind && <span className="tag">revision {s.latest} is newer</span>}
          </p>
          <p className="muted">{state}</p>
        </div>
        <select
          aria-label={`Revision of ${s.name} for ${p.agent}`}
          value={p.pinned === null ? 'newest' : String(p.pinned)}
          disabled={p.edited}
          onChange={(e) =>
            void post('pin', {
              agent: p.agent,
              revision: e.target.value === 'newest' ? null : Number(e.target.value)
            })
          }
        >
          <option value="newest">Follow the newest</option>
          {s.revisions.map((r) => (
            <option key={r.revision} value={r.revision}>
              Revision {r.revision}
            </option>
          ))}
        </select>
        {p.behind && !p.edited && (
          <button
            className="btn"
            onClick={() => void post('pin', { agent: p.agent, revision: s.latest })}
          >
            Update to {s.latest}
          </button>
        )}
        {s.example && (
          <button className="btn" onClick={() => onTry(p.agent, s.example)}>
            Try
          </button>
        )}
        <button
          className="btn"
          onClick={() =>
            editing !== null
              ? setEditing(null)
              : client
                  ?.get<{ skill: AgentSkillText }>(path(s.name, 'agents', p.agent))
                  .then((x) => setEditing(x.skill.body))
                  .catch(onProblem)
          }
        >
          {editing !== null ? 'Close' : p.edited ? 'Edit copy' : 'Edit for this agent'}
        </button>
      </div>
      {editing !== null && (
        <div className="skill-edit">
          <textarea
            className="edit mono"
            rows={10}
            aria-label={`${p.agent}'s copy of ${s.name}`}
            value={editing}
            onChange={(e) => setEditing(e.target.value)}
          />
          <div className="row-line">
            <button
              className="btn btn-primary"
              onClick={() =>
                void post('copy', { agent: p.agent, body: editing }).then(() => setEditing(null))
              }
            >
              Save {p.agent}&apos;s copy
            </button>
            {p.edited && (
              <button
                className="btn"
                onClick={() =>
                  void post('pin', {
                    agent: p.agent,
                    revision: s.latest,
                    dropEdits: true
                  }).then(() => setEditing(null))
                }
              >
                Drop edits and take revision {s.latest}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
