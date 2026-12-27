# Architecture

## Services and data flow

```text
Browser
  | HTTPS REST (VITE_API_URL) + Socket.IO
  v
Commerce API (Express, persistent Node.js process)
  | Prisma
  v
PostgreSQL (local development; production provider not yet verified)

MCP client
  | Streamable HTTP /mcp + JWT bearer token
  v
MCP service (Express + MCP SDK, persistent Node.js process)
  | Prisma (direct database access in the current implementation)
  v
Same PostgreSQL database
```

The browser talks to the Commerce API, not the MCP service. The MCP service currently accesses PostgreSQL directly instead of calling Commerce API HTTP routes; therefore its validators must stay consistent with the REST validators. Both services verify the same JWT bearer tokens and use the same database schema.

## Components

- **Frontend:** React 19, TypeScript, Vite, React Router. `VITE_API_URL` is compiled into the frontend build. JWTs are held in browser local storage and sent as bearer tokens.
- **Commerce API:** Express 5, REST routes, Socket.IO status events, request validation with Zod, and Prisma access to PostgreSQL.
- **MCP service:** Express transport endpoint `/mcp`, Streamable HTTP transport from the MCP TypeScript SDK, and eight tools: restaurant search, menu retrieval, cart operations, order preview/placement, tracking, and cancellation.
- **Database:** Prisma models users, profiles, addresses, restaurants, dishes, carts, orders, confirmation IDs, status history, conversations, and favourites. The versioned migrations are under `prisma/migrations`.
- **Dataset:** `dataset/twiggy_genie_v1` contains restaurant and dish JSON/CSV, plus intent examples. `npm run db:seed` inserts the JSON records and skips existing IDs.

## Order confirmation and status

The REST and MCP placement paths require a user-bound, unused, unexpired confirmation ID created by order preview and verify a cart hash before placement. The REST API then schedules simulated status transitions with in-process timers and emits Socket.IO events. These timers are not durable across process restarts and do not represent real dispatch or driver tracking.

Diet, allergen, budget, and restaurant availability checks are performed in service code, not entrusted to Genie instructions. REST and MCP code paths currently implement some filters independently; keep them aligned and test both paths when changing guardrails.

## Trade-offs and current production status

- Keeping API and MCP as separate persistent Node services preserves Socket.IO and the existing Streamable HTTP server.
- Direct Prisma access from MCP keeps tools independent of REST transport, but duplicates validation and increases drift risk.
- The local DB and current migration history have been validated. Neon connectivity, Vercel/Render service URLs, remote MCP protocol calls, and automatic deployment settings are not verified until provider access is connected.
- Genie conversations are stored in PostgreSQL. Provider calls are non-streaming; token/cost usage is not currently recorded.
