// Learned tasks (decisions §74): learning from a finished task, saying whether
// a run was right, and the list on the Automations screen with the trial's
// numbers. A learned task runs without AI, except a step marked as AI.
import { useCallback, useEffect, useState } from 'react'

import { CLOUD_MODEL_PREFIX } from '../../shared/protocol'
import type {
  CloudModel,
  Recipe,
  RecipeWay,
  Repeat,
  TakeoverMode,
  TaskLearning,
  TrialRow
} from '../../shared/protocol'
import type { EngineClient } from './engine'
import { usd } from './format'
import { Icon } from './ui'

const WAYS: { way: RecipeWay; label: string; note: string }[] = [
  {
    way: 'steps',
    label: 'Same steps',
    note: 'Free to learn and to run. For tasks that do the same thing every time.'
  },
  {
    way: 'ai',
    label: 'Let AI write it',
    note: 'AI works out the steps once, which uses credits. After that it runs without AI. For files and numbers that change.'
  },
  {
    way: 'small',
    label: 'Smaller model',
    note: 'A cheaper model does it each time. For writing and judgement. It uses credits.'
  }
]
const STATE = { draft: 'Try it first', ready: 'Ready', paused: 'Paused' }

interface Listing {
  recipes: Recipe[]
  trial: TrialRow[]
  repeats: Repeat[]
}

/** The steps, in plain words, before anything runs. */
function Steps({ recipe }: { recipe: Recipe }): React.JSX.Element {
  return (
    <ol className="rec-steps">
      {recipe.stepsText.map((s, i) => (
        <li key={i} className="muted">
          {s}
        </li>
      ))}
    </ol>
  )
}

/** Run one, after its values are filled in. */
function RunForm({
  recipe,
  client,
  model,
  onProblem,
  onOpenTask
}: {
  recipe: Recipe
  client: EngineClient
  model: string | null
  onProblem(error: unknown): void
  onOpenTask(id: string): void
}): React.JSX.Element {
  const [values, setValues] = useState<Record<string, string>>({})
  return (
    <div className="add-row">
      {recipe.inputs.map((i) => (
        <input
          key={i.name}
          className="search short"
          aria-label={i.label}
          title={`${i.label} ({${i.name}})`}
          placeholder={i.default || i.label}
          value={values[i.name] ?? ''}
          onChange={(e) => setValues({ ...values, [i.name]: e.target.value })}
        />
      ))}
      <button
        className="btn"
        onClick={() =>
          client
            .send<{ task: { id: string } }>('POST', `/v1/recipes/${recipe.id}/run`, {
              values,
              ...(model ? { model } : {})
            })
            .then((r) => onOpenTask(r.task.id))
            .catch(onProblem)
        }
      >
        {recipe.finish ? 'Run (ends with AI)' : 'Run without AI'}
      </button>
    </div>
  )
}

/** On a task: learn it, or say whether a learned run was right. */
export function TaskLearn({
  client,
  taskId,
  changed,
  model,
  cloud,
  onProblem,
  onOpenTask
}: {
  client: EngineClient
  taskId: string
  changed: unknown
  model: string | null
  cloud: CloudModel[]
  onProblem(error: unknown): void
  onOpenTask(id: string): void
}): React.JSX.Element | null {
  const [data, setData] = useState<TaskLearning | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [small, setSmall] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    client
      .get<TaskLearning>(`/v1/recipes/${taskId}/task`)
      .then(setData)
      .catch(() => setData(null))
  }, [client, taskId])
  useEffect(load, [load, changed])
  if (!data) return null

  const learn = async (way: RecipeWay): Promise<void> => {
    setBusy(true)
    try {
      const chosen = way === 'small' ? small || model : model
      await client.send('POST', `/v1/recipes/${taskId}/learn`, {
        way,
        ...(chosen ? { model: chosen } : {})
      })
      setChoosing(false)
      load()
    } catch (error) {
      onProblem(error)
    } finally {
      setBusy(false)
    }
  }
  const { run, learned, repeat } = data

  if (run && run.result !== 'running' && !run.verdict && run.result !== 'refused')
    return (
      <div className="note offline-switch">
        <span>
          {run.result === 'rescued'
            ? `"${run.recipe.name}" needed AI this time. Was the result right?`
            : `Was "${run.recipe.name}" right?`}
        </span>
        {[true, false].map((right) => (
          <button
            key={String(right)}
            className="btn"
            onClick={() =>
              client
                .send('POST', `/v1/recipes/${taskId}/verdict`, { right })
                .then(load)
                .catch(onProblem)
            }
          >
            {right ? 'Right' : 'Wrong'}
          </button>
        ))}
      </div>
    )
  if (learned && !run)
    return (
      <div className="note">
        <p>
          Learned as &quot;{learned.name}&quot;.{' '}
          {learned.state === 'draft' && 'Run it once and say if it was right.'}
        </p>
        <details className="fold">
          <summary>What it does</summary>
          <Steps recipe={learned} />
        </details>
        <RunForm
          recipe={learned}
          client={client}
          model={model}
          onProblem={onProblem}
          onOpenTask={onOpenTask}
        />
      </div>
    )
  if (!data.canLearn) return null
  return (
    <div className="note">
      <div className="offline-switch">
        <span>
          {repeat
            ? `You asked for this ${repeat.count} times (${usd(repeat.costUsd)} in all). It could run for less.`
            : run
              ? 'AI finished it. Its steps can replace the old ones.'
              : 'Do you do this often?'}
        </span>
        <button className="btn" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          Learn this task
        </button>
        {repeat && (
          <button
            className="btn"
            onClick={() =>
              client.send('POST', `/v1/recipes/${taskId}/dismiss`).then(load).catch(onProblem)
            }
          >
            Not this one
          </button>
        )}
      </div>
      {choosing &&
        WAYS.map((w) => (
          <div key={w.way} className="row">
            <div className="row-main">
              <p className="row-title">{w.label}</p>
              <p className="muted">{w.note}</p>
            </div>
            {w.way === 'small' && (
              <select
                className="learned-model"
                aria-label="The smaller model"
                value={small}
                onChange={(e) => setSmall(e.target.value)}
              >
                <option value="">Choose a model</option>
                {cloud.map((m) => (
                  <option key={m.id} value={CLOUD_MODEL_PREFIX + m.id}>
                    {m.name} (${m.inputPerMillion} in, ${m.outputPerMillion} out per million)
                  </option>
                ))}
              </select>
            )}
            <button
              className="btn"
              disabled={busy || (w.way === 'ai' && !model) || (w.way === 'small' && !small)}
              onClick={() => void learn(w.way)}
            >
              {busy ? 'Learning…' : 'Choose'}
            </button>
          </div>
        ))}
    </div>
  )
}

/** The list on the Automations screen. */
export function LearnedSection({
  client,
  changed,
  onProblem,
  onOpenTask
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
  onOpenTask(id: string): void
}): React.JSX.Element {
  const [data, setData] = useState<Listing | null>(null)
  const load = useCallback(() => {
    client?.get<Listing>('/v1/recipes').then(setData).catch(onProblem)
  }, [client, onProblem])
  useEffect(load, [load, changed])
  const change = (id: string, patch: Record<string, unknown>): void => {
    client?.send('PUT', `/v1/recipes/${id}`, patch).then(load).catch(onProblem)
  }
  const ran = data?.trial.filter((t) => t.runs > 0) ?? []
  return (
    <>
      <h2 className="section">Learned tasks</h2>
      <p className="muted">
        Finish a task with AI once, choose &quot;Learn this task&quot; under it, and run it again
        without AI. Approvals are still asked when it runs. It never sends, pays, publishes or
        deletes.
      </p>
      {data?.repeats.map((r) => (
        <div key={r.taskId} className="row">
          <div className="row-main">
            <p className="row-title">You asked for this {r.count} times</p>
            <p className="muted">{r.text}</p>
          </div>
          <button className="btn" onClick={() => onOpenTask(r.taskId)}>
            Open and learn it
          </button>
        </div>
      ))}
      {data && data.recipes.length === 0 && <p className="empty">Nothing learned yet.</p>}
      {client &&
        data?.recipes.map((r) => (
          <div key={r.id} className="row row-stack">
            <div className="row-line">
              <span className="row-icon">
                <Icon name="list" />
              </span>
              <div className="row-main">
                <p className="row-title">{r.name}</p>
                <p className="muted">
                  {STATE[r.state]} · {WAYS.find((w) => w.way === r.way)?.label}
                  {r.finish ? ' · ends with AI, uses credits' : ' · no AI'}
                </p>
              </div>
              {r.state !== 'draft' && (
                <button
                  className="btn"
                  onClick={() => change(r.id, { state: r.state === 'ready' ? 'paused' : 'ready' })}
                >
                  {r.state === 'ready' ? 'Pause' : 'Resume'}
                </button>
              )}
              <button
                className="btn"
                onClick={() =>
                  client
                    .send<Listing>('DELETE', `/v1/recipes/${r.id}`)
                    .then(setData)
                    .catch(onProblem)
                }
              >
                Remove
              </button>
            </div>
            <RunForm
              recipe={r}
              client={client}
              model={null}
              onProblem={onProblem}
              onOpenTask={onOpenTask}
            />
            <details className="fold">
              <summary>What it does, and how to ask for it</summary>
              <Steps recipe={r} />
              <label className="field">
                Name
                <input
                  className="search"
                  defaultValue={r.name}
                  onBlur={(e) =>
                    e.target.value !== r.name && change(r.id, { name: e.target.value })
                  }
                />
              </label>
              <label className="field">
                A sentence that runs it
                {r.inputs.length > 0 && ` (use ${r.inputs.map((i) => `{${i.name}}`).join(', ')})`}
                <input
                  className="search"
                  defaultValue={r.phrase}
                  placeholder="make the monthly report"
                  onBlur={(e) =>
                    e.target.value !== r.phrase && change(r.id, { phrase: e.target.value })
                  }
                />
              </label>
              <label className="field">
                When it doesn’t work
                <select
                  value={r.takeover}
                  onChange={(e) => change(r.id, { takeover: e.target.value as TakeoverMode })}
                >
                  <option value="auto">AI carries on, within its limit</option>
                  <option value="ask">Ask me first</option>
                  <option value="never">Never use AI</option>
                </select>
              </label>
            </details>
          </div>
        ))}
      {ran.length > 0 && (
        <details className="fold">
          <summary>How each way of learning is doing</summary>
          <table className="learned-trial">
            <thead>
              <tr>
                <th>Way</th>
                <th>Runs</th>
                <th>Right</th>
                <th>Wrong</th>
                <th>Failed</th>
                <th>Needed AI</th>
                <th>Cost</th>
                <th>By AI instead</th>
                <th>To learn</th>
              </tr>
            </thead>
            <tbody>
              {ran.map((t) => (
                <tr key={t.way}>
                  <td>{WAYS.find((w) => w.way === t.way)?.label}</td>
                  <td className="mono">{t.runs}</td>
                  <td className="mono">{t.right}</td>
                  <td className="mono">{t.wrong}</td>
                  <td className="mono">{t.failed}</td>
                  <td className="mono">{t.rescued}</td>
                  <td className="mono">{usd(t.costUsd)}</td>
                  <td className="mono">{usd(t.aiCostUsd)}</td>
                  <td className="mono">{usd(t.learnCostUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            &quot;By AI instead&quot; is what the first AI task cost, times the runs. Right and
            wrong are what you said.
          </p>
        </details>
      )}
    </>
  )
}
