import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "api",
    compatibilityDate: "2024-11-27",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    env: {
      // Environment variables (non-secret config)
      ENVIRONMENT: bindings.text("production"),
      LOG_LEVEL: bindings.text("info"),
      // Hyperdrive for database connection pooling. `cf dev` connects to the
      // packages/db docker-compose database; set
      // CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE to override it.
      HYPERDRIVE: bindings.hyperdrive({
        id: "your-hyperdrive-id",
        dev: { connectionString: "postgres://postgres:postgres@localhost:5432/effect_worker" },
      }),
    },
  },
})
