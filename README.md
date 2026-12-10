# Effect Worker Monorepo

A full-stack TypeScript monorepo built on [Effect](https://effect.website) v4 and
Cloudflare Workers. One set of schemas and contracts powers a REST API, a React
app talking to its Worker over RPC, a CLI, an MCP server, and schema-validated AI
operations. It's meant as a reference setup for new Effect projects, for people
and coding agents alike.

## What's inside

| Effect module | Where | Used for |
| --- | --- | --- |
| `Schema` | `packages/domain` | Branded types, typed errors, and validation shared by every app |
| `HttpApi` (`effect/http-api`) | `packages/contracts/src/api`, `apps/api` | The REST contract, its handlers, the OpenAPI document, and typed clients |
| `Rpc` (`effect/rpc`) | `packages/contracts/src/rpc`, `apps/react-app/worker` | Typed procedures between the React app and its Worker |
| `Atom` (`effect/reactivity`, `@effect/atom-react`) | `apps/react-app/src/atoms` | React queries and mutations with cache invalidation |
| `Command` (`effect/cli`) | `apps/cli` | A CLI that calls the API through the HTTP contract |
| `McpServer` (`effect/ai`) | `apps/mcp` | MCP tools that call the API through the HTTP contract |
| `LanguageModel` (`effect/ai`) | `packages/ai` | Schema-validated AI operations with prompt evals |
| `SqlClient` (`effect/sql`, `@effect/sql-pg`) | `packages/db` | Query programs over PostgreSQL |

## Quick start

Use Bun 1.4.5, pinned in `package.json`. The Workers run, build, and deploy
with the [Cloudflare CLI](https://developers.cloudflare.com/cf/) (`cf`), which
needs Node.js 22.23+, 24.22+, or 26.12+ (see [Cloudflare CLI](#cloudflare-cli)).
The tests need Docker.

```bash
bun install      # Install dependencies
bun run build    # Build packages and apps
bun run check    # Type check
bun test         # Run all tests (Docker running)
```

Then start the app you're working on (see [Local development](#local-development)):

```bash
bun run --filter api dev         # REST API on http://127.0.0.1:8787
bun run --filter react-app dev   # React app + RPC Worker on http://localhost:3001
bun run --filter mcp dev         # MCP Worker on http://127.0.0.1:8788/mcp
bun apps/cli/src/index.ts --help # CLI
```

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                             Applications                             │
│  ┌────────────┐  ┌──────────────────┐  ┌────────────┐  ┌──────────┐  │
│  │    api     │  │    react-app     │  │    mcp     │  │   cli    │  │
│  │  REST API  │  │ SPA + RPC Worker │  │ MCP Worker │  │ Bun CLI  │  │
│  └────────────┘  └──────────────────┘  └────────────┘  └──────────┘  │
├──────────────────────────────────────────────────────────────────────┤
│                           Shared packages                            │
│ ┌────────┐ ┌───────────┐ ┌────────┐ ┌────────────┐ ┌──────┐ ┌──────┐ │
│ │ domain │ │ contracts │ │   db   │ │ cloudflare │ │  ai  │ │  ui  │ │
│ └────────┘ └───────────┘ └────────┘ └────────────┘ └──────┘ └──────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

The api and react-app Workers own the database connections. The mcp Worker
and the CLI never touch the database: they call the REST API through clients
generated from the same `WorkerApi` contract the API implements.

```
@repo/domain      schemas and errors                       (no internal deps)
@repo/contracts   HTTP and RPC definitions                 → domain
@repo/db          Drizzle schema, Database tag, queries    → domain
@repo/cloudflare  Effect Worker adapter, typed bindings    (standalone)
@repo/ai          AI operations                            (standalone)
@repo/ui          React controls and design tokens         (standalone)
apps/*            entry points, handlers, live layers      → the above
```

## Applications

### `api`

REST API built with `effect/http-api` and served by `@repo/cloudflare`.

- `GET /api/health`: health check
- `GET /api/users`: list users
- `GET /api/users/:id`: get a user by ID
- `POST /api/users`: create a user
- `GET /api/openapi.json`: OpenAPI document
- `GET /api/docs`: interactive Scalar API reference

`src/index.ts` is the whole entry point: it picks the live database layer and
hands it to `makeWorker` in `src/runtime.ts`.

### `react-app`

A React SPA (Vite, TanStack Router, Tailwind) and an Effect RPC Worker on one
origin. The Worker serves the shared `UsersRpc` group at `/rpc`. Every other
path is a static asset with SPA fallback. React calls the procedures through
the typed client and atoms in `src/atoms/`.

Reusable controls and design tokens come from `@repo/ui` (`@repo/ui/button`,
`@repo/ui/text-field`). The app loads the UI SDK stylesheet and the shared theme
in `src/styles.css`.

### `mcp`

A standalone MCP Worker (Streamable HTTP at `/mcp`) with schema-validated tools
that call the API: `health`, plus `get_user` in local development. See the
[MCP guide](apps/mcp/README.md) for setup, deployment, and tests.

### `cli`

A Bun CLI for API health and user management. Arguments are validated with the
domain schemas, and requests go through the shared HTTP contract.

```bash
export API_URL=http://localhost:8787
bun apps/cli/src/index.ts users list --json
bun apps/cli/src/index.ts users create --email ada@example.com --name Ada
```

See the [CLI guide](apps/cli/README.md) for commands, exit codes, and tests.

## Packages

All packages use the `@repo/*` namespace.

### `@repo/domain`

Core schemas and errors (Effect Schema). Errors carry their HTTP status, so the
API maps them automatically:

```typescript
export class UserNotFoundError extends S.TaggedError<UserNotFoundError>()(
  "UserNotFoundError",
  { id: S.Number, message: S.String },
  { httpApiStatus: 404 }
) {}
```

### `@repo/contracts`

The contract between clients and servers.

- `@repo/contracts/api`: `WorkerApi` with `HealthGroup` and `UsersGroup` (served under `/api`), and `ApiOriginSchema` for client configuration
- `@repo/contracts/rpc`: `UsersRpc` (`getUser`, `listUsers`, `createUser`)

### `@repo/db`

Drizzle tables and migrations, the `Database` service, the scoped `connect`
factory, and reusable query programs written with the Effect SQL template tag
and decoded with Effect Schema.

```typescript
import { UserQueries } from "@repo/db/queries"

// The caller provides the Database service.
const user = yield* UserQueries.findUserById(id)
```

See the [DB package guide](packages/db/README.md) for adding queries, changing
the schema, and testing against Postgres.

### `@repo/cloudflare`

The Effect Worker adapter and typed binding wrappers. `Worker.make` owns the
isolate and request scopes. `makeCloudflare` gives cast-free accessors over the
`Env` that `cf workers types` generates from each app's `cloudflare.config.ts`:

```typescript
const { hyperdrive, r2, kv, queue } = makeCloudflare<Env>(() => env)

// In a handler:
const { connectionString } = yield* hyperdrive((e) => e.HYPERDRIVE)
```

### `@repo/ai`

Schema-validated AI operations built on `LanguageModel.generateObject`, with
versioned prompt layers and a prompt eval runner. The example drafts an email
and runs without credentials. See the [AI package guide](packages/ai/README.md).

### `@repo/ui`

React controls, component CSS, and design tokens built on UI SDK.

## Worker lifecycle

Every Worker is built with `Worker.make`. The router, handler layers, and RPC
server or MCP registrations are built once per isolate and reused across
requests. Each request gets a fresh scope and the Cloudflare execution context.

Database connections are per request. The entry point passes a database layer
to the handlers. After a request is decoded, the handler provides that layer:
it reads the Hyperdrive binding, opens a connection, and releases it when the
request's scope closes. Each call in an RPC batch owns its connection. Health
and OpenAPI never connect.

Because queries only ask for the `Database` service, the same contracts,
handlers, and queries can run anywhere. Only the entry point decides how the
services are provided.

## Local development

Start Postgres and apply the migrations:

```bash
cd packages/db
docker compose up -d --wait
DATABASE_URL=postgres://postgres:postgres@localhost:5432/effect_worker bun run db:migrate
```

`cf dev` connects the api and react-app Hyperdrive bindings to this database
through `dev.connectionString` in their `cloudflare.config.ts`. To use another
database, export an override whose suffix matches the binding name:

```bash
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="postgres://user:pass@host:5432/db"
```

Deploy an app from the repo root with `bun run --filter <app> deploy` (api,
react-app, or mcp), which runs `cf deploy`. Set your Hyperdrive ID in each
`cloudflare.config.ts` first, and `API_URL` for mcp. Sign in once with
`cf auth login`, or set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in CI.

## Cloudflare CLI

Each Worker app (api, react-app, mcp) declares its name, compatibility
settings, bindings, and assets in a typed `cloudflare.config.ts`:

```typescript
import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "api",
    compatibilityDate: "2024-11-27",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    env: {
      MY_KV: bindings.kv({ id: "xxx" }),
      MY_R2: bindings.r2({ name: "xxx" }),
      HYPERDRIVE: bindings.hyperdrive({ id: "xxx" }),
    },
  },
})
```

The app scripts call `cf`, which each Worker app pins from the root catalog:

| Script | Runs | Does |
| --- | --- | --- |
| `dev` | `cf dev` | Local dev server |
| `build` | `cf build` | Writes Build Output to `.cloudflare/output/v1/` |
| `deploy` | `cf deploy` | Builds, uploads, and deploys |
| `cf-typegen` | `cf workers types` | Writes `Env` and runtime types to `.cloudflare/types/` |

- api and mcp build with Wrangler's bundler, which `cf` runs from the app's own
  `node_modules`. react-app builds with Vite and the Cloudflare Vite plugin 2.
- `.cloudflare/` is generated and ignored by Git. Each app's `check` script
  regenerates the types before running `tsc`.
- `cf` does not run on Bun. The scripts start it with Node.js, so never call it
  through `bun --bun`.
- `cf` keeps its own login and does not reuse Wrangler's. For command
  equivalents, see [cf for Wrangler users](https://developers.cloudflare.com/cf/wrangler/).

## Project structure

```
effect-worker-mono/
├── apps/
│   ├── api/                  # REST API Worker
│   │   ├── cloudflare.config.ts  # Worker config and bindings (cf)
│   │   └── src/
│   │       ├── index.ts      # Entry point: selects the live layers
│   │       ├── runtime.ts    # Router and API groups
│   │       ├── handlers/     # Handler implementations
│   │       └── services/     # Request-time service layers
│   ├── react-app/
│   │   ├── src/              # SPA: routes and atoms calling /rpc
│   │   └── worker/           # Effect RPC server (UsersRpc) at /rpc
│   ├── mcp/                  # MCP Worker: tools and generated API client
│   └── cli/                  # Bun CLI: commands and generated API client
├── packages/
│   ├── domain/               # Schemas and errors
│   ├── contracts/            # api/ (HttpApi) and rpc/ (RpcGroup)
│   ├── db/                   # Drizzle schema, migrations, connect, queries
│   ├── cloudflare/           # Worker adapter and binding wrappers
│   ├── ai/                   # AI operations, examples, and evals
│   └── ui/                   # React controls and design tokens
├── .agents/skills/           # Agent skills: effect-atom, ui-sdk
├── .claude/skills/           # Agent skill: effect-v4
└── repos/effect/             # Vendored Effect source, for reference
```

## Scripts

| Command | Description |
| --- | --- |
| `bun run build` | Build packages and apps |
| `bun run check` | Type check every package and app |
| `bun test` | Run all tests (Docker running) |
| `bun run test:db` | Run the PostgreSQL suite |
| `bun run coverage` | Generate a coverage report |
| `bun run clean` | Remove package `dist` folders |

GitHub Actions runs the build, type check, migration check, and tests on every
push and pull request to `main`.

## Working with agents

[CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md) cover the commands, the
package layout, where new code goes, and which skill to follow for Effect Atom
and UI SDK work. Effect v4's web docs lag behind the code, so the effect-v4
skill points agents at real source: the installed `node_modules/effect` is
the exact version in use, and `repos/effect` is an older vendored snapshot.

## Tech stack

| Category | Technology |
| --- | --- |
| Runtime | Cloudflare Workers (Bun for the CLI) |
| Framework | Effect v4 (`effect@4.1.5`) |
| HTTP | `effect/http`, `effect/http-api` |
| RPC | `effect/rpc` |
| CLI | `effect/cli`, `@effect/platform-bun` |
| MCP and AI | `effect/ai`, `@effect/ai-openai` (evals) |
| UI | React 19, Vite, TanStack Router, Tailwind, UI SDK, `@effect/atom-react` |
| Database | PostgreSQL via `@effect/sql-pg` and Hyperdrive; Drizzle ORM `0.45.4` schema, Drizzle Kit `0.31.11` migrations |
| Build and test | Bun workspaces, TypeScript, Bun test |
| Deployment | Cloudflare CLI (`cf`) |

## License

See [LICENSE](./LICENSE) for details.
