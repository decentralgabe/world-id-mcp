# World ID MCP Server - Architecture

## Overview

This is a **greenfield MCP server** implementation that provides human-in-the-loop authorization for AI agents using World ID proof-of-personhood verification.

## Project Structure

```
server/
├── src/
│   ├── index.ts                      # Server entry point
│   ├── mcp-server.ts                 # Main MCP server implementation
│   │
│   ├── auth/                         # Authentication & authorization
│   │   ├── worldIdProvider.ts        # World ID proof verification
│   │   ├── tokenService.ts           # JWT token management
│   │   └── policies/                 # Authorization policies
│   │       ├── types.ts              # Policy type definitions
│   │       └── registry.ts           # Policy registry (baseline & step-up)
│   │
│   ├── config/                       # Configuration
│   │   └── environment.ts            # Environment variable loading
│   │
│   ├── logging/                      # Observability
│   │   └── auditLogger.ts            # Audit trail logging
│   │
│   └── types/                        # TypeScript types
│       └── worldId.ts                # World ID data types
│
├── __tests__/                        # Tests
│   ├── tokenService.test.ts
│   └── worldIdProvider.test.ts
│
├── package.json                      # Dependencies
├── tsconfig.json                     # TypeScript configuration
├── jest.config.js                    # Test configuration
└── .env                              # Environment variables (not in git)
```

## Core Components

### 1. MCP Server (`mcp-server.ts`)

The main server implementation that:
- Uses `@modelcontextprotocol/sdk` for MCP protocol compliance
- Exposes three tools: `world-id.verify`, `echo`, `advanced-operation`
- Manages session state (in-memory, Redis recommended for production)
- Implements Streamable HTTP transport

### 2. Authentication Layer (`auth/`)

#### WorldIdProvider (`worldIdProvider.ts`)
- Verifies World ID proofs with World API
- Returns verification results with nullifier hash and verification level
- Handles API errors and validation

#### TokenService (`tokenService.ts`)
- Issues JWT tokens with World ID claims
- Validates tokens and enforces scopes
- Implements step-up verification checks

#### Policies (`policies/`)
- **Baseline Policy**: Session-level verification for low-risk operations
- **Step-Up Policy**: Orb-level verification for sensitive operations
- Policy versioning and registry management

### 3. Configuration (`config/`)

#### Environment (`environment.ts`)
Loads and validates configuration from environment variables:
- World ID project credentials
- Server settings (port, JWT secrets)
- Provider metadata

### 4. Logging (`logging/`)

#### AuditLogger (`auditLogger.ts`)
Logs all operations:
- Session establishment
- Tool invocations
- Step-up verification
- Access denials

### 5. Types (`types/`)

#### WorldId (`worldId.ts`)
Type definitions for:
- World ID proofs
- Verification results
- Verification levels (orb, device, unknown)

## MCP Tools

### Tool 1: `world-id.verify`

**Purpose**: Establish authenticated session

**Flow**:
1. AI agent receives World ID proof from user
2. Calls `world-id.verify` with proof
3. Server verifies proof with World API
4. Returns session ID and JWT token
5. Agent uses session for subsequent tool calls

**Input**:
```typescript
{
  proof: {
    appId: string;
    actionId: string;
    nullifierHash: string;
    merkleRoot: string;
    signal: string;
    proof: string;
    verificationLevel: 'orb' | 'secure_document' | 'documennt' | 'device' | 'unknown';
  },
  requestedScopes?: string[];
}
```

**Output**:
```typescript
{
  sessionId: string;
  token: string;
  scopes: string[];
  expiresAt: string;
}
```

### Tool 2: `echo`

**Purpose**: Test tool for baseline verification

**Flow**:
1. Agent calls with session ID from `world-id.verify`
2. Server validates session
3. Checks for `tools.echo` scope
4. Returns echoed message with verification info

**Input**:
```typescript
{
  sessionId: string;
  message: string;
}
```

**Output**:
```typescript
{
  echoed: string;
  nullifierHash: string;
  verificationLevel: string;
}
```

### Tool 3: `advanced-operation`

**Purpose**: Privileged operation requiring step-up

**Flow**:
1. Agent calls with session ID (first attempt fails)
2. Server returns error requesting fresh World ID proof
3. Agent obtains fresh orb-level proof from user
4. Agent retries with `stepUpProof` parameter
5. Server verifies:
   - Proof is valid
   - Nullifier hash matches session
   - Verification level is 'orb'
6. Executes privileged operation

**Input**:
```typescript
{
  sessionId: string;
  stepUpProof?: WorldIdProof; // Required for success
  operation: string;
}
```

**Output**:
```typescript
{
  success: boolean;
  message: string;
}
```

## Authentication Flow

### Session Establishment
```
┌─────────┐    world-id.verify(proof)     ┌──────────┐
│ AI Agent│──────────────────────────────>│   MCP    │
└─────────┘                               │  Server  │
                                          └────┬─────┘
                                               │
                                          verify proof
                                               │
                                               ▼
                                          ┌──────────┐
                                          │  World   │
                                          │   API    │
                                          └────┬─────┘
                                               │
                                      verification result
                                               │
┌─────────┐    session + token + scopes   ┌────▼─────┐
│ AI Agent│<──────────────────────────────│   MCP    │
└─────────┘                               │  Server  │
                                          └──────────┘
```

### Baseline Tool Access
```
┌─────────┐    echo(sessionId, message)   ┌──────────┐
│ AI Agent│──────────────────────────────>│   MCP    │
└─────────┘                               │  Server  │
                                          └────┬─────┘
                                               │
                                         validate session
                                         check scopes
                                               │
┌─────────┐    echoed message + metadata  ┌────▼─────┐
│ AI Agent│<──────────────────────────────│   MCP    │
└─────────┘                               │  Server  │
                                          └──────────┘
```

### Step-Up Flow
```
┌─────────┐  advanced-op(sessionId)       ┌──────────┐
│ AI Agent│──────────────────────────────>│   MCP    │
└─────────┘                               │  Server  │
                                          └────┬─────┘
                                               │
                                       requires step-up
                                               │
┌─────────┐  error: step-up required    ┌────▼─────┐
│ AI Agent│<──────────────────────────────│   MCP    │
└────┬────┘                               │  Server  │
     │                                    └──────────┘
     │
obtain fresh
orb-level proof
     │
     ▼
┌─────────┐  advanced-op + stepUpProof   ┌──────────┐
│ AI Agent│──────────────────────────────>│   MCP    │
└─────────┘                               │  Server  │
                                          └────┬─────┘
                                               │
                                      verify step-up proof
                                      validate same user
                                      check orb-level
                                               │
┌─────────┐  success: operation complete ┌────▼─────┐
│ AI Agent│<──────────────────────────────│   MCP    │
└─────────┘                               │  Server  │
                                          └──────────┘
```

## Session Management

### In-Memory (Current)
```typescript
const sessions = new Map<string, {
  nullifierHash: string;
  verificationLevel: string;
  token: string;
  scopes: string[];
}>();
```

**Limitations**:
- ❌ Lost on server restart
- ❌ Not suitable for multiple server instances
- ❌ No TTL/expiration

### Redis (Recommended for Production)
```typescript
// Example implementation
import { createClient } from 'redis';

const redis = createClient({ url: process.env.REDIS_URL });

await redis.set(
  `session:${sessionId}`,
  JSON.stringify(sessionData),
  { EX: 900 } // 15 minutes TTL
);
```

**Benefits**:
- ✅ Persistent across restarts
- ✅ Distributed session store
- ✅ Automatic TTL/expiration
- ✅ High performance

## Security Considerations

### Privacy-Preserving
- **No PII**: Only nullifier hashes stored
- **Anonymized**: Nullifier hash is one-way, can't reverse to identity
- **Selective Disclosure**: Only verification level shared

### Token Security
- **Short-lived**: 15 minutes default lifetime
- **Signed**: HS256 JWT signature
- **Scoped**: Limited permissions per token
- **Audience-bound**: Includes issuer and audience claims

### Rate Limiting
Implement based on nullifier hash:
```typescript
const rateLimits = new Map<string, {
  count: number;
  resetAt: number;
}>();

function checkRateLimit(nullifierHash: string): boolean {
  const limit = rateLimits.get(nullifierHash);
  const now = Date.now();

  if (!limit || limit.resetAt < now) {
    rateLimits.set(nullifierHash, { count: 1, resetAt: now + 3600000 });
    return true;
  }

  if (limit.count >= 100) { // 100 requests per hour
    return false;
  }

  limit.count++;
  return true;
}
```

### Audit Trail
All operations logged with:
- Timestamp
- Nullifier hash (anonymized)
- Tool invoked
- Verification level
- Session ID
- Policy version

## Adding Custom Tools

```typescript
// In src/mcp-server.ts

server.registerTool(
  'my-tool',
  {
    title: 'My Custom Tool',
    description: 'Description of what this tool does',
    inputSchema: {
      sessionId: z.string().describe('Session ID'),
      // ... your parameters
    },
    outputSchema: {
      // ... your output schema
    }
  },
  async ({ sessionId, ...params }) => {
    // 1. Verify session
    const session = sessions.get(sessionId);
    if (!session) {
      return {
        content: [{ type: 'text', text: 'Invalid session' }],
        isError: true
      };
    }

    // 2. Check scopes
    if (!session.scopes.includes('my-tool')) {
      return {
        content: [{ type: 'text', text: 'Missing scope' }],
        isError: true
      };
    }

    // 3. For sensitive operations, require step-up
    if (isSensitiveOperation && !params.stepUpProof) {
      return {
        content: [{
          type: 'text',
          text: 'Step-up verification required'
        }],
        isError: true
      };
    }

    // 4. Verify step-up proof if provided
    if (params.stepUpProof) {
      const verification = await worldIdProvider.verifyProof(params.stepUpProof);

      if (verification.nullifierHash !== session.nullifierHash) {
        return {
          content: [{ type: 'text', text: 'Proof mismatch' }],
          isError: true
        };
      }

      if (verification.verificationLevel !== 'orb') {
        return {
          content: [{ type: 'text', text: 'Orb-level required' }],
          isError: true
        };
      }
    }

    // 5. Perform operation
    const result = await performOperation(params);

    // 6. Audit log
    auditLogger.log({
      event: 'tool-invocation',
      timestamp: new Date().toISOString(),
      toolId: 'my-tool',
      sessionId,
      details: { /* ... */ }
    });

    // 7. Return result
    return {
      content: [{ type: 'text', text: 'Success!' }],
      structuredContent: result
    };
  }
);
```

## Dependencies

### Production
- `@modelcontextprotocol/sdk` - MCP protocol implementation
- `express` - HTTP server (used by MCP SDK)
- `jsonwebtoken` - JWT token management
- `zod` - Schema validation

### Development
- `typescript` - Type checking
- `ts-jest` - Test runner
- `@types/*` - TypeScript definitions

## Performance Considerations

### Session Storage
- In-memory: Fast but not scalable
- Redis: Recommended for production
- Consider session pool limits

### Rate Limiting
- Per nullifier hash, not per IP
- Prevents sybil attacks
- Adjust limits based on use case

### Token Lifetime
- Balance security vs UX
- 15 minutes default
- Consider refresh tokens for long sessions

## Monitoring

### Metrics to Track
- Session establishment rate
- Verification success/failure rate
- Tool invocation counts
- Step-up request rate
- Average response time
- Error rates

### Alerts
- High verification failure rate
- Unusual step-up patterns
- Rate limit violations
- Token expiration issues

## Future Enhancements

- [ ] stdio transport for CLI integration
- [ ] Redis session storage
- [ ] Rate limiting middleware
- [ ] Prometheus metrics endpoint
- [ ] MCP resources (in addition to tools)
- [ ] OAuth 2.1 integration
- [ ] WebSocket support for streaming
- [ ] Multi-tenancy support

---

**Clean, greenfield MCP implementation with no legacy code**
