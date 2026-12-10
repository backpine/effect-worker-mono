import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "mcp",
    compatibilityDate: "2024-11-27",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    env: {
      // Typed as `string`, not the literal default: `cf dev` overrides both with --var.
      API_URL: bindings.text<string>("http://127.0.0.1:8787"),
      LOCAL_USER_TOOLS: bindings.text<string>("false"),
    },
  },
})
