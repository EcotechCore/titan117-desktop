// What the chat's model menu lists (decisions §102.1). Pure, so it's tested
// (test/chat-choices.test.ts); the menu itself is ModelMenu in ChatControls.tsx.
import type { CloudModel, LocalModel, OwnKeyModel } from '../../shared/protocol'
import { CLOUD_MODEL_PREFIX, LOCAL_MODEL_PREFIX } from '../../shared/protocol'
import { shortModelName, vendorOf, type ModelVendor } from '../../shared/model-vendors'

export interface ModelChoice {
  id: string
  name: string
  vendor: ModelVendor
  tag: string
  group: 'laptop' | 'keys' | 'cloud'
}

export const MODEL_GROUPS: { id: ModelChoice['group']; title: string }[] = [
  { id: 'laptop', title: 'On this laptop' },
  { id: 'keys', title: 'With your own keys' },
  { id: 'cloud', title: 'Cloud' }
]

/** At most this many cloud models are listed at once; typing finds the rest. */
export const CLOUD_SHOWN = 30

/** Every model the chat can use now, in menu order. Pure, so it's tested. */
export function modelChoices(
  ready: LocalModel[],
  own: OwnKeyModel[],
  cloud: CloudModel[],
  cloudKey: boolean
): ModelChoice[] {
  return [
    ...ready.map((m): ModelChoice => {
      const id = LOCAL_MODEL_PREFIX + m.id
      return { id, name: m.name, vendor: vendorOf(id, m.name), tag: 'local', group: 'laptop' }
    }),
    ...own.map((m): ModelChoice => ({
      id: m.id,
      name: m.name,
      vendor: vendorOf(m.id, m.name),
      tag: 'your key',
      group: 'keys'
    })),
    ...(cloudKey ? cloud : []).map((m): ModelChoice => {
      const id = CLOUD_MODEL_PREFIX + m.id
      return {
        id,
        name: shortModelName(m.name),
        vendor: vendorOf(id, m.name),
        tag: '',
        group: 'cloud'
      }
    })
  ]
}

/** The choices a search leaves: every word must be in the model's name, company or id. */
export function filterModels(choices: ModelChoice[], query: string): ModelChoice[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return choices
  return choices.filter((c) => {
    const hay = `${c.name} ${c.vendor.name} ${c.id}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
