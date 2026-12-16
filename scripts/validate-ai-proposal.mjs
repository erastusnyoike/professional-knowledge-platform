import fs from "node:fs";

const proposalPath = process.argv[2];

if (!proposalPath) {
  console.error("Usage: node scripts/validate-ai-proposal.mjs <proposal.json>");
  process.exit(2);
}

if (!fs.existsSync(proposalPath)) {
  console.error(`FAIL: Proposal file not found: ${proposalPath}`);
  process.exit(1);
}

let proposal;

try {
  proposal = JSON.parse(fs.readFileSync(proposalPath, "utf8"));
} catch (error) {
  console.error(`FAIL: Invalid JSON: ${error.message}`);
  process.exit(1);
}

const required = [
  "request_id",
  "requested_by",
  "timestamp",
  "operation",
  "target_collection",
  "target_slug",
  "reason",
  "proposed_changes",
  "relationship_changes",
  "validation_results",
  "diff_summary",
  "branch_name",
  "pull_request",
  "human_approval",
  "merge_commit"
];

const writable = new Set([
  "articles",
  "projects",
  "expertise",
  "technologies",
  "topics",
  "case-studies"
]);

const restricted = new Set(["experience", "certifications"]);

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

if (!proposal || typeof proposal !== "object" || Array.isArray(proposal)) {
  fail("Proposal root must be an object.");
}

for (const field of required) {
  if (!(field in proposal)) {
    fail(`Missing required field: ${field}`);
  }
}

for (const field of ["request_id", "requested_by", "target_slug", "reason", "branch_name"]) {
  if (typeof proposal[field] !== "string" || !proposal[field].trim()) {
    fail(`${field} must be a non-empty string.`);
  }
}

if (!["create", "update", "delete"].includes(proposal.operation)) {
  fail(`Unsupported operation: ${proposal.operation}`);
}

if (!writable.has(proposal.target_collection)) {
  if (restricted.has(proposal.target_collection)) {
    fail(`Restricted collection cannot be mutated: ${proposal.target_collection}`);
  }
  fail(`Unsupported target collection: ${proposal.target_collection}`);
}

if (!/^ai\/.+/.test(proposal.branch_name)) {
  fail("branch_name must use the ai/ namespace.");
}

if (!Array.isArray(proposal.relationship_changes)) {
  fail("relationship_changes must be an array.");
}

for (const change of proposal.relationship_changes) {
  if (!change || typeof change !== "object") {
    fail("Each relationship change must be an object.");
  }

  if (typeof change.field !== "string" || !change.field.trim()) {
    fail("Relationship field must be a non-empty string.");
  }

  if (!["add", "remove", "replace"].includes(change.operation)) {
    fail(`Invalid relationship operation: ${change.operation}`);
  }

  if (typeof change.value !== "string" || !change.value.trim()) {
    fail("Relationship value must be a non-empty string.");
  }
}

if (!proposal.validation_results || typeof proposal.validation_results !== "object") {
  fail("validation_results must be an object.");
}

for (const stage of ["content", "relationships", "site", "build"]) {
  const value = proposal.validation_results[stage];

  if (!["not-run", "pass", "fail"].includes(value)) {
    fail(`Invalid validation result for ${stage}: ${value}`);
  }

  if (value === "fail") {
    fail(`Validation stage failed: ${stage}`);
  }
}

if (!proposal.pull_request || typeof proposal.pull_request !== "object") {
  fail("pull_request must be an object.");
}

if (!Number.isInteger(proposal.pull_request.number) || proposal.pull_request.number < 0) {
  fail("pull_request.number must be a non-negative integer.");
}

if (typeof proposal.pull_request.url !== "string") {
  fail("pull_request.url must be a string.");
}

if (!["not-created", "open", "merged", "closed"].includes(proposal.pull_request.state)) {
  fail(`Invalid Pull Request state: ${proposal.pull_request.state}`);
}

if (!proposal.human_approval || typeof proposal.human_approval !== "object") {
  fail("human_approval must be an object.");
}

if (!["pending", "approved", "rejected"].includes(proposal.human_approval.status)) {
  fail(`Invalid human approval status: ${proposal.human_approval.status}`);
}

if (proposal.merge_commit !== null && !/^[0-9a-fA-F]{40}$/.test(proposal.merge_commit)) {
  fail("merge_commit must be a 40-character Git SHA or null.");
}

console.log("AI CHANGE PROPOSAL VALIDATION PASSED");
console.log(`Target: ${proposal.target_collection}/${proposal.target_slug}`);
console.log(`Branch: ${proposal.branch_name}`);
console.log(`Pull Request: ${proposal.pull_request.state}`);
console.log(`Human approval: ${proposal.human_approval.status}`);