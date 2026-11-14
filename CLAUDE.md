# Workforce OS — Claude Code Instructions

## Project context
Build Workforce OS for the initial client, Solution Maxi, following `docs/PRD.md`.

## Mandatory workflow
1. Read `docs/PRD.md` completely before making changes.
2. Start with analysis only: summarize requirements, identify ambiguities, risks, dependencies, and open decisions.
3. Propose architecture, database design, module boundaries, and an implementation roadmap.
4. Do not write application code, install packages, or modify project files until the user approves the plan.
5. After approval, implement one small phase/module at a time.
6. For every module: define requirements, data models, APIs, backend, frontend, permissions, tests, acceptance checks, and documentation updates.
7. Never claim a feature or test is complete without evidence.

## Engineering rules
- Use strict TypeScript.
- Keep frontend and backend responsibilities separated.
- Validate all backend inputs.
- Enforce authorization on the server, including organization and branch boundaries.
- Preserve original attendance events; store corrections as separate auditable records.
- Use database migrations and automated tests.
- Never hardcode secrets or use real employee data in development.
- Keep `docs/` and project tracking files up to date.
- Treat open decisions in the PRD as unresolved; ask before making production-impacting choices.

## First task
Analyze the PRD and return:
- Requirements summary
- Ambiguities and missing decisions
- Proposed architecture
- Proposed database model
- Security and privacy risks
- Phased implementation plan
- Questions that require the owner's decision

Do not modify files or generate application code during this first task.
