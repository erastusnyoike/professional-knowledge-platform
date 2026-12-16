import type { APIRoute } from "astro";
import { siteConfig } from "../config";

export const GET: APIRoute = ({ site }) => {
  const origin = (site ?? new URL(siteConfig.origin))
    .toString()
    .replace(/\/+$/, "");

  const body = [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${origin}/sitemap-index.xml`,
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
