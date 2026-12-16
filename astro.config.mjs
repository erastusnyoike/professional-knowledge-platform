import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { siteConfig } from "./src/config.ts";

export default defineConfig({
  site: siteConfig.origin,
  integrations: [sitemap()],
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
  vite: {
    server: {
      allowedHosts: true,
    },
  },
});
