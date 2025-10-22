import express from 'express';
import type { EnvironmentConfig } from './config/environment.js';
import { AuditLogger } from './logging/auditLogger.js';
import { WorldIdProvider } from './auth/worldIdProvider.js';
import { TokenService } from './auth/tokenService.js';
import type { WorldIdProof } from './types/worldId.js';
import { authorize } from './auth/authorization.js';

export interface ServerDependencies {
  config: EnvironmentConfig;
  worldIdProvider?: WorldIdProvider;
  tokenService?: TokenService;
  auditLogger?: AuditLogger;
}

function parseProof(body: unknown): WorldIdProof {
  const payload = body as Record<string, unknown>;
  const proof = payload?.proof as Record<string, unknown> | undefined;
  if (!proof) {
    throw new Error('Missing proof payload');
  }

  const requiredFields = ['nullifierHash', 'merkleRoot', 'signal', 'proof', 'verificationLevel'];
  for (const field of requiredFields) {
    if (typeof proof[field] !== 'string') {
      throw new Error(`Invalid proof field: ${field}`);
    }
  }

  const appId =
    typeof proof.appId === 'string'
      ? (proof.appId as string)
      : typeof payload.appId === 'string'
      ? (payload.appId as string)
      : undefined;

  if (!appId) {
    throw new Error('Missing appId for proof verification');
  }

  return {
    appId,
    nullifierHash: proof.nullifierHash as string,
    merkleRoot: proof.merkleRoot as string,
    signal: proof.signal as string,
    proof: proof.proof as string,
    verificationLevel: proof.verificationLevel as any,
    actionId: typeof proof.actionId === 'string' ? proof.actionId : undefined
  };
}

export function createApp(deps: ServerDependencies) {
  const worldIdProvider =
    deps.worldIdProvider ??
    new WorldIdProvider({
      apiUrl: deps.config.worldId.apiUrl,
      appId: deps.config.worldId.appId,
      apiKey: deps.config.worldId.apiKey
    });

  const tokenService =
    deps.tokenService ??
    new TokenService({
      issuer: deps.config.token.issuer,
      audience: deps.config.token.audience,
      secret: deps.config.token.secret,
      lifetimeSeconds: deps.config.token.lifetimeSeconds
    });

  const auditLogger = deps.auditLogger ?? new AuditLogger();

  const app = express();
  app.use(express.json());

  app.post('/mcp/session', async (req, res) => {
    try {
      const proof = parseProof(req.body);
      const verification = await worldIdProvider.verifyProof(proof);
      const scopes = Array.isArray(req.body?.requestedScopes)
        ? (req.body.requestedScopes as string[])
        : [];
      const { token, expiresAt } = tokenService.issueToken({
        appNullifier: verification.nullifierHash,
        scopes,
        nullifierHash: verification.nullifierHash,
        verificationLevel: verification.verificationLevel
      });

      const handoffId = typeof req.body?.handoffId === 'string' ? (req.body.handoffId as string) : undefined;
      auditLogger.log({
        event: 'session',
        handoffId,
        nullifierHash: verification.nullifierHash,
        timestamp: new Date().toISOString(),
        details: {
          scopes,
          verificationLevel: verification.verificationLevel
        }
      });

      return res.json({ token, expiresAt, scopes });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Session creation failed';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/mcp/step-up', async (req, res) => {
    const handoffId = typeof req.body?.handoffId === 'string' ? (req.body.handoffId as string) : undefined;
    try {
      const proof = parseProof(req.body);
      const verification = await worldIdProvider.verifyProof(proof);
      const scopes = Array.isArray(req.body?.requestedScopes)
        ? (req.body.requestedScopes as string[])
        : [];

      const stepUpLevel = typeof req.body?.stepUpLevel === 'string' ? (req.body.stepUpLevel as string) : 'high';
      const { token, expiresAt } = tokenService.issueToken({
        appNullifier: verification.nullifierHash,
        scopes,
        nullifierHash: verification.nullifierHash,
        verificationLevel: verification.verificationLevel,
        stepUp: {
          level: stepUpLevel,
          handoffId
        }
      });

      auditLogger.log({
        event: 'step-up',
        handoffId,
        nullifierHash: verification.nullifierHash,
        timestamp: new Date().toISOString(),
        details: {
          scopes,
          stepUpLevel,
          verificationLevel: verification.verificationLevel
        }
      });

      return res.json({ token, expiresAt, scopes, stepUpLevel });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Step-up verification failed';
      return res.status(400).json({ error: message, handoffId });
    }
  });

  const toolPolicies: Record<string, { scopes: string[]; stepUpLevel?: string }> = {
    'tools.echo': { scopes: ['tools.echo'] },
    'tools.advanced': { scopes: ['tools.advanced'], stepUpLevel: 'high' }
  };

  app.post('/mcp/tools/:toolId', (req, res, next) => {
    const toolId = req.params.toolId;
    const policy = toolPolicies[toolId];
    if (!policy) {
      return res.status(404).json({ error: 'Unknown tool' });
    }
    return authorize(tokenService, policy)(req, res, next);
  });

  app.post('/mcp/tools/:toolId', (req, res) => {
    const toolId = req.params.toolId;
    const authContext = res.locals.auth;
    if (!authContext) {
      auditLogger.log({
        event: 'tool-access-denied',
        timestamp: new Date().toISOString(),
        details: {
          toolId,
          reason: 'Missing authorization context'
        }
      });
      return res.status(403).json({ error: 'Authorization failed' });
    }

    return res.json({
      toolId,
      received: req.body ?? {},
      claims: authContext.claims
    });
  });

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    return res.status(500).json({ error: err.message });
  });

  return { app, auditLogger, tokenService, worldIdProvider };
}
