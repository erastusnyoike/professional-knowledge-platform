import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://professional-knowledge-platform.actuarynyoike.workers.dev",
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
