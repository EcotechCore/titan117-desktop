/**
 * Claude with the user's own Anthropic API key (features 2.9, 11.5), called
 * from the engine straight to Anthropic with the official SDK; nothing passes
 * through our servers and no credits are used (architecture §5).
 *
 * One streamed Messages API turn per step: text is shown as it arrives, the
 * final message's tool_use blocks become tool calls for the permission
 * layer, and the turn's content blocks (thinking blocks included) are kept so
 * the next turn sends them back unchanged.
 */
import { createHash } from 'crypto'

import Anthropic from '@anthropic-ai/sdk'

import type { ChatMessage, OwnKeyModel, ToolCall } from '../../shared/protocol'
import { ModelError, type ModelProvider, type TurnRequest, type TurnResult } from '../models/types'
import {
  COMPUTER_TOOLSET,
  TOOLSET_NAME,
  TOOLSET_OFF,
  TOOLSET_REPLACES,
  acceptsToolset,
  fromToolset
} from './computer/toolset'
import type { Fetch } from './net'
import { latestPictures, pictureNote, screenshotNote } from './pictures'

/** Room to answer; streaming keeps a long answer from timing out. */
const MAX_TOKENS = 64_000

/** The instructions and tools a turn was made under, as a short fingerprint. */
export function prefixOf(system: string, tools: { name: string }[]): string {
  const sorted = [...tools].sort((a, b) => (a.name < b.name ? -1 : 1))
  return createHash('sha256')
    .update(system)
    .update(JSON.stringify(sorted))
    .digest('hex')
    .slice(0, 16)
}

/** Claude's computer toolset (decisions §89.7), without the members no checked function stands behind. */
const TOOLSET: Anthropic.ComputerToolset20260801 = {
  type: COMPUTER_TOOLSET,
  configs: Object.fromEntries(TOOLSET_OFF.map((member) => [member, { enabled: false }]))
}

interface ToolsetCall {
  type: 'tool_use'
  id: string
  name: string
  input: unknown
  toolset_name: string
}

/** A call Claude made through its computer toolset, as it came back. */
function isToolsetCall(block: unknown): block is ToolsetCall {
  const b = block as Partial<ToolsetCall> | null
  return b?.type === 'tool_use' && b.toolset_name === TOOLSET_NAME
}

/**
 * Our conversation in the Messages API's shape. Tool results ride in a user turn.
 *
 * Current Claude models accept a thinking block only under the instructions
 * and tools it was made with (preserved thinking). When those changed since
 * (tools found, memories, folders), thinking is left out up to the last turn
 * made under others: leaving out the oldest is allowed, the middle isn't.
 *
 * `toolset`: this request offers Claude's computer toolset. Then the calls Claude
 * made through it go back as they came, and their results name the toolset
 * (the API refuses one that doesn't). Without it (another model, or the
 * agent no longer has the tools) those calls are sent as the calls of ours
 * they were run as.
 */
export function toAnthropic(
  messages: ChatMessage[],
  prefix?: string,
  pictures: Record<string, string> = {},
  toolset = false
): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = []
  const viaToolset = new Set<string>()
  if (toolset)
    for (const m of messages)
      if (m.role === 'assistant' && m.raw?.source === 'anthropic')
        for (const block of m.raw.content as unknown[])
          if (isToolsetCall(block)) viaToolset.add(block.id)
  let dropUpTo = -1
  if (prefix !== undefined)
    messages.forEach((m, i) => {
      if (m.role === 'assistant' && m.raw?.source === 'anthropic' && m.raw.prefix !== prefix)
        dropUpTo = i
    })
  // A screenshot that has since become a note changed what earlier turns were made
  // under (decisions §89.7): their thinking goes too.
  if (messages.some((m) => m.role === 'tool' && m.pictures?.length))
    messages.forEach((m, i) => {
      if (m.role !== 'assistant' || m.raw?.source !== 'anthropic' || i <= dropUpTo) return
      if (latestPictures(messages.slice(0, i)).some((id) => !pictures[id])) dropUpTo = i
    })
  for (const [i, m] of messages.entries()) {
    if (m.role === 'user' && m.pictures?.length) {
      const content: Anthropic.ContentBlockParam[] = [{ type: 'text', text: m.text }]
      for (const p of m.pictures) {
        const data = pictures[p.id]
        content.push(
          data
            ? { type: 'image', source: { type: 'base64', media_type: p.mime, data } }
            : { type: 'text', text: pictureNote(p) }
        )
      }
      out.push({ role: 'user', content })
    } else if (m.role === 'user') {
      out.push({ role: 'user', content: m.text })
    } else if (m.role === 'assistant') {
      if (m.raw?.source === 'anthropic') {
        const blocks = (m.raw.content as Anthropic.ContentBlockParam[]).map((b) =>
          !toolset && isToolsetCall(b)
            ? ({
                type: 'tool_use',
                id: b.id,
                ...fromToolset(b.name, (b.input ?? {}) as Record<string, unknown>)
              } satisfies Anthropic.ToolUseBlockParam)
            : b
        )
        const content =
          i > dropUpTo
            ? blocks
            : blocks.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking')
        if (content.length) out.push({ role: 'assistant', content })
        continue
      }
      // A turn from another source (a local model, OpenRouter): rebuilt from its text and calls.
      const content: Anthropic.ContentBlockParam[] = []
      if (m.text) content.push({ type: 'text', text: m.text })
      for (const call of m.toolCalls ?? [])
        content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.input })
      if (content.length) out.push({ role: 'assistant', content })
    } else {
      const result: Anthropic.ToolResultBlockParam = {
        type: 'tool_result',
        tool_use_id: m.callId,
        content: m.pictures?.length
          ? [
              { type: 'text', text: m.output },
              ...m.pictures.map((p): Anthropic.TextBlockParam | Anthropic.ImageBlockParam =>
                pictures[p.id]
                  ? {
                      type: 'image',
                      source: { type: 'base64', media_type: p.mime, data: pictures[p.id] }
                    }
                  : { type: 'text', text: screenshotNote(p) }
              )
            ]
          : m.output,
        ...(m.isError ? { is_error: true } : {}),
        ...(viaToolset.has(m.callId) ? { toolset_name: TOOLSET_NAME } : {})
      }
      // All results of one assistant turn go back in one user message.
      const last = out[out.length - 1]
      if (
        last?.role === 'user' &&
        Array.isArray(last.content) &&
        last.content.every((b) => b.type === 'tool_result')
      )
        last.content.push(result)
      else out.push({ role: 'user', content: [result] })
    }
  }
  return out
}

const CACHE: Anthropic.CacheControlEphemeral = { type: 'ephemeral' }

/**
 * Prompt caching (decisions §72): the tools and the fixed instructions, then
 * what is particular to this task, then the conversation so far. Anthropic
 * reads a start it saw in the last five minutes at a tenth of the price.
 */
export function cachedSystem(system: string, stable = 0): Anthropic.TextBlockParam[] {
  const cut = stable > 0 && stable < system.length ? stable : system.length
  return [system.slice(0, cut), system.slice(cut)]
    .filter((text) => text.trim())
    .map((text) => ({ type: 'text', text, cache_control: CACHE }))
}

/** Marks the end of the conversation so far; the marked message is a copy. */
export function cachedMessages(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const last = messages[messages.length - 1]
  if (last?.role !== 'user') return messages
  const blocks: Anthropic.ContentBlockParam[] =
    typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : [...last.content]
  const end = blocks[blocks.length - 1]
  if (!end || (end.type !== 'text' && end.type !== 'tool_result')) return messages
  blocks[blocks.length - 1] = { ...end, cache_control: CACHE }
  return [...messages.slice(0, -1), { ...last, content: blocks }]
}

function explain(error: unknown): ModelError {
  if (error instanceof Anthropic.AuthenticationError)
    return new ModelError('Anthropic refused your API key. Check it in Models → Your own API keys.')
  if (error instanceof Anthropic.PermissionDeniedError)
    return new ModelError('Your Anthropic key may not use this model.')
  if (error instanceof Anthropic.NotFoundError)
    return new ModelError('Anthropic doesn’t know this model.')
  if (error instanceof Anthropic.RateLimitError)
    return new ModelError('Anthropic is rate limiting your key. Try again shortly.')
  if (error instanceof Anthropic.APIError)
    return new ModelError(`Anthropic answered ${error.status ?? 'with an error'}.`)
  if (error instanceof Anthropic.APIConnectionError)
    return new ModelError('Couldn’t reach Anthropic.')
  return error instanceof ModelError ? error : new ModelError('The call to Anthropic failed.')
}

export function createAnthropic(deps: {
  fetch: Fetch
  key(): string | null
}): ModelProvider & { listModels(): Promise<OwnKeyModel[]> } {
  const client = (): Anthropic => {
    const apiKey = deps.key()
    if (!apiKey)
      throw new ModelError('Add your Anthropic API key in Models to use Claude directly.')
    // The engine's fetch: only the hosts the engine may reach.
    return new Anthropic({ apiKey, fetch: deps.fetch, maxRetries: 2 })
  }

  return {
    async turn(request: TurnRequest): Promise<TurnResult> {
      const anthropic = client()
      try {
        // Claude 5 models get Claude's own computer toolset in place of our action tools (§89.7).
        const toolset =
          acceptsToolset(request.model) && request.tools.some((t) => TOOLSET_REPLACES.has(t.name))
        const tools: Anthropic.ToolUnion[] = []
        let placed = false
        for (const t of request.tools) {
          if (toolset && TOOLSET_REPLACES.has(t.name)) {
            // Where the first of them stood, so the start of the list stays the same.
            if (!placed) tools.push(TOOLSET)
            placed = true
            continue
          }
          tools.push({
            name: t.name,
            description: t.description,
            // Our tool schemas are plain JSON Schema objects; the SDK's type also allows extra keys.
            input_schema: { ...t.params },
            // Inputs stream as they're written; the permission layer checks each against its schema.
            eager_input_streaming: true
          })
        }
        const prefix = prefixOf(
          request.system,
          tools.map((t) => ('name' in t ? t : { ...t, name: t.type }))
        )
        const ask = (effort: TurnRequest['effort']): Promise<Anthropic.Message> => {
          const stream = anthropic.messages.stream(
            {
              model: request.model,
              max_tokens: MAX_TOKENS,
              // A one-off question without tools isn't worth the price of writing a cache.
              system: tools.length
                ? cachedSystem(request.system, request.stableSystem)
                : request.system,
              messages: tools.length
                ? cachedMessages(toAnthropic(request.messages, prefix, request.pictures, toolset))
                : toAnthropic(request.messages, prefix, request.pictures),
              ...(tools.length ? { tools } : {}),
              // The effort chosen in the chat (decisions §102.1), in Claude's own words.
              ...(effort ? { output_config: { effort } } : {})
            },
            { signal: request.signal }
          )
          stream.on('connect', () => request.onHeaders?.())
          stream.on('text', (delta) => request.onText(delta))
          return stream.finalMessage()
        }
        // A model that can't take an effort refuses the request before it writes anything:
        // the step is asked again without it, so choosing an effort never breaks a task.
        const message = await ask(request.effort).catch((error: unknown) => {
          if (
            request.effort &&
            error instanceof Anthropic.BadRequestError &&
            !request.signal.aborted
          )
            return ask(undefined)
          throw error
        })

        const toolCalls: ToolCall[] = message.content.flatMap((b): ToolCall[] => {
          if (b.type !== 'tool_use') return []
          const input = (b.input ?? {}) as Record<string, unknown>
          // A toolset call becomes the call of ours it stands for; the permission layer runs that.
          return isToolsetCall(b)
            ? [{ id: b.id, ...fromToolset(b.name, input) }]
            : [{ id: b.id, name: b.name, input }]
        })
        // A tool input cut off by the token limit, or a declined request, is never run.
        if (message.stop_reason === 'max_tokens' && toolCalls.length)
          throw new ModelError(
            'Claude ran out of room in the middle of a tool call. Try a shorter request.'
          )
        if (message.stop_reason === 'refusal') throw new ModelError('Claude declined this request.')

        const text = message.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('')
        return {
          text,
          toolCalls,
          // Billed by Anthropic to the user's key; no credits.
          usage: {
            // Anthropic counts tokens read from and written to the cache apart.
            inputTokens:
              message.usage.input_tokens +
              (message.usage.cache_read_input_tokens ?? 0) +
              (message.usage.cache_creation_input_tokens ?? 0),
            cachedTokens: message.usage.cache_read_input_tokens ?? 0,
            outputTokens: message.usage.output_tokens,
            costUsd: 0
          },
          via: 'via your Anthropic key',
          raw: { source: 'anthropic', content: message.content as unknown[], prefix },
          // A reply cut short may end in half a line: a turn of lines never runs it (§90.6).
          ...(message.stop_reason === 'max_tokens' ? { cutOff: true } : {})
        }
      } catch (error) {
        if (request.signal.aborted) throw error
        throw explain(error)
      }
    },

    /** The models this key may use, from Anthropic's Models API. */
    async listModels(): Promise<OwnKeyModel[]> {
      const anthropic = client()
      const models: OwnKeyModel[] = []
      try {
        for await (const m of anthropic.models.list())
          models.push({
            id: `anthropic:${m.id}`,
            name: m.display_name || m.id,
            provider: 'anthropic'
          })
      } catch (error) {
        throw explain(error)
      }
      return models
    }
  }
}
