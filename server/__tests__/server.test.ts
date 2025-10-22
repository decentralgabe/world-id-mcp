import request from 'supertest';
import { createApp } from '../src/server.js';
import { TokenService } from '../src/auth/tokenService.js';
import type { EnvironmentConfig } from '../src/config/environment.js';
import type { WorldIdVerificationResult } from '../src/types/worldId.js';
import { AuditLogger } from '../src/logging/auditLogger.js';

const config: EnvironmentConfig = {
  port: 0,
  worldId: { apiUrl: 'https://example.com', appId: 'app_123' },
  token: {
    issuer: 'issuer',
    audience: 'mcp:http',
    secret: 'secret',
    lifetimeSeconds: 120
  }
};

describe('MCP server', () => {
  const baseProof = {
    appId: 'app_123',
    nullifierHash: 'nullifier',
    merkleRoot: 'root',
    signal: 'signal',
    proof: 'proof',
    verificationLevel: 'orb'
  };

  const successfulVerification: WorldIdVerificationResult = {
    status: 'success',
    nullifierHash: 'nullifier',
    verificationLevel: 'orb'
  };

  function buildServer(overrides?: {
    verifyProof?: () => Promise<WorldIdVerificationResult>;
  }) {
    const worldIdProvider = {
      verifyProof: jest.fn().mockImplementation(
        overrides?.verifyProof ?? (() => Promise.resolve(successfulVerification))
      )
    } as any;

    const tokenService = new TokenService(config.token);
    const auditLogger = new AuditLogger();
    const { app } = createApp({ config, worldIdProvider, tokenService, auditLogger });

    return { app, auditLogger, worldIdProvider, tokenService };
  }

  it('creates session tokens after proof verification', async () => {
    const { app, worldIdProvider } = buildServer();

    const response = await request(app)
      .post('/mcp/session')
      .send({
        proof: baseProof,
        requestedScopes: ['tools.echo'],
        handoffId: 'handoff-1'
      })
      .expect(200);

    expect(worldIdProvider.verifyProof).toHaveBeenCalled();
    expect(response.body.token).toBeDefined();
    expect(response.body.scopes).toEqual(['tools.echo']);
  });

  it('rejects session when verification fails', async () => {
    const { app } = buildServer({
      verifyProof: () => Promise.reject(new Error('invalid proof'))
    });

    const response = await request(app)
      .post('/mcp/session')
      .send({ proof: baseProof, requestedScopes: [] })
      .expect(400);

    expect(response.body.error).toMatch(/invalid proof/);
  });

  it('enforces scopes and step-up policies on tools', async () => {
    const { app, tokenService } = buildServer();

    const session = await request(app)
      .post('/mcp/session')
      .send({ proof: baseProof, requestedScopes: ['tools.echo'] })
      .expect(200);

    const sessionToken = session.body.token as string;

    await request(app)
      .post('/mcp/tools/tools.echo')
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({ message: 'hello' })
      .expect(200);

    const advancedTool = await request(app)
      .post('/mcp/tools/tools.advanced')
      .set('Authorization', `Bearer ${sessionToken}`)
      .send({})
      .expect(403);

    expect(advancedTool.body.error).toMatch(/Step-up/);

    const stepUp = await request(app)
      .post('/mcp/step-up')
      .send({
        proof: baseProof,
        requestedScopes: ['tools.advanced'],
        stepUpLevel: 'high',
        handoffId: 'handoff-2'
      })
      .expect(200);

    const stepUpToken = stepUp.body.token as string;
    const claims = tokenService.verifyToken(stepUpToken);
    expect(claims.scp).toContain('tools.advanced');

    await request(app)
      .post('/mcp/tools/tools.advanced')
      .set('Authorization', `Bearer ${stepUpToken}`)
      .send({})
      .expect(200);
  });
});
