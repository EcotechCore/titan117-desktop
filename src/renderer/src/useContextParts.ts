// The context meter's sizes (decisions §98): what the runtime measured on a task's last model
// call, from GET /v1/tasks/:id/context. Read-only; no model is asked.
import { useEffect, useState } from 'react'

import type { ContextParts } from '../../shared/protocol'
import type { EngineClient } from './engine'

/** What the task's last model call carried besides its messages, as the runtime measured it. */
export function useContextParts(
  client: EngineClient | null,
  taskId: string | null,
  changed: number
): ContextParts | null {
  // Kept with the task it is for: another chat never shows this one's sizes.
  const [got, setGot] = useState<{ taskId: string; parts: ContextParts | null } | null>(null)
  useEffect(() => {
    if (!client || !taskId) return
    let live = true
    client
      .get<{ parts: ContextParts | null }>(`/v1/tasks/${taskId}/context`)
      .then((r) => live && setGot({ taskId, parts: r.parts }))
      .catch(() => live && setGot({ taskId, parts: null }))
    return () => {
      live = false
    }
  }, [client, taskId, changed])
  return got && got.taskId === taskId ? got.parts : null
}
