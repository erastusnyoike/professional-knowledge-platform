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

## Branch policy

AI changes use the `ai/*` namespace.

One coherent proposal should use one short-lived branch.

## Validation policy

A proposal is not merge-ready until deterministic validation passes:

```text
npm ci
npm run validate
npm run build
generated artifact verification
search-index verification
diff inspection
```

A validation result of `fail` makes the proposal invalid.

## Pull Request policy

Every AI-generated mutation must go through a Pull Request.

Automatic merging is prohibited.

Human approval is mandatory.

The proposal records the Pull Request number, URL, state, human approval status, reviewer, and merge commit.

## Production safety

AI has no direct production mutation path.

Production changes occur only after:

1. branch validation
2. Pull Request review
3. human approval
4. merge to `main`
5. CI success
6. controlled deployment
7. production verification

## Provider independence

The contract does not require a particular AI provider.

Any AI system may generate a proposal if it conforms to this contract and passes deterministic validation.