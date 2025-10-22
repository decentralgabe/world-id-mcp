import type { Request, Response, NextFunction } from 'express';
import type { TokenService } from './tokenService.js';
import type { TokenClaims } from './tokenService.js';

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

export interface AuthorizeOptions {
  scopes?: string[];
  stepUpLevel?: string;
}

export function authorize(tokenService: TokenService, options: AuthorizeOptions = {}) {
  const requiredScopes = options.scopes ?? [];
  const stepUpLevel = options.stepUpLevel;

  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing bearer token' });
    }

    const token = header.slice('Bearer '.length);

    try {
      const claims = tokenService.verifyToken(token);
      tokenService.ensureScopes(claims, requiredScopes);
      tokenService.ensureStepUp(claims, stepUpLevel);
      res.locals.auth = { token, claims };
      return next();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unauthorized';
      return res.status(403).json({ error: message });
    }
  };
}
