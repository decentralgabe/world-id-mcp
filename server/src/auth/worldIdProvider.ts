import { z } from 'zod';
import { createRequire } from 'module';
const { keccak_256 } = createRequire(import.meta.url)('js-sha3');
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
  appId: string;
  actionId: string;
  fetchImpl?: typeof fetch;
}

export class WorldIdProvider {
  private readonly fetchImpl: typeof fetch;
  private readonly apiUrl = 'https://developer.worldcoin.org/api/v2';

  constructor(private readonly options: WorldIdProviderOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async verifyProof(proof: WorldIdProof): Promise<WorldIdVerificationResult> {
    if (proof.appId !== this.options.appId) {
      throw new WorldIdVerificationError(
        `Proof appId ${proof.appId} does not match configured project ${this.options.appId}`
      );
    }
    if (proof.actionId !== this.options.actionId) {
      throw new WorldIdVerificationError(
        `Proof actionId ${proof.actionId} does not match configured action ${this.options.actionId}`
      );
    }

    const endpoint = `${this.apiUrl}/verify/${proof.appId}`;
    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        nullifier_hash: proof.nullifierHash,
        merkle_root: proof.merkleRoot,
        proof: proof.proof,
        signal_hash: hashToField(proof.signal ?? '').digest,
        verification_level: proof.verificationLevel,
        action: proof.actionId
      })
    });

    if (!response.ok) {
      const body = await response.text();
      throw new WorldIdVerificationError(
        `World ID verification failed with status ${response.status}. Body: ${body.slice(0, 300)}`,
        response.status
      );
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
  const normalized = level.toLowerCase();
  if (normalized === 'orb') return 'orb';
  if (normalized === 'device') return 'device';
  if (normalized === 'secure_document') return 'secure_document';
  if (normalized === 'document') return 'document';
  return 'unknown';
}

function hashToField(input?: string | null): { digest: string } {
  const bytes = new TextEncoder().encode(input ?? '');
  const hex = keccak_256(bytes);
  const shifted = (BigInt('0x' + hex) >> 8n).toString(16).padStart(64, '0');
  return { digest: `0x${shifted}` };
}
