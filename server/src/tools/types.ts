import type { PolicyDefinition } from '../auth/policies/types.js';
import type { TokenClaims } from '../auth/tokenService.js';

export interface ToolInvocationContext {
  claims: TokenClaims;
  policy: PolicyDefinition;
}

export interface ToolInvocationInput {
  payload: unknown;
  context: ToolInvocationContext;
}

export interface ToolResponse {
  toolId: string;
  data: unknown;
  policy: {
    id: string;
    version: string;
  };
}

export type ToolHandler = (input: ToolInvocationInput) => Promise<ToolResponse> | ToolResponse;

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  policyId: string;
  handler: ToolHandler;
  metadata?: Record<string, unknown>;
}
