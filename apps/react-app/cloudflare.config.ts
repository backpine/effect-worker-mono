import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "react-app",
    compatibilityDate: "2025-04-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./worker/index.ts",
    assets: {
      notFoundHandling: "single-page-application",
      // Route RPC requests to the Worker; everything else is served as a static
      // asset (with SPA fallback). Lets the SPA and the Effect RPC server share one
      // origin, so the client calls the relative path `/rpc`. Both the bare path
      // and the trailing-slash form (what the RPC client actually posts to) route
      // to the Worker.
      runWorkerFirst: ["/rpc", "/rpc/"],
    },
    env: {
      // Hyperdrive — Postgres connection pooling for the RPC worker. `cf dev`
      // connects to the packages/db docker-compose database; set
      // CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE (shell or .env)
      // to override it.
      HYPERDRIVE: bindings.hyperdrive({
        id: "your-hyperdrive-id",
        dev: { connectionString: "postgres://postgres:postgres@localhost:5432/effect_worker" },
      }),
    },
  },
})
