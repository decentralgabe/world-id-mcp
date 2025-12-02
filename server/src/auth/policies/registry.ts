import type { PolicyDefinition, PolicyRegistry } from './types.js';

export function buildPolicyRegistry(policyVersion: string): PolicyRegistry {
  const policies: Record<string, PolicyDefinition> = {
    'policy.session.baseline': {
      id: 'policy.session.baseline',
      version: policyVersion,
      name: 'Baseline Session Policy',
      description:
        'Allows access to low-risk tools after a successful baseline World ID verification.',
      scopes: ['tools.echo'],
      stepUpLevel: 'device'
    },
    'policy.step-up.document': {
      id: 'policy.step-up.document',
      version: policyVersion,
      name: 'Document Assurance Policy',
      description:
        'Requires a document-level step-up verification before invoking privileged tools.',
      scopes: ['tools.advanced'],
      stepUpLevel: 'document'
    },
    'policy.step-up.orb': {
      id: 'policy.step-up.orb',
      version: policyVersion,
      name: 'Orb Assurance Policy',
      description:
        'Requires orb-level step-up verification for the highest assurance operations.',
      scopes: ['tools.advanced.orb'],
      stepUpLevel: 'orb'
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
