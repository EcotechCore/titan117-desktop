/**
 * Keep the computer awake (features 1.5; decisions §72). The screen may
 * always turn off; closing the lid still sleeps, and nothing can wake a
 * computer that already sleeps.
 */
export const AWAKE_MODES = ['off', 'tasks', 'plugged', 'always'] as const
export type AwakeMode = (typeof AWAKE_MODES)[number]
export const DEFAULT_AWAKE: AwakeMode = 'tasks'

export function isAwakeMode(value: unknown): value is AwakeMode {
  return AWAKE_MODES.includes(value as AwakeMode)
}

/** Whether to hold off sleep now. */
export function shouldStayAwake(mode: AwakeMode, running: number, onBattery: boolean): boolean {
  if (mode === 'off') return false
  if (mode === 'always') return true
  // Plugged in: all the time. On battery it still doesn't sleep in the middle of a task.
  return running > 0 || (mode === 'plugged' && !onBattery)
}
