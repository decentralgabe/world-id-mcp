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

**That's it! No API keys or client secrets needed.**

### Step 3: Build & Start
```bash
npm run build
npm start
```

You should see:
```
🌍 World ID MCP Server running on port 3000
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

### 2. `echo`
Test tool (requires session)

### 3. `advanced-operation`
Privileged operation (requires orb-level step-up)

## Next Steps

- 📖 Read [WORLD_ID_SETUP.md](../WORLD_ID_SETUP.md) for detailed World ID info
- 🏗️ Read [ARCHITECTURE.md](ARCHITECTURE.md) for technical details
- 🎯 See [demo/README.md](../demo/README.md) for usage examples

## Troubleshooting

### Server won't start
- Check `SESSION_JWT_SECRET` is set in `.env`
- Run `npm install` to ensure dependencies are installed
- Check port 3000 isn't already in use

### "Proof verification failed"
- Verify `WORLD_APP_ID` matches your World ID app
- Ensure proof came from World App or IDKit
- Check you're using the right environment (staging vs production)

## Commands

```bash
npm run build    # Build TypeScript
npm start        # Start server
npm test         # Run tests
npm run dev      # Development mode
```

---

**Ready in 5 minutes!** 🚀
