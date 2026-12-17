import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();

let failures = 0;
const results = [];

function pass(message) {
  console.log(`PASS: ${message}`);
  results.push({ status: "PASS", message });
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  results.push({ status: "FAIL", message });
  failures++;
}

function section(title) {
  console.log("");
  console.log("==================================================");
  console.log(` ${title}`);
  console.log("==================================================");
}

function runStage(name, command, args = []) {
  section(name);

  try {
    execFileSync(command, args, {
      cwd: root,
      stdio: "inherit",
      windowsHide: false,
    });

    pass(`${name} completed successfully.`);
  } catch (error) {
    fail(`${name} failed.`);
    return false;
  }

  return true;
}

function requireFile(relativePath) {
  const absolutePath = path.join(root, relativePath);

  if (!fs.existsSync(absolutePath)) {
    fail(`Required file is missing: ${relativePath}`);
    return false;
  }

  pass(`Required file exists: ${relativePath}`);
  return true;
}

function readJson(relativePath) {
  const absolutePath = path.join(root, relativePath);

  try {
    return JSON.parse(fs.readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(`Invalid JSON in ${relativePath}: ${error.message}`);
    return null;
  }
}

console.log("");
console.log("==================================================");
console.log(" PROFESSIONAL KNOWLEDGE PLATFORM ");
console.log(" MASTER VERIFICATION ");
console.log("==================================================");

console.log("");
console.log("This command orchestrates the existing validation");
console.log("layers. It does not duplicate their validation logic.");

section("1. REPOSITORY INTEGRITY");

const requiredScripts = [
  "scripts/validate-content.mjs",
  "scripts/validate-relationships.mjs",
  "scripts/validate-site.mjs",
  "scripts/validate-ai-proposal.mjs",
  "scripts/validate-ai-proposal-diff.mjs",
  "scripts/validate-ci-proposals.mjs",
  "scripts/test-ai-proposal-validator.mjs",
];

for (const file of requiredScripts) {
  requireFile(file);
}

requireFile("package.json");

if (fs.existsSync(path.join(root, ".git"))) {
  pass("Git repository detected.");
} else {
  fail("Git repository metadata is missing.");
}

const packageJson = readJson("package.json");

if (packageJson) {
  if (packageJson.name === "professional-knowledge-platform") {
    pass("Package identity is correct.");
  } else {
    fail(
      `Unexpected package name: ${packageJson.name}`
    );
  }

  if (packageJson.scripts?.build === "astro build") {
    pass("Production build script is configured.");
  } else {
    fail("Production build script is missing or unexpected.");
  }

  if (packageJson.scripts?.["validate:content"]) {
    pass("Content validator script is registered.");
  } else {
    fail("Content validator script is missing.");
  }

  if (packageJson.scripts?.["validate:relationships"]) {
    pass("Relationship validator script is registered.");
  } else {
    fail("Relationship validator script is missing.");
  }

  if (packageJson.scripts?.["validate:site"]) {
    pass("Site validator script is registered.");
  } else {
    fail("Site validator script is missing.");
  }

  if (packageJson.scripts?.["validate:proposal"]) {
    pass("AI proposal validator script is registered.");
  } else {
    fail("AI proposal validator script is missing.");
  }

  if (packageJson.scripts?.["validate:proposal-diff"]) {
    pass("AI proposal diff reconciliation script is registered.");
  } else {
    fail("AI proposal diff reconciliation script is missing.");
  }

  if (packageJson.scripts?.["validate:ci-proposals"]) {
    pass("AI CI proposal gate script is registered.");
  } else {
    fail("AI CI proposal gate script is missing.");
  }

  if (packageJson.scripts?.["test:proposal-validator"]) {
    pass("AI proposal validator test script is registered.");
  } else {
    fail("AI proposal validator test script is missing.");
  }
}

section("2. CONTENT VALIDATION");

if (
  !runStage(
    "Content validation",
    process.platform === "win32" ? "node.exe" : "node",
    ["scripts/validate-content.mjs"]
  )
) {
  console.error(
    "Master verification stopped after content validation failure."
  );
  process.exit(1);
}

section("3. RELATIONSHIP VALIDATION");

if (
  !runStage(
    "Relationship validation",
    process.platform === "win32" ? "node.exe" : "node",
    ["scripts/validate-relationships.mjs"]
  )
) {
  console.error(
    "Master verification stopped after relationship validation failure."
  );
  process.exit(1);
}

section("4. SITE VALIDATION");

if (
  !runStage(
    "Site validation",
    process.platform === "win32" ? "node.exe" : "node",
    ["scripts/validate-site.mjs"]
  )
) {
  console.error(
    "Master verification stopped after site validation failure."
  );
  process.exit(1);
}

section("5. GENERATED ARTIFACT VALIDATION");

const requiredArtifacts = [
  "dist/index.html",
  "dist/robots.txt",
  "dist/llms.txt",
  "dist/sitemap-index.xml",
  "dist/sitemap-0.xml",
  "dist/search-index.json",
];

for (const file of requiredArtifacts) {
  requireFile(file);
}

const distPath = path.join(root, "dist");

if (fs.existsSync(distPath)) {
  const htmlFiles = [];

  function walk(directory) {
    for (const entry of fs.readdirSync(directory, {
      withFileTypes: true,
    })) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (
        entry.isFile() &&
        entry.name.endsWith(".html")
      ) {
        htmlFiles.push(fullPath);
      }
    }
  }

  walk(distPath);

  if (htmlFiles.length > 0) {
    pass(`Generated HTML pages: ${htmlFiles.length}`);
  } else {
    fail("No generated HTML pages were found.");
  }
}

section("6. SEARCH INDEX VALIDATION");

const searchIndex = readJson("dist/search-index.json");

if (searchIndex) {
  if (searchIndex.version === 1) {
    pass("Search index version is 1.");
  } else {
    fail(
      `Unexpected search index version: ${searchIndex.version}`
    );
  }

  if (
    Number.isInteger(searchIndex.count) &&
    searchIndex.count > 0
  ) {
    pass(
      `Search index declares ${searchIndex.count} records.`
    );
  } else {
    fail("Search index count is invalid.");
  }

  if (Array.isArray(searchIndex.records)) {
    pass("Search index records are an array.");

    if (
      searchIndex.records.length === searchIndex.count
    ) {
      pass(
        `Search index count matches records: ${searchIndex.count}.`
      );
    } else {
      fail(
        `Search index count mismatch: declared ${searchIndex.count}, actual ${searchIndex.records.length}.`
      );
    }
  } else {
    fail("Search index records are not an array.");
  }
}

section("7. AI CHANGE-PROPOSAL CONTRACT");

const proposalValidator = path.join(
  root,
  "scripts",
  "validate-ai-proposal.mjs"
);

const proposalSchema = path.join(
  root,
  "schemas",
  "ai-change-proposal.schema.json"
);

const proposalContract = path.join(
  root,
  "docs",
  "ai-change-proposal-contract.md"
);

if (fs.existsSync(proposalValidator)) {
  pass("AI proposal validator exists.");
} else {
  fail("AI proposal validator is missing.");
}

if (fs.existsSync(proposalSchema)) {
  pass("AI proposal JSON schema exists.");

  try {
    JSON.parse(fs.readFileSync(proposalSchema, "utf8"));
    pass("AI proposal JSON schema is valid JSON.");
  } catch (error) {
    fail(
      `AI proposal JSON schema is invalid: ${error.message}`
    );
  }
} else {
  fail("AI proposal JSON schema is missing.");
}

if (fs.existsSync(proposalContract)) {
  pass("AI proposal contract documentation exists.");
} else {
  fail("AI proposal contract documentation is missing.");
}

runStage(
  "AI proposal validator test suite",
  process.platform === "win32" ? "node.exe" : "node",
  ["scripts/test-ai-proposal-validator.mjs"]
);

section("8. FINAL VERIFICATION RESULT");

if (failures > 0) {
  console.error("");
  console.error(
    `MASTER VERIFICATION FAILED: ${failures} failure(s).`
  );
  process.exit(1);
}

console.log("");
console.log("==================================================");
console.log(" MASTER VERIFICATION PASSED ");
console.log("==================================================");
console.log("");
console.log("Content:             PASS");
console.log("Relationships:       PASS");
console.log("Site:                PASS");
console.log("Build artifacts:     PASS");
console.log("Search index:        PASS");
console.log("AI contract:         PASS");
console.log("");
console.log("The website is locally verified and ready for");
console.log("the next controlled workflow stage.");
console.log("");