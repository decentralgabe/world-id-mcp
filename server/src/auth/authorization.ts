import type { Request, Response, NextFunction } from 'express';
import type { TokenService } from './tokenService.js';
import type { TokenClaims } from './tokenService.js';
import { MissingScopeError, StepUpRequiredError } from './tokenService.js';

export interface AuthorizationContext {
  token: string;
  claims: TokenClaims;
}

declare module 'express-serve-static-core' {
  interface Response {
    locals: {
      auth?: AuthorizationContext;
      [key: string]: unknown;
    };
  }
}

export interface PolicyContext {
  id: string;
  version: string;
  scopes: string[];
  stepUpLevel?: string;
}

export interface AuthorizeOptions {
  policy: PolicyContext;
  onStepUpRequired?: (details: { level: string; policy: PolicyContext }) => void;
  onMissingScopes?: (details: { missingScopes: string[]; policy: PolicyContext }) => void;
  onUnauthorized?: (error: unknown) => void;
}

export function authorize(tokenService: TokenService, options: AuthorizeOptions) {
  const { policy } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing bearer token' });
    }

    const token = header.slice('Bearer '.length);

    try {
      const claims = tokenService.verifyToken(token);
      tokenService.ensureScopes(claims, policy.scopes);
      tokenService.ensureStepUp(claims, policy.stepUpLevel);
      res.locals.auth = { token, claims };
      return next();
    } catch (error) {
      if (error instanceof StepUpRequiredError) {
        options.onStepUpRequired?.({
          level: error.level,
          policy
        });
        return res.status(403).json({
          error: 'step_up_required',
          stepUp: {
            level: error.level,
            policy: {
              id: policy.id,
              version: policy.version
            }
          }
        });
      }

      if (error instanceof MissingScopeError) {
        options.onMissingScopes?.({ missingScopes: error.missingScopes, policy });
        return res.status(403).json({
          error: 'forbidden',
          missingScopes: error.missingScopes,
          policy: {
            id: policy.id,
            version: policy.version
          }
        });
      }

      options.onUnauthorized?.(error);
      const message = error instanceof Error ? error.message : 'Unauthorized';
      return res.status(403).json({ error: message });
    }
  };
}
