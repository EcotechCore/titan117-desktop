/**
 * The model of a computer-use task (decisions §89.7, §89.17).
 *
 * A task that uses desktop apps on the user's own Anthropic key runs on
 * Claude Sonnet 5.5 by default: it takes many small steps, and Sonnet does
 * them well for less. The user's own pick always wins, from any provider:
 *
 *   - a model picked in Settings → Computer use is used, whatever it is;
 *   - "the model of the task", picked there, keeps what the task started with;
 *   - an agent the user gave its own model keeps it;
 *   - a task that doesn't run on the user's Anthropic key keeps its model: the
 *     default never moves a task to another provider or another bill.
 *
 * Nothing here calls a model. The runtime asks once a plan was approved.
 */
import {
  CLOUD_MODEL_PREFIX,
  COMPUTER_MODEL_OF_TASK,
  LOCAL_MODEL_PREFIX,
  OWN_KEY_PREFIXES
} from '../../../shared/protocol'

/** Claude Sonnet 5.5 on the user's own Anthropic key. */
export const COMPUTER_DEFAULT_MODEL = `${OWN_KEY_PREFIXES.anthropic}claude-sonnet-5-5`
export const COMPUTER_DEFAULT_NAME = 'Claude Sonnet 5.5'

export interface ComputerModelChoice {
  model: string
  /**
   * `picked`: the user's pick in Settings. `default`: Claude Sonnet 5.5, nothing was picked.
   * `kept`: the task's own model stays.
   */
  why: 'picked' | 'default' | 'kept'
}

/** A model id as the router knows them: a source, then the model's name there. */
export function isModelId(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 200) return false
  return [LOCAL_MODEL_PREFIX, CLOUD_MODEL_PREFIX, ...Object.values(OWN_KEY_PREFIXES)].some(
    (prefix) => value.startsWith(prefix) && value.length > prefix.length
  )
}

export function computerModel(input: {
  /** The model the task runs on now. */
  taskModel: string
  /** `ComputerUseSettings.model`: null, "the task's own", or a model id. */
  picked: string | null
  /** The agent's own model, when the user gave it one. */
  agentModel: string | null
  hasAnthropicKey: boolean
  /** Whether a model can be used now (its key is there, its source is known). */
  reachable(model: string): boolean
}): ComputerModelChoice {
  const kept: ComputerModelChoice = { model: input.taskModel, why: 'kept' }
  if (input.picked === COMPUTER_MODEL_OF_TASK) return kept
  if (input.picked) {
    // A pick whose key was removed since can't be used: the task goes on as it is.
    if (!input.reachable(input.picked)) return kept
    return { model: input.picked, why: 'picked' }
  }
  if (input.agentModel) return kept
  if (!input.hasAnthropicKey) return kept
  if (!input.taskModel.startsWith(OWN_KEY_PREFIXES.anthropic)) return kept
  if (input.taskModel === COMPUTER_DEFAULT_MODEL) return kept
  if (!input.reachable(COMPUTER_DEFAULT_MODEL)) return kept
  return { model: COMPUTER_DEFAULT_MODEL, why: 'default' }
}
