/**
 * Every built-in tool. test/tool-denials.test.ts fails for any tool listed
 * here without a denial test (guardrails §4). Connector tools (MCP) join at
 * run time through the same registry, behind the same permission layer.
 */
import type { ToolDefinition } from './lib/define-tool'
import { browserTools } from './browser'
import { computerTools } from './computer'
import { fileTools } from './files'
import { memoryTools } from './memory'
import { runCode, runCommand } from './shell'
import { speechTools } from './speech'
import { webTools } from './web'
import { artifactTools } from './artifacts'
import { chatTools } from './chat'
import { documentTools } from './documents'
import { codeReview, codeTask, pageLook } from './code'
import { gitTools } from './git'
import { serverTools } from './servers'
import { appTools } from './apps'
import { sidebarTools } from './sidebar'
import { agentTools } from './agents'
import { mediaTools } from './media'
import { siteTools } from './sites'
import { automationTools } from './automation'
import { marketingTools } from './marketing'
import { mailTools } from './mail'
import { addonTools } from './addons'
import { moreAddonTools } from './addons-more'
import { securityTools } from './security'
import { securityActiveTools } from './security-active'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTool = ToolDefinition<any>

export const builtInTools: AnyTool[] = [
  ...fileTools,
  runCommand,
  runCode,
  ...webTools,
  ...browserTools,
  ...computerTools,
  ...artifactTools,
  ...chatTools,
  ...documentTools,
  codeTask,
  codeReview,
  pageLook,
  ...gitTools,
  ...serverTools,
  ...appTools,
  ...sidebarTools,
  ...memoryTools,
  ...speechTools,
  ...agentTools,
  ...mediaTools,
  ...siteTools,
  ...automationTools,
  ...marketingTools,
  ...mailTools,
  ...addonTools,
  ...moreAddonTools,
  ...securityTools,
  ...securityActiveTools
]

export interface ToolRegistry {
  get(name: string): AnyTool | undefined
  values(): AnyTool[]
}

/** A fixed set of tools, plus any that `extra` adds at run time (connectors). */
export function createRegistry(tools: AnyTool[], extra: () => AnyTool[] = () => []): ToolRegistry {
  const map = new Map<string, AnyTool>()
  for (const tool of tools) {
    if (map.has(tool.name)) throw new Error(`Two tools are called ${tool.name}.`)
    map.set(tool.name, tool)
  }
  return {
    get: (name) => map.get(name) ?? extra().find((t) => t.name === name),
    values: () => [...map.values(), ...extra().filter((t) => !map.has(t.name))]
  }
}
