import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ProposalValidationError,
  loadAndValidateProposal,
} from "./validate-ai-proposal.mjs";

const PROHIBITED_PREFIXES = ["dist/", ".wrangler/"];
const PROHIBITED_FILES = new Set(["wrangler.jsonc", "public/_headers"]);
const RESTRICTED_PREFIXES = [
  "src/content/experience/",
  "src/content/certifications/",
];

const RECIPROCAL_COLLECTION_MAP = {
  projects: new Set(["technologies", "expertise"]),
  expertise: new Set(["projects", "technologies"]),
  technologies: new Set(["projects", "expertise"]),
};

function toPosix(filePath) {
  return filePath.replaceAll("\\", "/");
}

function failDiff(message) {
  throw new ProposalValidationError(message);
}

function normalizeIdentifier(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
  }).trimEnd();
}

function countFileLines(absolutePath) {
  try {
    const content = fs.readFileSync(absolutePath, "utf8");
    if (!content) {
      return 0;
    }
    return content.split(/\r?\n/).length;
  } catch {
    return 0;
  }
}

export function getGitDiffEntries({ cwd = process.cwd(), base, head } = {}) {
  const entriesByPath = new Map();

  if (base) {
    const targetHead = head || "HEAD";
    const statusOutput = runGit(
      ["diff", "--name-status", "--no-renames", base, targetHead],
      cwd
    );

    if (statusOutput) {
      for (const line of statusOutput.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [rawStatus, ...rest] = line.split("\t");
        const filePath = toPosix(rest.join("\t").trim());
        if (!filePath) continue;
        entriesByPath.set(filePath, {
          status: rawStatus.trim(),
          filePath,
          insertions: 0,
          deletions: 0,
        });
      }
    }

    const numstatOutput = runGit(
      ["diff", "--numstat", "--no-renames", base, targetHead],
      cwd
    );

    if (numstatOutput) {
      for (const line of numstatOutput.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [insRaw, delRaw, ...rest] = line.split("\t");
        const filePath = toPosix(rest.join("\t").trim());
        const entry = entriesByPath.get(filePath);
        if (!entry) continue;
        entry.insertions = Number.isNaN(Number(insRaw)) ? 0 : Number(insRaw);
        entry.deletions = Number.isNaN(Number(delRaw)) ? 0 : Number(delRaw);
      }
    }

    return [...entriesByPath.values()];
  }

  // Working-tree mode (staged + unstaged against HEAD + untracked)
  const trackedStatusOutput = runGit(
    ["diff", "--name-status", "--no-renames", "HEAD"],
    cwd
  );

  if (trackedStatusOutput) {
    for (const line of trackedStatusOutput.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [rawStatus, ...rest] = line.split("\t");
      const filePath = toPosix(rest.join("\t").trim());
      if (!filePath) continue;
      entriesByPath.set(filePath, {
        status: rawStatus.trim(),
        filePath,
        insertions: 0,
        deletions: 0,
      });
    }
  }

  const trackedNumstatOutput = runGit(
    ["diff", "--numstat", "--no-renames", "HEAD"],
    cwd
  );

  if (trackedNumstatOutput) {
    for (const line of trackedNumstatOutput.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [insRaw, delRaw, ...rest] = line.split("\t");
      const filePath = toPosix(rest.join("\t").trim());
      const entry = entriesByPath.get(filePath);
      if (!entry) continue;
      entry.insertions = Number.isNaN(Number(insRaw)) ? 0 : Number(insRaw);
      entry.deletions = Number.isNaN(Number(delRaw)) ? 0 : Number(delRaw);
    }
  }

  const untrackedOutput = runGit(
    ["ls-files", "--others", "--exclude-standard"],
    cwd
  );

  if (untrackedOutput) {
    for (const rawFile of untrackedOutput.split(/\r?\n/)) {
      const filePath = toPosix(rawFile.trim());
      if (!filePath || entriesByPath.has(filePath)) continue;
      entriesByPath.set(filePath, {
        status: "A",
        filePath,
        insertions: countFileLines(path.join(cwd, filePath)),
        deletions: 0,
      });
    }
  }

  return [...entriesByPath.values()];
}

function isAllowedReciprocalFile(proposal, filePath) {
  const allowedTargets = RECIPROCAL_COLLECTION_MAP[proposal.target_collection];
  if (!allowedTargets) {
    return false;
  }

  const match = filePath.match(/^src\/content\/([^/]+)\/([^/]+)\.md$/);
  if (!match) {
    return false;
  }

  const [, collection, fileSlug] = match;
  if (!allowedTargets.has(collection)) {
    return false;
  }

  const normalizedSlug = normalizeIdentifier(fileSlug);
  return proposal.relationship_changes.some(
    (change) =>
      change.field === collection &&
      normalizeIdentifier(change.value) === normalizedSlug
  );
}

export function reconcileProposalWithDiff({
  proposalPath,
  cwd = process.cwd(),
  base,
  head,
  branch,
} = {}) {
  const resolvedProposalPath = path.resolve(cwd, proposalPath);
  const proposal = loadAndValidateProposal(resolvedProposalPath);

  if (branch && branch !== "HEAD" && proposal.branch_name !== branch) {
    failDiff(
      `Proposal branch_name '${proposal.branch_name}' does not match active branch '${branch}'.`
    );
  }

  const entries = getGitDiffEntries({ cwd, base, head });

  if (entries.length === 0) {
    failDiff("No changed files found in Git diff to reconcile against proposal.");
  }

  const relProposal = toPosix(path.relative(cwd, resolvedProposalPath));
  const proposalInsideRepo =
    !relProposal.startsWith("../") && !path.isAbsolute(relProposal);
  const expectedTargetFile = `src/content/${proposal.target_collection}/${proposal.target_slug}.md`;

  const nonProposalEntries = [];
  let targetEntry = null;

  for (const entry of entries) {
    const { filePath } = entry;

    if (
      PROHIBITED_PREFIXES.some((prefix) => filePath.startsWith(prefix)) ||
      PROHIBITED_FILES.has(filePath)
    ) {
      failDiff(
        `Prohibited generated or deployment file modified in Git diff: ${filePath}`
      );
    }

    if (RESTRICTED_PREFIXES.some((prefix) => filePath.startsWith(prefix))) {
      failDiff(`Restricted collection modified in Git diff: ${filePath}`);
    }

    if (proposalInsideRepo && filePath === relProposal) {
      continue;
    }

    nonProposalEntries.push(entry);

    if (filePath === expectedTargetFile) {
      targetEntry = entry;
      continue;
    }

    if (!filePath.startsWith("src/content/")) {
      failDiff(
        `Unexpected non-content file in AI proposal Git diff: ${filePath}`
      );
    }

    if (!isAllowedReciprocalFile(proposal, filePath)) {
      failDiff(
        `Changed file '${filePath}' does not match target '${expectedTargetFile}' or a declared reciprocal relationship.`
      );
    }
  }

  if (nonProposalEntries.length === 0) {
    failDiff(
      "Git diff contains only proposal metadata and no authoritative content changes."
    );
  }

  if (!targetEntry) {
    failDiff(
      `Expected target file '${expectedTargetFile}' was not modified in Git diff.`
    );
  }

  const statusCode = targetEntry.status.charAt(0).toUpperCase();

  if (proposal.operation === "create" && statusCode !== "A") {
    failDiff(
      `Proposal operation is 'create', but Git diff status for '${expectedTargetFile}' is '${targetEntry.status}'.`
    );
  }

  if (proposal.operation === "update" && statusCode !== "M") {
    failDiff(
      `Proposal operation is 'update', but Git diff status for '${expectedTargetFile}' is '${targetEntry.status}'.`
    );
  }

  if (proposal.operation === "delete" && statusCode !== "D") {
    failDiff(
      `Proposal operation is 'delete', but Git diff status for '${expectedTargetFile}' is '${targetEntry.status}'.`
    );
  }

  const expectedFileCounts = new Set([nonProposalEntries.length, entries.length]);
  if (!expectedFileCounts.has(proposal.diff_summary.files_changed)) {
    failDiff(
      `diff_summary.files_changed (${proposal.diff_summary.files_changed}) does not match actual changed file count (${nonProposalEntries.length} content file(s), ${entries.length} total).`
    );
  }

  const actualInsertions = nonProposalEntries.reduce(
    (sum, item) => sum + item.insertions,
    0
  );
  const actualDeletions = nonProposalEntries.reduce(
    (sum, item) => sum + item.deletions,
    0
  );

  if (
    (actualInsertions > 0 || actualDeletions > 0) &&
    proposal.diff_summary.insertions === 0 &&
    proposal.diff_summary.deletions === 0
  ) {
    failDiff(
      "diff_summary reports 0 insertions and 0 deletions despite non-empty line changes in Git diff."
    );
  }

  if (
    proposal.operation === "create" &&
    actualInsertions > 0 &&
    proposal.diff_summary.insertions === 0
  ) {
    failDiff(
      "diff_summary.insertions cannot be 0 for a 'create' proposal with added lines."
    );
  }

  if (
    proposal.operation === "delete" &&
    actualDeletions > 0 &&
    proposal.diff_summary.deletions === 0
  ) {
    failDiff(
      "diff_summary.deletions cannot be 0 for a 'delete' proposal with deleted lines."
    );
  }

  return {
    proposal,
    expectedTargetFile,
    changedFiles: nonProposalEntries.map((item) => item.filePath),
    actualInsertions,
    actualDeletions,
  };
}

function parseCliArgs(argv) {
  const options = {
    proposalPath: "",
    base: undefined,
    head: undefined,
    branch: undefined,
    cwd: process.cwd(),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--base") {
      options.base = argv[++i];
    } else if (arg === "--head") {
      options.head = argv[++i];
    } else if (arg === "--branch") {
      options.branch = argv[++i];
    } else if (arg === "--cwd") {
      options.cwd = path.resolve(argv[++i]);
    } else if (!arg.startsWith("--") && !options.proposalPath) {
      options.proposalPath = arg;
    } else {
      throw new Error(`Unknown or duplicate CLI argument: ${arg}`);
    }
  }

  return options;
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  let options;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`Usage error: ${error.message}`);
    process.exit(2);
  }

  if (!options.proposalPath) {
    console.error(
      "Usage: node scripts/validate-ai-proposal-diff.mjs <proposal.json> [--base <ref>] [--head <ref>] [--branch <branch>] [--cwd <dir>]"
    );
    process.exit(2);
  }

  try {
    const result = reconcileProposalWithDiff(options);
    console.log("AI PROPOSAL <-> GIT DIFF RECONCILIATION PASSED");
    console.log(`Target: ${result.expectedTargetFile}`);
    console.log(`Branch: ${result.proposal.branch_name}`);
    console.log(`Changed content files: ${result.changedFiles.join(", ")}`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exit(1);
  }
}
