# Operations, Deployment, Rollback & Recovery Runbook

This runbook defines the operational procedures for developing, validating, deploying, verifying, rolling back, and recovering the **Professional Knowledge Platform**.

- **Repository:** `erastusnyoike/professional-knowledge-platform`
- **Production Origin:** `https://professional-knowledge-platform.actuarynyoike.workers.dev`
- **Deployment Architecture:** `GitHub main -> Cloudflare Workers Builds -> Static Assets (./dist)`

> **Important Scope Note:** Commands below are compatible with **Windows PowerShell** (and standard POSIX shells unless noted). Repository-level checks, CI workflows, and Wrangler static-asset configuration are verified directly in this repository; external GitHub Branch Protection and Cloudflare Dashboard settings must be confirmed in their respective web consoles whenever audited.

---

## Part I — SAFE NORMAL OPERATION

### 1. Normal Development Workflow

1. Confirm you are starting from a clean, up-to-date `main` branch:

   ```powershell
   git checkout main
   git pull origin main
   git status --short --branch
   ```

2. Install dependencies deterministically using `npm` (see **Node Runtime Policy** and **Lockfile Policy** below):

   ```powershell
   npm ci
   ```

3. Start the local Astro dev server on port `3000` (`http://localhost:3000`):

   ```powershell
   npm run dev
   ```

4. Make edits on a dedicated short-lived branch (never commit directly to `main`):
   - Human maintenance branches: `fix/*`, `docs/*`, `chore/*`
   - AI-authored content branches: `ai/*` (governed by `docs/ai-change-proposal-contract.md`)

---

### 2. Validation Workflow

Run deterministic checks before opening a Pull Request:

```powershell
# Individual checks
npm run validate:content
npm run validate:relationships
npm run validate:site
npm run test:proposal-validator   # compatibility alias: npm run test:ai-proposal
npm run validate:ci-proposals

# Master local verification (orchestrates all of the above + artifact & search-index checks)
npm run verify
```

Every stage must exit `0` before pushing.

---

### 3. AI Proposal Workflow

All AI-initiated content updates must obey `docs/ai-change-proposal-contract.md` and `AGENTS.md`:

1. Create an `ai/*` branch from `main`.
2. Edit only writable collections under `src/content/` (`articles`, `projects`, `expertise`, `technologies`, `topics`, `case-studies`). Never edit `experience/`, `certifications/`, `dist/`, `wrangler.jsonc`, or `public/_headers`.
3. Add or update one matching proposal JSON file under `proposals/*.json` with:
   - `branch_name` equal to the active `ai/*` branch name
   - `human_approval.status` set to `"pending"` (`reviewer: null`, `timestamp: null`)
   - `merge_commit` set to `null`
   - `pull_request.state` not equal to `"merged"`
4. Verify locally before pushing:

   ```powershell
   npm run verify
   npm run validate:ci-proposals
   ```

5. Open a Pull Request to `main` and await CI pass + explicit human approval.

---

### 4. Main Branch Protection Expectations

To prevent CI or AI-governance bypasses (for example, pushing directly to `main` or opening a non-`ai/*` PR that modifies restricted collections without review), GitHub repository settings on `main` should enforce:

- Require a Pull Request before merging (no direct pushes to `main`)
- Require at least **1 human approval** (`Require approvals`)
- Dismiss stale Pull Request approvals when new commits are pushed
- Require status checks to pass before merging, including **`Validate and build`** (from `.github/workflows/validate.yml`)
- Require branches to be up to date before merging
- Restrict force pushes and branch deletions on `main`

*(Verify these settings in **GitHub Repository Settings -> Branches -> Branch protection rules**, as GitHub UI settings are external to repository files.)*

---

### 5. GitHub Actions Requirements

Workflow file: `.github/workflows/validate.yml`

- **Triggers:** `workflow_dispatch`, `pull_request` (`branches: [main]`), `push` (`branches: [main]`)
- **Permissions:** `contents: read` (read-only; never pushes or deploys)
- **Runtime & Install:** Reads `.node-version` (`26`), caches `package-lock.json`, runs `npm ci`
- **Checks Executed:**
  1. `npm run verify` (runs content validation, relationship validation, single Astro build via `validate:site`, generated artifact validation, search index validation, and the 31 AI governance tests)
  2. `npm run validate:ci-proposals` (enforces `ai/*` branch proposal presence, branch parity, pending-approval invariants, and Git diff reconciliation)
  3. Explicit artifact existence checks (`dist/index.html`, `dist/robots.txt`, `dist/llms.txt`, `dist/sitemap-index.xml`, `dist/sitemap-0.xml`, `dist/search-index.json`)
  4. Explicit search-index schema, count, and record-length checks

---

### 6. Cloudflare Workers Builds Requirements

Repository static-asset configuration (`wrangler.jsonc`):

- Worker name: `professional-knowledge-platform`
- Compatibility date: `2026-12-15`
- Static assets directory: `./dist` (built by `npm run build` / `astro build`)
- Security and content-type response headers: `public/_headers` (copied into `dist/_headers` during `astro build`)

Because Cloudflare Workers Builds build settings are managed in the Cloudflare dashboard (not inside `wrangler.jsonc`), confirm in **Cloudflare Dashboard -> Workers & Pages -> `professional-knowledge-platform` -> Settings -> Builds & Deployments**:

- **Production branch:** `main`
- **Build command:** `npm ci && npm run build` (or `npm run build` if Cloudflare performs dependency install automatically)
- **Non-production / branch builds:** Preview deploys may run on PR branches, but production (`https://professional-knowledge-platform.actuarynyoike.workers.dev`) updates **only** from `main`
- **Build watch paths:** Full repository (or excluding docs-only if desired, though building on `main` keeps deployment status aligned)

---

### 7. Normal Production Deployment Path

```text
feature / ai/* branch
  -> local `npm run verify` & `npm run validate:ci-proposals`
  -> Pull Request to `main`
  -> GitHub Actions `Validate and build` PASS
  -> Human PR review & approval
  -> Merge PR to `main`
  -> GitHub `push` CI check PASS + Cloudflare Workers Builds deploys `./dist` from `main`
  -> Local `git checkout main && git pull origin main`
  -> Run `npm run verify:post-update`
```

---

### 8. No-Manual-Wrangler-Deploy Policy

- **DO NOT** run `npx wrangler deploy` manually from local machines, maintenance branches, or AI workspaces.
- **DO NOT** add Cloudflare API tokens or deploy steps to `.github/workflows/validate.yml` or AI branches.
- All production deployments must originate from committed, reviewed, CI-validated `main` via Cloudflare Workers Builds.

---

### 9. Production Verification

Run **only** after merging to `main`, pulling `origin/main` cleanly, and allowing Cloudflare Workers Builds to complete:

```powershell
git checkout main
git pull origin main
npm run verify:post-update
```

`scripts/verify-post-ai-update.mjs` verifies:
1. Local `HEAD` matches `origin/main` and working tree is clean.
2. `npm run verify` passes locally.
3. Production matches local deterministic build fingerprints (`/`, `/_astro/*` asset paths, `/search-index.json` records digest, `/llms.txt` digest, `/sitemap-0.xml` digest).
4. Every generated HTML page (66 pages) returns HTTP `200`, valid `<head>`, canonical origin, Open Graph metadata, non-duplicated title suffix, favicon link, and valid Schema.org JSON-LD without `"Person"` schema leakage.
5. Required machine-readable endpoints (`/robots.txt`, `/sitemap-index.xml`, `/sitemap-0.xml`, `/favicon.svg`, `/llms.txt`, `/search-index.json`) return HTTP `200`, expected `Content-Type`, non-empty content, `count > 0`, and local build parity.
6. Required security headers (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) are present across `/`, representative collection routes, and machine-readable endpoints.

---

### 10. Node Runtime Policy

- **Minimum supported Node.js engine (`package.json`):** `>=22.23.4`
- **Pinned CI / target Node.js version (`.node-version`):** `26`
- `.github/workflows/validate.yml` reads `.node-version` via `actions/setup-node@v6` (`node-version-file: .node-version`).
- Local development and Cloudflare Workers Builds should use Node `26` (or at minimum a Node version satisfying `>=22.23.4`). Do not change `.node-version` without updating and testing CI first.

---

### 11. Lockfile Policy

**Repository Audit Evidence:**
- **Local development:** All repository scripts, `README.md`, `AGENTS.md`, and `scripts/validate-site.mjs` use `npm` (`package-lock.json`).
- **GitHub Actions:** `.github/workflows/validate.yml` uses `cache: npm` (`package-lock.json`) and `npm ci`.
- **Cloudflare Workers Builds (`bun.lock`):** Commit `57157fd` introduced `bun.lock`, and commit `1006ce0` (`fix(build): synchronize bun lockfile`) later repaired a build failure by syncing `bun.lock` with `package.json`. At baseline `cb37524`, `package-lock.json` resolves `astro@7.5.1` while `bun.lock` resolves `astro@7.5.2` (both satisfying `"astro": "^7.5.1"`).

**Policy Rules:**
1. **`package-lock.json` is the authoritative lockfile for CI and local development** (`npm ci`).
2. **Do NOT delete `bun.lock` blindly.** Because Cloudflare Workers Builds dashboard settings are external to Git and `1006ce0` indicates `bun.lock` was previously read during builds, `bun.lock` remains in the repository until Cloudflare Workers Builds is explicitly confirmed to use `npm ci && npm run build` (and not `bun install`).
3. Whenever dependencies in `package.json` are intentionally updated in the future:
   - Update `package-lock.json` via `npm install` and test `npm ci`.
   - Either synchronize `bun.lock` cleanly (`bun install` followed by verification) or—only after confirming Cloudflare Workers Builds uses `npm ci && npm run build`—retire `bun.lock` in a dedicated tracked maintenance PR.

---

## Part II — EMERGENCY RECOVERY

Use these procedures **only** when a production incident, failed build, CI failure, or repository divergence occurs. Do not bypass Pull Request review except under explicit repository-owner emergency intervention.

### 12. Git Revert Rollback Procedure (Preferred Production Rollback)

Because production deploys automatically from `main`, rolling back `main` cleanly via a revert Pull Request keeps Git history, CI validation, and Cloudflare production synchronized:

```powershell
git checkout main
git pull origin main

# Identify the offending commit or merge commit
git log -n 10 --oneline --decorate

# Create a rollback branch
git checkout -b fix/revert-bad-release

# For a normal single commit:
git revert <bad-commit-sha>
# OR for a merge commit (use mainline parent 1):
# git revert -m 1 <merge-commit-sha>

# Validate locally before pushing
npm run verify
git push -u origin fix/revert-bad-release
```

Then open a Pull Request to `main`, confirm CI (`Validate and build`) passes, approve, and merge. Once Cloudflare finishes deploying `main`, run `npm run verify:post-update`.

---

### 13. Cloudflare Deployment / Version Rollback Considerations

In an urgent outage where waiting for CI + Workers Build (~1–2 minutes) is unacceptable:

1. In **Cloudflare Dashboard -> Workers & Pages -> `professional-knowledge-platform` -> Deployments**, promote/roll back to the previous known-good deployment version for immediate edge mitigation.
2. **Critical Caveat:** A Cloudflare dashboard rollback does **NOT** revert GitHub `main`. The next merge to `main` will rebuild and re-introduce the broken commit unless Git `main` is also reverted.

---

### 14. Git-Main / Cloudflare Rollback Reconciliation

Immediately after an emergency Cloudflare dashboard rollback:

1. Execute **Section 12 (Git Revert Rollback Procedure)** so `origin/main` reflects the rolled-back state.
2. Wait for Cloudflare Workers Builds to complete the build from the reverted `main` commit.
3. Run **Section 18 (Post-Rollback Verification)** (`npm run verify:post-update`).

---

### 15. Failed Cloudflare Build Recovery

If CI passed on GitHub but Cloudflare Workers Builds failed after merge to `main`:

1. Inspect the Cloudflare Workers Builds log for the failing step (dependency install, Node version mismatch, or `astro build` error).
2. Reproduce locally with clean dependencies:

   ```powershell
   git checkout main
   git pull origin main
   Remove-Item -Recurse -Force node_modules, dist, .astro -ErrorAction SilentlyContinue
   npm ci
   npm run verify
   ```

3. If Cloudflare failed due to lockfile mismatch (`bun.lock` vs `package.json`), either configure Cloudflare build command explicitly to `npm ci && npm run build` or synchronize `bun.lock` on a `fix/*` branch via PR.
4. Never push direct hotfixes to `main` or run `npx wrangler deploy`.

---

### 16. Failed CI Recovery

If `.github/workflows/validate.yml` fails on a PR:

1. Inspect the failing job step in GitHub Actions (`npm run verify` or `npm run validate:ci-proposals`).
2. Reproduce locally on the PR branch:

   ```powershell
   npm ci
   npm run verify
   npm run validate:ci-proposals
   ```

3. Common causes & fixes:
   - **Content/relationship failure:** Fix frontmatter or bidirectional links (`projects <-> technologies`, `projects <-> expertise`, `expertise <-> technologies`) and re-run `npm run validate`.
   - **Broken internal link:** Check route casing/trailing slash in `dist/` via `npm run validate:site`.
   - **Artifact/search-index failure:** Inspect `src/pages/search-index.json.ts` or `src/pages/llms.txt.ts`.

---

### 17. AI Proposal Validation Failure Recovery

If `npm run validate:ci-proposals` or `npm run test:proposal-validator` fails on an `ai/*` branch:

1. Run local diagnostics against `main`:

   ```powershell
   npm run validate:ci-proposals
   # Or inspect a specific proposal file:
   npm run validate:proposal -- proposals/<proposal-file>.json
   npm run validate:proposal-diff -- proposals/<proposal-file>.json --base origin/main --head HEAD
   ```

2. Resolve the exact governance violation:
   - **Missing proposal file:** Add `proposals/<name>.json` matching `schemas/ai-change-proposal.schema.json`.
   - **Branch parity error:** Ensure `proposal.branch_name` exactly equals the `ai/*` branch name.
   - **Self-approval rejected:** Reset `human_approval.status` to `"pending"`, `reviewer` to `null`, `timestamp` to `null`, `merge_commit` to `null`, and `pull_request.state` to `"open"` or `"not-created"`.
   - **Scope / restricted collection / prohibited file:** Revert edits outside `src/content/<target_collection>/<target_slug>.md` (and declared bidirectional files) using:

     ```powershell
     git checkout origin/main -- <unintended-file>
     ```

   - **`diff_summary` mismatch:** Update `diff_summary.files_changed`, `insertions`, and `deletions` to match `git diff --stat origin/main..HEAD`.

---

### 18. Local / Remote Git Divergence Recovery

If a local workspace has stale commits, uncommitted artifacts, or diverges from `origin/main`:

```powershell
# Inspect divergence before discarding anything
git status --short --branch
git fetch origin --prune
git log --oneline --decorate -n 5 HEAD
git log --oneline --decorate -n 5 origin/main
```

If local `main` contains unwanted/unmerged commits that must be discarded in favor of canonical `origin/main` (verify no unsaved local work is needed first):

```powershell
git checkout main
git reset --hard origin/main
git clean -fd
git status --short --branch
```

Confirm `git rev-parse HEAD` equals `git rev-parse origin/main`.

---

### 19. Production Incident Verification

When investigating a suspected production outage or stale deployment without modifying the repo:

```powershell
git fetch origin --prune
git checkout main
git reset --hard origin/main
npm run verify:post-update
```

Check the failing section in the output (`1. GIT DEPLOYMENT SOURCE`, `3. PRODUCTION DEPLOYMENT VERIFICATION`, `4. PRODUCTION HEAD / SEO / STRUCTURED DATA AUDIT`, `5. PRODUCTION REQUIRED ROUTES & ENDPOINTS`, or `6. PRODUCTION SECURITY HEADERS`) to isolate whether the failure is a stale build, a missing route/endpoint, an SEO regression, or a security-header mismatch.

---

### 20. Post-Rollback Verification

After any rollback (`git revert` PR merged to `main`, or reconciled Cloudflare rollback):

```powershell
git checkout main
git pull origin main
npm run verify:post-update
```

Confirm **all** summary gates report `PASS` (`Git source`, `Local validation`, `Production routes`, `Production SEO`, `Production JSON-LD`, `Production endpoints`, `Production search`, `Security headers`) before closing the incident.
