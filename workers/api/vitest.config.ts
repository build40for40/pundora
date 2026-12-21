import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: { r2Buckets: ["RECAPS"], bindings: { ANTHROPIC_API_KEY: "fake-anthropic-api-key", RECAP_MODEL: "fake", RECAP_DEBUG: "true", POSTMARK_SERVER_TOKEN: "test-postmark-token" } },
    }),
  ],
});
