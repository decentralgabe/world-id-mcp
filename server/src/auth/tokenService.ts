import jwt from 'jsonwebtoken';
import type { VerificationLevel } from '../types/worldId.js';

export class MissingScopeError extends Error {
  constructor(readonly missingScopes: string[]) {
    super(`Missing scopes: ${missingScopes.join(', ')}`);
    this.name = 'MissingScopeError';
  }
}

export class StepUpRequiredError extends Error {
  constructor(readonly level: string) {
    super(`Step-up claim for level "${level}" is required`);
    this.name = 'StepUpRequiredError';
  }
}

export interface TokenServiceOptions {
  issuer: string;
  audience: string;
  secret: string;
  lifetimeSeconds: number;
}

export interface TokenClaims {
  sub: string;
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  scp: string[];
  'wld.nullifier_hash': string;
  'wld.verification_level': VerificationLevel;
  'wld.session_id': string;
  'wld.policy': {
    id: string;
    version: string;
  };
  'wld.step_up'?: {
    level: string;
    handoffId?: string;
    grantedAt: string;
    policyVersion?: string;
  };
}

export interface MintTokenInput {
  appNullifier: string;
  scopes: string[];
  nullifierHash: string;
  verificationLevel: VerificationLevel;
  sessionId: string;
  policy: {
    id: string;
    version: string;
  };
  stepUp?: {
    level: string;
    handoffId?: string;
    policyVersion?: string;
  };
}

export class TokenService {
  constructor(private readonly options: TokenServiceOptions) {}

  issueToken(input: MintTokenInput): { token: string; expiresAt: string } {
    const issuedAtSeconds = Math.floor(Date.now() / 1000);
    const expiresAtSeconds = issuedAtSeconds + this.options.lifetimeSeconds;

    const payload: Partial<TokenClaims> & { sub: string } = {
      sub: input.appNullifier,
      scp: Array.from(new Set(input.scopes)),
      'wld.nullifier_hash': input.nullifierHash,
      'wld.verification_level': input.verificationLevel,
      'wld.session_id': input.sessionId,
      'wld.policy': {
        id: input.policy.id,
        version: input.policy.version
      }
    };

    if (input.stepUp) {
      payload['wld.step_up'] = {
        level: input.stepUp.level,
        handoffId: input.stepUp.handoffId,
        grantedAt: new Date().toISOString(),
        policyVersion: input.stepUp.policyVersion ?? input.policy.version
      };
    }

    const token = jwt.sign(payload, this.options.secret, {
      algorithm: 'HS256',
      issuer: this.options.issuer,
      audience: this.options.audience,
      expiresIn: this.options.lifetimeSeconds,
      subject: input.appNullifier
    });

    return {
      token,
      expiresAt: new Date(expiresAtSeconds * 1000).toISOString()
    };
  }

  verifyToken(token: string): TokenClaims {
    return jwt.verify(token, this.options.secret, {
      algorithms: ['HS256'],
      audience: this.options.audience,
      issuer: this.options.issuer
    }) as TokenClaims;
  }

  ensureScopes(claims: TokenClaims, required: string[]): void {
    const missing = required.filter((scope) => !claims.scp.includes(scope));
    if (missing.length > 0) {
      throw new MissingScopeError(missing);
    }
  }

  ensureStepUp(claims: TokenClaims, level?: string): void {
    if (!level) return;
    const stepUp = claims['wld.step_up'];
    if (!stepUp || stepUp.level !== level) {
      throw new StepUpRequiredError(level);
    }
  }
}
