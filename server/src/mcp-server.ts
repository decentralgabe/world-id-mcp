import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express, {type Request, type Response} from 'express';
import {z} from 'zod';
import type {EnvironmentConfig} from './config/environment.js';
import { registerPublicConfigRoute } from './config/publicConfig.js';
import {WorldIdProvider} from './auth/worldIdProvider.js';
import {TokenService} from './auth/tokenService.js';
import {AuditLogger} from './logging/auditLogger.js';
import {buildPolicyRegistry} from './auth/policies/registry.js';
import type {WorldIdProof, VerificationLevel} from './types/worldId.js';

// Reusable zod schema for verification level
const verificationLevelSchema = z.enum(['orb', 'secure_document', 'document', 'device', 'unknown']);
const verificationRank: Record<VerificationLevel, number> = {
    unknown: 0,
    device: 1,
    document: 2,
    secure_document: 3,
    orb: 4
};

function meetsLevel(level: VerificationLevel, required: VerificationLevel): boolean {
    return (verificationRank[level] ?? 0) >= (verificationRank[required] ?? 0);
}

export interface McpServerDependencies {
    config: EnvironmentConfig;
    worldIdProvider?: WorldIdProvider;
    tokenService?: TokenService;
    auditLogger?: AuditLogger;
}

/**
 * Creates an MCP-compliant server with World ID authentication.
 *
 * This server uses the Model Context Protocol to expose tools that are gated
 * by World ID proof verification, providing human-in-the-loop authorization
 * for AI agents.
 */
export function createMcpServer(deps: McpServerDependencies) {
    const {config} = deps;

    // Initialize dependencies
    const worldIdProvider = deps.worldIdProvider ?? new WorldIdProvider({
        appId: config.world.appId,
        actionId: config.world.actionId
    });

    const tokenService = deps.tokenService ?? new TokenService({
        issuer: config.token.issuer,
        audience: config.token.audience,
        secret: config.token.sessionSecret,
        lifetimeSeconds: config.token.lifetimeSeconds
    });

    const auditLogger = deps.auditLogger ?? new AuditLogger();
    const policyRegistry = buildPolicyRegistry(config.provider.policyVersion);

    // Create MCP server
    const server = new McpServer({
        name: config.provider.name,
        version: '0.1.0'
    });

    async function verifyAndCreateSession(proof: unknown, requestedScopes: string[] = []) {
        try {
            const parsed = z.object({
                appId: z.string(),
                actionId: z.string(),
                nullifierHash: z.string(),
                merkleRoot: z.string(),
                signal: z.string().optional(),
                proof: z.string(),
                verificationLevel: verificationLevelSchema
            }).parse(proof);

            if (parsed.actionId !== config.world.actionId) {
                throw new Error(`actionId mismatch: expected ${config.world.actionId}`);
            }
            if (!meetsLevel(parsed.verificationLevel as VerificationLevel, config.world.verificationLevel as VerificationLevel)) {
                throw new Error(`verificationLevel too low: need at least ${config.world.verificationLevel}`);
            }

            const worldIdProof: WorldIdProof = {
                appId: parsed.appId,
                nullifierHash: parsed.nullifierHash,
                merkleRoot: parsed.merkleRoot,
                signal: parsed.signal,
                proof: parsed.proof,
                verificationLevel: parsed.verificationLevel,
                actionId: parsed.actionId
            };

            const verification = await worldIdProvider.verifyProof(worldIdProof);

            const sessionPolicy = policyRegistry.getPolicy('policy.session.baseline');
            if (!sessionPolicy) {
                throw new Error('Baseline policy not configured');
            }

            const scopes = Array.from(new Set([...requestedScopes, ...sessionPolicy.scopes]));
            const {token, expiresAt} = tokenService.issueToken({
                appNullifier: verification.nullifierHash,
                scopes,
                nullifierHash: verification.nullifierHash,
                verificationLevel: verification.verificationLevel,
                sessionId: `session_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                policy: {id: sessionPolicy.id, version: sessionPolicy.version}
            });

            auditLogger.log({
                event: 'session',
                nullifierHash: verification.nullifierHash,
                policy: {id: sessionPolicy.id, version: sessionPolicy.version},
                timestamp: new Date().toISOString(),
                details: {
                    scopes,
                    verificationLevel: verification.verificationLevel
                }
            });

            return {ok: true as const, data: {token, scopes, expiresAt}};
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Verification failed';
            return {ok: false as const, error: message};
        }
    }

    /**
     * Tool: world-id.verify
     *
     * Verifies a World ID proof and establishes a session.
     * This is the entry point for all authentication.
     */
    server.registerTool(
        'world-id.verify',
        {
            title: 'Verify World ID',
            description: 'Verify a World ID proof to establish an authenticated session',
            inputSchema: {
                proof: z.object({
                    appId: z.string().describe('World ID app ID'),
                    actionId: z.string().describe('World ID action ID'),
                    nullifierHash: z.string().describe('Unique user identifier'),
                    merkleRoot: z.string().describe('State of identity tree'),
                    signal: z.string().optional().describe('Signal (optional)'),
                    proof: z.string().describe('Cryptographic proof'),
                    verificationLevel: verificationLevelSchema.describe('Verification level'),
                }).describe('World ID proof payload'),
                requestedScopes: z.array(z.string()).optional().describe('Requested permission scopes')
            },
            outputSchema: {
                token: z.string(),
                scopes: z.array(z.string()),
                expiresAt: z.string()
            }
        },
        async ({proof, requestedScopes = []}) => {
            const result = await verifyAndCreateSession(proof, requestedScopes);
            if (!result.ok) {
                return {
                    content: [{
                        type: 'text',
                        text: `World ID verification failed: ${result.error}`
                    }],
                    isError: true
                };
            }

            return {
                content: [{
                    type: 'text',
                    text: `World ID verification successful! Session established with ${result.data.scopes.length} scope(s).`
                }],
                structuredContent: result.data
            };
        }
    );

    /**
     * Tool: echo
     *
     * A simple echo tool that requires baseline session verification.
     * Useful for testing authentication flow.
     */
    server.registerTool(
        'echo',
        {
            title: 'Echo',
            description: 'Returns the input message. Requires World ID session verification.',
            inputSchema: {
                token: z.string().describe('JWT from world-id.verify'),
                message: z.string().describe('Message to echo back')
            },
            outputSchema: {
                echoed: z.string(),
                nullifierHash: z.string(),
                verificationLevel: verificationLevelSchema
            }
        },
        async ({token, message}) => {
            try {
                const claims = tokenService.verifyToken(token);
                tokenService.ensureScopes(claims, ['tools.echo']);

                auditLogger.log({
                    event: 'tool-invocation',
                    timestamp: new Date().toISOString(),
                    toolId: 'echo',
                    sessionId: claims['wld.session_id'],
                    details: {
                        nullifierHash: claims['wld.nullifier_hash']
                    }
                });

                return {
                    content: [{
                        type: 'text',
                        text: `Echo: ${message}`
                    }],
                    structuredContent: {
                        echoed: message,
                        nullifierHash: claims['wld.nullifier_hash'],
                        verificationLevel: claims['wld.verification_level']
                    }
                };
            } catch (error) {
                const msg = error instanceof Error ? error.message : 'Token verification failed';
                return {
                    content: [{type: 'text', text: `Echo failed: ${msg}`}],
                    isError: true
                };
            }
        }
    );

    /**
     * Tool: advanced-operation
     *
     * A privileged operation that requires step-up verification at document-or-higher.
     * This demonstrates human-in-the-loop authorization for sensitive actions.
     */
    server.registerTool(
        'advanced-operation',
        {
            title: 'Advanced Operation',
            description: 'Performs a privileged action requiring document/orb World ID verification',
            inputSchema: {
                token: z.string().describe('JWT from world-id.verify'),
                operation: z.string().describe('Operation to perform')
            },
            outputSchema: {
                success: z.boolean(),
                message: z.string()
            }
        },
        async ({token, operation}) => {
            try {
                const claims = tokenService.verifyToken(token);
                tokenService.ensureScopes(claims, ['tools.advanced']);

                auditLogger.log({
                    event: 'tool-invocation',
                    timestamp: new Date().toISOString(),
                    toolId: 'advanced-operation',
                    sessionId: claims['wld.session_id'],
                    details: {
                        nullifierHash: claims['wld.nullifier_hash'],
                        verificationLevel: claims['wld.verification_level'],
                        operation
                    }
                });

                return {
                    content: [{
                        type: 'text',
                        text: `Advanced operation '${operation}' completed successfully.`
                    }],
                    structuredContent: {
                        success: true,
                        message: `Operation '${operation}' completed`
                    }
                };
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Verification failed';
                return {
                    content: [{
                        type: 'text',
                        text: `Advanced operation failed: ${message}`
                    }],
                    isError: true
                };
            }
        }
    );

    return {
        server,
        auditLogger,
        worldIdProvider,
        tokenService,
        verifyAndCreateSession
    };
}

/**
 * Creates and starts the Express app with MCP server
 */
export function startMcpHttpServer(deps: McpServerDependencies) {
    const {server, auditLogger, verifyAndCreateSession, worldIdProvider, tokenService} = createMcpServer(deps);

    // Set up Express
    const app = express();
    app.use(express.json());
    // Simple CORS for demo/web client
    app.use((_req, res, next) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        if (_req.method === 'OPTIONS') {
            res.status(204).end();
            return;
        }
        next();
    });
    // Basic request logging
    app.use((req, _res, next) => {
        const {method, path} = req;
        const snippet = typeof req.body === 'object' ? JSON.stringify(req.body).slice(0, 300) : '';
        console.log(`[http] ${method} ${path} ${snippet ? `body=${snippet}` : ''}`);
        next();
    });

    // Health check endpoint
    app.get('/health', (_req: Request, res: Response) => {
        res.json({status: 'ok', server: 'world-id-mcp'});
    });

    registerPublicConfigRoute(app, deps.config);

    // MCP endpoint
    app.post('/mcp', async (req: Request, res: Response) => {
        // Create a new transport for each request to prevent request ID collisions
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true
        });

        res.on('close', () => {
            transport.close().catch(console.error);
        });

        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    });

    // REST helpers for the demo UI
    app.post('/demo/echo', async (req: Request, res: Response) => {
        const {token, message} = req.body ?? {};
        if (!token || typeof message !== 'string') {
            return res.status(400).json({error: 'token and message are required'});
        }
        try {
            const claims = tokenService.verifyToken(token);
            tokenService.ensureScopes(claims, ['tools.echo']);
            auditLogger.log({
                event: 'tool-invocation',
                timestamp: new Date().toISOString(),
                toolId: 'echo',
                sessionId: claims['wld.session_id'],
                details: {nullifierHash: claims['wld.nullifier_hash']}
            });
            return res.json({
                echoed: message,
                nullifierHash: claims['wld.nullifier_hash'],
                verificationLevel: claims['wld.verification_level']
            });
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Token invalid';
            return res.status(401).json({error: msg});
        }
    });

    app.post('/demo/advanced', async (req: Request, res: Response) => {
        const {token, operation} = req.body ?? {};
        if (!token || typeof operation !== 'string') {
            return res.status(400).json({error: 'token and operation are required'});
        }
        try {
            const claims = tokenService.verifyToken(token);
            tokenService.ensureScopes(claims, ['tools.advanced']);
            auditLogger.log({
                event: 'tool-invocation',
                timestamp: new Date().toISOString(),
                toolId: 'advanced-operation',
                sessionId: claims['wld.session_id'],
                details: {
                    nullifierHash: claims['wld.nullifier_hash'],
                    verificationLevel: claims['wld.verification_level'],
                    operation
                }
            });
            return res.json({success: true, message: `Operation '${operation}' completed (no step-up)`});
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Token invalid';
            return res.status(401).json({error: msg});
        }
    });

    // Simple REST endpoint to exchange a World ID proof for a session
    app.post('/session', async (req: Request, res: Response) => {
        const {proof, requestedScopes = []} = req.body ?? {};
        const result = await verifyAndCreateSession(proof, requestedScopes);
        if (!result.ok) {
            return res.status(400).json({error: result.error});
        }
        return res.json(result.data);
    });

    const port = deps.config.port;
    return app.listen(port, () => {
        console.log(`\n🌍 World ID MCP Server running on port ${port}`);
        console.log(`\n📍 Endpoints:`);
        console.log(`   Health: http://localhost:${port}/health`);
        console.log(`   MCP:    http://localhost:${port}/mcp`);
        console.log(`\n🔐 Authentication: World ID proof required`);
        console.log(`\n🛠️  Tools available:`);
        console.log(`   - world-id.verify: Establish authenticated session`);
        console.log(`   - echo: Test tool (requires session)`);
        console.log(`   - advanced-operation: Privileged action (requires document/orb step-up)`);
        console.log(`\n✅ Server ready for MCP clients!\n`);
    }).on('error', (error: Error) => {
        console.error('Server error:', error);
        process.exit(1);
    });
}
