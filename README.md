# World ID MCP Server

An **MCP-compliant server** that provides **human-in-the-loop authorization** for AI agents using **World ID proof-of-personhood verification**. This server bridges World ID with the Model Context Protocol, enabling AI agents to perform actions only when authorized by verified humans.

## 🎯 Key Features

- ✅ **MCP Protocol Compliant** - Works with Claude Desktop, Claude Code, and any MCP client
- 🔐 **World ID Authentication** - Proof-of-personhood verification for every action
- 👤 **Human-in-the-Loop** - AI agents require human authorization via World ID proofs
- 🎚️ **Graduated Authorization** - Baseline and step-up verification levels
- 📊 **Sybil Resistance** - One person = one proof, prevents bot farms
- 📝 **Audit Logging** - Complete traceability of all actions
- 🚫 **Rate Limiting** - Ban/rate-limit based on World ID nullifier hash

## Table of Contents
- [Project Goals](#project-goals)
- [Architecture Overview](#architecture-overview)
  - [World ID Provider Profile](#world-id-provider-profile)
  - [JWT Claims](#jwt-claims)
  - [MCP Flow](#mcp-flow)
- [Local Development](#local-development)
  - [Prerequisites](#prerequisites)
  - [Environment Variables](#environment-variables)
  - [Installation](#installation)
  - [Running the MCP Server](#running-the-mcp-server)
- [Token Flows](#token-flows)
  - [Session Tokens](#session-tokens)
  - [Step-Up Tokens](#step-up-tokens)
- [Auditing and Rate Limiting](#auditing-and-rate-limiting)
- [Testing](#testing)
- [Contribution Guidelines](#contribution-guidelines)
  - [Coding Standards](#coding-standards)
  - [Directory Structure](#directory-structure)
  - [Extending Tools](#extending-tools)
  - [Authorization Policies](#authorization-policies)
- [Reference Specifications](#reference-specifications)

## Use Cases

### Financial Operations
Require orb-level World ID proof before AI agents can transfer funds or make purchases.

### Data Access Control
Ensure only verified humans can authorize AI access to sensitive information.

### Content Moderation
Verify that moderation decisions are made by real humans, not bots.

### Voting & Governance
Implement one-person-one-vote systems with proof-of-personhood.

### Resource Allocation
Prevent sybil attacks on limited resources (API quotas, allocations, etc.).

## Architecture

```
┌──────────────────┐
│   AI Agent       │  Claude Desktop, custom agents, etc.
│   (MCP Client)   │
└────────┬─────────┘
         │ MCP Protocol (JSON-RPC)
         │
┌────────▼─────────┐
│  MCP Server      │  This project
│  (Port 3000)     │
└────────┬─────────┘
         │
         ├─────────────────┐
         │                 │
┌────────▼─────────┐  ┌───▼────────────┐
│  World API       │  │  Session Store │
│  (Verify Proofs) │  │  (JWT tokens)  │
└──────────────────┘  └────────────────┘
```

### MCP Tools

#### 1. `world-id.verify`
Establishes an authenticated session by verifying a World ID proof.

**Input:**
- `proof`: World ID proof object (from IDKit/World App)
- `requestedScopes`: Array of permission scopes

**Output:**
- `sessionId`: Session identifier
- `token`: JWT token
- `scopes`: Granted scopes
- `expiresAt`: Token expiration

#### 2. `echo`
Test tool that echoes back a message. Requires session verification.

**Input:**
- `sessionId`: Session from world-id.verify
- `message`: String to echo

**Output:**
- `echoed`: The echoed message
- `nullifierHash`: User's World ID hash
- `verificationLevel`: orb or device

#### 3. `advanced-operation`
Privileged operation requiring orb-level step-up verification.

**Input:**
- `sessionId`: Session from world-id.verify
- `stepUpProof`: Fresh World ID proof (orb-level)
- `operation`: Operation to perform

**Output:**
- `success`: Boolean
- `message`: Result message

### Authentication Flow

1. **Initial Verification** → AI agent calls `world-id.verify` with user's World ID proof
2. **Session Established** → Server validates proof, returns session token
3. **Baseline Tools** → Agent uses session to call low-risk tools (echo, etc.)
4. **Step-Up Challenge** → For sensitive tools, server requests fresh orb-level proof
5. **Step-Up Verification** → Agent provides fresh proof in `stepUpProof` parameter
6. **Privileged Access** → Server validates and executes sensitive operation

## Quick Start

### Prerequisites
- Node.js 18+
- npm or pnpm
- World ID project credentials from [developer.world.org](https://developer.world.org/)

### Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd world-id-mcp

# Install dependencies
cd server
npm install

# Create environment file
cp .env.example .env
```

### Environment Variables
Edit `server/.env` with your credentials:

```env
# World ID Configuration
# Get your app ID from https://developer.world.org/
WORLD_APP_ID="app_staging_your_app_id_here"
WORLD_API_BASE_URL="https://developer.world.org/api/v1"

# Note: No API key or client secret needed!
# World ID verification uses the public API

# Server Configuration
PORT=3000
SESSION_JWT_SECRET="your-secret-key-generate-a-strong-random-string"

# Token Settings
TOKEN_ISSUER="world-id-mcp-server"
TOKEN_AUDIENCE="mcp:http"
TOKEN_LIFETIME_SECONDS=900

# Provider Metadata
PROVIDER_NAME="World ID MCP Server"
PROVIDER_DESCRIPTION="Human-in-the-loop authorization for AI agents"
PROVIDER_POLICY_VERSION="2024-05-01"
```

### Run the Server

```bash
# Build
npm run build

# Start
npm start
```

You should see:
```
🌍 World ID MCP Server running on port 3000

📍 Endpoints:
   Health: http://localhost:3000/health
   MCP:    http://localhost:3000/mcp

🔐 Authentication: World ID proof required

🛠️  Tools available:
   - world-id.verify: Establish authenticated session
   - echo: Test tool (requires session)
   - advanced-operation: Privileged action (requires orb-level step-up)

✅ Server ready for MCP clients!
```

## Integration with AI Clients

### Claude Desktop

```bash
# Via CLI
claude mcp add --transport http world-id http://localhost:3000/mcp
```

Or add to `~/Library/Application Support/Claude/claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "world-id": {
      "type": "http",
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

### Claude Code

```bash
claude mcp add --transport http world-id http://localhost:3000/mcp
```

### MCP Inspector (for testing)

```bash
npx @modelcontextprotocol/inspector
```
Then connect to: `http://localhost:3000/mcp`

### Custom MCP Clients

```typescript
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const client = new Client({ name: 'my-agent', version: '1.0.0' }, { capabilities: {} });
const transport = new StreamableHTTPClientTransport({ url: 'http://localhost:3000/mcp' });

await client.connect(transport);

// Verify World ID
const result = await client.callTool('world-id.verify', {
  proof: worldIdProof,
  requestedScopes: ['tools.echo']
});
```

See `demo/test-client.ts` for a complete example.

## Demo

A complete demo is available in the `demo/` directory.

### Run the Test Client

```bash
cd demo
npm install
npm run test-client
```

This will:
1. Connect to the MCP server
2. List available tools
3. Attempt World ID verification (with example proof)
4. Test the echo tool
5. Demonstrate step-up authorization

See `demo/README.md` for detailed documentation and usage examples.

## Testing

```bash
cd server

# Type checking
npm run build

# Unit tests
npm test
```

## Security Considerations

### Privacy-Preserving
- **No PII Stored**: Only World ID nullifier hashes (anonymized identifiers) are logged
- **Selective Disclosure**: Only verification level and nullifier hash are shared
- **No Biometric Data**: World ID handles all biometric processing

### Rate Limiting
Implement rate limiting based on nullifier hash:
```typescript
// Example: Max 10 requests per hour per nullifier hash
const rateLimit = new Map<string, number>();
```

### Token Security
- JWTs are short-lived (15 minutes default)
- Signed with HS256 algorithm
- Include audience and issuer claims for validation

### Audit Logging
All operations are logged with:
- Timestamp
- Nullifier hash
- Tool invoked
- Verification level
- Session ID

## Adding Custom Tools

To add your own tools that require World ID verification:

```typescript
// In src/mcp-server.ts

server.registerTool(
  'my-custom-tool',
  {
    title: 'My Custom Tool',
    description: 'Does something that requires human authorization',
    inputSchema: {
      sessionId: z.string(),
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

    // 2. Check scopes (optional)
    if (!session.scopes.includes('my-custom-tool')) {
      return {
        content: [{ type: 'text', text: 'Missing scope' }],
        isError: true
      };
    }

    // 3. For sensitive operations, require step-up proof
    if (params.stepUpProof) {
      const verification = await worldIdProvider.verifyProof(params.stepUpProof);
      // Validate proof...
    }

    // 4. Perform your operation
    // ...

    // 5. Return result
    return {
      content: [{ type: 'text', text: 'Success!' }],
      structuredContent: { /* your data */ }
    };
  }
);
```

## Directory Structure

```
.
├── server/
│   ├── src/
│   │   ├── index.ts              # Server entry point
│   │   ├── mcp-server.ts         # MCP server implementation
│   │   ├── auth/                 # World ID verification & JWT
│   │   │   ├── worldIdProvider.ts
│   │   │   ├── tokenService.ts
│   │   │   └── policies/         # Authorization policies
│   │   ├── config/               # Environment configuration
│   │   │   └── environment.ts
│   │   ├── logging/              # Audit logging
│   │   │   └── auditLogger.ts
│   │   └── types/                # TypeScript types
│   │       └── worldId.ts
│   ├── __tests__/                # Unit tests
│   ├── package.json
│   ├── ARCHITECTURE.md           # Detailed architecture docs
│   └── .env.example              # Environment template
├── demo/
│   ├── README.md                 # Demo documentation
│   ├── test-client.ts            # Example MCP client
│   ├── claude-desktop-config.json
│   └── package.json
├── README.md                     # This file (project overview)
└── IMPLEMENTATION_SUMMARY.md     # Implementation details
```

**Clean greenfield implementation - no legacy code**

## Roadmap

- [ ] stdio transport support (for local CLI integrations)
- [ ] Redis-based session storage (for distributed deployments)
- [ ] Rate limiting per nullifier hash
- [ ] MCP resources for World ID verification status
- [ ] OAuth 2.1 integration with MCP SDK's auth system
- [ ] WebSocket support for real-time updates
- [ ] Prometheus metrics endpoint
- [ ] Docker compose setup with Redis

## Contributing

Contributions are welcome! Please:
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Reference Specifications
- [Model Context Protocol](https://modelcontextprotocol.io/) – MCP specification and documentation
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) – Official SDK
- [World ID Docs](https://docs.world.org/) – World ID integration guide
- [IDKit](https://docs.world.org/quick-start/id-kit) – Frontend SDK for World ID
- [JWT RFC 7519](https://datatracker.ietf.org/doc/html/rfc7519) – Token specification

## License

MIT License - see LICENSE file for details

## Support

- 🐛 [Report Issues](https://github.com/your-org/world-id-mcp/issues)
- 💬 [Discussions](https://github.com/your-org/world-id-mcp/discussions)
- 📧 Contact: your-email@example.com

---

**Built with ❤️ for human-in-the-loop AI**
