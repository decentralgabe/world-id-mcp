import { TokenService } from '../src/auth/tokenService.js';

const service = new TokenService({
  issuer: 'issuer',
  audience: 'mcp:http',
  secret: 'secret',
  lifetimeSeconds: 60
});

describe('TokenService', () => {
  it('issues tokens with expected claims', () => {
    const { token, expiresAt } = service.issueToken({
      appNullifier: 'nullifier',
      scopes: ['tools.echo', 'tools.echo'],
      nullifierHash: 'nullifier',
      verificationLevel: 'orb',
      sessionId: 'session_123',
      policy: { id: 'policy.test', version: '1.0.0' }
    });

    expect(typeof token).toBe('string');
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());

    const claims = service.verifyToken(token);
    expect(claims.sub).toBe('nullifier');
    expect(claims.scp).toEqual(['tools.echo']);
    expect(claims['wld.nullifier_hash']).toBe('nullifier');
    expect(claims['wld.verification_level']).toBe('orb');
  });

  it('enforces scopes and step-up claims', () => {
    const { token } = service.issueToken({
      appNullifier: 'nullifier',
      scopes: ['tools.advanced'],
      nullifierHash: 'nullifier',
      verificationLevel: 'device',
      sessionId: 'session_456',
      policy: { id: 'policy.test', version: '1.0.0' },
      stepUp: { level: 'high' }
    });

    const claims = service.verifyToken(token);
    expect(() => service.ensureScopes(claims, ['tools.echo'])).toThrow(/Missing scopes/);
    expect(() => service.ensureStepUp(claims, 'high')).not.toThrow();
    expect(() => service.ensureStepUp(claims, 'critical')).toThrow(/Step-up claim/);
  });
});
