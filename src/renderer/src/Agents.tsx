// The Agents screen (features 4.2-4.4, decisions §59, §83): the team in groups, a
// form over each agent's file, clone and edit, and the file itself under
// Advanced. Built-in agents can only be cloned (their models are a setting).
// A sentence at the top is drafted by Titan only. Save shows the agent_create
// card; Cancel writes nothing. Skill names only (agent-draft.ts).
import { useEffect, useMemo, useRef, useState } from 'react'

import {
  CLOUD_MODEL_PREFIX,
  LOCAL_MODEL_PREFIX,
  TOOL_GROUPS,
  type AgentDef,
  type Approval,
  type ApprovalAnswer,
  type CloudModel,
  type EngineState,
  type Skill,
  type TaskDetail,
  type ToolGroup
} from '../../shared/protocol'
import {
  agentBody,
  cleanDraft,
  draftProblem,
  draftTaskText,
  parseSkillsField,
  readDraftTurn,
  readSaveTurn,
  saveTaskText,
  skillsFieldOf,
  TITAN_DRAFT,
  type AgentDraft
} from './agent-draft'
import type { EngineClient } from './engine'
import { modelName } from './format'
import { Icon } from './ui'
import { byTeam } from './agents-lib'
import { ApprovalCard } from './TaskView'

type SentencePhase = 'idle' | 'drafting' | 'editing' | 'saving' | 'card' | 'attaching'

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })
}

type Draft = {
  name: string
  role: string
  team: string
  color: string
  model: string
  fastModel: string
  tools: ToolGroup[]
  memory: 'shared' | 'own'
  manager: boolean
  alwaysAsk: string
  skills: string[]
  instructions: string
}

const EMPTY: Draft = {
  name: '',
  role: '',
  team: '',
  color: '#2f6fed',
  model: '',
  fastModel: '',
  tools: ['files', 'memory'],
  memory: 'shared',
  manager: false,
  alwaysAsk: '',
  skills: [],
  instructions: ''
}

function draftOf(a: AgentDef): Draft {
  return {
    name: a.name,
    role: a.role,
    team: a.team,
    color: a.color,
    model: a.model ?? '',
    fastModel: a.fastModel ?? '',
    tools: a.tools,
    memory: a.memory,
    manager: a.manager,
    alwaysAsk: a.alwaysAsk.join(', '),
    skills: a.skills,
    instructions: a.instructions
  }
}

function bodyOf(d: Draft): Record<string, unknown> {
  return {
    ...d,
    model: d.model || null,
    fastModel: d.fastModel || null,
    alwaysAsk: d.alwaysAsk
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
}

/** Models to pick from: the ready local ones and OpenRouter's list. */
function ModelPicker({
  label,
  value,
  onChange,
  engine,
  cloud,
  empty
}: {
  label: string
  value: string
  onChange(next: string): void
  engine: EngineState
  cloud: CloudModel[]
  empty: string
}): React.JSX.Element {
  const ready = engine.localModels.filter((m) => m.state === 'ready')
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {value && !cloud.some((m) => CLOUD_MODEL_PREFIX + m.id === value) && (
          <option value={value}>{modelName(value, engine)}</option>
        )}
        {ready.map((m) => (
          <option key={m.id} value={LOCAL_MODEL_PREFIX + m.id}>
            {m.name} · local
          </option>
        ))}
        {cloud.map((m) => (
          <option key={m.id} value={CLOUD_MODEL_PREFIX + m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function AgentsView({
  client,
  engine,
  cloud,
  changed,
  onStart,
  onAutomate,
  onProblem
}: {
  client: EngineClient | null
  engine: EngineState
  cloud: CloudModel[]
  changed: number
  onStart(agent: string): void
  /** Open Automations to give this agent a schedule or a trigger (4.1). */
  onAutomate(agent: string): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [agents, setAgents] = useState<AgentDef[]>([])
  const [triggers, setTriggers] = useState<
    { id: string; name: string; whenText: string; enabled: boolean; agent: string }[]
  >([])
  const [skills, setSkills] = useState<Skill[]>([])
  // null: the list; 'new': a new agent; otherwise the agent being edited.
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [cloneName, setCloneName] = useState('')
  const [file, setFile] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [sentence, setSentence] = useState('')
  const [phase, setPhase] = useState<SentencePhase>('idle')
  const [proposed, setProposed] = useState<AgentDraft | null>(null)
  const [skillText, setSkillText] = useState('')
  const [sentenceNote, setSentenceNote] = useState<string | null>(null)
  const [card, setCard] = useState<Approval | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const taskRef = useRef<string | null>(null)
  const phaseRef = useRef<SentencePhase>('idle')
  const proposedRef = useRef<AgentDraft | null>(null)
  const finishingRef = useRef(false)
  const finishSaveRef = useRef<() => Promise<void>>(async () => undefined)
  const clientRef = useRef(client)
  clientRef.current = client

  function setSentencePhase(next: SentencePhase): void {
    phaseRef.current = next
    setPhase(next)
  }

  function putProposed(next: AgentDraft | null): void {
    proposedRef.current = next
    setProposed(next)
  }

  useEffect(() => {
    if (!client) return
    client
      .get<{ agents: AgentDef[] }>('/v1/agents')
      .then((r) => setAgents(r.agents))
      .catch(onProblem)
    client
      .get<{ skills: Skill[] }>('/v1/skills')
      .then((r) => setSkills(r.skills))
      .catch(() => undefined)
    // What starts this agent by itself: its schedules and triggers (4.1).
    client
      .get<{
        schedules: {
          id: string
          name: string
          whenText: string
          enabled: boolean
          action: { kind: string; agent?: string }
        }[]
      }>('/v1/automations')
      .then((r) =>
        setTriggers(
          r.schedules
            .filter((s) => s.action.kind === 'task' && s.action.agent)
            .map((s) => ({
              id: s.id,
              name: s.name,
              whenText: s.whenText,
              enabled: s.enabled,
              agent: s.action.agent!
            }))
        )
      )
      .catch(() => undefined)
  }, [client, changed, onProblem])

  // Leaving the screen refuses a draft or a save that has not been approved.
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      const taskId = taskRef.current
      const api = clientRef.current
      if (!taskId || !api || phaseRef.current === 'attaching') return
      void api
        .get<TaskDetail>(`/v1/tasks/${taskId}`)
        .then(async (detail) => {
          for (const approval of detail.approvals)
            if (approval.status === 'pending')
              await api.send('POST', `/v1/approvals/${approval.id}`, { answer: 'deny' })
          await api.send('POST', `/v1/tasks/${taskId}/cancel`)
        })
        .catch(() => undefined)
    }
  }, [])

  const current = useMemo(
    () => (editing && editing !== 'new' ? (agents.find((a) => a.id === editing) ?? null) : null),
    [agents, editing]
  )
  const teams = useMemo(() => [...new Set(agents.map((a) => a.team).filter(Boolean))], [agents])
  const locked = !!current?.builtIn
  const sentenceBusy = phase === 'drafting' || phase === 'saving' || phase === 'attaching'
  const fieldsLocked = phase !== 'editing'

  async function stopTask(taskId: string): Promise<void> {
    const api = clientRef.current
    if (!api) return
    try {
      const detail = await api.get<TaskDetail>(`/v1/tasks/${taskId}`)
      for (const approval of detail.approvals)
        if (approval.status === 'pending')
          await api.send('POST', `/v1/approvals/${approval.id}`, { answer: 'deny' })
    } catch {
      // The task may already be gone.
    }
    await api.send('POST', `/v1/tasks/${taskId}/cancel`).catch(() => undefined)
    if (taskRef.current === taskId) taskRef.current = null
  }

  async function chosenModel(): Promise<string | null> {
    const api = clientRef.current
    if (!api) return null
    return (await api.get<EngineState>('/v1/state')).defaultModel
  }

  async function draftFromSentence(): Promise<void> {
    const api = clientRef.current
    const said = sentence.trim()
    if (
      !api ||
      !said ||
      phaseRef.current === 'drafting' ||
      phaseRef.current === 'saving' ||
      phaseRef.current === 'card' ||
      phaseRef.current === 'attaching'
    )
      return
    setSentenceNote(null)
    setCard(null)
    const ac = new AbortController()
    abortRef.current?.abort()
    abortRef.current = ac
    setSentencePhase('drafting')
    try {
      const model = await chosenModel()
      if (ac.signal.aborted) return
      if (!model) {
        setSentenceNote('Choose a model first. Nothing was written.')
        setSentencePhase(proposedRef.current ? 'editing' : 'idle')
        return
      }
      const { task } = await api.send<{ task: { id: string } }>('POST', '/v1/tasks', {
        text: draftTaskText(said, { teams, skillNames: skills.map((s) => s.name) }),
        model,
        agent: TITAN_DRAFT,
        free: false
      })
      taskRef.current = task.id
      const deadline = Date.now() + 120_000
      const refused = new Set<string>()
      for (;;) {
        if (ac.signal.aborted) return
        const detail = await api.get<TaskDetail>(`/v1/tasks/${task.id}`)
        const turn = readDraftTurn(detail)
        if (turn.phase === 'wait') {
          if (Date.now() > deadline) {
            await stopTask(task.id)
            setSentenceNote('Titan did not send a draft. Nothing was written.')
            setSentencePhase(proposedRef.current ? 'editing' : 'idle')
            return
          }
          await pause(300, ac.signal)
          continue
        }
        if (turn.phase === 'refuse') {
          refused.add(turn.approvalId)
          await api.send('POST', `/v1/approvals/${turn.approvalId}`, { answer: 'deny' })
          if (refused.size > 4) {
            await stopTask(task.id)
            setSentenceNote(
              'Titan tried to write a file, so that was refused. Nothing was written.'
            )
            setSentencePhase(proposedRef.current ? 'editing' : 'idle')
            return
          }
          continue
        }
        if (turn.phase === 'fail') {
          if (ac.signal.aborted) return
          setSentenceNote(turn.message)
          taskRef.current = null
          setSentencePhase(proposedRef.current ? 'editing' : 'idle')
          return
        }
        if (turn.approvalId)
          await api.send('POST', `/v1/approvals/${turn.approvalId}`, { answer: 'deny' })
        await api.send('POST', `/v1/tasks/${task.id}/cancel`).catch(() => undefined)
        if (ac.signal.aborted) return
        taskRef.current = null
        putProposed(turn.draft)
        setSkillText(skillsFieldOf(turn.draft.skills))
        setSentenceNote(null)
        setSentencePhase('editing')
        return
      }
    } catch (error) {
      if (ac.signal.aborted) return
      onProblem(error)
      setSentencePhase(proposedRef.current ? 'editing' : 'idle')
    }
  }

  async function cancelSentence(): Promise<void> {
    abortRef.current?.abort()
    const taskId = taskRef.current
    if (taskId) await stopTask(taskId)
    putProposed(null)
    setCard(null)
    setSkillText('')
    setSentenceNote('Nothing was written.')
    setSentencePhase('idle')
  }

  async function saveSentence(): Promise<void> {
    const api = clientRef.current
    if (!api || !proposed) return
    const next = cleanDraft({ ...proposed, skills: parseSkillsField(skillText) })
    const problem = draftProblem(next)
    if (problem) {
      setSentenceNote(problem)
      return
    }
    if (agents.some((a) => a.name.toLowerCase() === next.name.toLowerCase())) {
      setSentenceNote(`There is already an agent called ${next.name}. Nothing was written.`)
      return
    }
    putProposed(next)
    setSentenceNote(null)
    const ac = new AbortController()
    abortRef.current?.abort()
    abortRef.current = ac
    setSentencePhase('saving')
    try {
      const model = await chosenModel()
      if (ac.signal.aborted) return
      if (!model) {
        setSentenceNote('Choose a model first. Nothing was written.')
        setSentencePhase('editing')
        return
      }
      const { task } = await api.send<{ task: { id: string } }>('POST', '/v1/tasks', {
        text: saveTaskText(next),
        model,
        agent: TITAN_DRAFT,
        free: false
      })
      taskRef.current = task.id
      const deadline = Date.now() + 120_000
      const refused = new Set<string>()
      for (;;) {
        if (ac.signal.aborted) return
        const detail = await api.get<TaskDetail>(`/v1/tasks/${task.id}`)
        const turn = readSaveTurn(detail, next)
        if (turn.phase === 'wait') {
          if (Date.now() > deadline) {
            await stopTask(task.id)
            setSentenceNote('Titan did not ask to save, so nothing was written.')
            setSentencePhase('editing')
            return
          }
          await pause(300, ac.signal)
          continue
        }
        if (turn.phase === 'refuse') {
          refused.add(turn.approvalId)
          await api.send('POST', `/v1/approvals/${turn.approvalId}`, { answer: 'deny' })
          if (refused.size > 4) {
            await stopTask(task.id)
            setSentenceNote(
              'Titan tried to change a skill file, so that was refused. Nothing was written.'
            )
            setSentencePhase('editing')
            return
          }
          continue
        }
        if (turn.phase === 'fail') {
          await stopTask(task.id)
          setSentenceNote(turn.message)
          setSentencePhase('editing')
          return
        }
        setCard(turn.approval)
        setSentencePhase('card')
        return
      }
    } catch (error) {
      if (ac.signal.aborted) return
      onProblem(error)
      setSentencePhase('editing')
    }
  }

  async function finishSave(): Promise<void> {
    if (finishingRef.current) return
    const api = clientRef.current
    const next = proposedRef.current
    const taskId = taskRef.current
    if (!api || !next) return
    finishingRef.current = true
    setSentencePhase('attaching')
    try {
      const deadline = Date.now() + 60_000
      let made: AgentDef | null = null
      let note: string | null = null
      for (;;) {
        const detail = taskId ? await api.get<TaskDetail>(`/v1/tasks/${taskId}`) : null
        const listed = await api.get<{ agents: AgentDef[] }>('/v1/agents')
        made =
          listed.agents.find(
            (a) => a.name === next.name && a.source.startsWith('Titan, in the task')
          ) ?? null
        if (made) break
        const ended =
          !detail || (detail.task.status !== 'running' && detail.task.status !== 'waiting')
        if (ended || Date.now() > deadline) {
          note = detail?.task.note ?? 'Nothing was written.'
          break
        }
        await pause(300, new AbortController().signal)
      }
      if (!made) {
        setSentenceNote(note)
        setCard(null)
        taskRef.current = null
        setSentencePhase('editing')
        return
      }
      if (next.skills.length) await api.send('PUT', `/v1/agents/${made.id}`, agentBody(next))
      setAgents((await api.get<{ agents: AgentDef[] }>('/v1/agents')).agents)
      setSentenceNote(`Saved ${next.name}.`)
      putProposed(null)
      setCard(null)
      setSkillText('')
      setSentence('')
      taskRef.current = null
      setSentencePhase('idle')
    } catch (error) {
      onProblem(error)
      setCard(null)
      setSentencePhase('editing')
    } finally {
      finishingRef.current = false
    }
  }
  finishSaveRef.current = finishSave

  async function answerCard(id: string, answer: ApprovalAnswer): Promise<void> {
    const api = clientRef.current
    if (!api || !proposedRef.current || answer === 'always') return
    if (answer === 'deny') {
      await api.send('POST', `/v1/approvals/${id}`, { answer: 'deny' }).catch(() => undefined)
      const taskId = taskRef.current
      if (taskId) await api.send('POST', `/v1/tasks/${taskId}/cancel`).catch(() => undefined)
      taskRef.current = null
      setCard(null)
      setSentenceNote('Nothing was written.')
      setSentencePhase('editing')
      return
    }
    setSentencePhase('attaching')
    try {
      await api.send('POST', `/v1/approvals/${id}`, { answer: 'approve' })
      await finishSave()
    } catch (error) {
      onProblem(error)
      setCard(null)
      setSentencePhase('editing')
    }
  }

  // The same card is in the Approvals list. Approving it there still adds the names.
  useEffect(() => {
    if (phase !== 'card' || !card) return
    const ac = new AbortController()
    const id = card.id
    void (async () => {
      for (;;) {
        if (ac.signal.aborted || phaseRef.current !== 'card') return
        const api = clientRef.current
        const taskId = taskRef.current
        if (!api || !taskId) return
        const detail = await api.get<TaskDetail>(`/v1/tasks/${taskId}`)
        if (ac.signal.aborted || phaseRef.current !== 'card') return
        const row = detail.approvals.find((a) => a.id === id)
        if (row && row.status !== 'pending') {
          if (row.status === 'approved') await finishSaveRef.current()
          else {
            taskRef.current = null
            setCard(null)
            setSentenceNote('Nothing was written.')
            setSentencePhase('editing')
          }
          return
        }
        await pause(400, ac.signal)
      }
    })().catch(() => undefined)
    return () => ac.abort()
  }, [phase, card])

  function open(id: string | 'new'): void {
    const a = agents.find((x) => x.id === id)
    setDraft(a ? draftOf(a) : EMPTY)
    setEditing(id)
    setFile(null)
    setCloneName('')
    setSaved(null)
  }

  async function save(): Promise<void> {
    if (!client) return
    try {
      const body = bodyOf(draft)
      const r =
        editing === 'new'
          ? await client.send<{ agent: AgentDef }>('POST', '/v1/agents', body)
          : await client.send<{ agent: AgentDef }>('PUT', `/v1/agents/${editing}`, body)
      setEditing(r.agent.id)
      setDraft(draftOf(r.agent))
      setSaved(`Saved ${r.agent.name}.`)
    } catch (error) {
      onProblem(error)
    }
  }

  async function clone(): Promise<void> {
    if (!client || !current) return
    try {
      const r = await client.send<{ agent: AgentDef }>('POST', `/v1/agents/${current.id}/clone`, {
        name: cloneName
      })
      setEditing(r.agent.id)
      setDraft(draftOf(r.agent))
      setCloneName('')
      setSaved(`Made ${r.agent.name}, a copy of ${current.name}. Change it as you like.`)
    } catch (error) {
      onProblem(error)
    }
  }

  async function remove(): Promise<void> {
    if (!client || !current) return
    if (!window.confirm(`Remove ${current.name}? Its memories and skills stay.`)) return
    try {
      await client.send('DELETE', `/v1/agents/${current.id}`)
      setEditing(null)
    } catch (error) {
      onProblem(error)
    }
  }

  async function showFile(): Promise<void> {
    if (!client || !current) return
    try {
      setFile((await client.get<{ text: string }>(`/v1/agents/${current.id}/file`)).text)
    } catch (error) {
      onProblem(error)
    }
  }

  async function saveFile(): Promise<void> {
    if (!client || !current || file === null) return
    try {
      const r = await client.send<{ agent: AgentDef }>('PUT', `/v1/agents/${current.id}/file`, {
        text: file
      })
      setDraft(draftOf(r.agent))
      setSaved('Saved the file.')
    } catch (error) {
      onProblem(error)
    }
  }

  if (editing === null) {
    const titan = agents.find((a) => a.builtIn && a.name === 'Titan')
    return (
      <div className="list-view">
        <div className="view-head">
          <div>
            <h1 className="view-title">Agents</h1>
            <p className="muted">
              Each agent has a role, the tools it may use and its own memory. Every action still
              asks you as usual. Describe an agent and Titan drafts it, or make one here.
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => open('new')}>
            <Icon name="plus" /> New agent
          </button>
        </div>
        <section className="agent-form" aria-label="Describe the agent">
          <label className="field">
            Describe the agent.
            <textarea
              rows={3}
              value={sentence}
              maxLength={2000}
              disabled={sentenceBusy}
              placeholder="An agent that reads invoices and totals them."
              onChange={(e) => setSentence(e.target.value)}
            />
          </label>
          <p className="muted">Only Titan drafts. Nothing is written until you press Save.</p>
          {sentenceNote && (
            <p className="note" role="status">
              {sentenceNote}
            </p>
          )}
          {proposed && (
            <>
              <div className="agent-grid">
                <label className="field">
                  Name
                  <input
                    value={proposed.name}
                    disabled={fieldsLocked}
                    onChange={(e) => putProposed({ ...proposed, name: e.target.value })}
                  />
                </label>
                <label className="field">
                  Team
                  <input
                    value={proposed.team}
                    disabled={fieldsLocked}
                    list="draft-teams"
                    onChange={(e) => putProposed({ ...proposed, team: e.target.value })}
                  />
                  <datalist id="draft-teams">
                    {teams.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </label>
                <label className="field wide">
                  What it does
                  <input
                    value={proposed.role}
                    disabled={fieldsLocked}
                    onChange={(e) => putProposed({ ...proposed, role: e.target.value })}
                  />
                </label>
                <label className="field">
                  Colour
                  <input
                    type="color"
                    value={proposed.color}
                    disabled={fieldsLocked}
                    onChange={(e) => putProposed({ ...proposed, color: e.target.value })}
                  />
                </label>
              </div>
              <p className="label">Tools it may use</p>
              <div className="agent-tools">
                {TOOL_GROUPS.map((g) => (
                  <label key={g.id} className="choice">
                    <input
                      type="checkbox"
                      disabled={fieldsLocked}
                      checked={proposed.tools.includes(g.id)}
                      onChange={(e) =>
                        putProposed({
                          ...proposed,
                          tools: e.target.checked
                            ? [...proposed.tools, g.id]
                            : proposed.tools.filter((t) => t !== g.id)
                        })
                      }
                    />
                    {g.label}
                  </label>
                ))}
              </div>
              <label className="field">
                Skill names
                <input
                  value={skillText}
                  disabled={fieldsLocked}
                  onChange={(e) => setSkillText(e.target.value)}
                  placeholder="monthly-close, invoice-check"
                />
              </label>
              <p className="muted">Names only. Saving does not write or change a skill file.</p>
              <label className="field">
                Instructions
                <textarea
                  rows={8}
                  value={proposed.instructions}
                  disabled={fieldsLocked}
                  onChange={(e) => putProposed({ ...proposed, instructions: e.target.value })}
                />
              </label>
            </>
          )}
          {card && phase === 'card' && (
            <>
              <p className="muted">
                {parseSkillsField(skillText).length
                  ? `Approving saves the agent. These skill names are added to it, and no skill file is written or changed: ${parseSkillsField(skillText).join(', ')}.`
                  : 'Approving saves the agent. No skill file is written or changed.'}
              </p>
              <ApprovalCard approval={card} onAnswer={(id, reply) => void answerCard(id, reply)} />
            </>
          )}
          <div className="code-actions">
            {phase !== 'card' && phase !== 'attaching' && (
              <button
                className={proposed && phase === 'editing' ? 'btn' : 'btn btn-primary'}
                disabled={!sentence.trim() || sentenceBusy}
                onClick={() => void draftFromSentence()}
              >
                {phase === 'drafting' ? 'Drafting…' : 'Draft'}
              </button>
            )}
            {proposed && phase === 'editing' && (
              <button className="btn btn-primary" onClick={() => void saveSentence()}>
                Save
              </button>
            )}
            {phase === 'saving' && (
              <button className="btn" disabled>
                Asking to save…
              </button>
            )}
            {(proposed || sentenceBusy || phase === 'card') && (
              <button className="btn" onClick={() => void cancelSentence()}>
                Cancel
              </button>
            )}
          </div>
        </section>
        {[['', titan ? [titan] : []] as [string, AgentDef[]], ...byTeam(agents)].map(
          ([team, list]) =>
            list.length > 0 && (
              <section key={team || 'titan'}>
                {team && <p className="label">{team}</p>}
                {list.map((a) => (
                  <div key={a.id} className="row">
                    <span className="agent-dot" style={{ background: a.color }} />
                    <div className="row-main">
                      <p className="row-title">
                        {a.name}
                        {a.builtIn && <span className="tag">Built in</span>}
                        {a.manager && <span className="tag">Hands out work</span>}
                      </p>
                      <p className="muted">{a.role}</p>
                    </div>
                    <button className="btn" onClick={() => onStart(a.name)}>
                      Start a task
                    </button>
                    <button className="btn" onClick={() => open(a.id)}>
                      {a.builtIn ? 'Open' : 'Edit'}
                    </button>
                  </div>
                ))}
              </section>
            )
        )}
      </div>
    )
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void =>
    setDraft((d) => ({ ...d, [key]: value }))

  return (
    <div className="list-view agent-form">
      <button className="link" onClick={() => setEditing(null)}>
        ← All agents
      </button>
      <h1 className="view-title">
        {editing === 'new' ? 'New agent' : draft.name}
        {locked && <span className="tag">Built in</span>}
      </h1>
      {locked && (
        <div className="note">
          <span>
            {current?.name} is built in, so it can&apos;t change (its models can). Clone it to make
            your own version.
          </span>
          <input
            className="search"
            placeholder="Name for the copy"
            aria-label="Name for the copy"
            value={cloneName}
            onChange={(e) => setCloneName(e.target.value)}
          />
          <button
            className="btn btn-primary"
            disabled={!cloneName.trim()}
            onClick={() => void clone()}
          >
            Clone
          </button>
        </div>
      )}
      {saved && (
        <p className="note" role="status">
          {saved}
        </p>
      )}

      <div className="agent-grid">
        <label className="field">
          Name
          <input
            value={draft.name}
            disabled={editing !== 'new'}
            onChange={(e) => set('name', e.target.value)}
            placeholder="Invoice clerk"
          />
        </label>
        <label className="field">
          Team
          <input
            value={draft.team}
            disabled={locked}
            list="agent-teams"
            onChange={(e) => set('team', e.target.value)}
            placeholder="Finance"
          />
          <datalist id="agent-teams">
            {teams.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        <label className="field wide">
          What it does
          <input
            value={draft.role}
            disabled={locked}
            onChange={(e) => set('role', e.target.value)}
            placeholder="Reads invoices and totals them."
          />
        </label>
        <ModelPicker
          label="Model"
          value={draft.model}
          onChange={(v) => set('model', v)}
          engine={engine}
          cloud={cloud}
          empty="The one chosen for the task"
        />
        <ModelPicker
          label="Fast model for the steps (optional)"
          value={draft.fastModel}
          onChange={(v) => set('fastModel', v)}
          engine={engine}
          cloud={cloud}
          empty="None: the main model does every step"
        />
        <label className="field">
          Colour
          <input
            type="color"
            value={draft.color}
            disabled={locked}
            onChange={(e) => set('color', e.target.value)}
          />
        </label>
        <label className="field">
          Memory
          <select
            value={draft.memory}
            disabled={locked}
            onChange={(e) => set('memory', e.target.value === 'own' ? 'own' : 'shared')}
          >
            <option value="shared">Shared memory and its own</option>
            <option value="own">Only its own memory</option>
          </select>
        </label>
      </div>

      <p className="label">Tools it may use</p>
      <div className="agent-tools">
        {TOOL_GROUPS.map((g) => (
          <label key={g.id} className="choice">
            <input
              type="checkbox"
              disabled={locked}
              checked={draft.tools.includes(g.id)}
              onChange={(e) =>
                set(
                  'tools',
                  e.target.checked ? [...draft.tools, g.id] : draft.tools.filter((t) => t !== g.id)
                )
              }
            />
            {g.label}
          </label>
        ))}
        <label className="choice">
          <input
            type="checkbox"
            disabled={locked}
            checked={draft.manager}
            onChange={(e) => set('manager', e.target.checked)}
          />
          Hands parts of a task to other agents
        </label>
      </div>

      <label className="field">
        Tools that always ask first (names, separated by commas)
        <input
          value={draft.alwaysAsk}
          disabled={locked}
          onChange={(e) => set('alwaysAsk', e.target.value)}
          placeholder="read_file, web_fetch"
        />
      </label>

      {skills.length > 0 && (
        <>
          <p className="label">Skills it reads first</p>
          <div className="agent-tools">
            {skills.map((s) => (
              <label key={s.name} className="choice" title={s.description}>
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={draft.skills.includes(s.name)}
                  onChange={(e) =>
                    set(
                      'skills',
                      e.target.checked
                        ? [...draft.skills, s.name]
                        : draft.skills.filter((n) => n !== s.name)
                    )
                  }
                />
                {s.name}
              </label>
            ))}
          </div>
        </>
      )}

      <label className="field">
        Instructions
        <textarea
          rows={8}
          value={draft.instructions}
          disabled={locked}
          onChange={(e) => set('instructions', e.target.value)}
          placeholder="How it works: what to check, what to avoid, how to answer."
        />
      </label>

      <div className="code-actions">
        <button className="btn btn-primary" onClick={() => void save()}>
          {editing === 'new' ? 'Make the agent' : locked ? 'Save its models' : 'Save'}
        </button>
        {current && !locked && (
          <button className="btn" onClick={() => void remove()}>
            Remove
          </button>
        )}
        {current && (
          <button className="btn" onClick={() => onStart(current.name)}>
            Start a task
          </button>
        )}
      </div>

      {current && (
        <>
          <h2 className="section">Runs by itself</h2>
          {triggers.filter((t) => t.agent === current.name).length === 0 && (
            <p className="muted">
              Only when you start a task. A schedule or a trigger (a new file in a folder) can start{' '}
              {current.name} for you.
            </p>
          )}
          {triggers
            .filter((t) => t.agent === current.name)
            .map((t) => (
              <div key={t.id} className="row">
                <div className="row-main">
                  <p className="row-title">{t.name}</p>
                  <p className="muted">
                    {t.whenText}
                    {t.enabled ? '' : ' · paused'}
                  </p>
                </div>
              </div>
            ))}
          <div className="row-actions">
            <button className="btn" onClick={() => onAutomate(current.name)}>
              Add a schedule or a trigger
            </button>
          </div>
        </>
      )}

      {current && (
        <details className="advanced" onToggle={(e) => e.currentTarget.open && void showFile()}>
          <summary>Advanced: the agent&apos;s file</summary>
          <p className="muted">
            browser: own keeps this agent&apos;s sign-ins to itself. browser: client sites shares a
            named profile. Titan always uses the default profile. Cookies are never copied.
          </p>
          <textarea
            className="edit mono"
            rows={16}
            value={file ?? ''}
            readOnly={locked}
            aria-label="The agent's file"
            onChange={(e) => setFile(e.target.value)}
          />
          {!locked && (
            <button className="btn" onClick={() => void saveFile()}>
              Save the file
            </button>
          )}
        </details>
      )}
    </div>
  )
}
