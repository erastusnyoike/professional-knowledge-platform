import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const productionOrigin =
  process.env.PKP_PRODUCTION_URL ||
  "https://professional-knowledge-platform.actuarynyoike.workers.dev";
const expectedHtmlRoutes = [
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
];
const expectedMachineRoutes = [
  "/robots.txt",
  "/sitemap-index.xml",
  "/sitemap-0.xml",
  "/favicon.svg",
  "/search-index.json",
  "/llms.txt",
];
const expectedRoutes = [...expectedHtmlRoutes, ...expectedMachineRoutes];
const securityHeaderRoutes = [
  "/",
  "/search/",
  "/projects/",
  "/knowledge/",
  "/experience/",
  "/certifications/",
  "/robots.txt",
  "/sitemap-index.xml",
  "/sitemap-0.xml",
  "/favicon.svg",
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
const fetchTimeoutMs = 15_000;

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

function normalizeNewlines(value) {
  return String(value).replace(/\r\n/g, "\n");
}

function sha256(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function extractTitle(html) {
  return html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "";
}

function extractAstroAssets(html) {
  const matches = html.match(/\/_astro\/[^"'\s<>]+/g) || [];
  return [...new Set(matches)].sort();
}

function searchRecordsFingerprint(searchIndex) {
  return sha256(
    JSON.stringify({
      version: searchIndex?.version,
      count: searchIndex?.count,
      records: searchIndex?.records,
    }),
  );
}

function buildLocalFingerprints() {
  const distDir = path.join(root, "dist");
  const homepagePath = path.join(distDir, "index.html");
  const searchIndexPath = path.join(distDir, "search-index.json");
  const llmsPath = path.join(distDir, "llms.txt");
  const sitemapPath = path.join(distDir, "sitemap-0.xml");

  const homepage = fs.readFileSync(homepagePath, "utf8");
  const localHead = getHead(homepage);
  const localSearchIndex = JSON.parse(fs.readFileSync(searchIndexPath, "utf8"));
  const localLlms = normalizeNewlines(fs.readFileSync(llmsPath, "utf8"));
  const localSitemap = normalizeNewlines(fs.readFileSync(sitemapPath, "utf8"));

  return {
    title: localHead ? extractTitle(localHead) : "",
    assetPaths: extractAstroAssets(homepage),
    searchRecordsHash: searchRecordsFingerprint(localSearchIndex),
    llmsHash: sha256(localLlms),
    sitemapHash: sha256(localSitemap),
  };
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

async function fetchProduction(route, { recordFailure = true } = {}) {
  const url = new URL(route, productionOrigin).href;
  const fetchOptions = {
    redirect: "follow",
    headers: {
      "User-Agent": "ProfessionalKnowledgePlatform-PostUpdateVerifier/1.1",
      "Cache-Control": "no-cache",
    },
  };

  if (
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
  ) {
    fetchOptions.signal = AbortSignal.timeout(fetchTimeoutMs);
  }

  try {
    const response = await fetch(url, fetchOptions);
    return { response, url };
  } catch (error) {
    if (recordFailure) {
      fetchFailures++;
      fail(`Production fetch failed for ${route}: ${error.message}`);
    }
    return null;
  }
}

async function waitForProduction(localFingerprints) {
  const started = Date.now();

  while (Date.now() - started <= maxWaitMs) {
    const mismatches = [];
    const [homeRes, searchRes, llmsRes, sitemapRes] = await Promise.all([
      fetchProduction("/", { recordFailure: false }),
      fetchProduction("/search-index.json", { recordFailure: false }),
      fetchProduction("/llms.txt", { recordFailure: false }),
      fetchProduction("/sitemap-0.xml", { recordFailure: false }),
    ]);

    if (!homeRes || !homeRes.response.ok) {
      mismatches.push("/ unavailable");
    } else {
      const html = await homeRes.response.text();
      const remoteTitle = extractTitle(html);
      const remoteAssets = extractAstroAssets(html);

      if (
        !html.includes("<title") ||
        !html.includes("Professional Knowledge") ||
        remoteTitle !== localFingerprints.title
      ) {
        mismatches.push("homepage title");
      }

      if (
        JSON.stringify(remoteAssets) !==
        JSON.stringify(localFingerprints.assetPaths)
      ) {
        mismatches.push("hashed _astro assets");
      }
    }

    if (!searchRes || !searchRes.response.ok) {
      mismatches.push("/search-index.json unavailable");
    } else {
      try {
        const remoteSearch = await searchRes.response.json();
        if (
          searchRecordsFingerprint(remoteSearch) !==
          localFingerprints.searchRecordsHash
        ) {
          mismatches.push("search-index.json records");
        }
      } catch {
        mismatches.push("search-index.json parse");
      }
    }

    if (!llmsRes || !llmsRes.response.ok) {
      mismatches.push("/llms.txt unavailable");
    } else {
      const remoteLlms = normalizeNewlines(await llmsRes.response.text());
      if (sha256(remoteLlms) !== localFingerprints.llmsHash) {
        mismatches.push("llms.txt digest");
      }
    }

    if (!sitemapRes || !sitemapRes.response.ok) {
      mismatches.push("/sitemap-0.xml unavailable");
    } else {
      const remoteSitemap = normalizeNewlines(await sitemapRes.response.text());
      if (sha256(remoteSitemap) !== localFingerprints.sitemapHash) {
        mismatches.push("sitemap-0.xml digest");
      }
    }

    if (mismatches.length === 0) {
      pass(
        `Production matches local build fingerprints (assets=${localFingerprints.assetPaths.length}, search=${localFingerprints.searchRecordsHash.slice(0, 12)}, llms=${localFingerprints.llmsHash.slice(0, 12)}, sitemap=${localFingerprints.sitemapHash.slice(0, 12)}).`,
      );
      return true;
    }

    const elapsed = Math.round((Date.now() - started) / 1000);
    console.log(
      `Waiting for production deployment (${mismatches.join(", ")})... ${elapsed}s / ${Math.round(maxWaitMs / 1000)}s`,
    );
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  fail(
    "Production did not expose the current build fingerprints within the deployment wait window.",
  );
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
  )
    .split("\t")[0]
    .trim();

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

const localFingerprints = buildLocalFingerprints();
await waitForProduction(localFingerprints);

const productionHtml = new Map();
const routeHeaders = new Map();

for (const filePath of localHtmlFiles) {
  const route = localFileToRoute(filePath);
  const result = await fetchProduction(route);

  if (!result) {
    continue;
  }

  const { response } = result;
  routeHeaders.set(route, response.headers);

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

  if (
    /<script\b[^>]*type=["']application\/ld\+json["']/i.test(
      html.replace(head, ""),
    )
  ) {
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

  const title = extractTitle(head);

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

section("5. PRODUCTION REQUIRED ROUTES & ENDPOINTS");

for (const route of expectedHtmlRoutes) {
  if (!productionHtml.has(route)) {
    fail(`Required production route missing from verification: ${route}`);
  } else {
    pass(`Required HTML route present: ${route}`);
  }
}

const robotsResult = await fetchProduction("/robots.txt");

if (!robotsResult) {
  fail("Production /robots.txt could not be fetched.");
} else {
  routeHeaders.set("/robots.txt", robotsResult.response.headers);
  if (robotsResult.response.status !== 200) {
    fail(`/robots.txt: HTTP ${robotsResult.response.status}`);
  } else {
    const robotsContentType = (
      robotsResult.response.headers.get("content-type") || ""
    ).toLowerCase();
    const robotsText = await robotsResult.response.text();

    if (!robotsText.trim()) {
      fail("/robots.txt response is empty.");
    } else if (!robotsContentType.includes("text/plain")) {
      fail(`/robots.txt returned unexpected content-type: ${robotsContentType}`);
    } else if (
      !robotsText.includes("User-agent: *") ||
      !robotsText.includes("Allow: /") ||
      !robotsText.includes(`Sitemap: ${productionOrigin}/sitemap-index.xml`)
    ) {
      fail("/robots.txt is missing expected directives or sitemap origin.");
    } else {
      pass("/robots.txt: HTTP 200 (text/plain, directives and sitemap origin verified).");
    }
  }
}

const sitemapIndexResult = await fetchProduction("/sitemap-index.xml");

if (!sitemapIndexResult) {
  fail("Production /sitemap-index.xml could not be fetched.");
} else {
  routeHeaders.set("/sitemap-index.xml", sitemapIndexResult.response.headers);
  if (sitemapIndexResult.response.status !== 200) {
    fail(`/sitemap-index.xml: HTTP ${sitemapIndexResult.response.status}`);
  } else {
    const sitemapIndexType = (
      sitemapIndexResult.response.headers.get("content-type") || ""
    ).toLowerCase();
    const sitemapIndexXml = await sitemapIndexResult.response.text();

    if (!sitemapIndexXml.trim()) {
      fail("/sitemap-index.xml response is empty.");
    } else if (!sitemapIndexType.includes("xml")) {
      fail(
        `/sitemap-index.xml returned unexpected content-type: ${sitemapIndexType}`,
      );
    } else if (
      !sitemapIndexXml.includes("<sitemapindex") ||
      !sitemapIndexXml.includes(`${productionOrigin}/sitemap-0.xml`)
    ) {
      fail("/sitemap-index.xml is missing <sitemapindex> or sitemap-0.xml URL.");
    } else {
      pass("/sitemap-index.xml: HTTP 200 (XML sitemap index verified).");
    }
  }
}

const sitemapZeroResult = await fetchProduction("/sitemap-0.xml");

if (!sitemapZeroResult) {
  fail("Production /sitemap-0.xml could not be fetched.");
} else {
  routeHeaders.set("/sitemap-0.xml", sitemapZeroResult.response.headers);
  if (sitemapZeroResult.response.status !== 200) {
    fail(`/sitemap-0.xml: HTTP ${sitemapZeroResult.response.status}`);
  } else {
    const sitemapZeroType = (
      sitemapZeroResult.response.headers.get("content-type") || ""
    ).toLowerCase();
    const sitemapZeroXml = normalizeNewlines(
      await sitemapZeroResult.response.text(),
    );

    if (!sitemapZeroXml.trim()) {
      fail("/sitemap-0.xml response is empty.");
    } else if (!sitemapZeroType.includes("xml")) {
      fail(
        `/sitemap-0.xml returned unexpected content-type: ${sitemapZeroType}`,
      );
    } else if (
      !sitemapZeroXml.includes("<urlset") ||
      !sitemapZeroXml.includes(`<loc>${productionOrigin}/</loc>`)
    ) {
      fail("/sitemap-0.xml is missing <urlset> or root canonical <loc>.");
    } else if (sha256(sitemapZeroXml) !== localFingerprints.sitemapHash) {
      fail("/sitemap-0.xml does not match local build artifact.");
    } else {
      pass("/sitemap-0.xml: HTTP 200 (XML urlset and canonical parity verified).");
    }
  }
}

const faviconResult = await fetchProduction("/favicon.svg");

if (!faviconResult) {
  fail("Production /favicon.svg could not be fetched.");
} else {
  routeHeaders.set("/favicon.svg", faviconResult.response.headers);
  if (faviconResult.response.status !== 200) {
    fail(`/favicon.svg: HTTP ${faviconResult.response.status}`);
  } else {
    const faviconType = (
      faviconResult.response.headers.get("content-type") || ""
    ).toLowerCase();
    const faviconBody = await faviconResult.response.text();

    if (!faviconBody.trim()) {
      fail("/favicon.svg response is empty.");
    } else if (!faviconType.includes("image/svg+xml")) {
      fail(`/favicon.svg returned unexpected content-type: ${faviconType}`);
    } else if (!faviconBody.includes("<svg")) {
      fail("/favicon.svg is missing <svg> root element.");
    } else {
      pass("/favicon.svg: HTTP 200 (image/svg+xml verified).");
    }
  }
}

const llmsResult = await fetchProduction("/llms.txt");

if (!llmsResult) {
  fail("Production /llms.txt could not be fetched.");
} else {
  routeHeaders.set("/llms.txt", llmsResult.response.headers);
  if (llmsResult.response.status !== 200) {
    fail(`/llms.txt: HTTP ${llmsResult.response.status}`);
  } else {
    const llmsContentType = (
      llmsResult.response.headers.get("content-type") || ""
    ).toLowerCase();
    const llmsText = normalizeNewlines(await llmsResult.response.text());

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
    } else if (sha256(llmsText) !== localFingerprints.llmsHash) {
      fail("/llms.txt does not match local build artifact.");
    } else {
      pass(
        `/llms.txt: HTTP 200 (${llmsText.length} chars, platform identity, discovery links, and build parity verified).`,
      );
    }
  }
}

const searchResult = await fetchProduction("/search-index.json");

if (!searchResult) {
  fail("Production search index could not be fetched.");
} else {
  routeHeaders.set("/search-index.json", searchResult.response.headers);
  if (searchResult.response.status !== 200) {
    fail(`/search-index.json: HTTP ${searchResult.response.status}`);
  } else {
    const searchContentType = (
      searchResult.response.headers.get("content-type") || ""
    ).toLowerCase();
    if (!searchContentType.includes("application/json")) {
      fail(
        `/search-index.json returned unexpected content-type: ${searchContentType}`,
      );
    }

    try {
      const searchIndex = await searchResult.response.json();

      if (searchIndex.version !== 1) {
        fail(
          `Production search index version is ${searchIndex.version}, expected 1.`,
        );
      }

      if (
        !Number.isInteger(searchIndex.count) ||
        searchIndex.count <= 0 ||
        !Array.isArray(searchIndex.records) ||
        searchIndex.count !== searchIndex.records.length
      ) {
        fail("Production search index count/records are invalid or inconsistent.");
      } else if (
        searchRecordsFingerprint(searchIndex) !==
        localFingerprints.searchRecordsHash
      ) {
        fail(
          "Production search index records differ from local build artifact.",
        );
      } else {
        pass(
          `Production search index verified: v1, ${searchIndex.count} records (content-type and local build parity verified).`,
        );
      }
    } catch (error) {
      fail(`Production search index is invalid JSON: ${error.message}`);
    }
  }
}

section("6. PRODUCTION SECURITY HEADERS");

for (const route of securityHeaderRoutes) {
  let headers = routeHeaders.get(route);

  if (!headers) {
    const res = await fetchProduction(route);
    if (!res) {
      continue;
    }
    headers = res.response.headers;
    routeHeaders.set(route, headers);
  }

  const missingHeaders = requiredSecurityHeaders.filter(
    (header) => !headers.has(header),
  );

  if (missingHeaders.length === 0) {
    pass(`${route}: all ${requiredSecurityHeaders.length} security headers present`);
  } else {
    fail(`${route}: missing security header(s): ${missingHeaders.join(", ")}`);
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
console.log(`Required routes verified: ${expectedRoutes.length}`);
console.log("Git source:            PASS");
console.log("Local validation:      PASS");
console.log("Production routes:    PASS");
console.log("Production SEO:        PASS");
console.log("Production JSON-LD:    PASS");
console.log("Production endpoints:  PASS");
console.log("Production search:    PASS");
console.log("Security headers:     PASS");
console.log("");
console.log("The Google AI Studio update is independently verified.");
