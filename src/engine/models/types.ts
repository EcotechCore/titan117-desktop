/**
 * What every model source looks like to the agent runtime: one model turn
 * in, text and tool calls out. Local models, OpenRouter, and the user's own
 * Anthropic, OpenAI and Google keys all implement it.
 */
import type { ChatMessage, Effort, ToolCall } from '../../shared/protocol'
import type { ParamSchema } from '../tools/lib/define-tool'

export interface ToolSpec {
  name: string
  description: string
  params: ParamSchema
}

export interface TurnRequest {
  /** The model's own id at its source, without our `local:` or `openrouter:` prefix. */
  model: string
  system: string
  /** How many of the system text's first characters stay the same between tasks (prompt caching). */
  stableSystem?: number
  messages: ChatMessage[]
  /**
   * The pictures' bytes, base64, by picture id (decisions §80): only the latest
   * few of the conversation. A message's picture that isn't here is sent as a note.
   */
  pictures?: Record<string, string>
  tools: ToolSpec[]
  /**
   * How hard to think (decisions §102.1), when the user chose it in the chat. Left out, the
   * model's own default applies. A provider sends it in its own words; if the model answers
   * that it can't take it, the provider asks again without it. Local models ignore it.
   */
  effort?: Effort
  signal: AbortSignal
  /**
   * `at`: where the piece sits in the reply and which attempt it belongs to, when the
   * provider can say. A computer-use task runs lines as they arrive (decisions §90.6), and
   * a piece handed over twice must not run a line twice.
   */
  onText(delta: string, at?: { offset: number; attempt: number }): void
  /** The provider answered the request (its headers arrived): the timing log (§100.9). */
  onHeaders?(): void
  /**
   * The provider was busy and the same request is about to be asked again after `waitMs`
   * (decisions §107.1). Nothing of the reply had been written, and nothing was charged.
   */
  onRetry?(at: { attempt: number; status: number; waitMs: number }): void
  /** False: a busy provider isn't asked again (a quick check that the task can do without). */
  retries?: false
}

export interface TurnResult {
  text: string
  /** The model's thinking in words, when the provider sent it: for the user to read only. */
  thinking?: string
  toolCalls: ToolCall[]
  usage: {
    inputTokens: number
    outputTokens: number
    costUsd: number
    /** Of the input, how many the provider read from its cache (much cheaper). */
    cachedTokens?: number
  }
  /**
   * How this step was paid, for the activity log: "via credits", "via your
   * OpenRouter key", "via your Anthropic key", "via the development key".
   * Local models leave it out (they're free).
   */
  via?: string
  /** The provider's own content blocks, kept with the message (see ChatMessage). */
  raw?: { source: 'anthropic'; content: unknown[]; prefix?: string }
  /** The reply was cut short (the token limit): its last line may be half a line. */
  cutOff?: boolean
}

export interface ModelProvider {
  turn(request: TurnRequest): Promise<TurnResult>
}

/** A problem the user can act on (no key, model not downloaded, no credit). */
export class ModelError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ModelError'
  }
}
