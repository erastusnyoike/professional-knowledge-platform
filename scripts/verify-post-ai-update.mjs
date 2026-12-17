import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const productionOrigin =
  process.env.PKP_PRODUCTION_URL ||
  "https://professional-knowledge-platform.actuarynyoike.workers.dev";
const expectedRoutes = [
  "/",
  "/search/",
  "/projects/",
  "/expertise/",
  "/technologies/",
  "/case-studies/",
  "/certifications/",
  "/experience/",
  "/knowledge/",
  "/knowledge/topics/",
  "/search-index.json",
  "/llms.txt",
];
const requiredSecurityHeaders = [
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
];
const maxWaitMs = 120_000;
const pollMs = 5_000;

let failures = 0;
let fetchFailures = 0;

function pass(message) {
  console.log(`PASS: ${message}`);
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  failures++;
}

function section(title) {
  console.log("");
  console.log("==================================================");
  console.log(` ${title}`);
  console.log("==================================================");
}

function run(command, args) {
  try {
    execFileSync(command, args, {
      cwd: root,
      stdio: "inherit",
      windowsHide: false,
    });
    return true;
  } catch (error) {
    const exitCode = error?.status ?? "unknown";
    const signal = error?.signal ? ` signal=${error.signal}` : "";
    console.error(
      `Nested command failed: ${command} ${args.join(" ")} (exit code: ${exitCode}${signal})`,
    );
    if (error?.stderr) {
      const stderr = Buffer.isBuffer(error.stderr)
        ? error.stderr.toString("utf8").trim()
        : String(error.stderr).trim();
      if (stderr) {
        console.error(stderr);
      }
    }
    return false;
  }
}

function walkHtml(directory) {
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

  if (fs.existsSync(directory)) {
    walk(directory);
  }

  return results;
}

function localFileToRoute(filePath) {
  const dist = path.join(root, "dist");
  const relative = path.relative(dist, filePath).replaceAll(path.sep, "/");

  if (relative === "index.html") {
    return "/";
  }

  if (relative.endsWith("/index.html")) {
    return `/${relative.slice(0, -"/index.html".length)}/`;
  }

  return `/${relative}`;
}

function normalizeUrl(value) {
  return value.replace(/\\/g, "/").replace(/\/$/, "");
}

function getHead(html) {
  const match = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  return match ? match[1] : null;
}

function getMetaContent(head, selector) {
  const match = head.match(selector);
  return match ? match[1] : null;
}

function validateJsonLd(head, route) {
  const scripts = [
    ...head.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ];

  if (scripts.length === 0) {
    fail(`${route}: no JSON-LD in <head>`);
    return;
  }

  for (const match of scripts) {
    const raw = match[1].trim();

    try {
      const parsed = JSON.parse(raw);

      const values = Array.isArray(parsed) ? parsed : [parsed];

      for (const value of values) {
        const graph = Array.isArray(value?.["@graph"])
          ? value["@graph"]
          : [value];

        for (const node of graph) {
          if (String(node?.["@type"] || "").toLowerCase() === "person") {
            fail(`${route}: Person schema detected`);
          }
        }
      }
    } catch (error) {
      fail(`${route}: invalid JSON-LD: ${error.message}`);
    }
  }
}

async function fetchProduction(route) {
  const url = new URL(route, productionOrigin).href;

  try {
    const response = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent": "ProfessionalKnowledgePlatform-PostUpdateVerifier/1.0",
      },
    });

    return { response, url };
  } catch (error) {
    fetchFailures++;
    fail(`Production fetch failed for ${route}: ${error.message}`);
    return null;
  }
}

async function waitForProduction(localHomepage) {
  const started = Date.now();

  while (Date.now() - started <= maxWaitMs) {
    const result = await fetchProduction("/");

    if (result && result.response.ok) {
      const html = await result.response.text();
      const localHead = getHead(localHomepage);

      if (
        localHead &&
        html.includes("<title") &&
        html.includes("Professional Knowledge")
      ) {
        const localTitle = localHead.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";
        const remoteTitle = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";

        if (localTitle === remoteTitle) {
          pass("Production is serving the current build fingerprint.");
          return true;
        }
      }
    }

    const elapsed = Math.round((Date.now() - started) / 1000);
    console.log(`Waiting for production deployment... ${elapsed}s / ${Math.round(maxWaitMs / 1000)}s`);
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  fail("Production did not expose the current build fingerprint within the deployment wait window.");
  return false;
}

console.log("");
console.log("==================================================");
console.log(" PROFESSIONAL KNOWLEDGE PLATFORM ");
console.log(" POST-GOOGLE-AI-STUDIO MASTER VERIFIER ");
console.log("==================================================");
console.log(`Production: ${productionOrigin}`);

section("1. GIT DEPLOYMENT SOURCE");

try {
  const localCommit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim();

  const remoteCommit = execFileSync(
    "git",
    ["ls-remote", "origin", "refs/heads/main"],
    { cwd: root, encoding: "utf8" },
  ).split("\t")[0].trim();

  const workingTree = execFileSync("git", ["status", "--porcelain"], {
    cwd: root,
    encoding: "utf8",
  }).trim();

  console.log(`Local commit : ${localCommit}`);
  console.log(`Remote commit: ${remoteCommit}`);

  if (localCommit !== remoteCommit) {
    fail("Local HEAD does not match origin/main.");
  } else {
    pass(`Local HEAD matches origin/main: ${localCommit}`);
  }

  if (workingTree) {
    console.log(workingTree);
    fail("Working tree is not clean.");
  } else {
    pass("Working tree is clean.");
  }
} catch (error) {
  fail(`Git integrity check failed: ${error.message}`);
}

section("2. LOCAL MASTER VERIFICATION");

if (!run(process.execPath, ["scripts/verify-site.mjs"])) {
  fail("npm run verify failed.");
  console.error("Stopping before production verification.");
  process.exit(1);
}

pass("Local master verification completed.");

section("3. PRODUCTION DEPLOYMENT VERIFICATION");

const localHtmlFiles = walkHtml(path.join(root, "dist"));

if (localHtmlFiles.length === 0) {
  fail("No local generated HTML pages are available for production comparison.");
  process.exit(1);
}

pass(`Local production build contains ${localHtmlFiles.length} HTML pages.`);

const homepage = fs.readFileSync(
  path.join(root, "dist", "index.html"),
  "utf8",
);

await waitForProduction(homepage);

const productionHtml = new Map();

for (const filePath of localHtmlFiles) {
  const route = localFileToRoute(filePath);
  const result = await fetchProduction(route);

  if (!result) {
    continue;
  }

  const { response } = result;

  if (response.status !== 200) {
    fail(`${route}: HTTP ${response.status}`);
    continue;
  }

  const html = await response.text();
  productionHtml.set(route, html);
  pass(`${route}: HTTP 200`);
}

section("4. PRODUCTION HEAD / SEO / STRUCTURED DATA AUDIT");

for (const [route, html] of productionHtml) {
  const head = getHead(html);

  if (!head) {
    fail(`${route}: missing <head>`);
    continue;
  }

  if (/<script\b[^>]*type=["']application\/ld\+json["']/i.test(
    html.replace(head, ""),
  )) {
    fail(`${route}: JSON-LD exists outside <head>`);
  }

  if (!/<link\b[^>]*rel=["'][^"']*icon/i.test(head)) {
    fail(`${route}: favicon link missing`);
  }

  const canonical = getMetaContent(
    head,
    /<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i,
  );

  if (!canonical) {
    fail(`${route}: canonical URL missing`);
  } else if (!canonical.startsWith(productionOrigin)) {
    fail(`${route}: canonical uses unexpected origin: ${canonical}`);
  }

  const ogTitle = getMetaContent(
    head,
    /<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i,
  );

  const ogDescription = getMetaContent(
    head,
    /<meta\b[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i,
  );

  const ogType = getMetaContent(
    head,
    /<meta\b[^>]*property=["']og:type["'][^>]*content=["']([^"']+)["']/i,
  );

  if (!ogTitle || !ogDescription || !ogType) {
    fail(`${route}: incomplete Open Graph metadata`);
  }

  const isKnowledgeArticle =
    route.startsWith("/knowledge/") &&
    route !== "/knowledge/" &&
    !route.startsWith("/knowledge/topics/");

  if (isKnowledgeArticle) {
    if (ogType?.toLowerCase() !== "article") {
      fail(`${route}: knowledge article page must use og:type=article`);
    }
  } else if (ogType?.toLowerCase() !== "website") {
    fail(`${route}: non-article page must use og:type=website`);
  }

  const title = head.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";

  if (/\|\s*Professional Knowledge Platform\s*\|/i.test(title)) {
    fail(`${route}: duplicated title brand suffix`);
  }

  validateJsonLd(head, route);
}

if (productionHtml.size === localHtmlFiles.length) {
  pass(`All ${productionHtml.size} generated pages passed the production HTML fetch.`);
} else {
  fail(
    `Production HTML coverage mismatch: fetched ${productionHtml.size} of ${localHtmlFiles.length} local pages.`,
  );
}

section("5. PRODUCTION REQUIRED ROUTES");

for (const route of expectedRoutes.filter(
  (value) => value !== "/search-index.json" && value !== "/llms.txt",
)) {
  if (!productionHtml.has(route)) {
    fail(`Required production route missing from verification: ${route}`);
  }
}

const llmsResult = await fetchProduction("/llms.txt");

if (!llmsResult) {
  fail("Production /llms.txt could not be fetched.");
} else if (llmsResult.response.status !== 200) {
  fail(`/llms.txt: HTTP ${llmsResult.response.status}`);
} else {
  const llmsContentType = (
    llmsResult.response.headers.get("content-type") || ""
  ).toLowerCase();
  const llmsText = await llmsResult.response.text();

  if (!llmsText.trim()) {
    fail("/llms.txt response is empty.");
  } else if (!llmsContentType.includes("text/plain")) {
    fail(`/llms.txt returned unexpected content-type: ${llmsContentType}`);
  } else if (!llmsText.includes("# Professional Knowledge Platform")) {
    fail("/llms.txt is missing expected platform heading.");
  } else if (!llmsText.includes(`Canonical origin: ${productionOrigin}`)) {
    fail("/llms.txt is missing canonical origin declaration.");
  } else if (
    !llmsText.includes(`${productionOrigin}/search-index.json`) ||
    !llmsText.includes(`${productionOrigin}/sitemap-index.xml`) ||
    !llmsText.includes(`${productionOrigin}/robots.txt`)
  ) {
    fail("/llms.txt is missing required machine-readable endpoint links.");
  } else if (
    llmsText.includes(`${productionOrigin}${productionOrigin}`) ||
    /https?:\/\/[^\s)\]]*https?:\/\//i.test(llmsText)
  ) {
    fail("/llms.txt contains a duplicated origin URL.");
  } else {
    pass(
      `/llms.txt: HTTP 200 (${llmsText.length} chars, platform identity and discovery links verified).`,
    );
  }
}

const searchResult = await fetchProduction("/search-index.json");

if (!searchResult) {
  fail("Production search index could not be fetched.");
} else if (searchResult.response.status !== 200) {
  fail(`/search-index.json: HTTP ${searchResult.response.status}`);
} else {
  try {
    const searchIndex = await searchResult.response.json();

    if (searchIndex.version !== 1) {
      fail(`Production search index version is ${searchIndex.version}, expected 1.`);
    }

    if (
      !Number.isInteger(searchIndex.count) ||
      !Array.isArray(searchIndex.records) ||
      searchIndex.count !== searchIndex.records.length
    ) {
      fail("Production search index count/records are inconsistent.");
    } else {
      pass(`Production search index verified: v1, ${searchIndex.count} records.`);
    }
  } catch (error) {
    fail(`Production search index is invalid JSON: ${error.message}`);
  }
}

section("6. PRODUCTION SECURITY HEADERS");

const homeResult = await fetchProduction("/");

if (homeResult) {
  for (const header of requiredSecurityHeaders) {
    if (homeResult.response.headers.has(header)) {
      pass(`Security header present: ${header}`);
    } else {
      fail(`Security header missing: ${header}`);
    }
  }
}

section("7. FINAL RESULT");

if (failures > 0 || fetchFailures > 0) {
  console.error("");
  console.error(
    `POST-GOOGLE-AI-STUDIO MASTER VERIFICATION FAILED: ${failures + fetchFailures} failure(s).`,
  );
  process.exit(1);
}

console.log("");
console.log("==================================================");
console.log(" POST-GOOGLE-AI-STUDIO MASTER VERIFICATION PASSED ");
console.log("==================================================");
console.log("");
console.log("Git source:            PASS");
console.log("Local validation:      PASS");
console.log("Production routes:    PASS");
console.log("Production SEO:        PASS");
console.log("Production JSON-LD:    PASS");
console.log("Production search:    PASS");
console.log("Security headers:     PASS");
console.log("");
console.log("The Google AI Studio update is independently verified.");
