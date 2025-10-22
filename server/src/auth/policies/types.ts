export interface PolicyDefinition {
  id: string;
  version: string;
  name: string;
  description: string;
  scopes: string[];
  stepUpLevel?: string;
}

export interface PolicyRegistry {
  getPolicy(id: string): PolicyDefinition | undefined;
  listPolicies(): PolicyDefinition[];
}
