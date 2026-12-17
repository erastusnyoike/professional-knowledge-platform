import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_PROPOSAL_FIELDS = [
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
  "merge_commit",
];

export const WRITABLE_COLLECTIONS = new Set([
  "articles",
  "projects",
  "expertise",
  "technologies",
  "topics",
  "case-studies",
]);

export const RESTRICTED_COLLECTIONS = new Set([
  "experience",
  "certifications",
]);

const ISO_DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class ProposalValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ProposalValidationError";
  }
}

function failValidation(message) {
  throw new ProposalValidationError(message);
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function isValidIsoDateTime(value) {
  return (
    typeof value === "string" &&
    ISO_DATE_TIME_PATTERN.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function checkAllowedKeys(obj, allowedKeys, label) {
  const allowed = new Set(allowedKeys);

  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      failValidation(`Unexpected property in ${label}: ${key}`);
    }
  }
}

export function validateProposalObject(proposal) {
  if (!isPlainObject(proposal)) {
    failValidation("Proposal root must be an object.");
  }

  for (const field of REQUIRED_PROPOSAL_FIELDS) {
    if (!(field in proposal)) {
      failValidation(`Missing required field: ${field}`);
    }
  }

  checkAllowedKeys(proposal, REQUIRED_PROPOSAL_FIELDS, "proposal root");

  for (const field of [
    "request_id",
    "requested_by",
    "target_slug",
    "reason",
    "branch_name",
  ]) {
    if (typeof proposal[field] !== "string" || !proposal[field].trim()) {
      failValidation(`${field} must be a non-empty string.`);
    }
  }

  if (!isValidIsoDateTime(proposal.timestamp)) {
    failValidation("timestamp must be a valid ISO-8601 date-time string.");
  }

  if (!["create", "update", "delete"].includes(proposal.operation)) {
    failValidation(`Unsupported operation: ${proposal.operation}`);
  }

  if (!WRITABLE_COLLECTIONS.has(proposal.target_collection)) {
    if (RESTRICTED_COLLECTIONS.has(proposal.target_collection)) {
      failValidation(
        `Restricted collection cannot be mutated: ${proposal.target_collection}`
      );
    }
    failValidation(
      `Unsupported target collection: ${proposal.target_collection}`
    );
  }

  if (!SLUG_PATTERN.test(proposal.target_slug)) {
    failValidation(
      `target_slug must be lowercase kebab-case: ${proposal.target_slug}`
    );
  }

  if (
    !/^ai\/[^\s]+$/.test(proposal.branch_name) ||
    proposal.branch_name.includes("..")
  ) {
    failValidation(
      "branch_name must use the ai/ namespace without whitespace or '..'."
    );
  }

  if (!isPlainObject(proposal.proposed_changes)) {
    failValidation("proposed_changes must be a JSON object.");
  }

  if (!Array.isArray(proposal.relationship_changes)) {
    failValidation("relationship_changes must be an array.");
  }

  for (const [index, change] of proposal.relationship_changes.entries()) {
    if (!isPlainObject(change)) {
      failValidation(`relationship_changes[${index}] must be an object.`);
    }

    for (const field of ["field", "operation", "value"]) {
      if (!(field in change)) {
        failValidation(`Missing ${field} in relationship_changes[${index}].`);
      }
    }

    checkAllowedKeys(
      change,
      ["field", "operation", "value"],
      `relationship_changes[${index}]`
    );

    if (typeof change.field !== "string" || !change.field.trim()) {
      failValidation("Relationship field must be a non-empty string.");
    }

    if (!["add", "remove", "replace"].includes(change.operation)) {
      failValidation(`Invalid relationship operation: ${change.operation}`);
    }

    if (typeof change.value !== "string" || !change.value.trim()) {
      failValidation("Relationship value must be a non-empty string.");
    }
  }

  if (!isPlainObject(proposal.validation_results)) {
    failValidation("validation_results must be an object.");
  }

  const validationStages = ["content", "relationships", "site", "build"];
  checkAllowedKeys(
    proposal.validation_results,
    validationStages,
    "validation_results"
  );

  for (const stage of validationStages) {
    const value = proposal.validation_results[stage];

    if (!["not-run", "pass", "fail"].includes(value)) {
      failValidation(`Invalid validation result for ${stage}: ${value}`);
    }

    if (value === "fail") {
      failValidation(`Validation stage failed: ${stage}`);
    }
  }

  if (!isPlainObject(proposal.diff_summary)) {
    failValidation("diff_summary must be an object.");
  }

  const diffFields = ["files_changed", "insertions", "deletions"];
  checkAllowedKeys(proposal.diff_summary, diffFields, "diff_summary");

  for (const field of diffFields) {
    const value = proposal.diff_summary[field];

    if (!Number.isInteger(value) || value < 0) {
      failValidation(`diff_summary.${field} must be a non-negative integer.`);
    }
  }

  if (!isPlainObject(proposal.pull_request)) {
    failValidation("pull_request must be an object.");
  }

  checkAllowedKeys(
    proposal.pull_request,
    ["number", "url", "state"],
    "pull_request"
  );

  if (
    !Number.isInteger(proposal.pull_request.number) ||
    proposal.pull_request.number < 0
  ) {
    failValidation("pull_request.number must be a non-negative integer.");
  }

  if (
    typeof proposal.pull_request.url !== "string" ||
    !proposal.pull_request.url.trim()
  ) {
    failValidation("pull_request.url must be a valid URI string.");
  }

  try {
    const parsedUrl = new URL(proposal.pull_request.url);
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      failValidation("pull_request.url must use an http or https URI.");
    }
  } catch {
    failValidation(
      `pull_request.url is not a valid URI: ${proposal.pull_request.url}`
    );
  }

  if (
    !["not-created", "open", "merged", "closed"].includes(
      proposal.pull_request.state
    )
  ) {
    failValidation(`Invalid Pull Request state: ${proposal.pull_request.state}`);
  }

  if (
    proposal.pull_request.state === "not-created" &&
    proposal.pull_request.number !== 0
  ) {
    failValidation(
      "pull_request.number must be 0 when pull_request.state is 'not-created'."
    );
  }

  if (!isPlainObject(proposal.human_approval)) {
    failValidation("human_approval must be an object.");
  }

  checkAllowedKeys(
    proposal.human_approval,
    ["status", "reviewer", "timestamp"],
    "human_approval"
  );

  if (
    !["pending", "approved", "rejected"].includes(proposal.human_approval.status)
  ) {
    failValidation(
      `Invalid human approval status: ${proposal.human_approval.status}`
    );
  }

  if (
    "reviewer" in proposal.human_approval &&
    proposal.human_approval.reviewer !== null
  ) {
    if (
      typeof proposal.human_approval.reviewer !== "string" ||
      !proposal.human_approval.reviewer.trim()
    ) {
      failValidation(
        "human_approval.reviewer must be a non-empty string or null."
      );
    }
  }

  if (
    "timestamp" in proposal.human_approval &&
    proposal.human_approval.timestamp !== null &&
    !isValidIsoDateTime(proposal.human_approval.timestamp)
  ) {
    failValidation(
      "human_approval.timestamp must be a valid ISO-8601 date-time string or null."
    );
  }

  if (
    proposal.human_approval.status === "pending" &&
    ((proposal.human_approval.reviewer ?? null) !== null ||
      (proposal.human_approval.timestamp ?? null) !== null)
  ) {
    failValidation(
      "Pending human_approval must leave reviewer and timestamp as null."
    );
  }

  if (
    proposal.pull_request.state === "merged" &&
    proposal.human_approval.status !== "approved"
  ) {
    failValidation(
      "Pull Request cannot be merged without human_approval.status = 'approved'."
    );
  }

  if (
    proposal.merge_commit !== null &&
    !/^[0-9a-fA-F]{40}$/.test(proposal.merge_commit)
  ) {
    failValidation("merge_commit must be a 40-character Git SHA or null.");
  }

  if (
    proposal.merge_commit !== null &&
    (proposal.human_approval.status !== "approved" ||
      proposal.pull_request.state !== "merged")
  ) {
    failValidation(
      "merge_commit must be null unless human_approval.status is 'approved' and pull_request.state is 'merged'."
    );
  }

  return proposal;
}

export function loadAndValidateProposal(proposalPath) {
  if (!fs.existsSync(proposalPath)) {
    failValidation(`Proposal file not found: ${proposalPath}`);
  }

  let proposal;

  try {
    proposal = JSON.parse(fs.readFileSync(proposalPath, "utf8"));
  } catch (error) {
    failValidation(`Invalid JSON: ${error.message}`);
  }

  return validateProposalObject(proposal);
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const proposalPath = process.argv[2];

  if (!proposalPath) {
    console.error("Usage: node scripts/validate-ai-proposal.mjs <proposal.json>");
    process.exit(2);
  }

  try {
    const proposal = loadAndValidateProposal(proposalPath);
    console.log("AI CHANGE PROPOSAL VALIDATION PASSED");
    console.log(`Target: ${proposal.target_collection}/${proposal.target_slug}`);
    console.log(`Branch: ${proposal.branch_name}`);
    console.log(`Pull Request: ${proposal.pull_request.state}`);
    console.log(`Human approval: ${proposal.human_approval.status}`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exit(1);
  }
}