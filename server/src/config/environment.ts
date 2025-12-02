export interface EnvironmentConfig {
  port: number;
  world: {
    appId: string;
    actionId: string;
    verificationLevel: string;
  };
  token: {
    issuer: string;
    audience: string;
    sessionSecret: string;
    lifetimeSeconds: number;
  };
  provider: {
    name: string;
    description: string;
    policyVersion: string;
    contactEmail?: string;
    homepage?: string;
  };
}

function readEnv(name: string, fallback?: string): string {
  const value = process.env[name];
  if (value && value.trim() !== '') {
    return value;
  }
  if (fallback !== undefined) {
    return fallback;
  }
  throw new Error(`Missing required environment variable ${name}`);
}

export function loadConfig(): EnvironmentConfig {
  const port = parseInt(process.env.PORT ?? '3000', 10);

  const appId = process.env.WORLD_APP_ID ?? process.env.WORLD_ID_APP_ID;
  if (!appId) {
    throw new Error('WORLD_APP_ID (or WORLD_ID_APP_ID) must be set');
  }
  const actionId = process.env.WORLD_ACTION_ID ?? process.env.WORLD_ID_ACTION_ID;
  if (!actionId) {
    throw new Error('WORLD_ACTION_ID (or WORLD_ID_ACTION_ID) must be set');
  }
  const verificationLevel = process.env.WORLD_VERIFICATION_LEVEL ?? 'device';

  const issuer = process.env.TOKEN_ISSUER ?? 'world-id-mcp-server';
  const audience = process.env.TOKEN_AUDIENCE ?? 'mcp:http';
  const sessionSecret =
    process.env.SESSION_JWT_SECRET ?? process.env.TOKEN_SECRET ?? 'change-me';
  const lifetimeSeconds = parseInt(process.env.TOKEN_LIFETIME_SECONDS ?? '900', 10);

  if (!sessionSecret) {
    throw new Error('SESSION_JWT_SECRET (or TOKEN_SECRET) must be provided');
  }

  const providerName = readEnv('PROVIDER_NAME', 'World ID MCP Reference Server');
  const providerDescription =
    process.env.PROVIDER_DESCRIPTION ??
    'Reference MCP transport exposing World ID verification and tools.';
  const policyVersion = process.env.PROVIDER_POLICY_VERSION ?? '2024-05-01';
  const contactEmail = process.env.PROVIDER_CONTACT_EMAIL;
  const homepage = process.env.PROVIDER_HOMEPAGE;

  return {
    port,
    world: { appId, actionId, verificationLevel },
    token: { issuer, audience, sessionSecret, lifetimeSeconds },
    provider: {
      name: providerName,
      description: providerDescription,
      policyVersion,
      contactEmail,
      homepage
    }
  };
}
