export type VerificationLevel = 'device' | 'orb' | 'unknown';

export interface WorldIdProof {
  projectId: string;
  nullifierHash: string;
  merkleRoot: string;
  signal: string;
  proof: string;
  verificationLevel: VerificationLevel;
  actionId?: string;
}

export interface WorldIdVerificationResult {
  nullifierHash: string;
  verificationLevel: VerificationLevel;
  status: 'success';
  deviceType?: string;
  credentialType?: string;
}
