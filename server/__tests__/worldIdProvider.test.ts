import { WorldIdProvider, WorldIdVerificationError } from '../src/auth/worldIdProvider.js';
import type { WorldIdProof } from '../src/types/worldId.js';

const proof: WorldIdProof = {
  appId: 'app_123',
  actionId: 'test-action',
  nullifierHash: 'nullifier',
  merkleRoot: 'root',
  signal: 'signal',
  proof: 'proof',
  verificationLevel: 'orb'
};

describe('WorldIdProvider', () => {
  it('throws when verification fails', async () => {
    const provider = new WorldIdProvider({
      apiUrl: 'https://example.com',
      appId: 'app_123',
      fetchImpl: async () =>
        new Response(JSON.stringify({ success: false, detail: 'invalid proof' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }) as Response
    });

    await expect(provider.verifyProof(proof)).rejects.toThrow(WorldIdVerificationError);
  });

  it('passes through verification result', async () => {
    const provider = new WorldIdProvider({
      apiUrl: 'https://example.com',
      appId: 'app_123',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            success: true,
            nullifier_hash: 'nullifier',
            verification_level: 'orb'
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          }
        ) as Response
    });

    await expect(provider.verifyProof(proof)).resolves.toEqual(
      expect.objectContaining({
        nullifierHash: 'nullifier',
        verificationLevel: 'orb'
      })
    );
  });
});
