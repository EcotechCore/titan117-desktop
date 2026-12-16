// The notice after a damaged database was set aside at start (decisions §85):
// what happened, what came back and from when, and where the damaged file is.
import { useEffect, useState } from 'react'

import type { EngineClient } from './engine'
import { Icon } from './ui'
import { recoveryText, type DataRecovery } from './data-recovery-lib'

export function DataRecoveryNotice({
  client
}: {
  client: EngineClient | null
}): React.JSX.Element | null {
  const [recovery, setRecovery] = useState<DataRecovery | null>(null)
  useEffect(() => {
    client
      ?.get<{ recovery: DataRecovery | null }>('/v1/data-recovery')
      .then((r) => setRecovery(r.recovery))
      .catch(() => setRecovery(null))
  }, [client])
  if (!recovery) return null
  const text = recoveryText(recovery)
  return (
    <div className="note error-card data-recovery" role="alert">
      <span>
        <strong>{text.title}</strong> {text.body}
      </span>
      <button
        className="btn"
        onClick={() => void window.titan117.data.revealDamaged().catch(() => undefined)}
      >
        Show the damaged file
      </button>
      <button
        className="icon-btn"
        aria-label="Dismiss"
        onClick={() => {
          setRecovery(null)
          void client?.send('DELETE', '/v1/data-recovery').catch(() => undefined)
        }}
      >
        <Icon name="x" />
      </button>
    </div>
  )
}
