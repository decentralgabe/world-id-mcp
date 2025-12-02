import 'dotenv/config';
import { loadConfig } from './config/environment.js';
import { startMcpHttpServer } from './mcp-server.js';

async function main() {
  const config = loadConfig();
  startMcpHttpServer({ config });
}

void main();
