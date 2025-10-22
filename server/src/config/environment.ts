export interface EnvironmentConfig {
  port: number;
  worldId: {
    apiUrl: string;
    appId: string;
    apiKey?: string;
  };
  token: {
    issuer: string;
    audience: string;
    secret: string;
    lifetimeSeconds: number;
  };
}

export function loadConfig(): EnvironmentConfig {
  const port = parseInt(process.env.PORT ?? '3000', 10);
  const apiUrl = process.env.WORLD_ID_API_URL ?? 'https://developer.worldcoin.org/api/v1';
  const appId = process.env.WORLD_ID_APP_ID ?? 'test-app';
  const apiKey = process.env.WORLD_ID_API_KEY;

  const issuer = process.env.TOKEN_ISSUER ?? 'world-id-mcp-server';
  const audience = process.env.TOKEN_AUDIENCE ?? 'mcp:http';
  const secret = process.env.TOKEN_SECRET ?? 'change-me';
  const lifetimeSeconds = parseInt(process.env.TOKEN_LIFETIME_SECONDS ?? '900', 10);

  if (!secret) {
    throw new Error('TOKEN_SECRET must be provided');
  }

  return {
    port,
    worldId: { apiUrl, appId, apiKey },
    token: { issuer, audience, secret, lifetimeSeconds }
  };
}
