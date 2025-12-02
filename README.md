# World ID MCP

Minimal MCP HTTP server that gates tools behind World ID proofs. Baseline verification defaults to `device`; privileged operations require document/orb step-up. Includes a tiny IDKit web page to fetch a proof and swap it for an MCP session.

## Setup
- Node 18+, pnpm.
- Install deps: `pnpm install -r`
- Env: `cp server/.env.example server/.env` and set `WORLD_APP_ID`, `WORLD_ACTION_ID`, `WORLD_VERIFICATION_LEVEL` (default `device`), `SESSION_JWT_SECRET` (and `PORT` if desired). The server will exit if app/action IDs are missing. The web demo reads these from the server via `/config`, so you only set them once in `server/.env`.
- Run server: `pnpm start` (serves `/health`, `/mcp`, `/session` on port 3000).
- Build all (optional): `pnpm build`
- Tests (server): `pnpm test`

## MCP tools
- `world-id.verify` → validates proof, returns `{sessionId, token, scopes, expiresAt}`
- `echo` → requires session scope `tools.echo`
- `advanced-operation` → requires session scope `tools.advanced` **and** step-up proof at least document level (orb ok)

## REST helper
- `POST /session` with a World ID proof mirrors `world-id.verify` (handy for the web demo or custom clients).

## IDKit web demo (optional)
```bash
cd demo/idkit-web
cp .env.example .env   # set app/action/verification + server URL
pnpm install
pnpm dev               # http://localhost:5173
```
Click “Verify with World ID”; it posts the proof to `/session` and shows the session/JWT to paste into your agent.

## File map
- `server/src/mcp-server.ts` – MCP server + tools + `/session`
- `server/src/auth/` – World ID verification, JWT minting, policies
- `demo/test-client.ts` – sample MCP client
- `demo/idkit-web/` – Vite + IDKit proof collector
