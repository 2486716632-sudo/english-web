<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# AGENTS.md — session entry point

This file is a navigation map, not a copy of the project documentation. Read the sources it points to.

## Current development

1. Start with `docs/refactor/ROADMAP_2026-12.md`, the confirmed product decisions, and the current Git state. Read relevant ADRs in `docs/refactor/DECISIONS.md` and project constraints in `CLAUDE.md` for the work in scope.
2. Use the earlier `MASTER_PLAN.md`, `PHASE_STATUS.md`, phase task files, and `PHASE_EXECUTION_PROTOCOL.md` to recover historical decisions when relevant. The December Roadmap defines active sequencing and acceptance.
3. Read the current code and tests before implementing. Carry forward established evidence and inspect only the history needed for the current change.

## Hard rules

- Own technical design, implementation, risk evaluation, automated testing, routine acceptance, and Roadmap maintenance. Continue to the next authorized task when the acceptance conditions pass.
- Pause for important product or core experience changes, real learning database access, unauthorized irreversible actions, additional costs, remote configuration changes, or material blockers that cannot be resolved locally. Use approved isolated databases for database writes and migration tests.
- No unrelated cleanup and no opportunistic refactoring. Out-of-scope changes are defects, not wins.
- `docs/refactor/` is the canonical cross-session project context. Keep it updated as those documents require.
- Git history and the current diff are the source of truth for what actually changed in code. Docs may lag; the diff does not.
- Preserve confirmed product decisions and relevant `CLAUDE.md` constraints. This workflow governs routine progression on the December Roadmap.
- Keep progress and acceptance in the Roadmap, important decisions in the existing decision documents, and implementation evidence in source, tests, and Git state. Update existing documents first. Use short handoffs at work-package boundaries or when a fresh context helps.

## Working with Ethan

Ethan studies mechanical engineering and is building judgment in AI application engineering, product design, and delivery. Explain the practical problem, why it matters, and the effect of the change. Define necessary technical terms and compare trade-offs between alternatives at the same level. Distinguish what a product owner must understand, what is useful to know, and what can be delegated to AI. Keep routine reports focused on outcomes. At major decisions, core feature milestones, and work-package completion, explain the before-and-after behavior and provide a way to experience or verify it directly.

## Note on executor history

Older task records, handoffs, audits, and reviews may name "Claude Code" as the execution agent. Those are historical records of who ran that phase at the time and are intentionally left unchanged.

## December 17 · Coach priority

WP1 → WP2 AI Coaching Agent (A–D, including former WP4) → WP2.5 Coach maturity (active December 18) → WP3 Vocabulary & Reading (paused). See [Coach architecture](docs/refactor/COACH_ARCHITECTURE.md) and the Roadmap. Ethan approved the architecture on December 17. Proceed continuously with routine work, package-level reviews and existing safety boundaries. Keep simulation, model and learner evidence distinct.

## Git & Delivery Protocol · Option C · December 19

Ethan authorizes routine Git delivery for this project across sessions. Follow the latest explicit task restrictions. This replaces older blanket commit and push holds for work within this scope.

1. At entry inspect branch, upstream, status, staged and unstaged changes, untracked paths and recent history. Preserve pre-existing work and staging. Record package scope and base. Keep the current integration branch during the legacy change inventory. Use short-lived `codex/<package>` branches for isolated new work and reuse them across windows.
2. Automatically run checks appropriate to the change. Review explicit files or hunks and the resulting staged diff. Exclude unrelated work, secrets, private learning data, local databases and generated artifacts. Check redistribution rights for datasets and media. Never bulk-stage the mixed workspace. Isolate overlapping edits or report the specific dependency if inseparable.
3. Automatically commit coherent, verified changes locally using Conventional Commits, e.g. `test(coach): cover withdrawn offers`. Keep commits independently reviewable. A window ending does not define a commit or package boundary.
4. After Roadmap package acceptance, verify the intended origin, base, entire outgoing history and diff, checks and workflow side effects. Automatically push only the reviewed development branch to the existing project remote and create or update one draft PR against the agreed base. Include purpose, tests, limitations and rollback. Verify remote commit and PR state. If blocked, preserve local work and report the exact blocker.
5. Ethan separately approves merging to the main branch, direct main-branch updates, changing remote settings or permissions, force pushes, rewriting history, deleting branches or discarding work. No implicit authorization for deployment, paid services or real learning data. Never include unrelated legacy changes in an automatic push.
6. At handoff report branch, commit IDs, checks, remaining changes, acceptance status and push/PR state. See [Roadmap](docs/refactor/ROADMAP_2026-12.md) for active work and baseline inventory.
