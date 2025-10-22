# World ID MCP

This repository hosts a reference [Model Context Protocol](https://github.com/modelcontextprotocol) (MCP) HTTP server that demonstrates how to combine World ID proof verification with JWT bearer-token authorization. It is intentionally small so you can inspect the integration and adapt it for your own agent runtime.

## Project layout

```
server/          # Node.js + TypeScript MCP server
  src/           # Express app, auth providers, and auditing utilities
  __tests__/     # Jest unit + integration tests
```

## Prerequisites

* Node.js 20 or newer (aligns with the TypeScript configuration and ESM support)
* npm 9+

## Configuration

The server reads configuration from environment variables with sensible defaults for local development. Override the following values as needed:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port for the MCP server |
| `WORLD_ID_API_URL` | `https://developer.worldcoin.org/api/v1` | Base URL for the World ID Cloud Verifier API |
| `WORLD_ID_APP_ID` | `test-app` | World ID application identifier expected in proofs |
| `WORLD_ID_API_KEY` | _(unset)_ | Optional API key sent as a bearer token to the verifier |
| `TOKEN_ISSUER` | `world-id-mcp-server` | JWT issuer claim |
| `TOKEN_AUDIENCE` | `mcp:http` | JWT audience claim required by clients |
| `TOKEN_SECRET` | `change-me` | Symmetric signing secret for issued JWTs (replace in production) |
| `TOKEN_LIFETIME_SECONDS` | `900` | Lifetime for minted bearer tokens |

See [`server/src/config/environment.ts`](server/src/config/environment.ts) for the source of truth and additional validation.

## Installing dependencies

```bash
cd server
npm install
```

If you are running behind a firewall or registry proxy, ensure npm can reach the public registry so Jest and TypeScript dependencies install correctly.

## Running the server

For local development with automatic TypeScript execution:

```bash
npm run dev
```

To produce compiled JavaScript and run it with Node:

```bash
npm run build
npm start
```

The Express application exposes the following endpoints:

### `POST /mcp/session`

Accepts a World ID proof payload and optional `requestedScopes`. On success it returns a short-lived JWT with the MCP audience, the requested scopes, and `wld.*` claims derived from the verifier response. Requests are logged with the supplied `handoffId`, nullifier hash, and timestamp for auditing.

### `POST /mcp/step-up`

Performs an additional verification ("step up") for sensitive tools. Provide a proof payload plus `requestedScopes` and optionally `stepUpLevel`. The response includes a JWT embedding the step-up context so downstream authorization can enforce elevated requirements.

### `POST /mcp/tools/:toolId`

Represents MCP tool execution. The middleware checks for a bearer token, validates scopes, and (if configured) ensures the token carries the required step-up level. Unknown tools return `404` while failed authorization emits `403` with an audit log entry.

Audit events are written through [`AuditLogger`](server/src/logging/auditLogger.ts), which currently logs to `console.info`. Swap the implementation for your preferred logging backend.

## Tests

Unit and integration coverage is implemented with Jest. After installing dependencies and configuring any required environment variables, run:

```bash
npm test
```

The test suite exercises proof-verification error paths, token issuance/validation rules, and tool-level authorization policies.

## License

This project is available under the [MIT License](LICENSE).
