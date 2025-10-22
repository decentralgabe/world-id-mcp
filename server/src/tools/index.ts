import type { PolicyRegistry } from '../auth/policies/types.js';
import { echoTool } from './echoTool.js';
import { advancedTool } from './advancedTool.js';
import type { ToolDefinition, ToolInvocationInput, ToolResponse } from './types.js';

export interface ToolRegistry {
  getTool(toolId: string): ToolDefinition | undefined;
  listTools(): ToolDefinition[];
  invoke(toolId: string, input: ToolInvocationInput): Promise<ToolResponse>;
}

const definitions: ToolDefinition[] = [echoTool, advancedTool];

export function buildToolRegistry(): ToolRegistry {
  const map = new Map<string, ToolDefinition>();
  for (const def of definitions) {
    map.set(def.id, def);
  }

  return {
    getTool(toolId: string) {
      return map.get(toolId);
    },
    listTools() {
      return Array.from(map.values());
    },
    async invoke(toolId: string, input: ToolInvocationInput) {
      const tool = map.get(toolId);
      if (!tool) {
        throw new Error(`Unknown tool: ${toolId}`);
      }
      return tool.handler(input);
    }
  };
}

export function describeTool(tool: ToolDefinition, policies: PolicyRegistry) {
  const policy = policies.getPolicy(tool.policyId);
  return {
    id: tool.id,
    name: tool.name,
    description: tool.description,
    policy: policy
      ? {
          id: policy.id,
          version: policy.version,
          stepUpLevel: policy.stepUpLevel,
          scopes: policy.scopes
        }
      : undefined,
    metadata: tool.metadata ?? {}
  };
}
