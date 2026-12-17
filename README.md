# Professional Knowledge Platform

An evidence-led professional knowledge platform that organizes applied work, expertise, experience, technologies, case studies, certifications, and knowledge into a structured, searchable and AI-readable professional resource.

It is designed as an interconnected knowledge graph—**not** a personal portfolio, résumé website, personal homepage, or personal blog.

---

## Architecture

- **Framework:** [Astro](https://astro.build/) (static site generation to `dist/`)
- **Content Engine:** Astro Content Collections (`src/content.config.ts`) backed by Markdown + YAML frontmatter in `src/content/`
- **Structured Data & SEO:** Canonical URLs, Open Graph/Twitter metadata, `@astrojs/sitemap`, dynamic `src/pages/robots.txt.ts` (`/robots.txt`), `src/pages/llms.txt.ts` (`/llms.txt`), and Schema.org JSON-LD helpers (`src/lib/structured-data.ts`)
- **Search:** Build-time JSON search index (`src/pages/search-index.json.ts` → `/search-index.json`) paired with client-side search (`src/pages/search/index.astro`)
- **Cross-Entity Linking:** `src/components/KnowledgeRelationships.astro` connects related projects, expertise, technologies, experience, case studies, and knowledge articles
- **Deployment:** Static assets served via Cloudflare Workers (`wrangler.jsonc`, `public/_headers`)
- **CI/CD Validation:** `.github/workflows/validate.yml`

---

## Content Collections

All authoritative content lives under `src/content/` and is typed in `src/content.config.ts`:

| Collection | Directory | Route | AI Mutation Policy |
| :--- | :--- | :--- | :--- |
| **Projects** | `src/content/projects/` | `/projects/` | Writable |
| **Expertise** | `src/content/expertise/` | `/expertise/` | Writable |
| **Case Studies** | `src/content/case-studies/` | `/case-studies/` | Writable |
| **Articles** | `src/content/articles/` | `/knowledge/` | Writable |
| **Topics** | `src/content/topics/` | `/knowledge/topics/` | Writable |
| **Technologies** | `src/content/technologies/` | `/technologies/` | Writable |
| **Experience** | `src/content/experience/` | `/experience/` | **Restricted** (human authorization required) |
| **Certifications** | `src/content/certifications/` | `/certifications/` | **Restricted** (human authorization required) |

### Identifier & Relationship Conventions

- For slugged collections (`projects`, `expertise`, `case-studies`, `articles`, `topics`, `technologies`), each file's name without `.md` must match `frontmatter.slug` in lowercase kebab-case.
- `experience` and `certifications` do not declare a `slug` frontmatter field and route by filename.
- Cross-collection references use specific identifier types per field (technology `name`, expertise `title`, topic `name`, project `title` for `case-studies.project`, and `slug` for `relatedProjects`, `relatedCaseStudies`, `expertise.projects`, `technologies.projects`, and `experience.projects`). See `AGENTS.md` and `scripts/validate-relationships.mjs` for exact mappings.

---

## AI-Assisted Maintenance Workflow

Controlled content maintenance is governed by the **AI Change Proposal Contract** (`docs/ai-change-proposal-contract.md`) and JSON Schema (`schemas/ai-change-proposal.schema.json`):

1. Create an `ai/*` feature branch (never commit directly to `main`).
2. Author or update Markdown files only under writable `src/content/` collections (never edit `dist/`, `search-index.json`, or sitemaps directly) and include a matching proposal JSON under `proposals/*.json`.
3. Run deterministic content, relationship, site, and Git-diff reconciliation validations (`npm run validate`, `npm run validate:ci-proposals`).
4. Open a Pull Request with `human_approval.status` set to `"pending"` and `merge_commit` set to `null` (human approval happens via GitHub PR review, not self-approval in JSON).
5. Merge to `main` and deploy via Cloudflare Workers Builds only after CI passes and a human reviewer approves, then verify with `npm run verify:post-update`.

For full AI agent rules and constraints, see [`AGENTS.md`](./AGENTS.md). For deployment, rollback, runtime, lockfile, and incident-recovery procedures, see [`docs/operations-runbook.md`](./docs/operations-runbook.md).

---

## Commands

All scripts defined in `package.json`:

| Command | Action |
| :--- | :--- |
| `npm install` | Install project dependencies |
| `npm run dev` | Start local Astro dev server (`0.0.0.0:3000`) |
| `npm run build` | Build static production site to `./dist/` |
| `npm run preview` | Preview built `./dist/` output (`0.0.0.0:3000`) |
| `npm run astro` | Run Astro CLI commands |
| `npm run validate:content` | Validate YAML frontmatter, required fields, and unique slugs (`scripts/validate-content.mjs`) |
| `npm run validate:relationships` | Validate cross-collection and reciprocal references (`scripts/validate-relationships.mjs`) |
| `npm run validate:site` | Build site and verify generated HTML, sitemaps, `/llms.txt`, routes, and internal links (`scripts/validate-site.mjs`) |
| `npm run validate` | Run content, relationship, and site validations sequentially |
| `npm run validate:proposal -- <proposal.json>` | Validate an AI Change Proposal JSON document against contract and schema rules |
| `npm run validate:proposal-diff -- <proposal.json>` | Reconcile a proposal JSON document against the actual Git diff |
| `npm run validate:ci-proposals` | Enforce `ai/*` branch proposal requirements, branch parity, and diff reconciliation |
| `npm run test:proposal-validator` | Run automated fixture tests for schema, diff reconciliation, and CI governance (compatibility alias: `npm run test:ai-proposal`) |
| `npm run verify` | Run master verification across content, relationships, site build, artifacts, search index, and AI proposal contract |
| `npm run verify:post-update` | Run post-deployment verification against local and production endpoints including `/llms.txt`, `/robots.txt`, and sitemaps (`scripts/verify-post-ai-update.mjs`) |

