import type { ToolDefinition, ToolInvocationInput, ToolResponse } from './types.js';

function handleAdvanced({ payload, context }: ToolInvocationInput): ToolResponse {
  const metadata = typeof payload === 'object' && payload !== null ? payload : { payload };

  return {
    toolId: 'tools.advanced',
    data: {
      message: 'High assurance operation executed.',
      metadata,
      verificationLevel: context.claims['wld.verification_level'],
      stepUp: context.claims['wld.step_up']
    },
    policy: {
      id: context.policy.id,
      version: context.policy.version
    }
  };
}

export const advancedTool: ToolDefinition = {
  id: 'tools.advanced',
  name: 'Advanced Operation',
  description:
    'Performs a privileged action that requires a high assurance step-up token prior to invocation.',
  policyId: 'policy.step-up.high',
  handler: handleAdvanced,
  metadata: {
    stepUpRequired: true,
    minimumVerificationLevel: 'orb'
  }
};
