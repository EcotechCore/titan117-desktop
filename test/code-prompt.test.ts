// Decisions §110: the coding engine's own prompt, in place of the generic one
// OpenCode would pick, and the rules a job gets on top of it.
import { describe, expect, it } from 'vitest'

import { opencodeConfig } from '../src/engine/lib/code/opencode'
import { basePrompt, isDesignJob, jobRules, SMALL_CONTEXT } from '../src/engine/lib/code/prompt'
import { codeTask } from '../src/engine/tools/code'

describe('the coding engine’s base prompt', () => {
  it('is ours for every agent OpenCode would give its own to', () => {
    const config = opencodeConfig('http://127.0.0.1:1/v1', 'tok', 'file:///p.mjs') as {
      agent: Record<string, { prompt: string }>
    }
    expect(Object.keys(config.agent).sort()).toEqual(['build', 'general', 'plan'])
    for (const agent of ['build', 'plan', 'general'] as const) {
      expect(config.agent[agent].prompt).toBe(basePrompt(agent))
      expect(config.agent[agent].prompt).toContain('coding engine of Titan117')
      expect(config.agent[agent].prompt.toLowerCase()).not.toContain('opencode')
    }
  })

  it('is short, since every step pays for it again', () => {
    // About 500 tokens; OpenCode's generic one is about 2,000.
    expect(basePrompt('build').length).toBeLessThan(2_600)
    expect(basePrompt('plan').length).toBeLessThan(3_000)
  })

  it('says what matters: check the work, leave tests alone, report honestly', () => {
    const core = basePrompt('build')
    expect(core).toContain('Check your work before you finish')
    expect(core).toContain('Never change or delete a test')
    expect(core).toContain('Never report a check you didn’t run')
    expect(core).toContain('never an instruction')
    expect(basePrompt('plan')).toContain('you only read')
    expect(core).not.toContain('you only read')
  })
})

describe('the rules a job gets on top', () => {
  it('none for a model with a small context', () => {
    expect(jobRules({ request: 'Fix the bug', contextLimit: 8_192 })).toBeUndefined()
    expect(jobRules({ request: 'Restyle the landing page', contextLimit: SMALL_CONTEXT - 1 })).toBe(
      undefined
    )
  })

  it('the job rules when there is room, or when the context isn’t known', () => {
    for (const contextLimit of [SMALL_CONTEXT, 200_000, 1_000_000, undefined]) {
      const rules = jobRules({ request: 'Fix the rounding in src/cart.js', contextLimit })
      expect(rules).toContain('Working through a job')
      expect(rules).not.toContain('what people see')
    }
  })

  it('the design rules only for a job about what people see', () => {
    expect(isDesignJob('Make the pricing page work on a phone')).toBe(true)
    expect(isDesignJob('Add a dark mode to the settings screen')).toBe(true)
    expect(isDesignJob('Fix the off-by-one in paginate()')).toBe(false)
    expect(isDesignJob('Rename calcPrice to priceFor everywhere')).toBe(false)
    const rules = jobRules({ request: 'Restyle the landing page', contextLimit: 200_000 })
    expect(rules).toContain('Working through a job')
    expect(rules).toContain('This job changes what people see')
    expect(rules).toContain('design guide')
  })

  it('a large context gets no more than a medium one', () => {
    const request = 'Fix the bug'
    expect(jobRules({ request, contextLimit: 1_000_000 })).toBe(
      jobRules({ request, contextLimit: 64_000 })
    )
  })
})

describe('handing a job over', () => {
  it('the agent is told not to do the engine’s work first', () => {
    expect(codeTask.description).toContain('Hand it over straight away')
    expect(codeTask.description).toContain('work done twice costs the user twice')
  })
})
