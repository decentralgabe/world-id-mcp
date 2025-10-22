import type { PolicyDefinition, PolicyRegistry } from './types.js';

export function buildPolicyRegistry(policyVersion: string): PolicyRegistry {
  const policies: Record<string, PolicyDefinition> = {
    'policy.session.baseline': {
      id: 'policy.session.baseline',
      version: policyVersion,
      name: 'Baseline Session Policy',
      description:
        'Allows access to low-risk tools after a successful baseline World ID verification.',
      scopes: ['tools.echo']
    },
    'policy.step-up.high': {
      id: 'policy.step-up.high',
      version: policyVersion,
      name: 'High Assurance Policy',
      description:
        'Requires a high trust step-up verification before invoking privileged tools.',
      scopes: ['tools.advanced'],
      stepUpLevel: 'high'
    }
  };

  return {
    getPolicy(id: string) {
      return policies[id];
    },
    listPolicies() {
      return Object.values(policies);
    }
  };
}
