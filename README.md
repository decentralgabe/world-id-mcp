# World ID MCP Server

The World ID Model Context Protocol (MCP) server bridges Worldcoin's identity assurance signals with AI agents that need privacy-preserving proof-of-personhood. This repository packages the core integration that allows MCP-compatible clients to request, verify, and consume verified World ID claims while respecting user consent and organizational policy controls.

## Table of Contents
- [Project Goals](#project-goals)
- [Architecture Overview](#architecture-overview)
  - [World ID Provider Profile](#world-id-provider-profile)
  - [JWT Claims](#jwt-claims)
  - [MCP Flow](#mcp-flow)
- [Local Development](#local-development)
  - [Prerequisites](#prerequisites)
  - [Environment Variables](#environment-variables)
  - [Installation](#installation)
  - [Running the MCP Server](#running-the-mcp-server)
- [Token Flows](#token-flows)
  - [Session Tokens](#session-tokens)
  - [Step-Up Tokens](#step-up-tokens)
- [Auditing and Rate Limiting](#auditing-and-rate-limiting)
- [Testing](#testing)
- [Contribution Guidelines](#contribution-guidelines)
  - [Coding Standards](#coding-standards)
  - [Directory Structure](#directory-structure)
  - [Extending Tools](#extending-tools)
  - [Authorization Policies](#authorization-policies)
- [Reference Specifications](#reference-specifications)

## Project Goals
- Deliver a first-class MCP server that exposes World ID verification capabilities to agentic clients.
- Provide strong, verifiable identity attestations while preserving user privacy through selective disclosure of claims.
- Offer a flexible policy layer that supports multiple authentication strengths (baseline session verification vs. step-up verification) with clear auditing hooks.
- Enable rapid iteration by documenting development workflows, testing strategy, and contribution standards.

## Architecture Overview

### World ID Provider Profile
The server advertises itself as a World ID provider with a dedicated profile document that declares supported credential types, verification methods, and policy requirements. The profile is exposed through the MCP capabilities handshake so that clients can determine which trust assurances are available.

Key elements include:
- **Issuer metadata** describing the organization operating the MCP server and the specific World ID project ID.
- **Supported credential schemas** such as proof-of-personhood and orb-verification levels.
- **Policy descriptors** that indicate when elevated verification (step-up) is required for sensitive tool invocations.

### JWT Claims
All responses carrying user verification data are encapsulated in signed JSON Web Tokens (JWTs). Tokens share a consistent structure to simplify validation across clients:
- `iss`, `aud`, and `exp` claims enforce issuer authenticity, target client binding, and expiration windows.
- `sub` references the anonymized World ID hash rather than any directly identifying information.
- Application-specific claims (e.g., `verification_level`, `session_id`, `step_up_required`) communicate the assurance level delivered by the server.
- Optional `policy` claims capture the policy document identifier and version used to approve the response.

JWTs are signed with server-managed secrets and rotated according to the operational security policy. Verifiers must check the signature, audience, and freshness of every token before accepting it.

### MCP Flow
The typical Model Context Protocol interaction unfolds as follows:
1. **Capability Discovery** – The MCP client connects, retrieves the provider profile, and inspects available tools/resources.
2. **Session Establishment** – The client requests a session token via the `world-id.verify` tool, supplying a World ID credential or proof payload obtained from the user.
3. **Token Issuance** – The server validates the credential with Worldcoin's APIs, enforces local policy checks, and issues a signed JWT back to the client.
4. **Tool Invocation** – Subsequent tool requests include the JWT in the authorization context; the server verifies the token, evaluates step-up requirements, and either fulfills or denies the request.
5. **Step-Up Flow** – When elevated assurance is necessary, the server challenges the client to produce a higher-trust credential (e.g., orb verification) before continuing.

## Local Development

### Prerequisites
- [Node.js](https://nodejs.org/) 18 or newer (the server is implemented in TypeScript/JavaScript).
- [pnpm](https://pnpm.io/) or npm for dependency management.
- Access to a [World ID / World App developer account](https://docs.worldcoin.org/). World Cloud project credentials are required to issue verification requests during development.
- `openssl` (or similar) to generate local JWT signing keys.

### Environment Variables
Create a `.env` file at the project root with the following entries:

```env
# World Cloud credentials used to validate proofs against the Worldcoin API.
WORLDCOIN_PROJECT_ID="your-project-id"
WORLDCOIN_CLIENT_SECRET="your-client-secret"

# JWT signing secrets for session and step-up tokens.
SESSION_JWT_SECRET="replace-with-strong-random-string"
STEP_UP_JWT_SECRET="replace-with-strong-random-string"

# Optional: URL overrides for staging/sandbox environments.
WORLDCOIN_API_BASE_URL="https://developer.worldcoin.org"
```

Never commit real credentials. For local testing, you may point these values at sandbox projects or use mock servers.

### Installation
```bash
pnpm install
```

If you prefer npm:
```bash
npm install
```

### Running the MCP Server
```bash
pnpm start
```

This launches the MCP server with hot-reload via `tsx`/`nodemon` (configured in `package.json`). Override ports or logging verbosity through CLI flags or additional environment variables as needed.

## Token Flows

### Session Tokens
Session tokens represent baseline proof-of-personhood for standard tool usage. They:
- Are issued after a successful verification of a user-presented World ID credential.
- Have a short lifespan (e.g., 15 minutes) and may be refreshed automatically by the client while the session remains active.
- Include claims such as `verification_level = "session"`, `session_id`, and `policy` to trace which policy granted the token.

Clients should cache session tokens securely and attach them to subsequent MCP requests until they expire or are revoked.

### Step-Up Tokens
Step-up tokens are required when privileged operations demand stronger assurance (e.g., financial transactions, sensitive data access).
- The server responds to a protected tool invocation with a `step_up_required` error payload.
- Clients prompt the user to complete a higher-assurance challenge (orb verification, biometric proof) and resubmit the credential.
- The server issues a new JWT with `verification_level = "step_up"` and extended claims documenting the challenge type and timestamp.

Step-up tokens typically have shorter expirations and may be scoped to a specific tool invocation (`tool_id`) or resource handle.

## Auditing and Rate Limiting
- **Audit Trail** – Every verification attempt, token issuance, refresh, and revocation event is logged with a unique correlation ID. Logs capture the anonymized `sub`, policy version, and tool context to enable compliance reviews without exposing personal data.
- **Structured Logging** – Use JSON logs compatible with centralized observability stacks (e.g., Datadog, ELK). Redact credential payloads and access tokens before logging.
- **Rate Limiting** – The server applies IP- and subject-based rate limits to prevent brute-force proof submissions. Default policy allows five failed verifications per subject per hour; exceeding the threshold triggers exponential backoff and emits a `rate_limited` audit event.
- **Alerting** – Integrate audit streams with monitoring to detect unusual verification failure spikes or repeated step-up escalations.

## Testing
Run automated checks before submitting changes:

```bash
# Linting
pnpm lint

# Type checking
pnpm typecheck

# Unit tests
pnpm test
```

For end-to-end flows, use the mock credential fixtures under `fixtures/` and execute:

```bash
pnpm test:e2e
```

CI pipelines run the same commands plus security scanning via `pnpm audit`.

## Contribution Guidelines

### Coding Standards
- Use TypeScript with strict compiler settings (`"strict": true` in `tsconfig.json`).
- Follow the [Airbnb TypeScript style guide](https://github.com/airbnb/javascript) supplemented with project-specific ESLint rules under `eslint.config.js`.
- Prefer async/await over raw promise chains; handle errors with typed `Result` objects or structured exceptions.
- Document exported functions and classes with TSDoc comments.

### Directory Structure
```
.
├── src/
│   ├── index.ts            # Server bootstrap and MCP transport wiring
│   ├── tools/              # Individual MCP tools exposing World ID capabilities
│   ├── auth/               # JWT helpers, policy evaluators, and credential validators
│   ├── config/             # Environment loading and schema validation
│   └── telemetry/          # Audit logging, metrics, and rate limiting utilities
├── fixtures/               # Mock credentials and proof payloads for testing
├── tests/                  # Unit and integration test suites
└── scripts/                # Developer tooling and CI helpers
```

### Extending Tools
- Add new tools under `src/tools/` and export them through the central registry in `src/tools/index.ts`.
- Each tool must declare required verification level(s) and map them to policy identifiers.
- Provide comprehensive tests covering success, failure, and step-up scenarios.
- Update the provider profile schema so clients can discover the new tool and associated permissions.

### Authorization Policies
- Policies live in `src/auth/policies/`. Each file should export a pure function that evaluates a request context and returns a decision (`allow`, `deny`, or `step_up`).
- Version every policy and embed the version string in issued JWTs to maintain traceability.
- Extend `src/auth/policy-registry.ts` when introducing new policy modules; ensure fallbacks are defined for legacy clients.
- Document policy changes in `CHANGELOG.md` and communicate any breaking requirements to downstream integrators.

## Reference Specifications
- [World ID Docs](https://docs.worldcoin.org/) – Core concepts, proof formats, and developer onboarding.
- [Worldcoin Sign-In with World ID](https://docs.worldcoin.org/id/sign-in) – Details on verification responses and trust levels.
- [Model Context Protocol Specification](https://www.anthropic.com/news/model-context-protocol) – MCP transport and tool invocation semantics.
- [JSON Web Token (JWT) RFC 7519](https://datatracker.ietf.org/doc/html/rfc7519) – Token structure and validation guidance.

