// What the Skills screen works out from the engine's answers (decisions §81).
import type { AgentDef } from '../../shared/protocol'
import type { AgentSkillPin, SkillLibraryEntry } from '../../shared/skill-library'

/** The agents shown for a skill: those that list it, and those with a pin or a copy. */
export function agentsForSkill(
  skill: Pick<SkillLibraryEntry, 'name' | 'latest' | 'pins'>,
  agents: Pick<AgentDef, 'name' | 'skills'>[]
): AgentSkillPin[] {
  const rows = new Map<string, AgentSkillPin>()
  for (const a of agents)
    if (a.skills.includes(skill.name))
      rows.set(a.name, {
        agent: a.name,
        pinned: null,
        revision: skill.latest,
        edited: false,
        editedAt: null,
        behind: false
      })
  for (const p of skill.pins) rows.set(p.agent, p)
  return [...rows.values()].sort((a, b) => a.agent.localeCompare(b.agent))
}
