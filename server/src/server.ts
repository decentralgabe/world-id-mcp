import { randomUUID } from 'node:crypto';
import express from 'express';
import type { EnvironmentConfig } from './config/environment.js';
import { AuditLogger } from './logging/auditLogger.js';
import { WorldIdProvider } from './auth/worldIdProvider.js';
import { TokenService } from './auth/tokenService.js';
import type { WorldIdProof } from './types/worldId.js';
import type { VerificationLevel } from './types/worldId.js';
import { authorize } from './auth/authorization.js';
import { buildPolicyRegistry } from './auth/policies/registry.js';
import type { PolicyDefinition } from './auth/policies/types.js';
import { buildToolRegistry } from './tools/index.js';
import type { ToolDefinition } from './tools/types.js';
import { buildProviderProfile } from './config/providerProfile.js';

export interface ServerDependencies {
  config: EnvironmentConfig;
  worldIdProvider?: WorldIdProvider;
  tokenService?: TokenService;
  auditLogger?: AuditLogger;
}

interface SessionContext {
  sessionId: string;
  policy: PolicyDefinition;
}

function parseVerificationLevel(value: unknown): VerificationLevel {
  if (typeof value !== 'string') return 'unknown';
  const normalized = value.toLowerCase();
  if (normalized === 'orb') return 'orb';
  if (normalized === 'device') return 'device';
  return 'unknown';
}

function parseProof(body: unknown): WorldIdProof {
  const payload = body as Record<string, unknown>;
  const proof = payload?.proof as Record<string, unknown> | undefined;
  if (!proof) {
    throw new Error('Missing proof payload');
  }

  const requiredFields = ['nullifierHash', 'merkleRoot', 'signal', 'proof'];
  for (const field of requiredFields) {
    if (typeof proof[field] !== 'string') {
      throw new Error(`Invalid proof field: ${field}`);
    }
  }

  const projectId =
    typeof proof.projectId === 'string'
      ? (proof.projectId as string)
      : typeof payload.projectId === 'string'
      ? (payload.projectId as string)
      : typeof proof.appId === 'string'
      ? (proof.appId as string)
      : typeof payload.appId === 'string'
      ? (payload.appId as string)
      : undefined;

  if (!projectId) {
    throw new Error('Missing projectId for proof verification');
  }

  return {
    projectId,
    nullifierHash: proof.nullifierHash as string,
    merkleRoot: proof.merkleRoot as string,
    signal: proof.signal as string,
    proof: proof.proof as string,
    verificationLevel: parseVerificationLevel(proof.verificationLevel),
    actionId: typeof proof.actionId === 'string' ? proof.actionId : undefined
  };
}

function resolveSessionId(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined;
  const record = payload as Record<string, unknown>;
  const candidate = record.sessionId;
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : undefined;
}

export function createApp(deps: ServerDependencies) {
  const policyRegistry = buildPolicyRegistry(deps.config.provider.policyVersion);
  const toolRegistry = buildToolRegistry();

  const worldIdProvider =
    deps.worldIdProvider ??
    new WorldIdProvider({
      apiUrl: deps.config.worldcoin.apiBaseUrl,
      projectId: deps.config.worldcoin.projectId,
      apiKey: deps.config.worldcoin.clientSecret
    });

  const tokenService =
    deps.tokenService ??
    new TokenService({
      issuer: deps.config.token.issuer,
      audience: deps.config.token.audience,
      secret: deps.config.token.sessionSecret,
      lifetimeSeconds: deps.config.token.lifetimeSeconds
    });

  const auditLogger = deps.auditLogger ?? new AuditLogger();

  const app = express();
  app.use(express.json());

  const providerProfile = buildProviderProfile(deps.config, policyRegistry, toolRegistry);

  app.get('/mcp/capabilities', (_req, res) => {
    return res.json({
      provider: providerProfile,
      resources: { tools: providerProfile.tools }
    });
  });

  app.get('/.well-known/mcp/provider.json', (_req, res) => {
    return res.json(providerProfile);
  });

  function mintToken(
    verification: { nullifierHash: string; verificationLevel: VerificationLevel },
    requestedScopes: string[],
    session: SessionContext,
    stepUp?: { level: string; handoffId?: string }
  ) {
    const scopes = Array.from(new Set([...requestedScopes, ...session.policy.scopes]));
    const { token, expiresAt } = tokenService.issueToken({
      appNullifier: verification.nullifierHash,
      scopes,
      nullifierHash: verification.nullifierHash,
      verificationLevel: verification.verificationLevel,
      sessionId: session.sessionId,
      policy: { id: session.policy.id, version: session.policy.version },
      stepUp: stepUp
        ? {
            level: stepUp.level,
            handoffId: stepUp.handoffId,
            policyVersion: session.policy.version
          }
        : undefined
    });

    return { token, expiresAt, scopes };
  }

  app.post('/mcp/session', async (req, res) => {
    try {
      const proof = parseProof(req.body);
      const verification = await worldIdProvider.verifyProof(proof);
      const requestedScopes = Array.isArray(req.body?.requestedScopes)
        ? (req.body.requestedScopes as string[])
        : [];

      const sessionId = resolveSessionId(req.body) ?? randomUUID();
      const sessionPolicy = policyRegistry.getPolicy('policy.session.baseline');
      if (!sessionPolicy) {
        throw new Error('Baseline policy not configured');
      }

      const session: SessionContext = { sessionId, policy: sessionPolicy };
      const minted = mintToken(verification, requestedScopes, session);

      const handoffId = typeof req.body?.handoffId === 'string' ? (req.body.handoffId as string) : undefined;
      auditLogger.log({
        event: 'session',
        handoffId,
        nullifierHash: verification.nullifierHash,
        sessionId,
        policy: { id: sessionPolicy.id, version: sessionPolicy.version },
        timestamp: new Date().toISOString(),
        details: {
          scopes: minted.scopes,
          verificationLevel: verification.verificationLevel
        }
      });

      return res.json({
        token: minted.token,
        expiresAt: minted.expiresAt,
        scopes: minted.scopes,
        sessionId,
        policy: {
          id: sessionPolicy.id,
          version: sessionPolicy.version
        }
      });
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
      const requestedScopes = Array.isArray(req.body?.requestedScopes)
        ? (req.body.requestedScopes as string[])
        : [];

      const sessionId = resolveSessionId(req.body) ?? randomUUID();
      const policy = policyRegistry.getPolicy('policy.step-up.high');
      if (!policy) {
        throw new Error('Step-up policy not configured');
      }

      const stepUpLevel = typeof req.body?.stepUpLevel === 'string' ? (req.body.stepUpLevel as string) : 'high';
      const session: SessionContext = { sessionId, policy };
      const minted = mintToken(verification, requestedScopes, session, { level: stepUpLevel, handoffId });

      auditLogger.log({
        event: 'step-up',
        handoffId,
        nullifierHash: verification.nullifierHash,
        sessionId,
        policy: { id: policy.id, version: policy.version },
        timestamp: new Date().toISOString(),
        details: {
          scopes: minted.scopes,
          stepUpLevel,
          verificationLevel: verification.verificationLevel
        }
      });

      return res.json({
        token: minted.token,
        expiresAt: minted.expiresAt,
        scopes: minted.scopes,
        stepUpLevel,
        sessionId,
        policy: {
          id: policy.id,
          version: policy.version
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Step-up verification failed';
      return res.status(400).json({ error: message, handoffId });
    }
  });

  app.get('/mcp/tools', (_req, res) => {
    return res.json({ tools: providerProfile.tools });
  });

  app.post('/mcp/tools/:toolId', (req, res, next) => {
    const toolId = req.params.toolId;
    const tool = toolRegistry.getTool(toolId);
    if (!tool) {
      return res.status(404).json({ error: 'Unknown tool' });
    }
    const policy = policyRegistry.getPolicy(tool.policyId);
    if (!policy) {
      return res.status(500).json({ error: 'Policy not configured for tool' });
    }
    (req as any)._toolDefinition = tool;
    (req as any)._toolPolicy = policy;
    return authorize(tokenService, {
      policy,
      onStepUpRequired: ({ level }) => {
        auditLogger.log({
          event: 'step-up-required',
          timestamp: new Date().toISOString(),
          toolId: tool.id,
          policy: { id: policy.id, version: policy.version },
          details: {
            level
          }
        });
      },
      onMissingScopes: ({ missingScopes }) => {
        auditLogger.log({
          event: 'tool-access-denied',
          timestamp: new Date().toISOString(),
          toolId: tool.id,
          policy: { id: policy.id, version: policy.version },
          details: {
            reason: 'Missing scopes',
            missingScopes
          }
        });
      },
      onUnauthorized: (error) => {
        auditLogger.log({
          event: 'tool-access-denied',
          timestamp: new Date().toISOString(),
          toolId: tool.id,
          policy: { id: policy.id, version: policy.version },
          details: {
            reason: error instanceof Error ? error.message : 'Unauthorized'
          }
        });
      }
    })(req, res, next);
  });

  app.post('/mcp/tools/:toolId', async (req, res) => {
    const tool = (req as any)._toolDefinition as ToolDefinition | undefined;
    const policy = (req as any)._toolPolicy as PolicyDefinition | undefined;
    const authContext = res.locals.auth;

    if (!tool || !policy) {
      return res.status(500).json({ error: 'Tool metadata missing' });
    }

    if (!authContext) {
      auditLogger.log({
        event: 'tool-access-denied',
        timestamp: new Date().toISOString(),
        toolId: tool.id,
        policy: { id: policy.id, version: policy.version },
        details: {
          reason: 'Missing authorization context'
        }
      });
      return res.status(403).json({ error: 'Authorization failed' });
    }

    try {
      const response = await toolRegistry.invoke(tool.id, {
        payload: req.body,
        context: {
          claims: authContext.claims,
          policy
        }
      });

      auditLogger.log({
        event: 'tool-invocation',
        timestamp: new Date().toISOString(),
        toolId: tool.id,
        sessionId: authContext.claims['wld.session_id'],
        policy: { id: policy.id, version: policy.version },
        details: {
          subject: authContext.claims.sub,
          scopes: authContext.claims.scp
        }
      });

      return res.json(response);
    } catch (error) {
      auditLogger.log({
        event: 'tool-access-denied',
        timestamp: new Date().toISOString(),
        toolId: tool.id,
        policy: { id: policy.id, version: policy.version },
        details: {
          reason: error instanceof Error ? error.message : 'Unknown error'
        }
      });
      return res.status(500).json({ error: 'Tool execution failed' });
    }
  });

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      return res.status(500).json({ error: err.message });
    }
  );

  return { app, auditLogger, tokenService, worldIdProvider, policyRegistry, toolRegistry };
}
