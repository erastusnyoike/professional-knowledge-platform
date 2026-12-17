# AI Change Proposal Contract

## Purpose

The AI Change Proposal Contract defines the controlled record for an AI-assisted knowledge-base change.

The lifecycle is:

1. AI proposal
2. deterministic validation
3. feature branch
4. Pull Request
5. human approval
6. merge
7. controlled deployment
8. production verification

AI must never write directly to `main` or production.

## Authoritative source

The authoritative content source is `src/content/`.

Generated artifacts are never AI mutation targets.

Prohibited mutation targets include:

- `dist/`
- generated HTML
- `dist/search-index.json`
- generated sitemap files
- production deployment state

## Initial mutation scope

Initially writable:

- `articles`
- `projects`
- `expertise`
- `technologies`
- `topics`
- `case-studies`

Restricted:

- `experience`
- `certifications`

Restricted collections require separate policy approval before mutation support is enabled.

## Relationship identifiers

Existing relationship identifiers are heterogeneous and must be preserved.

The proposal system must not normalize these identifiers automatically.

Relationship changes must specify the exact field, operation, and value.

## Operations

Supported operations:

- `create`
- `update`
- `delete`

Deletion receives the same validation and approval requirements as other operations.

## Branch policy & when a proposal is required

AI changes use the `ai/*` namespace.

One coherent proposal should use one short-lived branch.

- **Branches matching `ai/*`:** Require an added or updated AI Change Proposal JSON file under `proposals/*.json` whose `branch_name` matches the active branch name.
- **Ordinary human maintenance branches (`main`, `fix/*`, `docs/*`, etc.):** Do not require an AI Change Proposal unless submitting a proposal file under `proposals/`.

## Validation & Git-diff reconciliation policy

A proposal is not merge-ready until deterministic validation passes:

```text
npm ci
npm run validate
npm run test:proposal-validator
npm run validate:ci-proposals
npm run build
generated artifact verification
search-index verification
diff inspection
```

A validation result of `fail` makes the proposal invalid.

### What `validate:proposal-diff` checks

`scripts/validate-ai-proposal-diff.mjs` reconciles the proposal JSON against the actual Git diff (`base..head` or working tree):

- **Branch parity:** `proposal.branch_name` matches the active branch.
- **Changed-file scope & target slug consistency:** The changed authoritative path must match `src/content/<target_collection>/<target_slug>.md` (plus at most explicitly declared bidirectional reciprocal files for `projects`, `expertise`, and `technologies`). Unrelated content files or non-content code modifications are rejected.
- **Restricted collection guard:** Any Git diff touching `src/content/experience/` or `src/content/certifications/` is rejected.
- **Prohibited targets guard:** Any Git diff touching `dist/`, `.wrangler/`, `wrangler.jsonc`, or `public/_headers` is rejected.
- **`diff_summary` consistency:** Verifies `files_changed` matches the actual changed file count (content files or content + proposal record) and checks directional insertion/deletion sanity for non-empty diffs. Exact line-by-line semantic diff matching is intentionally not required when `diff_summary` is authored prior to minor formatting adjustments.

## Pull Request & human approval boundary

Every AI-generated mutation must go through a Pull Request.

Automatic merging is prohibited.

Human approval is mandatory, and actual approval occurs via the GitHub Pull Request review process — **not** by an AI editing `human_approval.status` in JSON.

- On unmerged `ai/*` branches, `scripts/validate-ci-proposals.mjs` rejects any proposal with `human_approval.status !== "pending"`, a non-null `merge_commit`, or `pull_request.state === "merged"`.
- The proposal validation suite checks structural coherence of approval and merge fields, while human PR approval in GitHub remains the authoritative gate before merging to `main`.

## Production safety & verification

AI has no direct production mutation path.

Production changes occur only after:

1. branch validation and Git-diff reconciliation in CI (`.github/workflows/validate.yml`)
2. Pull Request review
3. human approval
4. merge to `main`
5. CI success
6. controlled Cloudflare Workers deployment
7. production verification (`npm run verify:post-update`, verifying all routes, `/llms.txt`, `/search-index.json`, SEO/JSON-LD, and security headers)

## Provider independence

The contract does not require a particular AI provider.

Any AI system may generate a proposal if it conforms to this contract and passes deterministic validation.