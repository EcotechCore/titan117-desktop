/** Cost limits and keeping the computer awake, on the Setup page (decisions §72). */
import { useState } from 'react'

import {
  CREDITS_PER_USD,
  type CostLimits,
  type SetupState,
  type TakeoverMode
} from '../../shared/protocol'
import type { AwakeMode } from '../../shared/awake'
import type { EngineClient } from './engine'

const FIELDS: { key: keyof CostLimits; label: string; note: string; empty: string }[] = [
  {
    key: 'task',
    label: 'One task',
    note: 'Each time you send a message. A part handed to another agent and a coding job count on their own.',
    empty: '75 (deep research 300, coding 450)'
  },
  {
    key: 'scheduled',
    label: 'One scheduled run',
    note: 'For tasks that start by themselves. Never more than the limit for one task.',
    empty: 'as for one task'
  },
  {
    key: 'takeover',
    label: 'AI carrying on after a free action',
    note: 'When something that runs without AI doesn’t work. Never more than the limit for one task.',
    empty: 'as for one task'
  },
  {
    key: 'day',
    label: 'One day, all tasks on this laptop',
    note: 'Everything stops for the day when it is reached.',
    empty: 'no limit'
  }
]

const AWAKE: { mode: AwakeMode; label: string; note: string }[] = [
  { mode: 'off', label: 'Never', note: 'It sleeps as usual, also in the middle of a task.' },
  { mode: 'tasks', label: 'While a task runs', note: 'It sleeps as usual when nothing runs.' },
  {
    mode: 'plugged',
    label: 'While it’s plugged in',
    note: 'So schedules run and your phone can reach it. On battery, only while a task runs.'
  },
  {
    mode: 'always',
    label: 'Always',
    note: 'Also on battery, which empties it. Best for a computer that stays plugged in.'
  }
]

type Props = {
  client: EngineClient
  state: SetupState
  onState(patch: Partial<SetupState>): void
  onProblem(error: unknown): void
}

export function CostLimitsSection({ client, state, onState, onProblem }: Props): React.JSX.Element {
  const saved = state.limits ?? { task: null, scheduled: null, day: null, takeover: null }
  const [values, setValues] = useState({
    task: saved.task?.toString() ?? '',
    scheduled: saved.scheduled?.toString() ?? '',
    day: saved.day?.toString() ?? '',
    takeover: saved.takeover?.toString() ?? ''
  })
  const number = (text: string): number | null => (text.trim() ? Number(text) : null)
  const next: CostLimits = {
    task: number(values.task),
    scheduled: number(values.scheduled),
    day: number(values.day),
    takeover: number(values.takeover)
  }
  const changed = FIELDS.some((f) => next[f.key] !== saved[f.key])

  async function save(): Promise<void> {
    try {
      const { limits } = await client.send<{ limits: CostLimits }>('PUT', '/v1/limits', next)
      onState({ limits })
    } catch (error) {
      onProblem(error)
    }
  }

  return (
    <>
      <h2 className="section">Cost limits</h2>
      <p className="muted">
        In credits. About {state.creditsToday ?? 0} credits used today on this laptop. Checked
        before each step, so a step already running can go a little over. Your own OpenRouter key
        counts too ({CREDITS_PER_USD} credits for $1 of cost); your own Anthropic, OpenAI and Google
        keys don’t report a price, so they aren’t counted.
      </p>
      {FIELDS.map((f) => (
        <label key={f.key} className="row">
          <span className="row-main">
            <span className="row-title">{f.label}</span>
            <span className="muted">
              {f.note} Empty: {f.empty}.
            </span>
          </span>
          <input
            className="search short"
            type="number"
            min={1}
            step={1}
            placeholder="–"
            aria-label={`${f.label}, in credits`}
            value={values[f.key]}
            onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
          />
        </label>
      ))}
      <div className="row-actions">
        <button className="btn btn-primary" disabled={!changed} onClick={() => void save()}>
          Save limits
        </button>
      </div>
    </>
  )
}

const TAKEOVER: { mode: TakeoverMode; label: string; note: string }[] = [
  {
    mode: 'auto',
    label: 'AI carries on',
    note: 'In the same task, within its cost limit, and never around something you refused.'
  },
  { mode: 'ask', label: 'Ask me first', note: 'The task stops and you choose.' },
  { mode: 'never', label: 'Never by itself', note: 'The task stops and says what went wrong.' }
]

export function TakeoverSection({ client, state, onState, onProblem }: Props): React.JSX.Element {
  return (
    <>
      <h2 className="section">When a free action doesn’t work</h2>
      <p className="muted">
        Simple requests such as “start all my apps” or “find the file offer.pdf” run without AI and
        use no credits. Type “free actions” to see them all.
      </p>
      {TAKEOVER.map((m) => (
        <label key={m.mode} className="row choice">
          <input
            type="radio"
            name="takeover"
            checked={(state.takeover ?? 'auto') === m.mode}
            onChange={async () => {
              try {
                await client.send('PUT', '/v1/takeover', { mode: m.mode })
                onState({ takeover: m.mode })
              } catch (error) {
                onProblem(error)
              }
            }}
          />
          <span className="row-main">
            <span className="row-title">{m.label}</span>
            <span className="muted">{m.note}</span>
          </span>
        </label>
      ))}
    </>
  )
}

export function AwakeSection({ client, state, onState, onProblem }: Props): React.JSX.Element {
  return (
    <>
      <h2 className="section">Keep computer awake</h2>
      <p className="muted">
        The screen can still turn off. Closing the lid still puts a laptop to sleep, and Titan117
        can’t wake one that sleeps or works while the app is closed.
      </p>
      {AWAKE.map((a) => (
        <label key={a.mode} className="row choice">
          <input
            type="radio"
            name="awake"
            checked={(state.awake ?? 'tasks') === a.mode}
            onChange={async () => {
              try {
                await client.send('PUT', '/v1/awake', { mode: a.mode })
                onState({ awake: a.mode })
              } catch (error) {
                onProblem(error)
              }
            }}
          />
          <span className="row-main">
            <span className="row-title">{a.label}</span>
            <span className="muted">{a.note}</span>
          </span>
        </label>
      ))}
    </>
  )
}
