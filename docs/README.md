# Documentation index

This folder holds product, engineering, and operations documentation. Use
this page as the starting point when looking for project guidance.

## Product and planning

- [Product requirements](PRD.md)
- [Roadmap](ROADMAP.md)

## Engineering reference

- [Architecture and data flow](ARCHITECTURE.md)
- [Database design](DATABASE.md)
- [API conventions and endpoints](API.md)
- [Security model](SECURITY.md)

## Design

- [UI baseline](UI_BASELINE.md)
- [UI design system](UI_DESIGN_SYSTEM.md)
- [UI verification](UI_VERIFICATION.md)

## Operations

- [Deployment runbook](DEPLOYMENT_RUNBOOK.md)
- [Cloud deployment (Render)](CLOUD_DEPLOYMENT.md)
- [Vercel frontend deployment](VERCEL_DEPLOYMENT.md)
- [Backup and restore](BACKUP_RESTORE.md)
- [Production checklist](PRODUCTION_CHECKLIST.md)
- [Demo accounts](DEMO_ACCOUNTS.md)

## Audits and reports

- [Full project audit](FULL_PROJECT_AUDIT.md)
- [Implementation report](IMPLEMENTATION_REPORT.md)
- [Testing report](TESTING_REPORT.md)

Project tracking stays at the repository root: [progress](../PROGRESS.md),
[tasks](../TASKS.md), and [changelog](../CHANGELOG.md). Persistent Claude
Code instructions are in [CLAUDE.md](../CLAUDE.md).

## Reproducing the code audit

Run `npm run typecheck`, `npm test`, `npm run test:web`, `npm run build`,
and `npm audit --omit=dev`. Commit the verified source, then run
`node scripts/package-audit.mjs`. The archive includes README, documentation,
tests and package-lock.json. Never upload an archive containing real `.env` files.

See [the audit remediation record](docs/AUDIT_REMEDIATION.md) for scope and limitations.
