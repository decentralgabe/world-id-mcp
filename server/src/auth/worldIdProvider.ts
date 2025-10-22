import { z } from 'zod';
import type {
  WorldIdProof,
  WorldIdVerificationResult,
  VerificationLevel
} from '../types/worldId.js';

const responseSchema = z.object({
  success: z.boolean(),
  nullifier_hash: z.string().optional(),
  verification_level: z.string().optional(),
  device_type: z.string().optional(),
  credential_type: z.string().optional(),
  code: z.string().optional(),
  detail: z.union([z.string(), z.record(z.any())]).optional()
});

export class WorldIdVerificationError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'WorldIdVerificationError';
  }
}

export interface WorldIdProviderOptions {
  apiUrl: string;
  projectId: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

export class WorldIdProvider {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: WorldIdProviderOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async verifyProof(proof: WorldIdProof): Promise<WorldIdVerificationResult> {
    if (proof.projectId !== this.options.projectId) {
      throw new WorldIdVerificationError(
        `Proof projectId ${proof.projectId} does not match configured project ${this.options.projectId}`
      );
    }

    const endpoint = `${this.options.apiUrl.replace(/\/$/, '')}/verify/${proof.projectId}`;
    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : {})
      },
      body: JSON.stringify({
        nullifier_hash: proof.nullifierHash,
        merkle_root: proof.merkleRoot,
        proof: proof.proof,
        signal: proof.signal,
        verification_level: proof.verificationLevel,
        action_id: proof.actionId
      })
    });

    if (!response.ok) {
      throw new WorldIdVerificationError(`World ID verification failed with status ${response.status}`, response.status);
    }

    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success || !parsed.data.success) {
      const message = parsed.success
        ? `World ID verification rejected: ${JSON.stringify(parsed.data.detail ?? parsed.data)}`
        : `World ID verification payload invalid: ${parsed.error.message}`;
      throw new WorldIdVerificationError(message, response.status);
    }

    const verificationLevel = mapVerificationLevel(parsed.data.verification_level);

    return {
      status: 'success',
      nullifierHash: parsed.data.nullifier_hash ?? proof.nullifierHash,
      verificationLevel,
      deviceType: parsed.data.device_type,
      credentialType: parsed.data.credential_type
    };
  }
}

function mapVerificationLevel(level?: string | null): VerificationLevel {
  if (!level) return 'unknown';
  if (level.toLowerCase() === 'orb') return 'orb';
  if (level.toLowerCase() === 'device') return 'device';
  return 'unknown';
}
