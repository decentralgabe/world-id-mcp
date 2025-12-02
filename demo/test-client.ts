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

// Example World ID proof (you'll need to replace this with a real proof from World App)
const EXAMPLE_PROOF = {
  appId: 'app_staging_your_project_id',
  nullifierHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
  merkleRoot: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
  signal: '0x0000000000000000000000000000000000000000',
  proof: '0xproof_data_here',
  verificationLevel: 'orb' as const,
  actionId: 'mcp-access'
};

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

    // Step 2: Verify World ID and establish session
    console.log('🔐 Step 1: Verifying World ID proof...');
    console.log('⚠️  NOTE: Using example proof data. Replace with real proof from World App!');

    const verifyResult = await (client as any).callTool('world-id.verify', {
      proof: EXAMPLE_PROOF,
      requestedScopes: ['tools.echo', 'tools.advanced']
    });

    if (verifyResult.isError) {
      console.error('❌ Verification failed:', verifyResult.content);
      console.log('\n💡 TIP: Make sure to:');
      console.log('   1. Replace EXAMPLE_PROOF with a real World ID proof');
      console.log('   2. Configure WORLD_APP_ID in server/.env');
      console.log('   3. Ensure the server is running on http://localhost:3000');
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

    console.log('\n   Second attempt with step-up proof...');
    const advancedResult2 = await (client as any).callTool('advanced-operation', {
      sessionId: sessionData.sessionId,
      stepUpProof: EXAMPLE_PROOF, // In real usage, this should be a fresh proof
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
