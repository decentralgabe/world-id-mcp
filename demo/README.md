# World ID MCP Server Demo

This directory contains demo materials for the World ID MCP Server.

## Setup

### 1. Configure Environment Variables

Create a `.env` file in the `server/` directory:

```bash
# World ID Configuration
# Get your app ID from https://developer.world.org/
WORLD_APP_ID="app_staging_your_app_id_here"
WORLD_API_BASE_URL="https://developer.world.org/api/v1"

# JWT signing secret (generate a strong random string)
SESSION_JWT_SECRET="your-secret-key-here"

# Server configuration
PORT=3000
TOKEN_ISSUER="world-id-mcp-server"
TOKEN_AUDIENCE="mcp:http"
TOKEN_LIFETIME_SECONDS=900

# Provider metadata
PROVIDER_NAME="World ID MCP Server"
PROVIDER_DESCRIPTION="Human-in-the-loop authorization for AI agents"
PROVIDER_POLICY_VERSION="2024-05-01"
```

### 2. Start the Server

```bash
cd server
npm install
npm run build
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

## Using with Claude Desktop

### Option 1: Via Command Line

```bash
claude mcp add --transport http world-id http://localhost:3000/mcp
```

### Option 2: Manual Configuration

1. Open Claude Desktop settings
2. Navigate to "Model Context Protocol" section
3. Click "Add Server"
4. Use the configuration from `claude-desktop-config.json`

### Option 3: Config File (macOS)

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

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

## Using with MCP Inspector

The MCP Inspector is a great tool for testing and debugging:

```bash
npx @modelcontextprotocol/inspector
```

Then connect to: `http://localhost:3000/mcp`

## Workflow Example

### 1. Verify World ID

First, you need to verify your World ID to establish a session:

```typescript
// Call the world-id.verify tool
{
  "proof": {
    "appId": "app_staging_...",
    "nullifierHash": "0x...",
    "merkleRoot": "0x...",
    "signal": "0x...",
    "proof": "0x...",
    "verificationLevel": "orb"
  },
  "requestedScopes": ["tools.echo", "tools.advanced"]
}
```

**Response:**
```json
{
  "sessionId": "session_1234567890_abc",
  "token": "eyJhbGc...",
  "scopes": ["tools.echo"],
  "expiresAt": "2025-10-23T16:30:00Z"
}
```

Save the `sessionId` - you'll need it for subsequent calls.

### 2. Test with Echo Tool

Try the basic echo tool with your session:

```typescript
{
  "sessionId": "session_1234567890_abc",
  "message": "Hello, World ID!"
}
```

**Response:**
```json
{
  "echoed": "Hello, World ID!",
  "nullifierHash": "0x...",
  "verificationLevel": "orb"
}
```

### 3. Try Advanced Operation (Requires Step-Up)

For sensitive operations, you need to provide a fresh World ID proof:

```typescript
{
  "sessionId": "session_1234567890_abc",
  "stepUpProof": {
    "appId": "app_staging_...",
    "nullifierHash": "0x...",  // Must match session
    "merkleRoot": "0x...",
    "signal": "0x...",
    "proof": "0x...",
    "verificationLevel": "orb"  // Must be orb-level
  },
  "operation": "sensitive-action"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Operation 'sensitive-action' completed"
}
```

## Getting World ID Proofs

### For Testing (Staging Environment)

1. Visit [World ID Simulator](https://simulator.world.org/)
2. Install World App (Testnet version)
3. Generate test proofs for your staging project

### For Production

1. Create a World ID project at [developer.world.org](https://developer.world.org/)
2. Integrate World ID into your frontend using [IDKit](https://docs.world.org/quick-start/id-kit)
3. Pass the generated proofs to your AI agent
4. Agent uses the proofs to call MCP tools

## Architecture

```
┌─────────────────┐
│   AI Agent      │ (Claude, custom agent, etc.)
│   (MCP Client)  │
└────────┬────────┘
         │ MCP Protocol (JSON-RPC over HTTP)
         │
┌────────▼────────┐
│  MCP Server     │
│  (This project) │
└────────┬────────┘
         │
         ├─────────────┐
         │             │
┌────────▼────────┐    │
│  World API      │    │
│  (Verify Proofs)│    │
└─────────────────┘    │
                       │
              ┌────────▼───────┐
              │  Session       │
              │  Management    │
              │  (JWT tokens)  │
              └────────────────┘
```

## Benefits

### 1. **Human-in-the-Loop Authorization (AuthZ)**
Every action requires a verified human to approve it via World ID proof.

### 2. **Accountability (AuthN)**
Each action is tied to a unique World ID nullifier hash, providing a traceable identity without revealing personal information.

### 3. **Sybil Resistance**
World ID's proof-of-personhood ensures one person = one vote/action, preventing bot farms and spam.

### 4. **Rate Limiting & Banning**
Rate limit or ban based on nullifier hash, not easily-spoofed IP addresses.

### 5. **Graduated Authorization**
- **Baseline tools**: Require device-level verification
- **Sensitive tools**: Require orb-level verification (step-up)

## Use Cases

- **Financial Operations**: Require orb-level proof before transferring funds
- **Data Access**: Verify human before accessing sensitive information
- **Content Moderation**: Ensure decisions are made by verified humans
- **Voting Systems**: One person, one vote with proof-of-personhood
- **Resource Allocation**: Prevent sybil attacks on limited resources

## Troubleshooting

### "Invalid or expired session"
- Sessions expire after 15 minutes by default
- Call `world-id.verify` again to get a new session

### "Missing required scope"
- The tool requires a scope your session doesn't have
- Request the appropriate scope when calling `world-id.verify`

### "Step-up verification required"
- Sensitive operations need a fresh orb-level proof
- Provide `stepUpProof` parameter with an orb-level World ID proof

### "Proof verification failed"
- Check that your World ID project credentials are correct in `.env`
- Ensure you're using the right environment (staging vs production)
- Verify the proof format matches the expected structure

## Next Steps

1. **Try it out**: Test with MCP Inspector or Claude Desktop
2. **Integrate**: Add this server to your AI agent workflow
3. **Customize**: Add your own tools that require World ID verification
4. **Deploy**: Host the server and configure for production use

## Resources

- [Model Context Protocol Docs](https://modelcontextprotocol.io/)
- [World ID Documentation](https://docs.world.org/)
- [IDKit Integration Guide](https://docs.world.org/quick-start/id-kit)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
