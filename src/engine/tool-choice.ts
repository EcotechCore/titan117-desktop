/**
 * Which tools the model is shown on a step (decisions §72). Every tool's
 * description is paid for again on each step, so an agent with many tools is
 * shown a core set, and finds the rest with `tools_find`.
 *
 * This only decides what is SHOWN. What may RUN is still decided by the
 * agent's definition (`agentMayUse`) and the permission layer: a tool that
 * isn't shown gains and loses no right. What was shown is worked out from the
 * task's own messages each time, so a resumed task carries on as it was, and
 * the order only ever grows at the end (providers reuse an unchanged start).
 */
import { TOOL_GROUPS, type ChatMessage, type ToolGroup } from '../shared/protocol'
import { toolGroup } from './lib/agents'
import type { ToolSpec } from './models/types'
import type { AnyTool } from './tools'
import type { ParamSchema } from './tools/lib/define-tool'

export const FIND_TOOL = 'tools_find'

/** Below this many characters of descriptions, everything is shown (about 7,500 tokens). */
export const SHOW_ALL_CHARS = 30_000
/** A local model reads at most 8,192 tokens in all. */
export const SHOW_ALL_CHARS_LOCAL = 12_000

type Group = ToolGroup | 'team' | 'chat'

// 'chat': show and ask_user (decisions §108), two short descriptions an agent must know of.
const CORE: Group[] = ['files', 'shell', 'web', 'documents', 'memory', 'artifacts', 'chat']
const CORE_LOCAL: Group[] = ['files', 'web', 'documents']
/** The team tools every manager needs; making agents and add-ons are found when wanted. */
// Titan also always sees the tool that hands the whole chat to a specialist (decisions §102.3).
// The task's board (decisions §109, batch 5) is always at hand for a part and its manager.
const CORE_TOOLS = ['agent_delegate', 'agent_hand_over', 'agent_post', 'agent_board']

/** A whole group is added at once up to this size; a bigger one is added by tool name. */
const GROUP_CHARS = 10_000
const GROUP_CHARS_LOCAL = 4_000
/** Connectors can bring hundreds of tools: at most this many are named or added at once. */
const MAX_NAMED = 40
const MAX_FOUND = 8

/** What the user's words say a group will be needed for, in English and Romanian (without accents). */
const WORDS: Partial<Record<Group, RegExp>> = {
  browser:
    /\b(browser|google|bing|click|log ?in|sign in|fill (in|out)|web ?form|screenshot|navigheaz|completeaz)/i,
  computer:
    /\b(desktop apps?|computer use|use my (computer|pc|laptop|desktop)|(on|from|in) my (computer|pc|laptop|desktop)|pe (laptopul|calculatorul) meu|the [\w.-]+( [\w.-]+)? app|excel|word|outlook|powerpoint|notepad|sage|saga|winmentor|quickbooks|sap|on my screen|pe ecran|aplicatia de pe)\b/i,
  code: /\b(code|coding|git|commit|branch|pull request|repo|repository|bug|refactor|cod sursa)\b/i,
  apps: /\b(apps?|sidebar|prototype|website|landing page|aplicati\w*|site)\b/i,
  servers: /\b(servers?|ssh|serverul\w*)\b/i,
  speech: /\b(speak|voice|aloud|transcri\w*|dictat\w*|audio|mp3|vorbe\w*|voce\w*)\b/i,
  media:
    /\b(images?|pictures?|photos?|logo|illustration|video|imagin\w*|poz[ae]|pozele|fotografi\w*)\b/i,
  sites: /\b(seo|qa|accessibility|audit|site check|broken links?|page ?speed)\b/i,
  automation:
    /\b(every (day|week|month|morning|evening|hour|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekday)|each (day|week|month|monday|morning)|daily|weekly|monthly|schedule\w*|remind\w*|watch|monitor|record(ing)?|automat(e[ds]?|ing|ions?|izat\w*|izeaz\w*|izar\w*)|recurring|every \d+ (minutes|hours|days)|whenever|when (a|an|the) new|zilnic|saptamanal|lunar|in fiecare|urmareste|programeaza)\b/i
}

/**
 * A browser installed on the laptop, named in the user's words (decisions §99): their own
 * app with their own sign-ins, used through computer use. "Edge", "Brave" and "Opera" are
 * also plain words, so they count only next to a word that makes them the app.
 */
const INSTALLED_BROWSER =
  /\b(microsoft edge|msedge|google chrome|chrome|firefox)\b|\b(edge|brave|opera) (browser|window|tab)\b|\b(open|launch|start|use|using|in|on|with|deschide|porneste|foloseste) (my |the )?(edge|brave|opera)\b/i

/** The user asks for Titan's own browser (the browser tools), in so many words. */
const OWN_BROWSER =
  /\b(titan['’]?s? (own )?browser|your (own )?browser|built[- ]?in browser|browser tools?|playwright|browserul (lui )?titan|browserul tau)\b/i

/** Whether these words name a browser installed on the laptop. */
export function namesInstalledBrowser(text: string): boolean {
  return INSTALLED_BROWSER.test(plain(text))
}

/** Whether these words ask for Titan's own browser. */
export function asksOwnBrowser(text: string): boolean {
  return OWN_BROWSER.test(plain(text))
}

/** The tool's spec as the model gets it: the full schema of connector tools, our own otherwise. */
export function specFor(tool: AnyTool): ToolSpec {
  if (tool.rawSchema)
    return {
      name: tool.name,
      description: tool.description,
      params: tool.rawSchema as unknown as ParamSchema
    }
  const properties: ParamSchema['properties'] = {}
  for (const [name, prop] of Object.entries(tool.params.properties)) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { unchecked, ...rest } = prop
    properties[name] = rest
  }
  return { name: tool.name, description: tool.description, params: { ...tool.params, properties } }
}

const sizeOf = (tool: AnyTool): number => JSON.stringify(specFor(tool)).length
const sum = (tools: AnyTool[]): number => tools.reduce((total, t) => total + sizeOf(t), 0)

/** Lowercase, without accents: "Aplicații" and "aplicatii" are the same word. */
function plain(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export interface ToolChoice {
  /** Everything is shown: there is no `tools_find`. */
  all: boolean
  /** The specs for the next step, after these messages. */
  specs(messages: ChatMessage[]): ToolSpec[]
  /** Answer a `tools_find` call. It adds nothing the agent may not use. */
  find(input: Record<string, unknown>): { output: string; names: string[] }
}

export function createToolChoice(
  offered: AnyTool[],
  options: {
    local: boolean
    /**
     * A desktop task (decisions §99): started with the talk key, so it is about the user's
     * own apps. The computer tools are always shown, and Titan's own browser is not, unless
     * the user's words ask for it.
     */
    desktop?: boolean
    /**
     * Tools this agent is shown from its first step, by name: the ones its everyday job
     * always uses, so it need not ask for them one call at a time (the Video maker asked
     * three times in the paid run of 30 Dec 2026, decisions §117.1).
     */
    first?: string[]
  }
): ToolChoice {
  const limit = options.local ? SHOW_ALL_CHARS_LOCAL : SHOW_ALL_CHARS
  const groupChars = options.local ? GROUP_CHARS_LOCAL : GROUP_CHARS
  const all = sum(offered) <= limit

  const groups = new Map<Group, AnyTool[]>()
  for (const tool of offered) {
    const group = toolGroup(tool)
    groups.set(group, [...(groups.get(group) ?? []), tool])
  }
  const byName = new Map(offered.map((t) => [t.name, t]))
  const coreGroups = options.local ? CORE_LOCAL : CORE
  const core = offered.filter(
    (t) =>
      coreGroups.includes(toolGroup(t)) ||
      CORE_TOOLS.includes(t.name) ||
      (!options.local && (options.first ?? []).includes(t.name))
  )
  const coreNames = new Set(core.map((t) => t.name))

  const label = (group: Group): string =>
    group === 'team'
      ? 'Making agents and add-ons'
      : group === 'chat'
        ? 'Showing and asking in the chat'
        : (TOOL_GROUPS.find((g) => g.id === group)?.label ?? group)

  const directory = [...groups]
    .filter(([group]) => !(options.desktop && group === 'browser'))
    .map(([group, tools]) => ({ group, names: tools.map((t) => t.name) }))
    .map(({ group, names }) => ({ group, names: names.filter((n) => !coreNames.has(n)) }))
    .filter(({ names }) => names.length)
    .map(({ group, names }) => {
      const more = names.length - MAX_NAMED
      return `- ${group} (${label(group)}): ${names.slice(0, MAX_NAMED).join(', ')}${more > 0 ? `, and ${more} more` : ''}`
    })

  const findSpec: ToolSpec = {
    name: FIND_TOOL,
    description: [
      'Get more of your tools. Only the everyday ones are shown to you; these exist too, and you may use them once you have asked for them here:',
      ...directory,
      'Ask for the tools you need by name or by group, or describe what you need. They are ready from your next step. Never tell the user you cannot do something before looking here.'
    ].join('\n'),
    params: {
      type: 'object',
      properties: {
        tools: {
          type: 'array',
          description:
            'Tool names or group names from the list, e.g. ["browser", "schedule_create"]'
        },
        about: { type: 'string', description: 'Or: what you need to do, in a few English words' }
      },
      required: []
    } as ParamSchema
  }

  function groupOf(name: string): AnyTool[] | null {
    return groups.get(name as Group) ?? null
  }

  function find(input: Record<string, unknown>): { output: string; names: string[] } {
    const names: string[] = []
    const notes: string[] = []
    const add = (tool: AnyTool): void => {
      if (!names.includes(tool.name)) names.push(tool.name)
    }
    const asked = (Array.isArray(input.tools) ? input.tools : [input.tools])
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.trim())
      .slice(0, MAX_NAMED)
    for (const name of asked) {
      const tool = byName.get(name)
      const group = groupOf(name.toLowerCase())
      if (tool) add(tool)
      else if (group && (sum(group) <= groupChars * 2 || group.length === 1)) group.forEach(add)
      else if (group)
        notes.push(
          `${name} has ${group.length} tools, too many at once. Ask for the ones you need by name: ${group
            .slice(0, MAX_NAMED)
            .map((t) => t.name)
            .join(', ')}${group.length > MAX_NAMED ? ', or use "about"' : ''}.`
        )
      else notes.push(`You have no tool or group called "${name.slice(0, 60)}".`)
    }
    const about = typeof input.about === 'string' ? plain(input.about) : ''
    const words = [...new Set(about.split(/[^a-z0-9]+/).filter((w) => w.length > 2))]
    if (words.length) {
      const scored = offered
        .map((tool) => {
          const name = plain(tool.name)
          const text = plain(`${tool.description} ${label(toolGroup(tool))}`)
          const score = words.reduce(
            (total, w) => total + (name.includes(w) ? 3 : 0) + (text.includes(w) ? 1 : 0),
            0
          )
          return { tool, score }
        })
        .filter((s) => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_FOUND)
      scored.forEach((s) => add(s.tool))
    }
    if (!names.length && !notes.length)
      notes.push('Nothing matched. Name a tool or a group from the list.')
    // Titan's own browser is not offered in a desktop task: only the user's words bring it.
    if (options.desktop) {
      const before = names.length
      for (const name of [...names])
        if (toolGroup(byName.get(name)!) === 'browser') names.splice(names.indexOf(name), 1)
      if (names.length < before)
        notes.push(
          "Titan's own browser is not used in this task: the user spoke it at their laptop, so a browser means the one installed there, through computer use (computer_apps, computer_plan)."
        )
    }
    const lines = names.length
      ? [`Ready to use from your next step: ${names.join(', ')}.`, ...notes]
      : notes
    return { output: lines.join('\n'), names }
  }

  function loaded(messages: ChatMessage[]): AnyTool[] {
    const out = [...core]
    const have = new Set(coreNames)
    const add = (tool: AnyTool | undefined): void => {
      if (!tool || have.has(tool.name)) return
      have.add(tool.name)
      out.push(tool)
    }
    // A desktop task has the computer tools from its first step, whatever its words.
    if (options.desktop) groups.get('computer')?.forEach(add)
    for (const message of messages) {
      if (message.role === 'user') {
        const text = plain(message.text)
        // A browser the user names is their installed app (decisions §99): the computer
        // tools are shown, and these words don't bring Titan's own browser.
        const installed = INSTALLED_BROWSER.test(text)
        const own = OWN_BROWSER.test(text)
        for (const [group, words] of Object.entries(WORDS) as [Group, RegExp][]) {
          const tools = groups.get(group)
          if (!tools) continue
          const wanted =
            group === 'browser'
              ? own || (!options.desktop && !installed && words.test(text))
              : group === 'computer'
                ? installed || words.test(text)
                : words.test(text)
          // The computer tools are shown whole: the user named a desktop app.
          const fits = sum(tools) <= groupChars || (group === 'computer' && !options.local)
          if (wanted && fits) tools.forEach(add)
        }
      } else if (message.role === 'assistant') {
        for (const call of message.toolCalls ?? []) {
          if (call.name === FIND_TOOL) find(call.input).names.forEach((n) => add(byName.get(n)))
          // A tool it called without being shown it: it stays, so the conversation stays valid.
          else add(byName.get(call.name))
        }
      }
    }
    return out
  }

  /** In a desktop task: Titan's own browser, unless the user asked for it or it was already used. */
  function withoutBrowser(tools: AnyTool[], messages: ChatMessage[]): AnyTool[] {
    if (!options.desktop) return tools
    if (messages.some((m) => m.role === 'user' && OWN_BROWSER.test(plain(m.text)))) return tools
    const called = new Set(
      messages.flatMap((m) =>
        m.role === 'assistant' ? (m.toolCalls ?? []).map((c) => c.name) : []
      )
    )
    return tools.filter((t) => toolGroup(t) !== 'browser' || called.has(t.name))
  }

  return {
    all,
    specs: (messages) =>
      all
        ? withoutBrowser(offered, messages).map(specFor)
        : [findSpec, ...withoutBrowser(loaded(messages), messages).map(specFor)],
    find
  }
}
