import express, {type Request, type Response} from 'express';
import type { EnvironmentConfig } from './environment.js';

export function registerPublicConfigRoute(app: ReturnType<typeof express>, config: EnvironmentConfig) {
  app.get('/config', (_req: Request, res: Response) => {
    res.json({
      appId: config.world.appId,
      actionId: config.world.actionId,
      verificationLevel: config.world.verificationLevel
    });
  });
}
