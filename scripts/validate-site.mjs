import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const dist = path.join(root, "dist");

let failures = 0;

function fail(message) {
  console.error(`FAIL: ${message}`);
  failures++;
}

function pass(message) {
  console.log(`PASS: ${message}`);
}

function getHtmlFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const results = [];

  function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".html")) {
        results.push(fullPath);
      }
    }
  }

  walk(directory);
  return results;
}

function routeToFile(href) {
  let route = href.split("#")[0].split("?")[0];

  if (!route || route === "/") {
    return path.join(dist, "index.html");
  }

  if (!route.startsWith("/")) {
    return null;
  }

  route = route.replace(/^\/+/, "");

  if (route.endsWith(".html")) {
    return path.join(dist, route);
  }

  if (!route.endsWith("/")) {
    route += "/";
  }

  return path.join(dist, route, "index.html");
}

console.log("");
console.log("==================================================");
console.log(" SITE VALIDATION ");
console.log("==================================================");

console.log("");
console.log("=== BUILDING ASTRO SITE ===");

try {
  execSync("npm run build", {
    cwd: root,
    stdio: "inherit",
  });

  pass("Astro production build completed.");
} catch {
  fail("Astro production build failed.");
  console.error("Site validation stopped because the production build failed.");
  process.exit(1);
}

if (!fs.existsSync(dist)) {
  fail("dist directory does not exist after build.");
  process.exit(1);
}

const htmlFiles = getHtmlFiles(dist);

if (htmlFiles.length === 0) {
  fail("No generated HTML files found.");
} else {
  pass(`Generated HTML pages: ${htmlFiles.length}`);
}

const sitemapIndex = path.join(dist, "sitemap-index.xml");
const sitemap = path.join(dist, "sitemap-0.xml");
const llmsTxt = path.join(dist, "llms.txt");

if (fs.existsSync(sitemapIndex)) {
  pass("sitemap-index.xml exists.");
} else {
  fail("sitemap-index.xml is missing.");
}

if (fs.existsSync(sitemap)) {
  pass("sitemap-0.xml exists.");
} else {
  fail("sitemap-0.xml is missing.");
}

if (fs.existsSync(llmsTxt)) {
  const llmsContent = fs.readFileSync(llmsTxt, "utf8");
  if (!llmsContent.trim()) {
    fail("llms.txt is empty.");
  } else if (
    !llmsContent.includes("/search-index.json") ||
    !llmsContent.includes("/sitemap-index.xml")
  ) {
    fail("llms.txt is missing required machine-readable discovery links.");
  } else if (/"@type"\s*:\s*"Person"/i.test(llmsContent)) {
    fail("llms.txt must not contain Person schema attribution.");
  } else {
    pass("llms.txt exists and includes machine-readable platform links.");
  }
} else {
  fail("llms.txt is missing.");
}

const requiredRoutes = [
  "/",
  "/projects/",
  "/expertise/",
  "/experience/",
  "/case-studies/",
  "/technologies/",
  "/knowledge/",
  "/knowledge/topics/",
  "/search/",
  "/certifications/",
];

for (const route of requiredRoutes) {
  const target = routeToFile(route);

  if (target && fs.existsSync(target)) {
    pass(`Required route exists: ${route}`);
  } else {
    fail(`Required route missing: ${route}`);
  }
}

let linksChecked = 0;
let brokenLinks = 0;

for (const htmlFile of htmlFiles) {
  const html = fs.readFileSync(htmlFile, "utf8");

  const hrefMatches = [
    ...html.matchAll(/href=["']([^"']+)["']/gi),
  ];

  for (const match of hrefMatches) {
    const href = match[1];

    if (
      href.startsWith("#") ||
      href.startsWith("http://") ||
      href.startsWith("https://") ||
      href.startsWith("//") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:") ||
      href.startsWith("javascript:") ||
      href.startsWith("/_astro/") ||
      href.startsWith("/favicon") ||
      href.startsWith("/robots.txt") ||
      href.startsWith("/sitemap")
    ) {
      continue;
    }

    linksChecked++;

    const target = routeToFile(href);

    if (target && !fs.existsSync(target)) {
      const source = path.relative(dist, htmlFile);
      fail(`Broken internal link in ${source}: ${href}`);
      brokenLinks++;
    }
  }
}

if (brokenLinks === 0) {
  pass(`Internal links checked: ${linksChecked}; broken links: 0`);
} else {
  fail(`Broken internal links: ${brokenLinks}`);
}

console.log("");
console.log("=== SITE VALIDATION SUMMARY ===");

if (failures > 0) {
  console.error(`Site validation failed with ${failures} error(s).`);
  process.exit(1);
}

console.log("SITE VALIDATION PASSED");