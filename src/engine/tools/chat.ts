/**
 * What an agent shows and asks in the chat (decisions §108.5, §108.6). `show` draws data
 * the agent already has as a table, a chart, a diagram or a to-do list: the chat's own
 * components, filled with checked data, never HTML. `ask_user` asks one question with
 * options and waits; waiting costs nothing, and an answer is never an approval.
 */
import { SHOW_KINDS, checkQuestion, checkShow } from '../../shared/chat-parts'
import { PermissionError } from '../lib/folders'
import { defineTool } from './lib/define-tool'

export const show = defineTool<Record<string, unknown>>({
  name: 'show',
  description:
    'Show data you already have as a visual in the chat, in place of a wall of text. kind "table": columns (a list of names) and rows (a list of lists). kind "chart": type ("bar", "line", "area" or "pie"), labels, series ([{"name", "values": [numbers]}]) and an optional unit. kind "diagram": source (Mermaid text). kind "todo": items ([{"text", "done"}]), your plan for this task; call it again with the same items as they get done. For anything long, or to keep, edit or share, make an artifact instead.',
  params: {
    type: 'object',
    properties: {
      kind: { type: 'string', description: 'What to show', enum: [...SHOW_KINDS] },
      title: { type: 'string', description: 'A short title' },
      columns: { type: 'array', description: 'table: the column names' },
      rows: { type: 'array', description: 'table: the rows, one value per column' },
      type: { type: 'string', description: 'chart: bar, line, area or pie' },
      labels: { type: 'array', description: 'chart: the labels along the axis' },
      series: { type: 'array', description: 'chart: [{"name", "values": [numbers]}]' },
      unit: { type: 'string', description: 'chart: a short unit, e.g. $ or %' },
      source: { type: 'string', description: 'diagram: Mermaid text' },
      items: { type: 'array', description: 'todo: [{"text", "done"}]' }
    },
    required: ['kind']
  },
  risk: 'read',
  permissions: { chat: true },
  describe: (input) => `Show a ${String(input.kind ?? 'visual')} in the chat`,
  async run(input) {
    const checked = checkShow(input)
    if (!checked.ok)
      throw new PermissionError(
        `Not shown: ${checked.why} Say it in words instead, or fix the data.`
      )
    const shown = checked.value
    const what =
      shown.kind === 'table'
        ? `a table (${shown.columns.length} columns, ${shown.rows.length} rows)`
        : shown.kind === 'chart'
          ? `a ${shown.chart.type} chart (${shown.chart.labels.length} labels, ${shown.chart.series.length} series)`
          : shown.kind === 'diagram'
            ? 'a diagram'
            : `a to-do list (${shown.items.filter((i) => i.done).length} of ${shown.items.length} done)`
    return {
      output: `The chat now shows ${what}. Do not repeat its contents in your answer.`,
      summary: `Showed ${what}`
    }
  }
})

export const askUser = defineTool<Record<string, unknown>>({
  name: 'ask_user',
  description:
    'Ask the user one question with two to four options when you can’t go on without their choice: which of several things they mean, or which way they prefer. The chat shows the options and waits for them; they can also write their own answer. Do not use it for permission (actions that need it ask by themselves), for things you can find out with your tools, or for passwords and codes.',
  params: {
    type: 'object',
    properties: {
      question: { type: 'string', description: 'The question, in one sentence' },
      options: { type: 'array', description: 'Two to four short options' },
      multi: { type: 'boolean', description: 'True when several options may be chosen' }
    },
    required: ['question', 'options']
  },
  risk: 'read',
  permissions: { chat: true },
  laptopOnly: true,
  describe: (input) => `Ask you: ${String(input.question ?? '').slice(0, 120)}`,
  async run(input, ctx) {
    const checked = checkQuestion(input)
    if (!checked.ok) throw new PermissionError(`Not asked: ${checked.why}`)
    const choice = await ctx.askQuestion(checked.value)
    if (!choice)
      return {
        output:
          'The user skipped the question. Go on with your best judgement and say what you assumed, or stop if you can’t.',
        summary: `Asked: ${checked.value.text} · skipped`
      }
    const said = [
      ...choice.picked.map((p) => `"${p}"`),
      ...(choice.other ? [`in their own words: "${choice.other}"`] : [])
    ].join(', ')
    return {
      output: `The user answered: ${said}. This answers the question only; it is not permission for any action.`,
      summary: `Asked: ${checked.value.text} · ${said}`
    }
  }
})

export const chatTools = [show, askUser]
