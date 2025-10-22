import type { EnvironmentConfig } from './environment.js';
import type { PolicyDefinition, PolicyRegistry } from '../auth/policies/types.js';
import type { ToolRegistry } from '../tools/index.js';
import { describeTool } from '../tools/index.js';

export interface ProviderToolDescriptor {
  id: string;
  name: string;
  description: string;
  policy?: {
    id: string;
    version: string;
    stepUpLevel?: string;
    scopes: string[];
  };
  metadata: Record<string, unknown>;
}

export interface ProviderProfile {
  name: string;
  description: string;
  homepage?: string;
  contact?: {
    email?: string;
  };
  worldId: {
    projectId: string;
    apiBaseUrl: string;
  };
  policies: PolicyDefinition[];
  tools: ProviderToolDescriptor[];
}

export function buildProviderProfile(
  config: EnvironmentConfig,
  policies: PolicyRegistry,
  tools: ToolRegistry
): ProviderProfile {
  return {
    name: config.provider.name,
    description: config.provider.description,
    homepage: config.provider.homepage,
    contact: {
      email: config.provider.contactEmail
    },
    worldId: {
      projectId: config.worldcoin.projectId,
      apiBaseUrl: config.worldcoin.apiBaseUrl
    },
    policies: policies.listPolicies(),
    tools: tools.listTools().map((tool) => describeTool(tool, policies))
  };
}
