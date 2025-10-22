import { loadConfig } from './config/environment.js';
import { createApp } from './server.js';

async function main() {
  const config = loadConfig();
  const { app } = createApp({ config });
  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`MCP server listening on port ${config.port}`);
  });
}

void main();
