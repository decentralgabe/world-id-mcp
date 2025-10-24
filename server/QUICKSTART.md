# Quick Start - World ID MCP Server

## ⚡ 5-Minute Setup

### Step 1: Install Dependencies
```bash
cd server
npm install
```

### Step 2: Configure Environment

Create `server/.env`:
```env
# Your World ID App ID (get from developer.world.org)
WORLD_APP_ID="app_staging_abc123"

# JWT Secret (generate with: openssl rand -base64 32)
SESSION_JWT_SECRET="your-generated-secret-here"
```

### Step 3: Build & Start
```bash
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

### Step 4: Test
```bash
# Health check
curl http://localhost:3000/health

# Should return: {"status":"ok","server":"world-id-mcp"}
```

## Connect to Claude Desktop

```bash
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

## Get Your World ID App ID

1. Go to https://developer.world.org/
2. Sign in with GitHub
3. Click "Create App"
4. Copy your App ID (e.g., `app_staging_abc123`)
5. Paste into `WORLD_APP_ID` in `.env`

## Test with MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

Connect to: `http://localhost:3000/mcp`

## Available Tools

### 1. `world-id.verify`
Establish authenticated session with World ID proof

**Input:**
```json
{
  "proof": {
    "appId": "app_staging_abc123",
    "actionId": "mcp-access",
    "nullifierHash": "0x...",
    "merkleRoot": "0x...",
    "proof": "0x...",
    "signal": "optional-signal",
    "verificationLevel": "orb"
  },
  "requestedScopes": ["tools.echo", "tools.advanced"]
}
```

**Output:**
```json
{
  "sessionId": "session_1234567890_abc",
  "token": "eyJhbGc...",
  "scopes": ["tools.echo"],
  "expiresAt": "2025-10-23T16:30:00Z"
}
```

### 2. `echo`
Test tool (requires session)

**Input:**
```json
{
  "sessionId": "session_1234567890_abc",
  "message": "Hello, World ID!"
}
```

**Output:**
```json
{
  "echoed": "Hello, World ID!",
  "nullifierHash": "0x...",
  "verificationLevel": "orb"
}
```

### 3. `advanced-operation`
Privileged operation (requires orb-level step-up)

**Input:**
```json
{
  "sessionId": "session_1234567890_abc",
  "stepUpProof": {
    "appId": "app_staging_abc123",
    "actionId": "advanced-action",
    "nullifierHash": "0x...",
    "merkleRoot": "0x...",
    "proof": "0x...",
    "verificationLevel": "orb"
  },
  "operation": "sensitive-action"
}
```

**Output:**
```json
{
  "success": true,
  "message": "Operation 'sensitive-action' completed"
}
```

## How World ID Works

World ID uses **zero-knowledge proofs** for verification:

1. **Client-side**: User generates proof using World App or IDKit
2. **Server-side**: Your MCP server verifies proof via public World ID API
3. **No API keys needed**: Proofs are cryptographically verifiable by anyone

### Getting Proofs

**For Web/React:**
```bash
npm install @worldcoin/idkit
```

```typescript
import { IDKitWidget } from '@worldcoin/idkit'

<IDKitWidget
  app_id="app_staging_abc123"
  action="mcp-access"
  onSuccess={(proof) => {
    // Pass proof to AI agent
    agent.verifyWorldID(proof);
  }}
/>
```

**For Testing:**
- Visit https://simulator.world.org/
- Install World App (Testnet version)
- Generate test proofs for your staging app

## Troubleshooting

### Server won't start
- Check `SESSION_JWT_SECRET` is set in `.env`
- Run `npm install` to ensure dependencies are installed
- Check port 3000 isn't already in use

### "Proof verification failed"
- Verify `WORLD_APP_ID` matches your World ID app
- Ensure proof came from World App or IDKit
- Check you're using the right environment (staging vs production)
- Ensure `appId` in proof matches your `WORLD_APP_ID`

### "Invalid or expired session"
- Sessions expire after 15 minutes by default
- Call `world-id.verify` again to get a new session

## Commands

```bash
npm run build    # Build TypeScript
npm start        # Start server
npm test         # Run tests
npm run dev      # Development mode (if configured)
```

## Project Structure

```
server/
├── src/
│   ├── index.ts              # Entry point
│   ├── mcp-server.ts         # MCP server & tools
│   ├── auth/
│   │   ├── worldIdProvider.ts  # World ID verification
│   │   ├── tokenService.ts     # JWT token management
│   │   └── policies/           # Authorization policies
│   ├── config/
│   │   └── environment.ts      # Environment config
│   └── types/
│       └── worldId.ts          # TypeScript types
├── __tests__/                # Unit tests
└── .env                      # Configuration

demo/
└── test-client.ts            # Example MCP client
```

## Next Steps

- 📖 Read the main [README.md](../README.md) for complete documentation
- 🧪 Try the demo client in `demo/test-client.ts`
- 🏗️ Add custom tools that require World ID verification
- 🚀 Deploy to production

---

**Ready in 5 minutes!** 🚀
