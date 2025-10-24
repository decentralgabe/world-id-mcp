export type VerificationLevel = 'secure_document' | 'document' | 'device' | 'orb' | 'unknown';

export interface WorldIdProof {
  appId: string;
  actionId: string;
  nullifierHash: string;
  merkleRoot: string;
  signal?: string;
  proof: string;
  verificationLevel: VerificationLevel;
}

export interface WorldIdVerificationResult {
  nullifierHash: string;
  verificationLevel: VerificationLevel;
  status: 'success';
  deviceType?: string;
  credentialType?: string;
}
