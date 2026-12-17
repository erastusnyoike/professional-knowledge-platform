import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ProposalValidationError,
  loadAndValidateProposal,
} from "./validate-ai-proposal.mjs";
import {
  getGitDiffEntries,
  reconcileProposalWithDiff,
} from "./validate-ai-proposal-diff.mjs";

function toPosix(filePath) {
  return filePath.replaceAll("\\", "/");
}

function failCi(message) {
  throw new ProposalValidationError(message);
}

function runGitOptional(args, cwd) {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
    }).trim();
  } catch {
    return "";
  }
}

function resolveBranchName(explicitBranch, cwd) {
  if (explicitBranch) {
    return explicitBranch.trim();
  }

  const envBranch =
    process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || "";
  if (envBranch.trim()) {
    return envBranch.trim();
  }

  const gitBranch = runGitOptional(["rev-parse", "--abbrev-ref", "HEAD"], cwd);
  return gitBranch || "HEAD";
}

function refExists(ref, cwd) {
  if (!ref) return false;
  try {
    execFileSync("git", ["rev-parse", "--verify", ref], {
      cwd,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function resolveBaseRef(explicitBase, cwd, activeBranch) {
  if (explicitBase) {
    return explicitBase;
  }

  if (process.env.GITHUB_BASE_REF) {
    const remoteBase = `origin/${process.env.GITHUB_BASE_REF}`;
    if (refExists(remoteBase, cwd)) {
      return remoteBase;
    }
    if (refExists(process.env.GITHUB_BASE_REF, cwd)) {
      return process.env.GITHUB_BASE_REF;
    }
  }

  if (activeBranch.startsWith("ai/")) {
    const workingDiff = getGitDiffEntries({ cwd, head: "HEAD" });
    if (workingDiff.length === 0) {
      let bestBase;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const candidate of ["main", "origin/main"]) {
        if (!refExists(candidate, cwd)) continue;
        const mergeBase = runGitOptional(["merge-base", candidate, "HEAD"], cwd);
        if (!mergeBase) continue;
        const countRaw = runGitOptional(
          ["rev-list", "--count", `${mergeBase}..HEAD`],
          cwd
        );
        const distance = Number(countRaw);
        if (!Number.isNaN(distance) && distance < bestDistance) {
          bestDistance = distance;
          bestBase = mergeBase;
        }
      }

      if (bestBase) {
        return bestBase;
      }
    }
  }

  return undefined;
}

function listJsonFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();
}

export function validateCiProposals({
  cwd = process.cwd(),
  branch,
  base,
  head = "HEAD",
  proposalsDir = "proposals",
} = {}) {
  const activeBranch = resolveBranchName(branch, cwd);
  const resolvedProposalsDir = path.resolve(cwd, proposalsDir);
  const proposalsPrefix = `${toPosix(proposalsDir).replace(/\/+$/, "")}/`;

  if (!activeBranch.startsWith("ai/")) {
    const existingFiles = listJsonFiles(resolvedProposalsDir);
    for (const fileName of existingFiles) {
      loadAndValidateProposal(path.join(resolvedProposalsDir, fileName));
    }

    return {
      mode: "non-ai-branch",
      branch: activeBranch,
      validatedProposals: existingFiles.map((f) => `${proposalsPrefix}${f}`),
    };
  }

  // ai/* branch governance gate
  const effectiveBase = resolveBaseRef(base, cwd, activeBranch);
  const diffEntries = getGitDiffEntries({ cwd, base: effectiveBase, head });

  const changedProposalEntries = diffEntries.filter(
    (entry) =>
      entry.filePath.startsWith(proposalsPrefix) &&
      entry.filePath.endsWith(".json") &&
      entry.status.charAt(0).toUpperCase() !== "D"
  );

  let candidateProposalRelPaths = changedProposalEntries.map(
    (entry) => entry.filePath
  );

  // Fallback only if base ref was not specified and working tree has clean committed proposal on ai/*
  if (candidateProposalRelPaths.length === 0 && !effectiveBase) {
    const allFiles = listJsonFiles(resolvedProposalsDir).map(
      (name) => `${proposalsPrefix}${name}`
    );
    for (const relPath of allFiles) {
      const proposal = loadAndValidateProposal(path.resolve(cwd, relPath));
      if (proposal.branch_name === activeBranch) {
        candidateProposalRelPaths.push(relPath);
      }
    }
  }

  if (candidateProposalRelPaths.length === 0) {
    failCi(
      `Branch '${activeBranch}' uses the ai/ namespace and requires an added or updated AI Change Proposal JSON file under ${proposalsPrefix}.`
    );
  }

  if (candidateProposalRelPaths.length > 1) {
    failCi(
      `One coherent ai/* branch must modify at most one active AI Change Proposal file; found ${candidateProposalRelPaths.length}: ${candidateProposalRelPaths.join(", ")}`
    );
  }

  const proposalRelPath = candidateProposalRelPaths[0];
  const proposal = loadAndValidateProposal(path.resolve(cwd, proposalRelPath));

  if (proposal.branch_name !== activeBranch) {
    failCi(
      `Proposal branch_name '${proposal.branch_name}' does not match active branch '${activeBranch}'.`
    );
  }

  if (proposal.human_approval.status !== "pending") {
    failCi(
      `AI proposal on unmerged ai/* branch '${activeBranch}' must keep human_approval.status = 'pending' until human PR approval.`
    );
  }

  if (proposal.merge_commit !== null) {
    failCi(
      `AI proposal on unmerged ai/* branch '${activeBranch}' must leave merge_commit as null.`
    );
  }

  if (proposal.pull_request.state === "merged") {
    failCi(
      `AI proposal on unmerged ai/* branch '${activeBranch}' cannot declare pull_request.state = 'merged'.`
    );
  }

  const reconciliation = reconcileProposalWithDiff({
    proposalPath: proposalRelPath,
    cwd,
    base: effectiveBase,
    head,
    branch: activeBranch,
  });

  return {
    mode: "ai-branch",
    branch: activeBranch,
    validatedProposals: [proposalRelPath],
    reconciliation,
  };
}

function parseCliArgs(argv) {
  const options = {
    cwd: process.cwd(),
    branch: undefined,
    base: undefined,
    head: "HEAD",
    proposalsDir: "proposals",
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--branch") {
      options.branch = argv[++i];
    } else if (arg === "--base") {
      options.base = argv[++i];
    } else if (arg === "--head") {
      options.head = argv[++i];
    } else if (arg === "--proposals-dir") {
      options.proposalsDir = argv[++i];
    } else if (arg === "--cwd") {
      options.cwd = path.resolve(argv[++i]);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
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

  try {
    const result = validateCiProposals(options);
    if (result.mode === "non-ai-branch") {
      console.log(
        `PASS: Branch '${result.branch}' does not require an AI Change Proposal (${result.validatedProposals.length} existing proposal(s) checked).`
      );
    } else {
      console.log(
        `PASS: AI branch '${result.branch}' verified against proposal '${result.validatedProposals[0]}' and Git diff (${result.reconciliation.expectedTargetFile}).`
      );
    }
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exit(1);
  }
}
