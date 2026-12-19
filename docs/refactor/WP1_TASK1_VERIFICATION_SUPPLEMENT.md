# WP1 Task 1 · Verification Supplement and Closeout

**Recommendation: CONDITIONAL PASS.** The tested maintenance entrypoints reject all five invalid or unapproved inputs before reaching a client, a query, a write, or an external call. The listening-audio refusal now sets exit code 1. Prisma 7.8.0 source and the installed config loader establish config rejection before command dispatch. Exact local CLI and engine execution remain **UNKNOWN**. The GitHub repository is missing both maintenance settings required by the local workflow revision. Task 1 awaits final ChatGPT and Ethan acceptance. WP1.2 has not started.

## 1. Git state and complete file list

Snapshot taken in `english-web/` before adding this supplement. Current branch `refactor/portfolio-engineering-roadmap`. HEAD `e5b1b23c20addd4733cd2b0e030d6097a91507a0` (Phase 7 documentation). Task 1 is **uncommitted**, and the staged diff was empty. This is the verbatim initial `git status --short` and complete list of modified and untracked files in this checkout.

```text
 M .github/workflows/daily-reading-push.yml
 M README.md
 M package.json
 M prisma.config.ts
 M prisma/seed.ts
 M scripts/delete-short-scenes.ts
 M scripts/fix-zh-titles.js
 M scripts/generate-all-audio.ts
 M scripts/generate-listening-audio.ts
 M scripts/generate-listening-dialogue.ts
 M scripts/generate-sample-audio.ts
 M scripts/reading-push.ts
 M scripts/reset-srs.ts
 M scripts/translate-titles-raw.js
 M src/features/listening/lib/listening.ts
?? docs/refactor/ROADMAP_2026-12.md
?? docs/refactor/ROADMAP_INPUT_AUDIT_2026-12-12.md
?? docs/refactor/WP1_MAINTENANCE_DATABASE.md
?? docs/refactor/WP1_READ_ONLY_ENV_AUDIT_2026-12-13.md
?? docs/refactor/tasks/phase-8-task.md
?? prisma.maintenance.config.ts
?? scripts/maintenance-database.cjs
?? tests/maintenance-database.test.ts
```

The earlier `00-Chat交接/2026-12-15_English-Web_WP1-Task1_复核交接.md` exists in the parent workspace, outside this Git checkout. The original verification added `docs/refactor/WP1_TASK1_VERIFICATION_SUPPLEMENT.md`. This follow-up updates that supplement and the already-modified `scripts/generate-listening-audio.ts`. HEAD and index remain unchanged. Task 1 is uncommitted.

## 2. Maintenance entry inventory

Inventory includes package scripts, all files in `scripts/`, Prisma schema/config and migration SQL names, workflow YAML, root utilities including ignored `_check_progress.ts`, and app-side operations relevant to maintenance. Searches checked direct Prisma/pg/SQLite constructors, connection variables, raw SQL, and write/delete paths. Generated code, installed dependencies, caches, environment files and temporary exports were excluded from the entrypoint search. The relevant Prisma manifest and config library were inspected separately. `A–E VM` means the actual guard and entrypoint source were evaluated with inert imports in a synthetic context, as detailed below.

| Entry point | Database client | Guard location | Guard before connection? | Test coverage |
| --- | --- | --- | --- | --- |
| `npm run seed`, default `prisma db seed`, direct `tsx prisma/seed.ts` and `--bake` | Prisma Client + PrismaNeon. Fallback can also read ECDICT through SQLite. | `prisma.config.ts:7` dispatches to `prisma/seed.ts:2877`. Checked URL reaches baked adapter :2818 and fallback adapter :3035. | Yes, before file/SQLite, adapter, database or model work. | A–E VM for default and bake argv. Package/Prisma seed delegation inspected in source. |
| `npm run db:migrate:deploy` | Prisma migration engine when CLI runs | `package.json:12` selects `prisma.maintenance.config.ts:8`. | Yes at config load for the declared invocation. Exact CLI/engine runtime unresolved. | A–E VM and real config loader. CLI not invoked. |
| Default `prisma migrate deploy/dev/reset/resolve/status`; default `prisma db push/pull/execute` and `prisma studio`, when the operation depends on the config datasource | Prisma migration/schema engine or Studio | `prisma.config.ts:3–11` has no datasource. `prisma/schema.prisma:5–7` supplies only the provider. | No project datasource is supplied. This is separate from running the guard. Explicit `--url` where supported, alternate configs, diff sources and external clients can bypass the project's configuration. | Default config loader verified; raw CLI subcommands or overrides not executed. |
| `prisma migrate diff` | Prisma schema machinery; only database-backed inputs need a connection | Depends on the specified input source and command options. Default config supplies no database URL. | Conditional on inputs/config. No global guard for arbitrary invocation. | Source/docs only. |
| `npm postinstall` and workflow `npx prisma generate`; schema-only `prisma validate` / `format` | No database client for the plain commands shown | Plain config, no datasource. Generation with `--sql` is a different DB-dependent operation. | No DB connection is needed for plain generation or schema-only validation/formatting. | Default config loader; commands not executed. |
| `npm run push:reading`, `scripts/reading-push.ts`, Daily Reading Push (schedule/manual) | Prisma Client + PrismaPg + node-postgres Pool | `reading-push.ts:102,111–114` passes checked URL to `src/bootstrap/reading-composition.ts:48`, then `standalone-prisma.ts:20–27`. Workflow :26 uses same file. | Yes, before composition, fetching, AI calls, pool, and writes. | A–E VM for shared file. Workflow execution UNKNOWN. |
| `scripts/reset-srs.ts` | Prisma Client + PrismaNeon | :6–7 before deletes at :10,12 | Yes | A–E VM. |
| `scripts/delete-short-scenes.ts` | Prisma Client + PrismaNeon | :6–7 before querying/deleting at :10–15 | Yes | A–E VM. |
| `scripts/fix-zh-titles.js` | Neon serverless raw Pool | :5 before UPDATE statements at :10,16 | Yes | A–E VM. |
| `scripts/translate-titles-raw.js` | Neon serverless raw Pool | :10 before model and SQL code (fetch in translation function, SELECT :58, UPDATE :81) | Yes | A–E VM. |
| `scripts/generate-all-audio.ts` | Prisma Client + PrismaNeon | :28–29 | Yes | A–E VM. |
| `scripts/generate-listening-audio.ts` | Prisma Client + PrismaNeon | :31 before filesystem at :32 and DB at :34–35. Top-level catch sets `process.exitCode = 1` at :100. | Yes | A–E VM, with exit code 1 on all five refusals. |
| `scripts/generate-listening-dialogue.ts` | Prisma Client + PrismaNeon | :26–27. Same client passed to scene persistence at :95. | Yes | A–E VM plus positive persistence isolation test. |
| `scripts/generate-sample-audio.ts` | Prisma Client + PrismaNeon | :9–10 | Yes | A–E VM. |
| `scripts/audit-scenes.ts`, `check-listening-db.ts`, `check-speakers.ts`, `list-scenes.ts` | Prisma Client + PrismaNeon | No guard; direct setup at :5–6 for the first three and :4–5 for `list-scenes.ts`. | No. These utilities use read queries and may connect to the configured database. | Source inspection only; never ran. |
| `scripts/find-zh-titles.js` | Neon serverless raw Pool | No guard; loads dotenv at :2 and Pool at :4. SELECT at :8. | No; read-only SQL can still connect. | Source inspection only. |
| Ignored root `_check_progress.ts` | Prisma Client + PrismaNeon | No guard; direct setup at :6–7, count queries at :9–17. | No; read-only diagnostic. | Source inspection only. |
| `prisma/extract_phonetic.ts` | Local Node SQLite | No PG guard; reads dictionary and writes JSON (:48). | Outside PostgreSQL maintenance guard. | Source inspection only. |
| Ordinary app launch / root `../start.bat` / `/api/warmup` | Web Prisma singleton + PrismaNeon | No maintenance guard; singleton and import-time SELECT in `src/lib/prisma.ts:9–40`; startup script prewarms at line 40. | No; these may connect during normal app operation. | Source inspection only. |
| App-side direct write/delete paths relevant to maintenance | Web Prisma; application-specific clients where composed | No Task 1 CLI guard. History cleanup raw SQL at `src/app/api/history/cleanup/route.ts:13,20`; generated pack deletion at `src/app/api/words/themes/[theme]/route.ts:25–26`; manual reading push `src/app/api/reading/push/route.ts:4–13`; pack generation `src/app/api/words/themes/generate/route.ts:51–59`; listening refill from `src/app/api/listening/scenes/[id]/route.ts:35–48`. | No Task 1 guarantee. Day-to-day learning mutations and these HTTP routes use application runtime configuration. | Source inspection only. |

`npm run dev/build/start` are app operations; `lint/test/test:watch` are development checks with no maintenance target defined in their package commands. `scripts/maintenance-database.cjs` is the shared helper and has no database client. Migration SQL files are engine inputs, rather than separately wired commands. The discovered ignored root progress utility is accounted for above.

### Classification decision for the six read-only diagnostic scripts

| Diagnostic | Classification and query evidence | Maintenance write guard |
| --- | --- | --- |
| `scripts/audit-scenes.ts` | Scene inventory and content audit. `count` at :9–10 and `findMany` at :13. | Excluded. |
| `scripts/check-listening-db.ts` | Listening record counts. `count` at :9–10. | Excluded. |
| `scripts/check-speakers.ts` | Speaker-label inspection. `findMany` at :9. | Excluded. |
| `scripts/list-scenes.ts` | Lists recent scenes. `findMany` at :7. | Excluded. |
| `scripts/find-zh-titles.js` | Finds titles containing Chinese characters. Raw `SELECT` at :8. | Excluded. |
| `_check_progress.ts` | Local ignored audio-progress utility. `count` at :9–17. | Excluded. |

These diagnostics intentionally query the database selected by `DATABASE_URL` and can establish real connections. The decision preserves their ability to inspect existing learning data under authorized read access. “Read-only” describes the current statements, and the connection role itself may have broader privileges. Any future write added to a diagnostic must go through the maintenance protection review. This follow-up inspected source only.

## 3. Source evidence

Appendix A transcribes current worktree lines exactly, with original line numbers. The guard parses and rejects in `scripts/maintenance-database.cjs:1–78`. It imports no DB client. In particular :50–54 requires both settings, :56–62 validates syntax and pinned identity, :64–72 compares the known learning target, and :75 alone returns the validated URL. :38–44 implements Neon and common loopback alias comparison. All integrations and listening save call sites are included in Appendix A.

## 4. Fail-closed evidence

| Case | Synthetic input | Required result |
| --- | --- | --- |
| A | Unset `MAINTENANCE_DATABASE_URL` with an approved target and a learning URL present | Refusal: missing settings |
| B | Unset `MAINTENANCE_DATABASE_TARGET` with both URLs present | Refusal: missing settings |
| C | `file:dev.db` as the maintenance URL | Refusal: invalid or unsupported connection URL |
| D | Valid URL with a different approved hostname | Refusal: target mismatch |
| E | Maintenance URL points to the same synthetic database as `DATABASE_URL`, with a matching maintenance pin | Refusal: learning target match |

**60/60 rejected cases passed** across the 12 invocations below. Guard diagnostics matched the specified failure, and the side-effect sentinel list was empty for every rejection. The harness evaluates the actual source entrypoint body in a fresh VM context with TypeScript transpilation where applicable. Only synthetic variables and arguments are provided. No real OS process, dotenv file, Prisma client or DB adapter, pool, network, model, TTS, database filesystem or application singleton is available inside this test. Constructor, composition, filesystem, network and other side-effect substitutes record and stop if reached. Database queries and writes cannot execute when no client or pool can be constructed; the guarded Reading composition is also never reached. Positive controls reached the first expected sentinel or returned the checked config datasource without running the operation. The async entrypoints were observed after the promise/catch microtask queue settled.

| VM invocation | A | B | C | D | E | First effect reached with approved synthetic input |
| --- | --- | --- | --- | --- | --- | --- |
| `prisma/seed.ts` default argv | Reject | Reject | Reject | Reject | Reject | File existence check |
| `prisma/seed.ts --bake` | Reject | Reject | Reject | Reject | Reject | File existence check before branch selection |
| `scripts/reading-push.ts` | Reject | Reject | Reject | Reject | Reject | Reading composition |
| `scripts/reset-srs.ts` | Reject | Reject | Reject | Reject | Reject | Fake PrismaNeon constructor |
| `scripts/delete-short-scenes.ts` | Reject | Reject | Reject | Reject | Reject | Fake PrismaNeon constructor |
| `scripts/fix-zh-titles.js` | Reject | Reject | Reject | Reject | Reject | Fake Pool constructor |
| `scripts/translate-titles-raw.js` | Reject | Reject | Reject | Reject | Reject | Fake Pool constructor |
| `scripts/generate-all-audio.ts` | Reject | Reject | Reject | Reject | Reject | Fake PrismaNeon constructor |
| `scripts/generate-listening-audio.ts` | Reject/1 | Reject/1 | Reject/1 | Reject/1 | Reject/1 | Fake file existence check then fake PrismaNeon constructor. |
| `scripts/generate-listening-dialogue.ts` | Reject | Reject | Reject | Reject | Reject | Fake PrismaNeon constructor |
| `scripts/generate-sample-audio.ts` | Reject | Reject | Reject | Reject | Reject | Fake PrismaNeon constructor |
| `prisma.maintenance.config.ts` module | Reject | Reject | Reject | Reject | Reject | Checked datasource returned to fake config factory |

The config-module row throws rather than being an OS process. The VM records synchronous failures as error/nonzero analogues. For `generate-listening-audio.ts:98–101`, rejected `main()` is caught and logged and sets `process.exitCode = 1`. The VM asserts this assignment in all five cases, with an empty side-effect list. The positive controls stop before any operation continues.

The existing focused suite was rerun with `node node_modules/vitest/vitest.mjs run tests/maintenance-database.test.ts`. **19/19 passed**. It also covers disallowed/duplicate connection options and same-DB aliases. After the exit-code change, both Appendix B harnesses were rerun, all 563 tests in 41 files passed, and TypeScript and `git diff --check` passed. No actual Seed, reset, migration, maintenance script command, application server, database connection, or model/TTS operation was invoked.

## 5. Migration CLI verification

- The project command expands to `prisma migrate deploy --config prisma.maintenance.config.ts` (`package.json:12`). In that config the datasource property expression calls the guard synchronously (:6–9). Invalid data throws before the module provides a datasource. The root config and schema do not provide a URL.
- The installed Prisma package declares version **7.8.0** and `build/index.js` as the CLI binary (`node_modules/prisma/package.json:2,72–74`). The binary path is absent. The available `@prisma/config` loader was called directly using synthetic process environment and a nonexistent dotenv path. A–E each produced `ConfigLoadError` with the corresponding guard error and no config. The approved control returned the exact synthetic URL. The root config returned no datasource.
- The version-matched Prisma **7.8.0** source parses `--config` and loads it at `bin.ts:132–136`. Its `loadConfig.ts:16–34` translates `ConfigLoadError` into `HelpError`. `bin.ts:137–140` returns exit code 1 before the dispatch at :162. In the deploy command itself, `MigrateDeploy.ts:81–84` validates the datasource before the engine setup at :91 and the database existence check at :101. Paired with the local loader tests, this establishes the source-level order for the declared invocation. [CLI entry, 7.8.0](https://github.com/prisma/prisma/blob/7.8.0/packages/cli/src/bin.ts#L132-L162) · [Config error mapping, 7.8.0](https://github.com/prisma/prisma/blob/7.8.0/packages/cli/src/utils/loadConfig.ts#L16-L34) · [Deploy ordering, 7.8.0](https://github.com/prisma/prisma/blob/7.8.0/packages/migrate/src/commands/MigrateDeploy.ts#L79-L105)
- **UNKNOWN:** local bundled CLI/engine behavior, executable startup, and actual database behavior. The local CLI entry is missing. No CLI command or schema engine was started, and no dependency was installed to force verification. Arbitrary alternate configs or independently supplied connection overrides are outside the declared invocation. The existing migration baseline remains unrepaired. [Prisma migrate deploy](https://www.prisma.io/docs/cli/v7/migrate/deploy)

## 6. Listening client isolation

- `scripts/generate-listening-dialogue.ts:26–27` constructs its adapter with the guarded URL and builds its Prisma Client from that adapter. Reads use that client at :38,52,65. It explicitly passes it to `saveScene` at :95 and disconnects it at :118 on normal completion.
- The listening feature module imports Prisma Client as a type only (:7). In `saveScene`, the argument at :216 short-circuits the fallback import at :227. Scene creation at :228 and audio URL update at :269 use the same local client. The refill application's separate runtime import is at :306. The bulk maintenance script neither calls refill nor takes the fallback path.
- `tests/maintenance-database.test.ts:1–50` throws if the application Prisma singleton is imported, stubs TTS/file directory creation, and asserts that the supplied client's create and audio update methods are called. That test passed on this verification. Appendix A contains the tested code and call site.

## 7. GitHub Actions configuration

| Layer | Verification |
| --- | --- |
| Local YAML | Verified `.github/workflows/daily-reading-push.yml:3–7,22–32`. Schedule and manual dispatch are declared. The steps install/generate and call the gated Reading script. The changed YAML is uncommitted. |
| Required for Reader execution | `secrets.MAINTENANCE_DATABASE_URL` supplies the private isolated URL. `vars.MAINTENANCE_DATABASE_TARGET` supplies the approved identifier. `secrets.DEEPSEEK_API_KEY` is required by the script after the guard (:105–108). |
| Other variables | `secrets.DATABASE_URL` is an optional learning-target comparator in the current guard. If absent, that comparison is skipped. `vars.MAX_PER_RUN` is optional; `scripts/reading-push.ts:25` falls back to 8 on a missing or empty value. |
| Repository Secrets | **Present:** `DATABASE_URL`, `DEEPSEEK_API_KEY`. **Absent:** `MAINTENANCE_DATABASE_URL`. Verified from the repository's secret-name list. Values and semantic validity remain **UNKNOWN**. [GitHub Actions secrets](https://github.com/2486716632-sudo/english-web/settings/secrets/actions) |
| Repository Variables | **Absent:** `MAINTENANCE_DATABASE_TARGET` and optional `MAX_PER_RUN`. GitHub showed an empty repository variables list. [GitHub Actions variables](https://github.com/2486716632-sudo/english-web/settings/variables/actions) |
| Remote workflow revision and execution | **UNKNOWN.** No workflow was triggered, rerun, or used as proof that this uncommitted YAML is deployed. |

## 8. Remaining risks

1. The two required GitHub maintenance settings are missing. The local guarded workflow would reject the Reading step before opening a connection with the currently listed configuration. This is an inference from code and settings, with remote revision and run behavior still **UNKNOWN**.
2. Repo-local config controls normal project entrypoints. Alternate Prisma connection inputs, independent tools, and unguarded app or diagnostic paths can still connect. They require their own authorization and controls.
3. Target comparison is syntactic. DNS aliases, remote branch identity, permissions and data provenance require independent confirmation. Without `DATABASE_URL` in a maintenance process, the static known-learning-target comparison is unavailable. The independent pin remains required.
4. Actual Prisma migration runner behavior and authorized isolated-db verification are outstanding. Current Seed can still delete rows on an allowed database, the migration baseline remains unrepaired, and generated pack delete protection belongs to later work.

## 9. Final recommendation

**CONDITIONAL PASS for the offline guard, refusal exit status, and listening-client isolation.** Formal acceptance remains with ChatGPT and Ethan. Exact local Prisma CLI behavior remains **UNKNOWN** and the Reading workflow needs both isolated-target settings before the guarded revision can run. Stop at this supplement.

## Appendix A. Exact current source excerpts

Each prefix is the original file line number. Jumps mark gaps between excerpts.

### `scripts/maintenance-database.cjs`

```text
   1 | const allowedParameters = new Set([
   2 |   'sslmode', 'channel_binding', 'connect_timeout', 'schema', 'pgbouncer',
   3 | ])
   4 |
   5 | /** @param {string} value */
   6 | function parseDatabaseUrl(value) {
   7 |   const unquoted = value.trim().replace(/^(['"])(.*)\1$/, '$2')
   8 |   if (/[\s\\#]/.test(unquoted)) return null
   9 |
  10 |   let url
  11 |   try {
  12 |     url = new URL(unquoted)
  13 |   } catch {
  14 |     return null
  15 |   }
  16 |
  17 |   const host = url.hostname.toLowerCase()
  18 |   const port = url.port || '5432'
  19 |   if (
  20 |     !['postgresql:', 'postgres:'].includes(url.protocol) || !url.username ||
  21 |     !/^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[a-f0-9:]+\])$/.test(host) ||
  22 |     port === '0' || !/^\/[A-Za-z0-9_-]+$/.test(url.pathname)
  23 |   ) return null
  24 |
  25 |   return { url, host, port, target: `${host}:${port}${url.pathname}` }
  26 | }
  27 |
  28 | /** @param {URLSearchParams} parameters */
  29 | function isSupportedQuery(parameters) {
  30 |   const seen = new Set()
  31 |   for (const [name, value] of parameters) {
  32 |     if (!allowedParameters.has(name) || seen.has(name) || !/^[A-Za-z0-9_-]+$/.test(value)) {
  33 |       return false
  34 |     }
  35 |     seen.add(name)
  36 |   }
  37 |   return true
  38 | }
  39 |
  40 | /** @param {NonNullable<ReturnType<typeof parseDatabaseUrl>>} database */
  41 | function databaseIdentity({ host, port, url }) {
  42 |   // Neon exposes both pooled and direct hostnames for the same endpoint.
  43 |   let endpoint = host.endsWith('.neon.tech') ? host.replace(/-pooler(?=\.)/, '') : host
  44 |   if (['localhost', '127.0.0.1', '[::1]'].includes(host)) endpoint = 'localhost'
  45 |   return `${endpoint}:${port}${url.pathname}`
  46 | }
  47 |
  48 | /** @param {Record<string, string | undefined>} [env] */
  49 | function requireMaintenanceDatabaseUrl(env = process.env) {
  50 |   const candidateUrl = env.MAINTENANCE_DATABASE_URL
  51 |   const approvedTarget = env.MAINTENANCE_DATABASE_TARGET
  52 |   if (!candidateUrl?.trim() || !approvedTarget?.trim()) {
  53 |     throw new Error('Database maintenance blocked: set MAINTENANCE_DATABASE_URL and MAINTENANCE_DATABASE_TARGET for an approved isolated database.')
  54 |   }
  55 |
  56 |   const candidate = parseDatabaseUrl(candidateUrl)
  57 |   if (!candidate || !isSupportedQuery(candidate.url.searchParams)) {
  58 |     throw new Error('Database maintenance blocked: MAINTENANCE_DATABASE_URL is invalid or uses unsupported connection options.')
  59 |   }
  60 |   if (candidate.target !== approvedTarget.trim()) {
  61 |     throw new Error('Database maintenance blocked: MAINTENANCE_DATABASE_URL does not match MAINTENANCE_DATABASE_TARGET (host:port/database).')
  62 |   }
  63 |
  64 |   if (env.DATABASE_URL?.trim()) {
  65 |     const learning = parseDatabaseUrl(env.DATABASE_URL)
  66 |     // An unknown option on the learning URL could override how a driver resolves its target.
  67 |     if (!learning || !isSupportedQuery(learning.url.searchParams)) {
  68 |       throw new Error('Database maintenance blocked: cannot identify the DATABASE_URL target for comparison.')
  69 |     }
  70 |     if (databaseIdentity(learning) === databaseIdentity(candidate)) {
  71 |       throw new Error('Database maintenance blocked: the maintenance target matches the DATABASE_URL target.')
  72 |     }
  73 |   }
  74 |
  75 |   return candidate.url.href
  76 | }
  77 |
  78 | module.exports = { requireMaintenanceDatabaseUrl }
```

### `package.json`

```text
   5 | 	"scripts": {
   6 | 		"dev": "next dev",
   7 | 		"build": "next build",
   8 | 		"start": "next start",
   9 | 		"lint": "eslint",
  10 | 		"test": "vitest run",
  11 | 		"test:watch": "vitest",
  12 | 		"db:migrate:deploy": "prisma migrate deploy --config prisma.maintenance.config.ts",
  13 | 		"seed": "tsx prisma/seed.ts",
  14 | 		"push:reading": "tsx scripts/reading-push.ts",
  15 | 		"postinstall": "prisma generate"
  16 | 	},
```

### `prisma.config.ts`

```text
   1 | import { defineConfig } from "prisma/config";
   2 |
   3 | export default defineConfig({
   4 |   schema: "prisma/schema.prisma",
   5 |   migrations: {
   6 |     path: "prisma/migrations",
   7 |     seed: "tsx prisma/seed.ts",
   8 |   },
   9 |   // The default CLI config supports generation and delegates seeding to the guarded script.
  10 |   // The maintenance config supplies a datasource for the project migration command.
  11 | });
```

### `prisma.maintenance.config.ts`

```text
   1 | import 'dotenv/config'
   2 | import { defineConfig } from 'prisma/config'
   3 | import prismaConfig from './prisma.config'
   4 | import { requireMaintenanceDatabaseUrl } from './scripts/maintenance-database.cjs'
   5 |
   6 | export default defineConfig({
   7 |   ...prismaConfig,
   8 |   datasource: { url: requireMaintenanceDatabaseUrl() },
   9 | })
```

### `prisma/schema.prisma`

```text
   1 | generator client {
   2 |   provider = "prisma-client"
   3 |   output   = "../src/generated/prisma"
   4 | }
   5 |
   6 | datasource db {
   7 |   provider = "postgresql"
   8 | }
   9 |
```

### `prisma/seed.ts`

```text
   9 | import { requireMaintenanceDatabaseUrl } from '../scripts/maintenance-database.cjs'
2813 | async function seedFromBaked(bakedPath: string, databaseUrl: string): Promise<void> {
2814 |   console.log('Found complete_seed_data.json — fast seeding (no ECDICT/DeepSeek)...')
2815 |   const data: { ieltsWords: VocabEntry[]; themeWords: BakedThemeWord[] } = JSON.parse(fs.readFileSync(bakedPath, 'utf-8'))
2816 |   const { PrismaClient } = await import('../src/generated/prisma/client')
2817 |   const { PrismaNeon } = await import('@prisma/adapter-neon')
2818 |   const adapter = new PrismaNeon({ connectionString: databaseUrl })
2819 |   const prisma = new PrismaClient({ adapter })
2876 | async function main() {
2877 |   const databaseUrl = requireMaintenanceDatabaseUrl()
2878 |
2879 |   // Fast path: use pre-baked data if available
2880 |   if (fs.existsSync(BAKED_PATH) && !process.argv.includes('--bake')) {
2881 |     await seedFromBaked(BAKED_PATH, databaseUrl)
2882 |     return
2883 |   }
2884 |
3035 |   const adapter = new PrismaNeon({ connectionString: databaseUrl })
3036 |   const prisma = new PrismaClient({ adapter })
3037 |
3038 |   const existing = await prisma.word.count()
3039 |   if (existing > 0) {
3040 |     console.log(`Database already has ${existing} words. Re-seeding...`)
3041 |     await prisma.wordReview.deleteMany()
3042 |     await prisma.word.deleteMany()
3043 |   }
```

### `scripts/reading-push.ts`

```text
  18 | import 'dotenv/config'
  19 | import type { ReadingPipelineEvent } from '../src/application/workflows/reading-pipeline.workflow'
  20 | import { runInTrace } from '../src/application/observability/trace-helpers'
  21 | import { createReadingIngestComposition } from '../src/bootstrap/reading-composition'
  22 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
 101 | async function main() {
 102 |   const databaseUrl = requireMaintenanceDatabaseUrl()
 103 |   console.log(`[reading-push] Starting...`)
 104 |   console.log(`[reading-push] Max articles: ${MAX_ARTICLES}, Per run: ${MAX_PER_RUN}`)
 105 |
 106 |   if (!process.env.DEEPSEEK_API_KEY) {
 107 |     console.error('[reading-push] ERROR: DEEPSEEK_API_KEY not set')
 108 |     process.exit(1)
 109 |   }
 110 |
 111 |   const { useCase, disconnect, traceRecorder } = createReadingIngestComposition({
 112 |     databaseUrl,
 113 |     onEvent: reportEvent,
 114 |   })
 115 |
 116 |   try {
 117 |     // 一次运行 = 一个 traceId；Application 层在同一 trace 下产生 workflow / 步骤 / AI span。
 150 | main().catch((err) => {
 151 |   console.error('[reading-push] Fatal error:', err)
 152 |   process.exit(1)
 153 | })
```

### `src/bootstrap/reading-composition.ts`

```text
  45 | export function createReadingIngestComposition(
  46 |   options: ReadingCompositionOptions = {},
  47 | ): ReadingIngestComposition {
  48 |   const { client, disconnect } = createStandalonePrismaClient(options.databaseUrl)
  49 |   const traceRecorder = options.traceRecorder ?? createTraceRecorder({ mode: options.traceMode })
  50 |
  51 |   const adapter = new DeepSeekAdapter({
  52 |     apiKey: process.env.DEEPSEEK_API_KEY,
  53 |     baseUrl: process.env.DEEPSEEK_BASE_URL || undefined,
  54 |   })
  55 |
  56 |   const workflow = new ReadingPipelineWorkflow(
  57 |     {
```

### `src/infrastructure/db/standalone-prisma.ts`

```text
  20 | export function createStandalonePrismaClient(
  21 |   databaseUrl: string | undefined = process.env.DATABASE_URL,
  22 | ): StandalonePrismaHandle {
  23 |   // Strip quotes from DATABASE_URL (GitHub secrets may include them from .env)
  24 |   const url = (databaseUrl || '').replace(/^"(.*)"$/, '$1')
  25 |   const pool = new Pool({ connectionString: url })
  26 |   const adapter = new PrismaPg(pool)
  27 |   const client = new PrismaClient({ adapter })
  28 |
  29 |   return {
  30 |     client,
  31 |     disconnect: () => client.$disconnect(),
  32 |   }
```

### `scripts/reset-srs.ts`

```text
   1 | import 'dotenv/config'
   2 | import { PrismaClient } from '../src/generated/prisma/client'
   3 | import { PrismaNeon } from '@prisma/adapter-neon'
   4 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
   5 |
   6 | const adapter = new PrismaNeon({ connectionString: requireMaintenanceDatabaseUrl() })
   7 | const prisma = new PrismaClient({ adapter })
   8 |
   9 | async function main() {
  10 |   const r1 = await prisma.wordReview.deleteMany({})
  11 |   console.log(`Deleted ${r1.count} WordReview records`)
  12 |   const r2 = await prisma.dailyProgress.deleteMany({})
  13 |   console.log(`Deleted ${r2.count} DailyProgress records`)
  14 |   await prisma.$disconnect()
  15 | }
  16 |
  17 | main().catch((e) => { console.error(e); process.exit(1) })
```

### `scripts/delete-short-scenes.ts`

```text
   1 | import 'dotenv/config'
   2 | import { PrismaClient } from '../src/generated/prisma/client'
   3 | import { PrismaNeon } from '@prisma/adapter-neon'
   4 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
   5 |
   6 | const adapter = new PrismaNeon({ connectionString: requireMaintenanceDatabaseUrl() })
   7 | const p = new PrismaClient({ adapter })
   8 |
   9 | async function main() {
  10 |   const all = await p.listeningScene.findMany({ include: { lines: { select: { id: true } } } })
  11 |   const short = all.filter(s => s.lines.length <= 10)
  12 |   console.log(`Deleting ${short.length} short scenes...`)
  13 |   for (const s of short) {
  14 |     await p.listeningLine.deleteMany({ where: { sceneId: s.id } })
  15 |     await p.listeningScene.delete({ where: { id: s.id } })
  16 |     console.log(`  ${s.subcategoryId} | ${s.title} | ${s.lines.length}行`)
  17 |   }
  18 |   console.log('Done')
  19 |   await p.$disconnect()
  20 | }
  21 | main().catch(e => { console.error(e); process.exit(1) })
```

### `scripts/fix-zh-titles.js`

```text
   1 | const { Pool } = require('@neondatabase/serverless');
   2 | require('dotenv').config();
   3 | const { requireMaintenanceDatabaseUrl } = require('./maintenance-database.cjs');
   4 |
   5 | const pool = new Pool({ connectionString: requireMaintenanceDatabaseUrl() });
   6 |
   7 | async function main() {
   8 |   // 1. "脏碗堆成山" → English: "Dirty Dishes Mountain", titleZh stays "脏碗堆成山"
   9 |   await pool.query(
  10 |     `UPDATE "ListeningScene" SET title = 'Dirty Dishes Mountain', "titleZh" = '脏碗堆成山' WHERE id = 'cmq91dboe000b90ex1n7zumur'`
```

### `scripts/translate-titles-raw.js`

```text
   1 | /**
   2 |  * Translate all scene titles to Chinese using DeepSeek API.
   3 |  * Uses raw @neondatabase/serverless (no Prisma client needed).
   4 |  *
   5 |  * Usage: node -r dotenv/config scripts/translate-titles-raw.js
   6 |  */
   7 | const { Pool } = require('@neondatabase/serverless');
   8 | const { requireMaintenanceDatabaseUrl } = require('./maintenance-database.cjs');
   9 |
  10 | const pool = new Pool({ connectionString: requireMaintenanceDatabaseUrl() });
  11 | const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
  12 | const DEEPSEEK_BASE = process.env.DEEPSEEK_BASE || 'https://api.deepseek.com';
  13 |
  14 | async function translateBatch(titles) {
  15 |   const prompt = `Translate the following English scene/dialogue titles to natural Chinese. Return ONLY a JSON array of strings, no explanation.
  16 |
  56 | async function main() {
  57 |   const { rows: scenes } = await pool.query(
  58 |     'SELECT id, title, "titleZh" FROM "ListeningScene" ORDER BY "createdAt" ASC'
  59 |   );
  80 |         await pool.query(
  81 |           'UPDATE "ListeningScene" SET "titleZh" = $1 WHERE id = $2',
  82 |           [translations[j] || batch[j].title, batch[j].id]
  83 |         );
  84 |         done++;
  85 |         console.log(`[${done}/${needTranslate.length}] ${batch[j].title} → ${translations[j] || '?'}`);
  86 |       }
  87 |     } catch (err) {
  88 |       console.error(`Batch ${Math.floor(i / BATCH_SIZE) + 1} failed:`, err.message);
  89 |     }
  90 |   }
  91 |
```

### `scripts/generate-all-audio.ts`

```text
  19 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
  20 |
  21 | const VOICES = [
  22 |   'en-US-AriaNeural',
  23 |   'en-US-JennyNeural',
  24 |   'en-US-GuyNeural',
  25 |   'en-GB-RyanNeural',
  26 | ]
  27 |
  28 | const adapter = new PrismaNeon({ connectionString: requireMaintenanceDatabaseUrl() })
  29 | const prisma = new PrismaClient({ adapter })
```

### `scripts/generate-listening-audio.ts`

```text
  16 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
  24 | async function ensureDir(dir: string) {
  25 |   if (!fs.existsSync(dir)) {
  26 |     fs.mkdirSync(dir, { recursive: true })
  27 |   }
  28 | }
  29 |
  30 | async function main() {
  31 |   const databaseUrl = requireMaintenanceDatabaseUrl()
  32 |   ensureDir(AUDIO_DIR)
  33 |
  34 |   const adapter = new PrismaNeon({ connectionString: databaseUrl })
  35 |   const prisma = new PrismaClient({ adapter })
  36 |
  37 |   // Get all scenes that have lines without audio
  38 |   const scenes = await prisma.listeningScene.findMany({
  94 |
  95 |   await prisma.$disconnect()
  96 | }
  97 |
  98 | main().catch((error) => {
  99 |   console.error(error)
 100 |   process.exitCode = 1
 101 | })
```

### `scripts/generate-listening-dialogue.ts`

```text
  12 | import 'dotenv/config'
  13 | import { PrismaClient } from '../src/generated/prisma/client'
  14 | import { PrismaNeon } from '@prisma/adapter-neon'
  15 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
  16 | import {
  17 |   getAllSubCategories,
  18 |   generateScene,
  19 |   saveScene,
  20 |   findSubCategory,
  21 | } from '../src/features/listening/lib/listening'
  22 |
  23 | // ============ 主流程 ============
  24 |
  25 | async function main() {
  26 |   const adapter = new PrismaNeon({ connectionString: requireMaintenanceDatabaseUrl() })
  27 |   const prisma = new PrismaClient({ adapter })
  28 |
  88 |         totalFailed++
  89 |         continue
  90 |       }
  91 |
  92 |       // 难度：C 类知识默认 advanced，其他 intermediate
  93 |       const difficulty = sub.dialogueType === 'C1' || sub.dialogueType === 'C2' ? 'advanced' : 'intermediate'
  94 |
  95 |       const saved = await saveScene(sub.id, catId, generated, difficulty, sub.dialogueType, prisma)
  96 |       if (!saved) {
  97 |         console.error(`  ❌ Failed to save "${generated.title}"`)
  98 |         totalFailed++
  99 |         continue
 115 |   console.log(`Failed:    ${totalFailed}`)
 116 |   console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━`)
 117 |
 118 |   await prisma.$disconnect()
```

### `scripts/generate-sample-audio.ts`

```text
   1 | import 'dotenv/config'
   2 | import { KokoroTTS } from 'kokoro-js'
   3 | import { PrismaClient } from '../src/generated/prisma/client'
   4 | import { PrismaNeon } from '@prisma/adapter-neon'
   5 | import path from 'path'
   6 | import fs from 'fs'
   7 | import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'
   8 |
   9 | const adapter = new PrismaNeon({ connectionString: requireMaintenanceDatabaseUrl() })
  10 | const p = new PrismaClient({ adapter })
```

### `src/features/listening/lib/listening.ts`

```text
   7 | import type { PrismaClient } from '@/generated/prisma/client'
   8 | import { getSystemPrompt } from './listening-prompts'
   9 | import { EdgeTTS } from 'node-edge-tts'
  10 | import fs from 'fs'
  11 | import path from 'path'
 200 |
 201 | type SceneWriter = {
 202 |   listeningScene: Pick<PrismaClient['listeningScene'], 'create'>
 203 |   listeningLine: Pick<PrismaClient['listeningLine'], 'update'>
 204 | }
 205 |
 206 | /**
 207 |  * 将生成的场景数据写入数据库。
 208 |  * 支持 A/B 对话、C1 叙述、C2 访谈三种格式。
 209 |  */
 210 | export async function saveScene(
 211 |   subCategoryId: string,
 212 |   categoryId: string,
 213 |   generated: GeneratedScene,
 214 |   difficulty: string = 'intermediate',
 215 |   dialogueType?: string,
 216 |   client?: SceneWriter,
 217 | ): Promise<{ id: string } | null> {
 218 |   const lineCount = generated.lines.length
 219 |   // 每行按 ~6 秒估算
 220 |   const estimatedDuration = Math.max(lineCount * 6, 30)
 221 |
 222 |   const isC1 = dialogueType === 'C1'
 223 |   const isC2 = dialogueType === 'C2'
 224 |   const speakersCount = isC1 ? 1 : 2
 225 |
 226 |   try {
 227 |     const prisma = client ?? (await import('@/lib/prisma')).prisma
 228 |     const scene = await prisma.listeningScene.create({
 229 |       data: {
 230 |         categoryId,
 231 |         subcategoryId: subCategoryId,
 232 |         title: generated.title,
 233 |         difficulty,
 234 |         duration: estimatedDuration,
 254 |       },
 255 |     })
 256 |
 257 |     // ---- Generate audio for each line ----
 258 |     const sceneDir = path.join(AUDIO_DIR, scene.id)
 259 |     fs.mkdirSync(sceneDir, { recursive: true })
 260 |
 261 |     for (const line of scene.lines) {
 262 |       const audioPath = path.join(sceneDir, `line-${line.lineOrder}.mp3`)
 263 |       const relativePath = `/listening/${scene.id}/line-${line.lineOrder}.mp3`
 264 |       const voice = voiceForSpeaker(line.speaker)
 265 |
 266 |       try {
 267 |         const tts = new EdgeTTS({ voice, rate: '0%', pitch: '0%', volume: '100%', timeout: 30000 })
 268 |         await tts.ttsPromise(line.english, audioPath)
 269 |         await prisma.listeningLine.update({
 270 |           where: { id: line.id },
 271 |           data: { audioUrl: relativePath },
 272 |         })
 273 |       } catch (err) {
 274 |         console.warn(`[listening] Audio gen failed for line ${line.lineOrder}: ${err}`)
 275 |       }
 298 |   newSceneId: string | null
 299 |   reason: string
 300 | }> {
 301 |   const sub = findSubCategory(subCategoryId)
 302 |   if (!sub) {
 303 |     return { refilled: false, newSceneId: null, reason: 'Subcategory not found' }
 304 |   }
 305 |
 306 |   const { prisma } = await import('@/lib/prisma')
 307 |
 308 |   // 查询该子类现有场景数量
```

### `.github/workflows/daily-reading-push.yml`

```text
   1 | name: Daily Reading Push
   2 |
   3 | on:
   4 |   schedule:
   5 |     # 4 times daily: 6am, 10am, 2pm, 6pm UTC → 2pm, 6pm, 10pm, 2am Beijing
   6 |     - cron: '0 6,10,14,18 * * *'
   7 |   workflow_dispatch:
   8 |     # Allow manual trigger from GitHub UI
   9 |
  10 | jobs:
  11 |   push-reading:
  12 |     runs-on: ubuntu-latest
  13 |
  14 |     steps:
  15 |       - uses: actions/checkout@v4
  16 |
  17 |       - uses: actions/setup-node@v4
  18 |         with:
  19 |           node-version: 20
  20 |           cache: 'npm'
  21 |
  22 |       - run: npm install
  23 |       - run: npx prisma generate
  24 |
  25 |       - name: Run reading push
  26 |         run: npx tsx scripts/reading-push.ts
  27 |         env:
  28 |           DATABASE_URL: ${{ secrets.DATABASE_URL }}
  29 |           MAINTENANCE_DATABASE_URL: ${{ secrets.MAINTENANCE_DATABASE_URL }}
  30 |           MAINTENANCE_DATABASE_TARGET: ${{ vars.MAINTENANCE_DATABASE_TARGET }}
  31 |           DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
  32 |           MAX_PER_RUN: ${{ vars.MAX_PER_RUN }}
```

### `tests/maintenance-database.test.ts`

```text
   1 | import fs from 'node:fs'
   2 | import { afterEach, describe, expect, it, vi } from 'vitest'
   3 | import { requireMaintenanceDatabaseUrl } from '../scripts/maintenance-database.cjs'
   4 | import prismaConfig from '../prisma.config'
   5 | import { saveScene } from '../src/features/listening/lib/listening'
   6 |
   7 | // The Prisma maintenance config normally loads .env. These tests only use synthetic values.
   8 | vi.mock('dotenv/config', () => ({}))
   9 | vi.mock('@/lib/prisma', () => {
  10 |   throw new Error('Maintenance must not import the application database client')
  11 | })
  12 | vi.mock('node-edge-tts', () => ({
  13 |   EdgeTTS: class {
  14 |     async ttsPromise() {}
  15 |   },
  16 | }))
  17 |
  18 | const isolatedUrl = 'postgresql://runner:example-password@isolated.example.invalid/wp1?sslmode=require'
  19 | const isolatedTarget = 'isolated.example.invalid:5432/wp1'
  20 | const learningUrl = 'postgresql://learner:example-password@learning.example.invalid/english'
  21 | const isolatedEnv = {
  22 |   MAINTENANCE_DATABASE_URL: isolatedUrl,
  23 |   MAINTENANCE_DATABASE_TARGET: isolatedTarget,
  24 |   DATABASE_URL: learningUrl,
  25 | }
  26 |
  27 | afterEach(() => {
  28 |   vi.unstubAllEnvs()
  29 |   vi.resetModules()
  30 |   vi.restoreAllMocks()
  31 | })
  32 |
  33 | it('writes the listening scene and audio metadata through the supplied maintenance client', async () => {
  34 |   const mkdir = vi.spyOn(fs, 'mkdirSync').mockReturnValue(undefined)
  35 |   const create = vi.fn().mockResolvedValue({
  36 |     id: 'scene-test',
  37 |     lines: [{ id: 'line-test', lineOrder: 0, speaker: 'A', english: 'Hello.' }],
  38 |   })
  39 |   const update = vi.fn().mockResolvedValue({})
  40 |   const client = { listeningScene: { create }, listeningLine: { update } }
  41 |
  42 |   await expect(saveScene('sub-test', 'category-test', {
  43 |     title: 'Offline test',
  44 |     lines: [{ speaker: 'A', english: 'Hello.', chinese: '你好。' }],
  45 |   }, 'intermediate', undefined, client)).resolves.toEqual({ id: 'scene-test' })
  46 |   expect(mkdir).toHaveBeenCalledOnce()
  47 |   expect(create).toHaveBeenCalledOnce()
  48 |   expect(update).toHaveBeenCalledWith({
  49 |     where: { id: 'line-test' },
  50 |     data: { audioUrl: '/listening/scene-test/line-0.mp3' },
 109 | })
 110 |
 111 | describe('Prisma command configuration', () => {
 112 |   it('does not provide a default datasource and retains the guarded seed entry', () => {
 113 |     expect(prismaConfig.datasource).toBeUndefined()
 114 |     expect(prismaConfig.migrations?.seed).toBe('tsx prisma/seed.ts')
 115 |   })
 116 |
 117 |   it('refuses to load the migration config without a maintenance target', async () => {
 118 |     vi.stubEnv('DATABASE_URL', learningUrl)
 119 |     vi.stubEnv('MAINTENANCE_DATABASE_URL', undefined)
 120 |     vi.stubEnv('MAINTENANCE_DATABASE_TARGET', undefined)
 121 |     await expect(import('../prisma.maintenance.config')).rejects.toThrow('Database maintenance blocked')
 122 |   })
 123 |
 124 |   it('gives Prisma the checked maintenance URL when configuration matches', async () => {
 125 |     for (const [name, value] of Object.entries(isolatedEnv)) vi.stubEnv(name, value)
 126 |     const { default: config } = await import('../prisma.maintenance.config')
 127 |     expect(config.datasource?.url).toBe(isolatedUrl)
 128 |     expect(config.schema).toBe(prismaConfig.schema)
 129 |     expect(config.migrations?.path).toBe(prismaConfig.migrations?.path)
 130 |   })
 131 | })
```

## Appendix B. Reproduction harnesses

Run from the `english-web` root through `node` stdin. The first harness runs only instrumented sources in a VM; the second loads configuration only. Both use synthetic environment values.

### Entrypoint evaluation with inert side-effect substitutes

```js
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const entries = [
  ['prisma/seed.ts', []], ['prisma/seed.ts', ['--bake']],
  ...['reading-push.ts', 'reset-srs.ts', 'delete-short-scenes.ts', 'fix-zh-titles.js',
    'translate-titles-raw.js', 'generate-all-audio.ts', 'generate-listening-audio.ts',
    'generate-listening-dialogue.ts', 'generate-sample-audio.ts'].map(name => ['scripts/' + name, []]),
  ['prisma.maintenance.config.ts', []],
]
const approved = {
  MAINTENANCE_DATABASE_URL: 'postgresql://maint@scratch.example.invalid/wp1',
  MAINTENANCE_DATABASE_TARGET: 'scratch.example.invalid:5432/wp1',
  DATABASE_URL: 'postgresql://learner@learning.example.invalid/english',
  DEEPSEEK_API_KEY: 'synthetic-key',
}
const cases = {
  A: [{ MAINTENANCE_DATABASE_URL: undefined }, /set MAINTENANCE_DATABASE_URL/],
  B: [{ MAINTENANCE_DATABASE_TARGET: undefined }, /set MAINTENANCE_DATABASE_URL/],
  C: [{ MAINTENANCE_DATABASE_URL: 'file:dev.db' }, /invalid or uses unsupported/],
  D: [{ MAINTENANCE_DATABASE_TARGET: 'wrong.example.invalid:5432/wp1' }, /does not match/],
  E: [{ MAINTENANCE_DATABASE_URL: approved.DATABASE_URL,
        MAINTENANCE_DATABASE_TARGET: 'learning.example.invalid:5432/english' }, /matches the DATABASE_URL target/],
}
const sourceCache = new Map()
function source(file) {
  if (!sourceCache.has(file)) {
    const raw = fs.readFileSync(file, 'utf8')
    sourceCache.set(file, file.endsWith('.ts') ? ts.transpileModule(raw, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    }).outputText : raw)
  }
  return sourceCache.get(file)
}

async function probe(file, flags, env) {
  const calls = [], errors = [], exits = []
  const fakeProcess = { env, argv: ['node', file, ...flags], cwd: () => '.', exit: code => exits.push(code) }
  function stop(label) {
    calls.push(label)
    throw Error('Offline sentinel: ' + label)
  }
  const makeConstructor = label => function () { stop(label) }
  const fileMock = new Proxy({}, { get: (_, key) => key === '__esModule' ? false : () => {
    if (file === 'scripts/generate-listening-audio.ts' && key === 'existsSync') {
      calls.push('filesystem.existsSync'); return true
    }
    return stop('filesystem.' + String(key))
  } })
  function fakeRequire(name) {
    if (name.endsWith('/maintenance-database.cjs')) return load('scripts/maintenance-database.cjs')
    if (name === './prisma.config') return load('prisma.config.ts')
    if (name === 'prisma/config') return { defineConfig: x => x }
    if (name === 'dotenv/config') return {}
    if (name === 'dotenv') return { config() {} }
    if (name === 'node:path' || name === 'path') return path
    if (name === 'fs' || name === 'node:fs') return fileMock
    if (name.endsWith('/generated/prisma/client')) return { PrismaClient: makeConstructor('PrismaClient') }
    if (name === '@prisma/adapter-neon') return { PrismaNeon: makeConstructor('PrismaNeon') }
    if (name === '@neondatabase/serverless') return { Pool: makeConstructor('Pool') }
    if (name.endsWith('/reading-composition')) return { createReadingIngestComposition: () => stop('Reading composition') }
    if (name.endsWith('/trace-helpers')) return { runInTrace: () => stop('Reading trace') }
    if (name.endsWith('/listening/lib/listening')) return new Proxy({}, {
      get: (_, key) => () => stop('Listening helper.' + String(key)),
    })
    if (name === 'node-edge-tts') return { EdgeTTS: makeConstructor('EdgeTTS') }
    if (name === 'kokoro-js') return { KokoroTTS: { from_pretrained: () => stop('Kokoro') } }
    if (name === 'node:sqlite') return { DatabaseSync: makeConstructor('SQLite') }
    if (name === 'node:child_process') return { execSync: () => stop('child process') }
    if (name === 'adm-zip') return makeConstructor('AdmZip')
    return stop('unexpected import ' + name)
  }
  function load(name) {
    const module = { exports: {} }
    vm.runInNewContext(source(name), {
      module, exports: module.exports, require: fakeRequire, URL, __dirname: path.dirname(name),
      process: fakeProcess,
      console: { log() {}, warn() {}, error: (...xs) => errors.push(xs.map(x => x?.message ?? x).join(' ')) },
      fetch: () => stop('fetch'), WebSocket: makeConstructor('WebSocket'),
    }, { filename: name, timeout: 3000 })
    return module.exports
  }
  let config
  try { config = load(file) } catch (err) { errors.push(err.message); exits.push(1) }
  await new Promise(resolve => setImmediate(resolve))
  return { calls, errors, exits, exitCode: fakeProcess.exitCode, config }
}
;(async () => {
  for (const [file, flags] of entries) {
    const results = []
    for (const [key, [changes, expected]] of Object.entries(cases)) {
      const result = await probe(file, flags, { ...approved, ...changes })
      assert.deepEqual(result.calls, [], file + ' ' + key)
      assert.ok(result.errors.some(message => expected.test(message)), file + ' ' + key + ' ' + result.errors)
      const setsExitCode = file === 'scripts/generate-listening-audio.ts'
      assert.deepEqual(result.exits, setsExitCode ? [] : [1], file + ' refusal exit ' + key)
      assert.equal(result.exitCode, setsExitCode ? 1 : undefined, file + ' process.exitCode ' + key)
      results.push(key)
    }
    const allowed = await probe(file, flags, approved)
    if (file === 'prisma.maintenance.config.ts') {
      assert.deepEqual(allowed.calls, [])
      assert.equal(allowed.config.default.datasource.url, approved.MAINTENANCE_DATABASE_URL)
    } else {
      assert.equal(allowed.calls.length, file === 'scripts/generate-listening-audio.ts' ? 2 : 1,
        file + ' positive control ' + allowed.errors)
      assert.doesNotMatch(allowed.calls[0], /^unexpected import/)
    }
    console.log([file, flags.join(' '), results.join(''), allowed.calls.join(', ') || 'datasource returned',
      file === 'scripts/generate-listening-audio.ts' ? 'process.exitCode=1' : 'error/nonzero'].join(' | '))
  }
})().catch(err => { console.error(err); process.exitCode = 1 })
```

### Actual installed Prisma configuration loader

```js
const assert = require('node:assert/strict')
const { loadConfigFromFile } = require('@prisma/config')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomUUID } = require('node:crypto')
process.env.DOTENV_CONFIG_PATH = join(tmpdir(), randomUUID())
const ordinary = 'postgresql://learner@learning.example.invalid/english'
const goodUrl = 'postgresql://runner@scratch.example.invalid/wp1'
const goodTarget = 'scratch.example.invalid:5432/wp1'
process.env.DATABASE_URL = ordinary
async function run() {
  const base = await loadConfigFromFile({ configFile: 'prisma.config.ts' })
  assert.equal(base.config.datasource, undefined)
  for (const [label, url, target, expected] of [
    ['A', null, goodTarget, /set MAINTENANCE_DATABASE_URL/],
    ['B', goodUrl, null, /set MAINTENANCE_DATABASE_URL/],
    ['C', 'file:dev.db', goodTarget, /invalid or uses unsupported/],
    ['D', goodUrl, 'other.example.invalid:5432/wp1', /does not match/],
    ['E', ordinary, 'learning.example.invalid:5432/english', /matches the DATABASE_URL target/],
    ['valid control', goodUrl, goodTarget, null],
  ]) {
    for (const [key, value] of Object.entries({ MAINTENANCE_DATABASE_URL: url, MAINTENANCE_DATABASE_TARGET: target })) {
      if (value === null) delete process.env[key]
      else process.env[key] = value
    }
    const result = await loadConfigFromFile({ configFile: 'prisma.maintenance.config.ts' })
    if (expected) {
      assert.equal(result.error?._tag, 'ConfigLoadError')
      assert.match(result.error.error.message, expected)
      assert.equal(result.config, undefined)
    } else {
      assert.equal(result.config.datasource.url, goodUrl)
    }
    console.log(label + ' passed')
  }
}
run().catch(err => { console.error(err.message); process.exitCode = 1 })
```
