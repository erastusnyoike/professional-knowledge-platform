# AGENTS.md — Professional Knowledge Platform

This repository powers the **Professional Knowledge Platform**:

> An evidence-led professional knowledge platform that organizes applied work, expertise, experience, technologies, case studies, certifications, and knowledge into a structured, searchable and AI-readable professional resource.

It is **not** a personal portfolio, résumé website, personal homepage, or personal blog. All copy, documentation, and content changes must maintain an objective, structured, evidence-led institutional tone.

---

## 1. Repository Architecture Overview

- **Framework:** Astro (static output in `dist/`, configured in `astro.config.mjs` with `@astrojs/sitemap`)
- **Authoritative Content Source:** `src/content/` (8 typed Markdown collections validated by `src/content.config.ts`)
- **Layout & SEO:** `src/layouts/SiteLayout.astro` and `src/lib/structured-data.ts`
- **Relationship Rendering:** `src/components/KnowledgeRelationships.astro`
- **Search Index & UI:** `src/pages/search-index.json.ts` and `src/pages/search/index.astro`
- **Deployment Target:** Cloudflare Workers static assets (`wrangler.jsonc`, `public/_headers`, `src/pages/robots.txt.ts`, `src/pages/llms.txt.ts`)
- **CI Validation:** `.github/workflows/validate.yml`
- **AI Governance:** `docs/ai-change-proposal-contract.md`, `schemas/ai-change-proposal.schema.json`, `scripts/validate-ai-proposal.mjs`, `scripts/validate-ai-proposal-diff.mjs`, `scripts/validate-ci-proposals.mjs`, `scripts/test-ai-proposal-validator.mjs`

---

## 2. Content Collections & Schemas (`src/content.config.ts`)

Authoritative schemas are defined in `src/content.config.ts`. Required-field rules are also enforced by `scripts/validate-content.mjs`.

### Writable Collections (AI-Maintainable)

1. **`projects`** (`src/content/projects/*.md`) — Applied software, quantitative, financial, analytics, and research works.
   - **Schema fields:** `title` (string, req), `slug` (string, req), `summary` (string, req), `description` (string, req), `category` (string, req), `status` (`"Active" | "Completed" | "In Development" | "Research" | "Archived"`, req), `featured` (boolean, default `false`), `startDate` (date, opt), `endDate` (date, opt), `technologies` (string[], default `[]`), `expertise` (string[], default `[]`), `problem` (string, opt), `solution` (string, opt), `results` (string[], default `[]`), `challenges` (string[], default `[]`), `lessons` (string[], default `[]`), `links` (`Array<{ label: string; url: string }>`, default `[]`).
2. **`expertise`** (`src/content/expertise/*.md`) — Structured professional and technical capability domains.
   - **Schema fields:** `title` (string, req), `slug` (string, req), `summary` (string, req), `description` (string, req), `skills` (string[], default `[]`), `technologies` (string[], default `[]`), `projects` (string[], default `[]`), `featured` (boolean, default `false`).
3. **`case-studies`** (`src/content/case-studies/*.md`, collection key `caseStudies`) — Structured analyses of project context, problems, technical approaches, implementations, outcomes, and lessons.
   - **Schema fields:** `title` (string, req), `slug` (string, req), `summary` (string, req), `seoTitle` (string, opt), `seoDescription` (string, opt), `project` (string, req), `context` (string, req), `problem` (string, req), `approach` (string, req), `implementation` (string, req), `outcome` (string, req), `evidence` (string[], default `[]`), `lessons` (string[], default `[]`), `technologies` (string[], default `[]`), `expertise` (string[], default `[]`), `relatedProjects` (string[], default `[]`), `featured` (boolean, default `false`).
   - *Note:* `scripts/validate-content.mjs` requires `technologies` and `expertise` to be present (non-undefined).
4. **`articles`** (`src/content/articles/*.md`) — Technical articles, research notes, and analytical explanations published under `/knowledge/`.
   - **Schema fields:** `title` (string, req), `slug` (string, req), `description` (string, req), `seoTitle` (string, opt), `seoDescription` (string, opt), `publishedDate` (date, req), `updatedDate` (date, opt), `category` (string, req), `tags` (string[], default `[]`), `topics` (string[], default `[]`), `technologies` (string[], default `[]`), `expertise` (string[], default `[]`), `relatedProjects` (string[], default `[]`), `relatedCaseStudies` (string[], default `[]`), `author` (string, default `"Professional Knowledge Platform"`), `readingTime` (string, opt), `canonicalUrl` (string, opt), `featured` (boolean, default `false`).
   - *Note:* `scripts/validate-content.mjs` requires `topics`, `technologies`, and `expertise` to be non-empty arrays, and requires `author`.
5. **`topics`** (`src/content/topics/*.md`) — Taxonomy topics organizing knowledge articles under `/knowledge/topics/`.
   - **Schema fields:** `name` (string, req), `slug` (string, req), `description` (string, req), `seoDescription` (string, opt), `category` (string, req), `featured` (boolean, default `false`).
6. **`technologies`** (`src/content/technologies/*.md`) — Programming languages, analytical software, and engineering tools.
   - **Schema fields:** `name` (string, req), `slug` (string, req), `category` (string, req), `description` (string, req), `projects` (string[], default `[]`), `expertise` (string[], default `[]`).

### Restricted Collections (Human Authorization Required)

7. **`experience`** (`src/content/experience/*.md`) — Formal organizational roles, responsibilities, and applied professional records.
   - **Schema fields:** `organization` (string, req), `role` (string, req), `type` (string, req), `seoTitle` (string, opt), `seoDescription` (string, opt), `startDate` (date, opt), `endDate` (date, opt), `location` (string, opt), `description` (string, req), `responsibilities` (string[], default `[]`), `skills` (string[], default `[]`), `expertise` (string[], default `[]`), `technologies` (string[], default `[]`), `projects` (string[], default `[]`).
8. **`certifications`** (`src/content/certifications/*.md`) — Verified credentials and academic/professional qualifications.
   - **Schema fields:** `name` (string, req), `issuer` (string, req), `seoTitle` (string, opt), `seoDescription` (string, opt), `date` (date, opt), `credential` (string, opt), `skills` (string[], default `[]`), `expertise` (string[], default `[]`), `technologies` (string[], default `[]`), `projects` (string[], default `[]`), `topics` (string[], default `[]`), `verificationUrl` (string, opt).

> **RESTRICTED COLLECTION POLICY:** `experience` and `certifications` MUST NOT be created, edited, or deleted by an AI agent unless the human owner explicitly authorizes the operation.

---

## 3. Canonical Identifier & Filename Rules

- **Slugged Collections (`projects`, `expertise`, `case-studies`, `articles`, `topics`, `technologies`):**
  - Must enforce: `filename without .md === frontmatter.slug`
  - All slugs and filenames must use **lowercase kebab-case** (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
  - Route templates split between `entry.id` and `entry.data.slug`; matching filename and `frontmatter.slug` is mandatory so URLs and internal links never diverge.
- **Un-slugged Collections (`experience`, `certifications`):**
  - Do not include a `slug` frontmatter field in `src/content.config.ts`; routes use the lowercase kebab-case filename (`entry.id`).

---

## 4. Heterogeneous Relationship Rules (Source of Truth)

Existing relationship identifiers across collections are intentionally heterogeneous. **Do NOT normalize existing identifiers merely for convenience.** Always match the exact identifier type expected by each field:

- **Technology `name`** (`technologies.data.name`, e.g., `"Python"`, `"MetaTrader 5"`, `"Power BI"`):
  - `articles.technologies`
  - `projects.technologies`
  - `expertise.technologies`
  - `case-studies.technologies`
  - `experience.technologies`
  - `certifications.technologies`
- **Expertise `title`** (`expertise.data.title`, e.g., `"Financial Engineering"`, `"Data Analytics"`):
  - `articles.expertise`
  - `projects.expertise`
  - `technologies.expertise`
  - `case-studies.expertise`
  - `experience.expertise`
  - `certifications.expertise`
- **Project `slug`** (`projects.data.slug`, e.g., `"bizbooks"`, `"mt5-quantitative-trading-research"`):
  - `articles.relatedProjects`
  - `expertise.projects`
  - `technologies.projects`
  - `case-studies.relatedProjects`
  - `experience.projects`
  - `certifications.projects`
- **Project `title`** (`projects.data.title`, e.g., `"BizBooks"`):
  - `case-studies.project` (scalar string)
- **Case-Study `slug`** (`caseStudies.data.slug`, e.g., `"bizbooks"`):
  - `articles.relatedCaseStudies`
- **Topic `name`** (`topics.data.name`, e.g., `"Quantitative Finance"`, `"Data-Driven Finance"`):
  - `articles.topics`
  - `certifications.topics`

### Reciprocal Maintenance

When updating any of the following pairs, update **both** sides so the knowledge graph remains bidirectional:
- `projects.technologies` (technology names) ↔ `technologies.projects` (project slugs)
- `projects.expertise` (expertise titles) ↔ `expertise.projects` (project slugs)
- `expertise.technologies` (technology names) ↔ `technologies.expertise` (expertise titles)

---

## 5. AI Change Proposal Contract & GitHub Workflow

All AI-initiated content updates must follow `docs/ai-change-proposal-contract.md` and conform to `schemas/ai-change-proposal.schema.json`.

1. **Branching & When Proposals Are Required:** Work on a short-lived branch using the `ai/*` namespace (for example, `ai/articles-credit-risk-modelling`). **Never commit or push directly to `main`.** Every `ai/*` branch requires a matching validated proposal JSON file under `proposals/*.json`; ordinary human branches (`main`, `fix/*`, `docs/*`) do not unless submitting a proposal.
2. **Authoritative Targets Only:** Only edit Markdown files under writable `src/content/` collections and the branch's proposal record under `proposals/*.json`.
3. **Prohibited Files & Targets:**
   - Never directly modify `dist/`, generated HTML, `dist/search-index.json`, or generated `sitemap-*.xml` files.
   - Never modify production deployment files (`wrangler.jsonc`, `public/_headers`) during content updates.
   - `scripts/validate-ai-proposal-diff.mjs` reconciles the proposal against the Git diff to reject restricted collections (`experience`, `certifications`), prohibited targets, slug/collection mismatches, and unrelated files.
4. **Proposal Record State & Human Approval Boundary:**
   - Set `branch_name` matching the active `ai/*` branch (`^ai/.+`).
   - Record accurate `relationship_changes` (`field`, `operation`, `value`) and `diff_summary`.
   - Leave `human_approval.status` as `"pending"` (with `reviewer: null`, `timestamp: null`) and `merge_commit` as `null`. CI (`scripts/validate-ci-proposals.mjs`) rejects AI self-approval on unmerged `ai/*` branches; human approval is exclusively a GitHub Pull Request review action.
5. **Pull Request Gate:** Open a Pull Request from the `ai/*` branch. CI (`.github/workflows/validate.yml`) runs `npm run validate`, `npm run test:proposal-validator`, and `npm run validate:ci-proposals`. Automated merging is prohibited; human approval is mandatory before merge and Cloudflare deployment.

---

## 6. Validation & Build Commands

Use only the scripts defined in `package.json` and the existing Node validation scripts:

- `npm run validate:content` (`node scripts/validate-content.mjs`): Verifies YAML frontmatter syntax, required fields per collection, and slug uniqueness across collections.
- `npm run validate:relationships` (`node scripts/validate-relationships.mjs`): Verifies cross-collection references and reciprocal relationship integrity.
- `npm run validate:site` (`node scripts/validate-site.mjs`): Runs the production Astro build and verifies `dist/` HTML output, `sitemap-index.xml`, `sitemap-0.xml`, `llms.txt`, required routes, and internal link integrity.
- `npm run validate`: Runs `validate:content`, `validate:relationships`, and `validate:site` sequentially.
- `npm run validate:proposal -- <proposal.json>` (`node scripts/validate-ai-proposal.mjs <proposal.json>`): Validates an AI Change Proposal JSON file against schema and contract rules.
- `npm run validate:proposal-diff -- <proposal.json>` (`node scripts/validate-ai-proposal-diff.mjs <proposal.json>`): Reconciles a proposal JSON against the actual Git diff (`--base`/`--head` or working tree).
- `npm run validate:ci-proposals` (`node scripts/validate-ci-proposals.mjs`): Enforces `ai/*` branch proposal requirements, branch parity, approval boundaries, and Git diff reconciliation in CI.
- `npm run test:proposal-validator` (`node scripts/test-ai-proposal-validator.mjs`): Runs the automated AI Change Proposal, diff reconciliation, and CI governance test suite.
- `npm run verify` (`node scripts/verify-site.mjs`): Runs the master verification suite across all validation stages, artifacts, search index, and AI proposal validator tests.
- `npm run verify:post-update` (`node scripts/verify-post-ai-update.mjs`): Verifies synchronized Git `main`, local `verify`, live production routes, `/llms.txt`, `/search-index.json`, SEO/JSON-LD, and security headers.
- `npm run build` (`astro build`): Builds the static production site into `dist/`.
- `npm run dev` / `npm run preview`: Runs Astro's local dev or preview server.

---

## 7. SEO & AI Optimization Standards

### SEO Requirements
Every content update must preserve:
- **Unique Page Titles:** Keep titles distinct and concise. Do **not** include `| Professional Knowledge Platform` inside `seoTitle` (`SiteLayout.astro` appends `| Professional Knowledge Platform` automatically).
- **Useful Meta Descriptions:** Write clear, accurate `description` / `summary` / `seoDescription` copy summarizing actual evidence. Never keyword-stuff.
- **Canonical URLs & Indexability:** Preserve valid URL paths and indexable static routes.
- **Internal Links & Navigation:** Link related entities using canonical collection fields so `KnowledgeRelationships.astro` and inline links resolve cleanly.
- **Sitemap & Search-Index Integrity:** Keep `@astrojs/sitemap` (`dist/sitemap-index.xml`) and `src/pages/search-index.json.ts` (`dist/search-index.json`) building cleanly without broken records.
- **Structured Data:** Preserve Schema.org JSON-LD helpers in `src/lib/structured-data.ts`.

### AI Optimization Principles
AI optimization on this platform means:
- Explicit, well-typed entities across the 8 collections
- Consistent, bidirectional cross-entity relationships
- Structured Markdown frontmatter and clear section headings
- Machine-readable metadata (Schema.org JSON-LD, `/search-index.json`, and `/llms.txt`)
- Clear domain terminology and discoverable canonical URLs

It does **not** mean inserting artificial "AI keywords" or promotional buzzwords.

---

## 8. Prohibited Behavior & Preservation Boundaries

An AI agent **must not**:
- Redesign the website unnecessarily or rewrite the CSS architecture
- Migrate the platform to a database, headless CMS, or SSR unless explicitly instructed
- Add authentication, user accounts, or a runtime AI chatbot
- Mutate `experience` or `certifications` without explicit authorization from the human owner
- Modify production deployment configuration (`wrangler.jsonc`, `public/_headers`) during content updates
- Directly publish to `main`, bypass Pull Requests, or mutate generated `dist/` artifacts

Preserve the existing Astro static architecture, content collection model, visual identity, routes, Cloudflare Workers deployment model, GitHub Actions CI workflow (`.github/workflows/validate.yml`), `/search-index.json` search architecture, and AI Change Proposal Contract unless a later approved phase explicitly changes them.
