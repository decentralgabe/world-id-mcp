import type { ToolDefinition, ToolInvocationInput, ToolResponse } from './types.js';

function handleEcho({ payload, context }: ToolInvocationInput): ToolResponse {
  return {
    toolId: 'tools.echo',
    data: {
      echoed: payload,
      subject: context.claims.sub,
      verificationLevel: context.claims['wld.verification_level']
    },
    policy: {
      id: context.policy.id,
      version: context.policy.version
    }
  };
}

export const echoTool: ToolDefinition = {
  id: 'tools.echo',
  name: 'Echo',
  description: 'Returns the payload sent by the caller. Useful for transport diagnostics.',
  policyId: 'policy.session.baseline',
  handler: handleEcho
};
