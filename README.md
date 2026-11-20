# Aptech Learning Patia — website and learning platform

Public course website, lead capture, student dashboard and staff admin.

**Stack:** Next.js (App Router, TypeScript) · Payload CMS 3 · PostgreSQL · Tailwind CSS · Vitest · Playwright · pnpm.

## Run locally

Needs Node.js 22+, pnpm and Docker.

```bash
cp .env.example .env        # then fill in the values
docker compose up -d        # Postgres, file storage (S3) and a local mail inbox
pnpm install
pnpm dev                    # site at http://localhost:3000, admin at /admin
pnpm seed                   # optional: sample courses and logins for local use
```

Local emails land in the Mailpit inbox at http://localhost:8025.

## Useful commands

| Command | What it does |
| --- | --- |
| `pnpm check` | Lint, type check and all unit/integration tests (needs Docker running) |
| `pnpm e2e` | Browser tests (Playwright) |
| `pnpm migrate:create <name>` | New database migration after changing a collection or field |
| `pnpm migrate` | Apply pending migrations |
| `pnpm generate:types` | Regenerate `src/payload-types.ts` after schema changes |

## Deployment

Hosted on Vercel with a Neon Postgres database. Vercel runs `pnpm vercel-build`, which applies migrations and then builds the site. Environment variables are listed in `.env.example`.
