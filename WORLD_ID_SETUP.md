# World ID Setup Guide

## How World ID Verification Works

World ID verification is **public and doesn't require API keys or secrets**. The verification process works as follows:

### 1. Client-Side: Generate Proof
The user generates a zero-knowledge proof using World App or IDKit in your frontend:

```typescript
// Frontend (using IDKit)
import { IDKitWidget } from '@worldcoin/idkit'

<IDKitWidget
  app_id="app_staging_your_app_id"
  action="your-action-id"
  onSuccess={(proof) => {
    // Send proof to your AI agent or MCP server
    console.log(proof);
  }}
/>
```

The proof includes:
- `nullifier_hash`: Unique identifier for this user + action
- `merkle_root`: State of the identity tree
- `proof`: Cryptographic zero-knowledge proof
- `verification_level`: "orb" or "device"

### 2. Server-Side: Verify Proof
Your MCP server verifies the proof using the **public World ID API**:

```typescript
// No API key needed!
POST https://developer.world.org/api/v1/verify/{app_id}

{
  "nullifier_hash": "0x...",
  "merkle_root": "0x...",
  "proof": "0x...",
  "verification_level": "orb",
  "action": "your-action-id"
}
```

The API returns:
```json
{
  "success": true,
  "nullifier_hash": "0x...",
  "verification_level": "orb"
}
```

### 3. Why No API Key?

World ID uses **zero-knowledge proofs** which are cryptographically verifiable by anyone:
- ✅ The proof itself contains all verification information
- ✅ No secrets needed to verify mathematical proofs
- ✅ Public verification maintains privacy (no PII exposed)
- ✅ Decentralized - anyone can verify proofs

## Required Configuration

### Only 2 Things Needed:

1. **App ID** (`WORLD_APP_ID`)
   - Get from https://developer.world.org/
   - Format: `app_staging_xxxxx` or `app_xxxxx`
   - Used to verify proofs belong to your app

2. **Action ID** (in the proof itself)
   - Defined when creating the proof in frontend
   - Format: any string (e.g., "verify-for-mcp-access")
   - Used to prevent proof replay across different actions

### That's It!

No client secrets, no API keys, no authentication tokens needed for verification.

## Setup Steps

### 1. Create a World ID App

1. Go to https://developer.world.org/
2. Sign in with your GitHub account
3. Click "Create App"
4. Fill in:
   - **App Name**: "My MCP Server" (or your app name)
   - **App Description**: What your app does
5. Copy your **App ID** (e.g., `app_staging_abc123`)

### 2. Configure Your Server

Edit `server/.env`:

```env
# Just your App ID - that's all you need!
WORLD_APP_ID="app_staging_abc123"  # Replace with your actual App ID

# Use production API (or staging for testing)
WORLD_API_BASE_URL="https://developer.world.org/api/v1"

# Server JWT secret (generate with: openssl rand -base64 32)
SESSION_JWT_SECRET="your-generated-secret-here"
```

### 3. Test with Staging

For testing, use the staging environment:

1. Install **World App** on your phone
2. Enable **Developer Mode** in World App settings
3. Use your staging app ID: `app_staging_abc123`
4. Create test proofs in World App

### 4. Get Real Proofs

For your frontend/AI agent to get proofs:

**Option A: IDKit (React/Web)**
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

**Option B: World App (Mobile)**
```bash
# Generate deep link
worldcoin://verify?app_id=app_staging_abc123&action=mcp-access
```

**Option C: World ID Bridge**
```typescript
// Use the Bridge API for non-web clients
import { VerificationLevel } from '@worldcoin/idkit'

const bridge = new WorldIDBridge({
  app_id: 'app_staging_abc123',
  action: 'mcp-access'
});

const proof = await bridge.requestProof();
```

## Proof Structure

When you get a proof from IDKit or World App, it looks like:

```typescript
{
  merkle_root: "0x1a2b3c...",  // Identity tree state
  nullifier_hash: "0x4d5e6f...", // Unique user identifier
  proof: "0x7a8b9c...",          // Zero-knowledge proof
  verification_level: "orb",      // or "device"
  credential_type: "orb"          // Type of credential used
}
```

Pass this entire proof object to your MCP server's `world-id.verify` tool.

## Action IDs

Action IDs prevent proof reuse:

```typescript
// Different actions = different nullifier hashes
action: "login"           → nullifier: 0xabc123...
action: "transfer-funds"  → nullifier: 0xdef456...
action: "vote"            → nullifier: 0x789xyz...
```

Same user, different actions = different nullifier hashes.
This prevents someone from reusing a "login" proof for "transfer-funds".

## Testing Flow

### 1. Start Your MCP Server
```bash
cd server
npm start
```

### 2. Get a Test Proof

**Using World ID Simulator:**
```bash
# Visit: https://simulator.world.org/
# - Enter your app ID
# - Enter an action ID
# - Click "Generate Proof"
# - Copy the proof JSON
```

**Using World App (Staging):**
```bash
# In World App:
# 1. Enable Developer Mode
# 2. Scan your app's QR code
# 3. Approve verification
# 4. Get proof JSON
```

### 3. Test with MCP Inspector

```bash
npx @modelcontextprotocol/inspector
# Connect to: http://localhost:3000/mcp
```

Call `world-id.verify` tool with your proof:
```json
{
  "proof": {
    "appId": "app_staging_abc123",
    "nullifierHash": "0x...",
    "merkleRoot": "0x...",
    "proof": "0x...",
    "signal": "0x...",
    "verificationLevel": "orb"
  }
}
```

### 4. Test with Claude Desktop

```bash
claude mcp add --transport http world-id http://localhost:3000/mcp
```

Then in Claude:
```
User: "Verify my World ID"
Claude: [calls world-id.verify tool]
User: [provides World ID proof from World App]
Claude: "✅ Verification successful!"
```

## Common Issues

### "Proof verification failed"
- ✅ Check your app ID matches between frontend and server
- ✅ Ensure you're using the correct API URL (staging vs production)
- ✅ Verify the proof hasn't already been used (nullifier hashes are single-use)

### "appId does not match"
- ✅ The proof's appId must match `WORLD_APP_ID` in your `.env`
- ✅ Make sure you're not mixing staging and production app IDs

### "Invalid proof format"
- ✅ Ensure you're passing the full proof object
- ✅ Check that all required fields are present (nullifierHash, merkleRoot, proof, signal)

## Security Notes

### What's Protected
- ✅ **Privacy**: No PII, only anonymized nullifier hashes
- ✅ **Uniqueness**: One person = one nullifier per action
- ✅ **Integrity**: Zero-knowledge proofs are cryptographically secure

### What's Public
- ℹ️ Nullifier hashes are public (but anonymized)
- ℹ️ Verification level is public (orb vs device)
- ℹ️ Anyone can verify proofs using the public API

### Rate Limiting
Implement your own rate limiting based on nullifier hashes:

```typescript
const rateLimits = new Map<string, { count: number, resetAt: number }>();

function checkRateLimit(nullifierHash: string): boolean {
  // Max 100 requests per hour per human
  const limit = rateLimits.get(nullifierHash);
  const now = Date.now();

  if (!limit || limit.resetAt < now) {
    rateLimits.set(nullifierHash, {
      count: 1,
      resetAt: now + 3600000
    });
    return true;
  }

  if (limit.count >= 100) {
    return false; // Rate limited
  }

  limit.count++;
  return true;
}
```

## Resources

- [World ID Documentation](https://docs.world.org/)
- [IDKit Quick Start](https://docs.world.org/quick-start/id-kit)
- [World ID Simulator](https://simulator.world.org/)
- [Developer Portal](https://developer.world.org/)
- [World App Download](https://world.org/download)

---

**No API keys, no secrets, just zero-knowledge proofs!** 🌍✨
