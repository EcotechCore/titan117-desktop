/** Your rules on the Setup page (decisions §77): who may be written to, and money. All off by default. */
import { useState } from 'react'

import type { RuleMode, Rules, SetupState } from '../../shared/protocol'
import type { EngineClient } from './engine'

const NONE: Rules = {
  people: { mode: 'off', allowed: [] },
  money: { mode: 'off', limit: null, currency: 'EUR' }
}

const PEOPLE: { mode: RuleMode; label: string; note: string }[] = [
  { mode: 'off', label: 'Off', note: 'As usual: sending always asks you first.' },
  {
    mode: 'ask',
    label: 'Ask about anyone else',
    note: 'Writing to someone not on the list asks every time, also where you said “always”.'
  },
  {
    mode: 'never',
    label: 'Never anyone else',
    note: 'Refused, with the reason. When Titan can’t see who it goes to, it still asks.'
  }
]

const MONEY: { mode: RuleMode; label: string; note: string }[] = [
  { mode: 'off', label: 'Off', note: 'As usual: paying always asks you first.' },
  {
    mode: 'ask',
    label: 'Ask over the limit',
    note: 'Payments, orders, refunds and invoices over it ask every time, with the amount.'
  },
  {
    mode: 'never',
    label: 'Never over the limit',
    note: 'Refused when the amount is clearly over. When it can’t be seen, Titan still asks.'
  }
]

type Props = {
  client: EngineClient
  state: SetupState
  onState(patch: Partial<SetupState>): void
  onProblem(error: unknown): void
}

export function RulesSection({ client, state, onState, onProblem }: Props): React.JSX.Element {
  const saved = state.rules ?? NONE
  const [people, setPeople] = useState(saved.people.allowed.join('\n'))
  const [limit, setLimit] = useState(saved.money.limit?.toString() ?? '')
  const [currency, setCurrency] = useState(saved.money.currency)

  async function save(next: Rules): Promise<void> {
    try {
      const { rules } = await client.send<{ rules: Rules }>('PUT', '/v1/rules', next)
      onState({ rules })
    } catch (error) {
      onProblem(error)
    }
  }
  const list = people
    .split(/[\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean)
  const money = (mode: RuleMode): Rules['money'] => ({
    mode,
    limit: limit.trim() ? Number(limit) : null,
    currency: currency.trim().toUpperCase() || 'EUR'
  })
  const changed =
    list.join('\n') !== saved.people.allowed.join('\n') ||
    money(saved.money.mode).limit !== saved.money.limit ||
    money(saved.money.mode).currency !== saved.money.currency

  return (
    <>
      <h2 className="section">Your rules</h2>
      <p className="muted">
        For this laptop, set by you. They only add a question or a stop: nothing that asks today
        stops asking. When a rule stops something, the task says which rule and what to do, and the
        agent is told not to try another way, so no credits go on trying. They cover what Titan117
        does, not what you do yourself.
      </p>

      <h3 className="row-title">Who Titan may write to</h3>
      {PEOPLE.map((m) => (
        <label key={m.mode} className="row choice">
          <input
            type="radio"
            name="rule-people"
            checked={saved.people.mode === m.mode}
            onChange={() =>
              void save({ ...saved, people: { mode: m.mode, allowed: list }, money: saved.money })
            }
          />
          <span className="row-main">
            <span className="row-title">{m.label}</span>
            <span className="muted">{m.note}</span>
          </span>
        </label>
      ))}
      <label className="row">
        <span className="row-main">
          <span className="row-title">The list</span>
          <span className="muted">
            Addresses (ana@firm.com) or whole domains (firm.com), one per line.
          </span>
        </span>
        <textarea
          className="search"
          rows={3}
          aria-label="People Titan may write to"
          value={people}
          onChange={(e) => setPeople(e.target.value)}
        />
      </label>

      <h3 className="row-title">Money</h3>
      {MONEY.map((m) => (
        <label key={m.mode} className="row choice">
          <input
            type="radio"
            name="rule-money"
            checked={saved.money.mode === m.mode}
            disabled={m.mode !== 'off' && !limit.trim()}
            onChange={() => void save({ ...saved, money: money(m.mode) })}
          />
          <span className="row-main">
            <span className="row-title">{m.label}</span>
            <span className="muted">{m.note}</span>
          </span>
        </label>
      ))}
      <label className="row">
        <span className="row-main">
          <span className="row-title">The limit</span>
          <span className="muted">
            Amounts in another currency always ask: Titan doesn’t convert them.
          </span>
        </span>
        <input
          className="search short"
          type="number"
          min={0}
          aria-label="Money limit"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <input
          className="search short"
          aria-label="Currency"
          maxLength={3}
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
        />
      </label>
      <div className="row-actions">
        <button
          className="btn btn-primary"
          disabled={!changed}
          onClick={() =>
            void save({
              people: { ...saved.people, allowed: list },
              money: money(saved.money.mode)
            })
          }
        >
          Save rules
        </button>
      </div>

      <h3 className="row-title">Folders that stay on this laptop</h3>
      <p className="muted">
        Turn on “Local models only” for a folder in Documents (contracts, salaries). What is in it
        goes to local models only, so answers about it are slower and simpler. Without a local model
        on the Models screen, Titan can’t read those files at all. Finding, listing and moving them
        still works, without AI.
      </p>
    </>
  )
}
