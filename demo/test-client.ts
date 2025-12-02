/**
 * Test client for World ID MCP Server
 *
 * This script demonstrates how to interact with the World ID MCP server
 * programmatically using the MCP SDK client.
 *
 * Usage:
 *   npx tsx demo/test-client.ts
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import qrcode from 'qrcode-terminal';
import {randomUUID, webcrypto as nodeCrypto} from 'crypto';

async function main() {
  console.log('🌍 World ID MCP Client Demo\n');

  // Create MCP client
  const client = new Client({
    name: 'world-id-demo-client',
    version: '1.0.0'
  }, {
    capabilities: {}
  });

  // Connect to server
  const transport = new StreamableHTTPClientTransport(new URL('http://localhost:3000/mcp'));

  console.log('📡 Connecting to MCP server...');
  await client.connect(transport);
  console.log('✅ Connected!\n');

  try {
    // Step 1: List available tools
    console.log('📋 Listing available tools...');
    const tools = await client.listTools();
    console.log(`Found ${tools.tools.length} tools:`);
    tools.tools.forEach((tool) => {
      console.log(`  - ${tool.name}: ${tool.description}`);
    });
    console.log();

    console.log('🔐 Step 1: Start World ID verification via bridge...');
    const proof = await getProofViaBridge();

    const verifyResult = await (client as any).callTool('world-id.verify', {
      proof,
      requestedScopes: ['tools.echo', 'tools.advanced']
    });

    if (verifyResult.isError) {
      console.error('❌ Verification failed:', verifyResult.content);
      return;
    }

    const sessionData =
      verifyResult.structuredContent ??
      (() => {
        const text = verifyResult.content?.[0]?.text;
        return text ? JSON.parse(text) : {};
      })();
    console.log('✅ Session established!');
    console.log(`   Session ID: ${sessionData.sessionId}`);
    console.log(`   Scopes: ${sessionData.scopes.join(', ')}`);
    console.log(`   Expires: ${sessionData.expiresAt}\n`);

    // Step 3: Test echo tool
    console.log('💬 Step 2: Testing echo tool...');
    const echoResult = await (client as any).callTool('echo', {
      sessionId: sessionData.sessionId,
      message: 'Hello from MCP client!'
    });

    if (echoResult.isError) {
      console.error('❌ Echo failed:', echoResult.content);
    } else {
      const echoData = echoResult.structuredContent ?? JSON.parse(echoResult.content[0].text);
      console.log('✅ Echo successful!');
      console.log(`   Message: ${echoData.echoed}`);
      console.log(`   Verification Level: ${echoData.verificationLevel}\n`);
    }

    // Step 4: Try advanced operation (requires step-up)
    console.log('🔒 Step 3: Testing advanced operation (requires step-up)...');
    console.log('   First attempt without step-up proof (should fail)...');

    const advancedResult1 = await (client as any).callTool('advanced-operation', {
      sessionId: sessionData.sessionId,
      operation: 'test-sensitive-action'
    });

    if (advancedResult1.isError) {
      console.log('❌ As expected, step-up required:', advancedResult1.content[0].text);
    }

    console.log('\n   Second attempt with step-up proof (reuse the same proof for demo) ...');
    const advancedResult2 = await (client as any).callTool('advanced-operation', {
      sessionId: sessionData.sessionId,
      stepUpProof: proof, // In real usage, this should be a fresh proof
      operation: 'test-sensitive-action'
    });

    if (advancedResult2.isError) {
      console.error('❌ Advanced operation failed:', advancedResult2.content[0].text);
      console.log('\n💡 TIP: The step-up proof must:');
      console.log('   1. Be a valid World ID proof');
      console.log('   2. Have the same nullifierHash as the session');
      console.log('   3. Be orb-level verification');
    } else {
      const advancedData =
        advancedResult2.structuredContent ?? JSON.parse(advancedResult2.content[0].text);
      console.log('✅ Advanced operation successful!');
      console.log(`   Result: ${advancedData.message}\n`);
    }

    console.log('🎉 Demo complete!\n');
    console.log('📚 Next steps:');
    console.log('   1. Get a real World ID proof using IDKit or World App');
    console.log('   2. Replace EXAMPLE_PROOF in this script');
    console.log('   3. Try integrating with Claude Desktop or your own AI agent');
    console.log('   4. Build custom tools that require World ID verification\n');

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await client.close();
    console.log('👋 Disconnected from server');
  }
}

// Run the demo
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

async function getProofViaBridge() {
  const appId = process.env.WORLD_APP_ID;
  const action = process.env.WORLD_ACTION_ID;
  const verificationLevel = (process.env.WORLD_VERIFICATION_LEVEL || 'orb') as 'orb' | 'document' | 'secure_document' | 'device';

  if (!appId || !action) {
    throw new Error('WORLD_APP_ID and WORLD_ACTION_ID must be set in the environment.');
  }

  polyfillBrowserEnv();

  const { createWorldBridgeStore, VerificationLevel } = await import('@worldcoin/idkit-core');
  const store = createWorldBridgeStore();
  await store.getState().createClient({
    app_id: appId as `app_${string}`,
    action,
    signal: randomUUID(),
    verification_level: VerificationLevel[verificationLevel] ?? VerificationLevel.Orb
  });

  const rawConnector = store.getState().connectorURI;
  if (!rawConnector) throw new Error('Failed to create bridge session');
  const connector = rawConnector.replace('https://world.org/verify', 'https://worldcoin.org/verify');
  console.log(`📲 Open World App and scan/connect:\n   ${connector}\n`);
  qrcode.generate(connector, { small: true });

  while (true) {
    await sleep(1500);
    await store.getState().pollForUpdates();
    const state = store.getState();
    if (state.verificationState === 'confirmed' && state.result) {
      console.log('✅ Proof received from World App');
      const vLevel =
        (state.result as any).verification_level ??
        credentialToVerification((state.result as any).credential_type);
      return {
        appId,
        actionId: action,
        nullifierHash: state.result.nullifier_hash,
        merkleRoot: state.result.merkle_root,
        proof: state.result.proof,
        verificationLevel: vLevel
      };
    }
    if (state.verificationState === 'failed') {
      throw new Error(`Verification failed: ${state.errorCode ?? 'unknown error'}`);
    }
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function credentialToVerification(credential?: string) {
  if (credential === 'device') return 'device';
  if (credential === 'document') return 'document';
  if (credential === 'secure_document') return 'secure_document';
  return 'orb';
}

function polyfillBrowserEnv() {
  const g = globalThis as any;
  if (!g.window) g.window = g;
  if (!g.self) g.self = g;
  if (!g.crypto) g.crypto = nodeCrypto;
  if (!g.document) g.document = {};
}
