import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const validatorPath = path.join(root, "scripts", "validate-ai-proposal.mjs");
const diffValidatorPath = path.join(
  root,
  "scripts",
  "validate-ai-proposal-diff.mjs"
);
const ciValidatorPath = path.join(root, "scripts", "validate-ci-proposals.mjs");
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pkp-proposal-test-"));

function makeBaseProposal(overrides = {}) {
  return {
    request_id: "req-2026-12-16-001",
    requested_by: "external-ai-agent",
    timestamp: "2026-12-16T10:00:00Z",
    operation: "create",
    target_collection: "articles",
    target_slug: "credit-risk-stress-testing",
    reason: "Document stress-testing methodology with cross-entity graph links.",
    proposed_changes: {
      title: "Credit Risk Stress Testing",
      topics: ["Quantitative Finance"],
    },
    relationship_changes: [
      {
        field: "topics",
        operation: "add",
        value: "Quantitative Finance",
      },
    ],
    validation_results: {
      content: "pass",
      relationships: "pass",
      site: "pass",
      build: "pass",
    },
    diff_summary: {
      files_changed: 1,
      insertions: 48,
      deletions: 0,
    },
    branch_name: "ai/articles-credit-risk-stress-testing",
    pull_request: {
      number: 42,
      url: "https://github.com/erastusnyoike/professional-knowledge-platform/pull/42",
      state: "open",
    },
    human_approval: {
      status: "pending",
      reviewer: null,
      timestamp: null,
    },
    merge_commit: null,
    ...overrides,
  };
}

function runNodeScript(scriptPath, args, cwd = root) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    encoding: "utf8",
  });
}

let passed = 0;

function expectScriptPass(name, scriptPath, args, cwd = root) {
  const result = runNodeScript(scriptPath, args, cwd);
  assert.equal(
    result.status,
    0,
    `${name} expected PASS, got exit ${result.status}: ${result.stderr || result.stdout}`
  );
  console.log(`PASS: ${name}`);
  passed++;
}

function expectScriptFail(name, scriptPath, args, expectedSnippet, cwd = root) {
  const result = runNodeScript(scriptPath, args, cwd);
  assert.notEqual(
    result.status,
    0,
    `${name} expected FAIL, got exit 0: ${result.stdout}`
  );
  if (expectedSnippet) {
    assert.match(
      `${result.stderr}\n${result.stdout}`,
      expectedSnippet,
      `${name} error output did not match ${expectedSnippet}`
    );
  }
  console.log(`PASS (rejected as expected): ${name}`);
  passed++;
}

function runValidator(name, proposal) {
  const filePath = path.join(tempDir, `${name}.json`);
  fs.writeFileSync(filePath, JSON.stringify(proposal, null, 2));
  return runNodeScript(validatorPath, [filePath]);
}

function expectPass(name, proposal) {
  const filePath = path.join(tempDir, `${name}.json`);
  fs.writeFileSync(filePath, JSON.stringify(proposal, null, 2));
  expectScriptPass(name, validatorPath, [filePath]);
}

function expectFail(name, proposal, expectedSnippet) {
  const filePath = path.join(tempDir, `${name}.json`);
  fs.writeFileSync(filePath, JSON.stringify(proposal, null, 2));
  expectScriptFail(name, validatorPath, [filePath], expectedSnippet);
}

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
  }).trim();
}

function writeRepoFile(repoDir, relPath, content) {
  const fullPath = path.join(repoDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
}

function createFixtureGitRepo() {
  const repoDir = fs.mkdtempSync(path.join(tempDir, "git-repo-"));
  git(repoDir, ["init", "-b", "main"]);
  git(repoDir, ["config", "user.name", "Test Bot"]);
  git(repoDir, ["config", "user.email", "test@example.com"]);

  writeRepoFile(
    repoDir,
    "src/content/topics/quantitative-finance.md",
    "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nBase topic\n"
  );
  writeRepoFile(
    repoDir,
    "src/content/projects/bizbooks.md",
    "---\ntitle: BizBooks\nslug: bizbooks\n---\nBase project\n"
  );
  writeRepoFile(
    repoDir,
    "src/content/articles/sample-article.md",
    "---\ntitle: Sample Article\nslug: sample-article\n---\nBase article\n"
  );
  writeRepoFile(
    repoDir,
    "src/content/experience/sample-role.md",
    "---\norganization: Org\nrole: Role\n---\nRestricted role\n"
  );
  writeRepoFile(
    repoDir,
    "src/content/certifications/sample-cert.md",
    "---\nname: Cert\nissuer: Issuer\n---\nRestricted cert\n"
  );
  writeRepoFile(repoDir, "dist/index.html", "<html><body>Built</body></html>\n");

  git(repoDir, ["add", "."]);
  git(repoDir, ["commit", "-m", "chore: base fixture"]);
  return repoDir;
}

function testGitScenario(name, setupFn, verifyFn) {
  const repoDir = createFixtureGitRepo();
  const baseSha = git(repoDir, ["rev-parse", "HEAD"]);
  const context = setupFn(repoDir, baseSha);
  verifyFn(repoDir, baseSha, context);
}

try {
  console.log("");
  console.log("==================================================");
  console.log(" AI CHANGE PROPOSAL VALIDATOR TESTS ");
  console.log("==================================================");

  expectPass("valid-pending-proposal", makeBaseProposal());

  expectPass(
    "valid-approved-merged-proposal",
    makeBaseProposal({
      pull_request: {
        number: 42,
        url: "https://github.com/erastusnyoike/professional-knowledge-platform/pull/42",
        state: "merged",
      },
      human_approval: {
        status: "approved",
        reviewer: "erastusnyoike",
        timestamp: "2026-12-16T11:30:00Z",
      },
      merge_commit: "1006ce055ef3dff47d2de8678ae1c4ce8cef7c29",
    })
  );

  expectFail(
    "reject-restricted-experience",
    makeBaseProposal({ target_collection: "experience" }),
    /Restricted collection/
  );

  expectFail(
    "reject-restricted-certifications",
    makeBaseProposal({ target_collection: "certifications" }),
    /Restricted collection/
  );

  expectFail(
    "reject-unexpected-root-property",
    makeBaseProposal({ unexpected_key: true }),
    /Unexpected property/
  );

  expectFail(
    "reject-invalid-timestamp",
    makeBaseProposal({ timestamp: "not-a-date" }),
    /timestamp/
  );

  expectFail(
    "reject-non-kebab-slug",
    makeBaseProposal({ target_slug: "Credit_Risk" }),
    /target_slug/
  );

  expectFail(
    "reject-non-ai-branch",
    makeBaseProposal({ branch_name: "main" }),
    /branch_name/
  );

  expectFail(
    "reject-array-proposed-changes",
    makeBaseProposal({ proposed_changes: [] }),
    /proposed_changes/
  );

  expectFail(
    "reject-failed-validation-stage",
    makeBaseProposal({
      validation_results: {
        content: "pass",
        relationships: "fail",
        site: "not-run",
        build: "not-run",
      },
    }),
    /Validation stage failed/
  );

  expectFail(
    "reject-negative-diff-summary",
    makeBaseProposal({
      diff_summary: {
        files_changed: -1,
        insertions: 10,
        deletions: 0,
      },
    }),
    /diff_summary\.files_changed/
  );

  expectFail(
    "reject-invalid-pr-url",
    makeBaseProposal({
      pull_request: {
        number: 42,
        url: "not-a-uri",
        state: "open",
      },
    }),
    /pull_request\.url/
  );

  expectFail(
    "reject-merged-without-approval",
    makeBaseProposal({
      pull_request: {
        number: 42,
        url: "https://github.com/erastusnyoike/professional-knowledge-platform/pull/42",
        state: "merged",
      },
    }),
    /without human_approval\.status = 'approved'/
  );

  expectFail(
    "reject-merge-commit-when-pending",
    makeBaseProposal({
      merge_commit: "1006ce055ef3dff47d2de8678ae1c4ce8cef7c29",
    }),
    /merge_commit must be null/
  );

  console.log("");
  console.log("==================================================");
  console.log(" PROPOSAL <-> GIT DIFF RECONCILIATION TESTS ");
  console.log("==================================================");

  // 1. Valid: topic proposal -> matching topic file changed
  testGitScenario(
    "diff-valid-topic-update",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/topic-update"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\nseoDescription: Updated description\n---\nBase topic\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 0 },
        branch_name: "ai/topic-update",
      });
      writeRepoFile(
        repoDir,
        "proposals/topic-update.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: update topic"]);
      return { proposalRel: "proposals/topic-update.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptPass(
        "diff-valid-topic-update",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD", "--branch", "ai/topic-update"],
        repoDir
      );
    }
  );

  // 2. Valid: project proposal -> matching project file changed
  testGitScenario(
    "diff-valid-project-update",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/project-update"]);
      writeRepoFile(
        repoDir,
        "src/content/projects/bizbooks.md",
        "---\ntitle: BizBooks\nslug: bizbooks\nstatus: Active\n---\nBase project\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "projects",
        target_slug: "bizbooks",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 0 },
        branch_name: "ai/project-update",
      });
      writeRepoFile(
        repoDir,
        "proposals/project-update.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: update project"]);
      return { proposalRel: "proposals/project-update.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptPass(
        "diff-valid-project-update",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD", "--branch", "ai/project-update"],
        repoDir
      );
    }
  );

  // 3. Valid: article proposal -> matching article file created
  testGitScenario(
    "diff-valid-article-create",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/article-create"]);
      writeRepoFile(
        repoDir,
        "src/content/articles/credit-risk-stress-testing.md",
        "---\ntitle: Credit Risk Stress Testing\nslug: credit-risk-stress-testing\n---\nContent body\n"
      );
      const proposal = makeBaseProposal({
        operation: "create",
        target_collection: "articles",
        target_slug: "credit-risk-stress-testing",
        diff_summary: { files_changed: 1, insertions: 4, deletions: 0 },
        branch_name: "ai/article-create",
      });
      writeRepoFile(
        repoDir,
        "proposals/article-create.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: create article"]);
      return { proposalRel: "proposals/article-create.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptPass(
        "diff-valid-article-create",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD", "--branch", "ai/article-create"],
        repoDir
      );
    }
  );

  // 4. Invalid: topic proposal, but project file changed
  testGitScenario(
    "diff-reject-topic-proposal-with-project-change",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/topic-wrong-collection"]);
      writeRepoFile(
        repoDir,
        "src/content/projects/bizbooks.md",
        "---\ntitle: BizBooks\nslug: bizbooks\n---\nChanged project\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 1 },
        branch_name: "ai/topic-wrong-collection",
      });
      writeRepoFile(
        repoDir,
        "proposals/wrong-collection.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: wrong collection diff"]);
      return { proposalRel: "proposals/wrong-collection.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-topic-proposal-with-project-change",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /does not match target/,
        repoDir
      );
    }
  );

  // 5. Invalid: topic proposal, but experience file changed
  testGitScenario(
    "diff-reject-topic-proposal-with-experience-diff",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/topic-experience-diff"]);
      writeRepoFile(
        repoDir,
        "src/content/experience/sample-role.md",
        "---\norganization: Org\nrole: Altered Role\n---\nRestricted role\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 1 },
        branch_name: "ai/topic-experience-diff",
      });
      writeRepoFile(
        repoDir,
        "proposals/experience-diff.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: experience touched"]);
      return { proposalRel: "proposals/experience-diff.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-topic-proposal-with-experience-diff",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /Restricted collection modified in Git diff/,
        repoDir
      );
    }
  );

  // 6. Invalid: topic proposal, but certification file changed
  testGitScenario(
    "diff-reject-topic-proposal-with-certification-diff",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/topic-cert-diff"]);
      writeRepoFile(
        repoDir,
        "src/content/certifications/sample-cert.md",
        "---\nname: Altered Cert\nissuer: Issuer\n---\nRestricted cert\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 1 },
        branch_name: "ai/topic-cert-diff",
      });
      writeRepoFile(
        repoDir,
        "proposals/cert-diff.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: certification touched"]);
      return { proposalRel: "proposals/cert-diff.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-topic-proposal-with-certification-diff",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /Restricted collection modified in Git diff/,
        repoDir
      );
    }
  );

  // 7. Invalid: topic slug does not match changed file
  testGitScenario(
    "diff-reject-slug-mismatch",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/slug-mismatch"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/risk-analysis.md",
        "---\nname: Risk Analysis\nslug: risk-analysis\n---\nAdded risk analysis\n"
      );
      const proposal = makeBaseProposal({
        operation: "create",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 4, deletions: 0 },
        branch_name: "ai/slug-mismatch",
      });
      writeRepoFile(
        repoDir,
        "proposals/slug-mismatch.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: slug mismatch"]);
      return { proposalRel: "proposals/slug-mismatch.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-slug-mismatch",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /does not match target/,
        repoDir
      );
    }
  );

  // 8. Invalid: single target proposal, multiple unrelated authoritative content files changed
  testGitScenario(
    "diff-reject-multiple-unrelated-content-files",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/multi-unrelated"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nUpdated topic\n"
      );
      writeRepoFile(
        repoDir,
        "src/content/articles/sample-article.md",
        "---\ntitle: Sample Article\nslug: sample-article\n---\nUnrelated edit\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 2, insertions: 2, deletions: 2 },
        branch_name: "ai/multi-unrelated",
      });
      writeRepoFile(
        repoDir,
        "proposals/multi-unrelated.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: unrelated extra file"]);
      return { proposalRel: "proposals/multi-unrelated.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-multiple-unrelated-content-files",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /does not match target/,
        repoDir
      );
    }
  );

  // 9. Invalid: generated dist/ modification attempted
  testGitScenario(
    "diff-reject-generated-dist-edit",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/dist-edit"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nUpdated topic\n"
      );
      writeRepoFile(
        repoDir,
        "dist/index.html",
        "<html><body>Tampered dist</body></html>\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 2, insertions: 2, deletions: 2 },
        branch_name: "ai/dist-edit",
      });
      writeRepoFile(
        repoDir,
        "proposals/dist-edit.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: dist modified"]);
      return { proposalRel: "proposals/dist-edit.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-generated-dist-edit",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /Prohibited generated or deployment file/,
        repoDir
      );
    }
  );

  // 10. Invalid: target changed AND restricted collection modified in diff
  testGitScenario(
    "diff-reject-restricted-alongside-valid-target",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/restricted-sidecar"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nUpdated topic\n"
      );
      writeRepoFile(
        repoDir,
        "src/content/certifications/sample-cert.md",
        "---\nname: Cert\nissuer: Tampered Issuer\n---\nRestricted cert\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 2, insertions: 2, deletions: 2 },
        branch_name: "ai/restricted-sidecar",
      });
      writeRepoFile(
        repoDir,
        "proposals/restricted-sidecar.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: restricted sidecar"]);
      return { proposalRel: "proposals/restricted-sidecar.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-restricted-alongside-valid-target",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /Restricted collection modified in Git diff/,
        repoDir
      );
    }
  );

  // 11. Invalid: diff_summary files_changed mismatch
  testGitScenario(
    "diff-reject-summary-files-changed-mismatch",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/summary-mismatch"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nUpdated topic\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 5, insertions: 1, deletions: 1 },
        branch_name: "ai/summary-mismatch",
      });
      writeRepoFile(
        repoDir,
        "proposals/summary-mismatch.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: summary mismatch"]);
      return { proposalRel: "proposals/summary-mismatch.json" };
    },
    (repoDir, baseSha, ctx) => {
      expectScriptFail(
        "diff-reject-summary-files-changed-mismatch",
        diffValidatorPath,
        [ctx.proposalRel, "--base", baseSha, "--head", "HEAD"],
        /diff_summary\.files_changed/,
        repoDir
      );
    }
  );

  console.log("");
  console.log("==================================================");
  console.log(" CI PROPOSAL WORKFLOW GATE TESTS ");
  console.log("==================================================");

  // CI Pass 1: Ordinary human branch without AI proposal
  testGitScenario(
    "ci-pass-human-branch-without-proposal",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "fix/human-maintenance"]);
      writeRepoFile(repoDir, "README.md", "# Updated README\n");
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "docs: update readme"]);
      return {};
    },
    (repoDir, baseSha) => {
      expectScriptPass(
        "ci-pass-human-branch-without-proposal",
        ciValidatorPath,
        ["--branch", "fix/human-maintenance", "--base", baseSha, "--head", "HEAD"],
        repoDir
      );
    }
  );

  // CI Pass 2: Valid ai/* branch with matching pending proposal and matching diff
  testGitScenario(
    "ci-pass-valid-ai-branch",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/phase-11-valid"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\nseoDescription: Concise SEO\n---\nBase topic\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 0 },
        branch_name: "ai/phase-11-valid",
      });
      writeRepoFile(
        repoDir,
        "proposals/phase-11-valid.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: valid change"]);
      return {};
    },
    (repoDir, baseSha) => {
      expectScriptPass(
        "ci-pass-valid-ai-branch",
        ciValidatorPath,
        ["--branch", "ai/phase-11-valid", "--base", baseSha, "--head", "HEAD"],
        repoDir
      );
    }
  );

  // CI Fail 1: ai/* branch without proposal
  testGitScenario(
    "ci-fail-ai-branch-missing-proposal",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/missing-proposal"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nUnproposed edit\n"
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: missing proposal"]);
      return {};
    },
    (repoDir, baseSha) => {
      expectScriptFail(
        "ci-fail-ai-branch-missing-proposal",
        ciValidatorPath,
        ["--branch", "ai/missing-proposal", "--base", baseSha, "--head", "HEAD"],
        /requires an added or updated AI Change Proposal/,
        repoDir
      );
    }
  );

  // CI Fail 2: ai/* branch with mismatched proposal.branch_name
  testGitScenario(
    "ci-fail-ai-branch-mismatch",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/phase-11-test"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nEdited topic\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 1 },
        branch_name: "ai/different-branch",
      });
      writeRepoFile(
        repoDir,
        "proposals/mismatch.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: mismatched branch"]);
      return {};
    },
    (repoDir, baseSha) => {
      expectScriptFail(
        "ci-fail-ai-branch-mismatch",
        ciValidatorPath,
        ["--branch", "ai/phase-11-test", "--base", baseSha, "--head", "HEAD"],
        /does not match active branch/,
        repoDir
      );
    }
  );

  // CI Fail 3: ai/* branch attempting AI self-approval
  testGitScenario(
    "ci-fail-ai-branch-self-approval",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/self-approve"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nEdited topic\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 1, insertions: 1, deletions: 1 },
        branch_name: "ai/self-approve",
        human_approval: {
          status: "approved",
          reviewer: "external-ai-agent",
          timestamp: "2026-12-16T11:00:00Z",
        },
      });
      writeRepoFile(
        repoDir,
        "proposals/self-approve.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: fabricated approval"]);
      return {};
    },
    (repoDir, baseSha) => {
      expectScriptFail(
        "ci-fail-ai-branch-self-approval",
        ciValidatorPath,
        ["--branch", "ai/self-approve", "--base", baseSha, "--head", "HEAD"],
        /must keep human_approval\.status = 'pending'/,
        repoDir
      );
    }
  );

  // CI Fail 4: ai/* branch with restricted diff
  testGitScenario(
    "ci-fail-ai-branch-restricted-diff",
    (repoDir) => {
      git(repoDir, ["checkout", "-b", "ai/restricted-diff"]);
      writeRepoFile(
        repoDir,
        "src/content/topics/quantitative-finance.md",
        "---\nname: Quantitative Finance\nslug: quantitative-finance\n---\nEdited topic\n"
      );
      writeRepoFile(
        repoDir,
        "src/content/experience/sample-role.md",
        "---\norganization: Org\nrole: Tampered\n---\nRestricted role\n"
      );
      const proposal = makeBaseProposal({
        operation: "update",
        target_collection: "topics",
        target_slug: "quantitative-finance",
        relationship_changes: [],
        diff_summary: { files_changed: 2, insertions: 2, deletions: 2 },
        branch_name: "ai/restricted-diff",
      });
      writeRepoFile(
        repoDir,
        "proposals/restricted-diff.json",
        JSON.stringify(proposal, null, 2)
      );
      git(repoDir, ["add", "."]);
      git(repoDir, ["commit", "-m", "ai: restricted diff"]);
      return {};
    },
    (repoDir, baseSha) => {
      expectScriptFail(
        "ci-fail-ai-branch-restricted-diff",
        ciValidatorPath,
        ["--branch", "ai/restricted-diff", "--base", baseSha, "--head", "HEAD"],
        /Restricted collection modified in Git diff/,
        repoDir
      );
    }
  );

  console.log("");
  console.log(`ALL ${passed} AI PROPOSAL, DIFF & CI GOVERNANCE TESTS PASSED`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
