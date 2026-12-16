import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const validatorPath = path.join(root, "scripts", "validate-ai-proposal.mjs");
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

function runValidator(name, proposal) {
  const filePath = path.join(tempDir, `${name}.json`);
  fs.writeFileSync(filePath, JSON.stringify(proposal, null, 2));

  return spawnSync(process.execPath, [validatorPath, filePath], {
    cwd: root,
    encoding: "utf8",
  });
}

let passed = 0;

function expectPass(name, proposal) {
  const result = runValidator(name, proposal);
  assert.equal(
    result.status,
    0,
    `${name} expected PASS, got exit ${result.status}: ${result.stderr || result.stdout}`
  );
  console.log(`PASS: ${name}`);
  passed++;
}

function expectFail(name, proposal, expectedSnippet) {
  const result = runValidator(name, proposal);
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
  console.log(`ALL ${passed} AI PROPOSAL VALIDATOR TESTS PASSED`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
