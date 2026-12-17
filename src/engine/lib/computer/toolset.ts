/**
 * Claude's own computer toolset (decisions §89.7), for a task that runs on the
 * user's Anthropic key. Claude is trained on these calls, so it is offered
 * `computer_toolset_20260801` in place of our own action tools, and each call
 * it makes is turned into the matching call of ours here. Nothing runs here:
 * the call that comes out goes through the permission layer like any other,
 * to the same checked functions (`tools/computer`).
 *
 * The shapes are Anthropic's, from the computer use tool's documentation:
 * the entry has no name and no screen size, needs no beta header, a call's
 * `name` is the member and its `input` holds only that member's parameters,
 * and points are pixels of the last full screenshot.
 */
import type { ToolCall } from '../../../shared/protocol'

export const COMPUTER_TOOLSET = 'computer_toolset_20260801'
/** The `toolset_name` on Claude's calls, echoed on each result. */
export const TOOLSET_NAME = 'computer'

/** Our tools the toolset stands in for: they aren't offered beside it. */
export const TOOLSET_REPLACES: ReadonlySet<string> = new Set([
  'computer_screenshot',
  'computer_click',
  'computer_type',
  'computer_key',
  'computer_scroll',
  'computer_drag',
  'computer_wait'
])

/**
 * Members with no checked function behind them: Claude isn't offered these.
 * Moving the pointer and holding a mouse button or a key on their own would be
 * input that no rule looks at, and zoom needs a second kind of picture.
 */
export const TOOLSET_OFF = [
  'zoom',
  'mouse_move',
  'left_mouse_down',
  'left_mouse_up',
  'cursor_position',
  'hold_key'
] as const

/** What a later action in the same turn is answered with (Anthropic's wording). */
export const NOT_EXECUTED = 'Not executed: an earlier computer action in this turn failed.'

/** The models that take the toolset on the Claude API. Older ones keep our own tools. */
export function acceptsToolset(model: string): boolean {
  return /^claude-(?:(?:fable|mythos|opus|sonnet)-5|haiku-5-5)(?:-|$)/.test(model)
}

const CLICKS: Record<string, { button?: 'right' | 'middle'; clicks?: number }> = {
  left_click: {},
  right_click: { button: 'right' },
  middle_click: { button: 'middle' },
  double_click: { clicks: 2 },
  triple_click: { clicks: 3 }
}

function point(value: unknown, x: string, y: string): Record<string, unknown> {
  return Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number'
    ? { [x]: value[0], [y]: value[1] }
    : {}
}

/** Only what was given: our tools say what is missing in their own words. */
function given(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined && value !== null)
  )
}

/**
 * One of Claude's toolset calls as a call of ours. A member we don't offer
 * comes out under a name no tool has, so it is refused and never run.
 */
export function fromToolset(
  member: string,
  input: Record<string, unknown>
): Pick<ToolCall, 'name' | 'input'> {
  const click = CLICKS[member]
  if (click)
    return {
      name: 'computer_click',
      input: given({ ...point(input['coordinate'], 'x', 'y'), ...click, hold: input['text'] })
    }
  switch (member) {
    case 'screenshot':
      return { name: 'computer_screenshot', input: {} }
    case 'left_click_drag':
      return {
        name: 'computer_drag',
        input: given({
          ...point(input['start_coordinate'], 'from_x', 'from_y'),
          ...point(input['coordinate'], 'to_x', 'to_y'),
          hold: input['text']
        })
      }
    case 'scroll':
      return {
        name: 'computer_scroll',
        input: given({
          ...point(input['coordinate'], 'x', 'y'),
          direction: input['scroll_direction'],
          amount: input['scroll_amount'],
          hold: input['text']
        })
      }
    case 'type':
      return { name: 'computer_type', input: given({ text: input['text'] }) }
    case 'key':
      return {
        name: 'computer_key',
        input: given({ keys: input['text'], repeat: input['repeat'] })
      }
    case 'wait':
      return { name: 'computer_wait', input: given({ seconds: input['duration'] }) }
    default:
      return { name: `computer_${member}`, input }
  }
}
