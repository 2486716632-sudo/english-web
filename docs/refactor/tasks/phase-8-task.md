# Phase 8 任务定义 — Migration Chain Repair & Reproducible Baseline

## 任务属性

| 属性 | 值 |
|------|-----|
| **Phase** | 8 |
| **名称** | Migration Chain Repair & Reproducible Baseline |
| **状态** | Ready / **Not Started**（本文件是 Phase 8 的正式任务定义；执行前需**用户明确批准**） |
| **阶段性质** | **交付 / 运维 + 迁移链与 schema 历史治理** —— 阶段内**不实现**任何产品功能（Books / Packs / UI / 导入一律不做） |
| **前置条件** | Phase 7 Completed / Approved（2026-09-23 外部评审 v5 Approved，Blocking Issues: None）；Phase 2–6 受保护测试基线全绿；**迁移验证门（R-02）由本阶段自行承担**，不得推迟 |
| **已验证 Git 基线** | 分支 `refactor/portfolio-engineering-roadmap`，HEAD `e5b1b23c20addd4733cd2b0e030d6097a91507a0`；工作区在**任务定义前**干净，任务定义**只新增本文件**（`?? docs/refactor/tasks/phase-8-task.md`）——见 Part 2 |
| **设计输入** | `docs/refactor/VOCABULARY_MIGRATION_STRATEGY.md` §6（Prisma ORM v7 baselining / squashing 官方语义 + 两条路线）、§7（阶段拆分决策）、§8.1（迁移链修复阶段验证）；`docs/refactor/MASTER_PLAN.md` / `MIGRATION_PLAN.md` 的 Phase 8 章节；`docs/refactor/EVALUATION_BASELINE.md` 的迁移验证门；`docs/refactor/DECISIONS.md` ADR-022 |
| **本阶段产出形态** | 修复后的**活动迁移链**（含一份可复现 baseline）+ 历史迁移归档与哈希证据 + **真实数据库**验证证据 + 回滚剧本与演练记录 + handoff / review（**不含**产品功能） |
| **评审状态** | 执行者**不得**自行标记 Approved；外部审核 + 用户明确批准是唯一闸门 |
| **开始日期** | — （需用户明确批准后填写） |

> 本文件是 Phase 8 的**唯一**范围归属。范围以本文件为准，**不得**扩张。
> 本文件由 TASK-CONSTRUCTION（任务构建）会话产出，**不**构成实现授权：
> 它没有修复迁移、没有修改 `prisma/schema.prisma`、没有修改任何既有 migration、
> 没有对任何数据库执行 `migrate resolve` / `migrate deploy` / reset / 破坏性 SQL、
> 没有修改生产源码 / API / UI / 数据，也没有启动 Phase 9。

---

## Part 0 — 复原说明（后续执行会话必读）

本任务必须能够被一个**没有聊天记忆**的 Codex 执行会话独立完成。执行者必须：

1. 依据**当前仓库与 Git**重建上下文（见 Part 2），而不是依据聊天记录或旧命令措辞；
2. 把本文件当作**范围权威**，把 `docs/refactor/` 下的既有权威文档当作**设计意图权威**；
3. 在**证据不足**时显式记录为 unresolved，**不得**用推测、记忆或"看起来合理"填补；
4. 遵守 `docs/refactor/PHASE_EXECUTION_PROTOCOL.md` 的执行、验证、评审、收尾规则。

**这是部署安全阶段。** 本阶段涉及真实数据库与生产部署历史，"大概正确"不可接受。
任何**变更性**动作都必须能回答四件事：**前置条件是什么、目标数据库是哪一个、期望结果是什么、用什么证据证明它成功了**；
以及一件事：**失败时如何安全停止并回滚**。

**冲突处理：** Git / 当前 diff 是"实际存在什么"的真相；`docs/refactor/` 是"意图中的已批准架构与范围"的真相；
两者不一致时**先检查、先报告**，不得静默选边。

**任务构建时的快照 vs 执行时的现实：** 本文件 Part 4 记录的字节级证据是**任务构建时的实测**，
用于降低执行者的定位成本。执行者**必须**重新核实（尤其 SHA-256 与文件长度），
并以**执行时的真实结果**为准；若与快照不符，**报告而不是忽略**。

---

## Part 1 — 目标（Objective）

**把当前损坏的 Prisma 迁移历史修复成一条可复现、可验证、可安全对齐生产形状数据库的基线。**

Phase 8 的产物是**一条能证明正确的迁移链**和**支撑该证明的证据**，不是功能。

具体目标：

1. 处置损坏的历史 baseline（推荐**路线 B**：按 Prisma ORM v7 官方 squash 语义压缩为**一份**代表**当前 schema** 的 baseline，并把被移除的历史迁移**归档出活动迁移链**）；
2. 证明**任何全新空数据库**都能从零执行到**与 `prisma/schema.prisma` 完全一致**的 schema；
3. 证明**已存在的生产形状数据库**可以被**对齐**（标记基线已应用，**不重放**破坏性 baseline DDL），且既有数据不被删除或改写；
4. 让部署门禁从 **BLOCKED** 变为有证据支撑的解封决策候选；
5. 全程保留**可审计的历史证据**（原始字节、哈希、用途、映射关系）。

### 非目标（Non-goals，本阶段明确不做）

- 不引入任何产品功能：`VocabularyBook` / `BookEntry` / `BookEntryMeaning` / `BookEntryExample` / `LearnerEntryReview` / `entryKey` / vocabulary-book importer / 选书 UI 一概**不做**；
- **不**重设计 SRS、**不**实现跨书行为、**不**做数据源导入、**不**做 AI vocabulary enrichment；
- **不**做 Themed Packs convergence；
- **不**引入 Redis / 向量数据库 / pgvector / RAG / LangChain / LangGraph / Python 服务或 worker / MCP / Agentic AI Coach；
- **不**做无关架构清理或顺手重构；
- **不**变更任何应用行为（API / UI / 数据语义保持现状）。

> 本阶段只处理迁移链与数据库；上述技术在 Phase 8 不需要研究（它们与阶段目标无关）。

---

## Part 2 — 入口校验（Entry Verification，必须最先执行）

在编辑任何文件之前，执行并**如实记录**：

```bash
git branch --show-current
git rev-parse HEAD
git status --short
git log -5 --oneline
git diff --stat
git remote -v
```

预期基线（**必须核对，但不得盲目信任**；以实际 Git 为准）：

- 分支：`refactor/portfolio-engineering-roadmap`
- 已批准 Phase 7 基线 HEAD：`e5b1b23c20addd4733cd2b0e030d6097a91507a0`
- 工作区：**除本任务书外干净** —— 任务定义**只新增** `docs/refactor/tasks/phase-8-task.md`（未跟踪文件）。
  这是**预期**状态，不是异常；执行者**不得**因此触发停止条件 1（那条只覆盖**其他**改动）。

**预期记录（任务构建时实测，供执行者对照）：**

| 命令 | 任务构建时结果 |
|------|---------------|
| `git branch --show-current` | `refactor/portfolio-engineering-roadmap` |
| `git rev-parse HEAD` | `e5b1b23c20addd4733cd2b0e030d6097a91507a0` |
| `git status --short` | 任务定义**前**：（空）；任务定义**后**：`?? docs/refactor/tasks/phase-8-task.md`（**仅**本任务书，无其他条目） |
| `git log -5 --oneline` | `e5b1b23 docs: approve vocabulary platform design and provenance` → `8279dff docs: define phase 7 vocabulary platform research` → `fa1f3e6 docs: add portfolio engineering roadmap and success criteria` → `18508a8 docs: rebaseline post-phase-6 refactor roadmap` → `d48a2f1 docs: add cross-session phase execution protocol` |
| `git diff --stat` | （空） |

### 停止条件（STOP and report）

若出现以下**任一**情况，**不要**猜测、**不要**覆盖他人工作、**不要**继续编辑，直接报告不一致并停止：

1. 工作区存在**除本任务书以外**的无法解释改动（`git status --short` 出现 `?? docs/refactor/tasks/phase-8-task.md` 之外的条目）；
2. 当前分支 / HEAD 与上述已批准基线不符；
3. `PHASE_STATUS.md` 不再把 Phase 8 标为 **Ready / Not Started**（说明他人已启动或改动）；
4. 已存在 Phase 8 的实现产物（例如活动链里已出现 squashed baseline，或已存在 Phase 8 handoff / review / migration-repair 证据文档）；
5. `prisma/schema.prisma` 或 `prisma/migrations/**` 与基线提交不一致（`git diff` 有内容）。

### 工具链前置校验（**必须先做**）

在执行任何 Prisma 命令之前，确认本地 Prisma CLI **可运行**：

```powershell
npx.cmd prisma --version
```

**已知环境风险 1（任务构建时实测 —— Windows PowerShell 执行策略）：** 在本机 Windows PowerShell 5.1 中，
`npx` / `npm` 的 `.ps1` shim **被禁止执行**
（`File ...\npx.ps1 cannot be loaded because running scripts is disabled on this system`）。
因此**必须**显式使用 `npx.cmd` / `npm.cmd`（或 `cmd /c npx ...`）。本任务书所有命令块一律写 `npx.cmd`；
执行者**不得**改回 `npx` 再把执行策略报错误判为"工具链不可用"。

**已知环境风险 2（任务构建时实测 —— Prisma CLI 入口缺失）：** 本工作区 `node_modules/prisma/build/index.js`
（Prisma 包 `bin` 指向的 CLI 入口）**缺失**，实测 `npx.cmd prisma --version` 失败：

```
Error: Cannot find module '...\english-web\node_modules\prisma\build\index.js'
code: 'MODULE_NOT_FOUND'          （exit code 1）
```

注意：`node_modules/prisma/build/` 目录**存在**（含各 `.wasm` 编译器与 `child.js`），只是**没有 `index.js`**
—— 即**安装不完整**，不是"Prisma 未安装"。`node_modules/prisma/package.json` 与
`npm ls prisma @prisma/client` 均报告 **`7.8.0` 已安装**。

处理要求：

- 若 `npx.cmd prisma --version` 成功 → 记录实际版本字符串，继续；
- 若失败 → **先修复工具链**（例如在**用户批准**下执行 `npm ci` 或等价的干净安装），确认 CLI 可运行后再继续；
- **不得**在工具链不可用的情况下声称任何迁移命令"已执行"或"已通过"；**不得**为了让命令跑通而修改 `package.json` / lockfile 的版本约束（那属于范围外变更）；
- 其他**已实测**的本地工具状态（供执行者对照，详见 Part 4.6）：`npx.cmd tsc --noEmit` 通过（exit 0）；
  `npx.cmd vitest run` 通过（40 文件 / 544 测试），但**必须在非受限进程环境**中运行。

---

## Part 3 — 权威来源阅读（Source of Truth）

执行者必须**完整读取**（若某文件不存在，**报告**而不是跳过）：

- `AGENTS.md`
- `CLAUDE.md`
- `docs/refactor/MASTER_PLAN.md`（尤其 Phase 8 章节、"Phase 7 关闭与阶段拆分激活"）
- `docs/refactor/PHASE_STATUS.md`（尤其 Phase 8 状态块；以及 Phase 6 记录的部署门禁 BLOCKED）
- `docs/refactor/DECISIONS.md`（**ADR-022** 是拆分与 squash 方向的权威；另读 ADR-008 关于运维端点直连 Prisma 的例外）
- `docs/refactor/PHASE_EXECUTION_PROTOCOL.md`（§4 命令重建、§8 验证契约、§9 审核包契约、§12 收尾契约）
- `docs/refactor/ARCHITECTURE_RULES.md`（规则 EXT-003：`prisma/schema.prisma` 冻结）
- `docs/refactor/TARGET_ARCHITECTURE.md`
- `docs/refactor/MIGRATION_PLAN.md`（Phase 8 章节）
- `docs/refactor/EVALUATION_BASELINE.md`（**迁移验证门 R-02**）
- `docs/refactor/TEST_STRATEGY.md`（测试分层与运行命令）
- `docs/refactor/PORTFOLIO_ENGINEERING_CRITERIA.md`（§3.12 Production）
- `docs/refactor/tasks/phase-7-task.md`
- `docs/refactor/handoffs/phase-7-handoff.md`（尤其 §9.2 guardrails、§9.3 部署门禁、§12.3 Phase 8 MUST / MUST NOT）
- `docs/refactor/reviews/phase-7-review.md`（尤其 B-01 迁移 squash 策略）
- `docs/refactor/VOCABULARY_MIGRATION_STRATEGY.md`（**§6 是本阶段的核心设计输入**）

并**实际检查**当前迁移 / schema / 配置实现：

- `prisma/schema.prisma`
- `prisma/migrations/**`（逐文件字节级检查，见 Part 4）
- `prisma/migrations/migration_lock.toml`
- `prisma.config.ts`
- `package.json`（scripts、Prisma 版本、`postinstall: prisma generate`）
- `.gitignore`（确认归档目录不会被忽略）
- 与 Prisma / DB 校验相关的脚本与 CI：`scripts/**`、`tests/**`、`.github/workflows/**`
- 当前环境变量 / 配置约定：`.env.example`（**只读示例，不含真实值**）

**数据源 / 连接配置的现实（任务构建时实测；执行者必须重新核实）：**

- `prisma/schema.prisma` 的 `datasource db` **只声明** `provider = "postgresql"`，**没有** `url` 字段；
  真实连接串来自 `prisma.config.ts` → `datasource.url = process.env["DATABASE_URL"]`
  （该文件顶部 `import "dotenv/config"`，因此会读取仓库根目录的 `.env`）。
- 仓库根目录存在 `.env`（**含真实 `DATABASE_URL` 与 `DEEPSEEK_API_KEY`**；已被 `.gitignore` 的 `.env*` 规则排除）。
  **推论（必须据此行动）：** 任何**会连接数据库**的 Prisma 命令都会默认指向 `.env` 中的**真实 Neon 库**。
  因此 Part 10 的"变更前先核实目标库身份"**不是可选项**；执行者**不得**用默认配置对任何库执行变更性命令。
- 仓库根目录还存在 `dev.db`（约 1.48 MB，SQLite；已被 `.gitignore` 排除）—— 它**不是**本项目 Prisma 的
  datasource（provider 为 `postgresql`），**不得**把它当成迁移目标或迁移证据。
  `prisma/ecdict/stardict.db`（约 851 MB，已 gitignore）是词典源数据，与迁移无关。

> **仓库 / Git 事实优先于聊天历史。** 本文件 Part 4 的现状快照是**任务构建时的已核实观察**；执行者**必须**重新核实并纠正（若已过时），不得直接复制为结论。

---

## Part 4 — 发现（DISCOVERY）：迁移链损坏与数据库现实（**只读**）

### 4.1 迁移目录清单与逐文件证据

**任务构建时实测**（执行者必须重新核实）：

| 迁移路径 | 字节 | SHA-256 | 状态 |
|---------|------|---------|------|
| `prisma/migrations/migration_lock.toml` | 128 | `99836963713B4F5B269AD49AF0ED3D7B0B2E336115C2F92DC9AC683D139D0900` | 合法（`provider = "postgresql"`） |
| `prisma/migrations/20260609000001_baseline/migration.sql` | 3060 | `6B90BC5ACD5A94A8FF6DC87D094EA3EC691CEAE3D4850233DF582BDCBC9E3BFD` | **损坏**（见 4.2） |
| `prisma/migrations/20260609000002_add_published_at/migration.sql` | 75 | `E30064885E1189A11AEC360A8780760D2A507E66A2EAE5B9FBD81476416D36E4` | 合法 |
| `prisma/migrations/20260609000003_add_favorited_at/migration.sql` | 61 | `0975F8B66DC665F570BA3EACB2F640A03EFC61600D6F8FCF033DFD069639DADD` | 合法 |
| `prisma/migrations/20260913000001_add_user_state_and_memory/migration.sql` | 1928 | `ABB24E40DBF4605EF4B589C5698DCD4DDE18A9FD1992AD9A725499A13263A191` | 合法 |

**活动迁移目录（4 个，按名称升序执行）：**

1. `20260609000001_baseline`
2. `20260609000002_add_published_at`
3. `20260609000003_add_favorited_at`
4. `20260913000001_add_user_state_and_memory`

### 4.2 损坏 baseline 的字节级证据（**必须独立复验**）

对 `prisma/migrations/20260609000001_baseline/migration.sql` 记录并报告：

- **文件字节大小**：3060
- **编码**：**UTF-16LE，带 BOM**（首 2 字节 `FF FE`；首 8 字节 `FF FE 6E 00 6F 00 64 00` 解码为 `"nod"`）
- **SHA-256**：`6B90BC5ACD5A94A8FF6DC87D094EA3EC691CEAE3D4850233DF582BDCBC9E3BFD`
- **是否为合法 SQL**：**否**
- **内容的实质描述**：它**不是 SQL**，而是一段 **PowerShell / Prisma 报错转储**。按 UTF-16LE 解码后，内容是 `node.exe : Loaded Prisma config from prisma.config.ts.` + PowerShell `NativeCommandError`，随后是 `prisma migrate diff` 的报错：`` `--to-schema-datamodel` was removed. Please use `--[from/to]-schema` instead. ``，并跟着该命令的 `--help` 文本（`--from-empty` / `--to-empty` / `--from-schema` / `--to-schema` / `--from-migrations` / `--to-migrations` / `--from-config-datasource` / `--to-config-datasource` / `--script` / `--exit-code`）。**结论（INFERENCE）：** 该文件是"用**已废弃参数**调用 `prisma migrate diff`、并把 **PowerShell 报错直接重定向进 `migration.sql`**"的产物。
- **Prisma 能否执行它**：**不能**。任何全新环境按顺序执行迁移都会在**第一步**失败，因此"完整迁移链可复现"目前**不成立**，生产部署门禁处于 **BLOCKED**。
- **是否有历史迁移依赖它**：**是**。后续三个迁移（`...0002` / `...0003` / `20260913000001`）是在**假定 baseline 已建立基础表**的前提下追加的（分别对 `Article` 增列、以及新增 Phase 6 的三张表），它们**依赖** baseline 先建出 `Word` / `WordReview` / `DailyProgress` / `Article` / `ListeningScene` / `ListeningLine` / `ArticleVocab`。

**复验命令（只读）：**

```powershell
$p = "prisma/migrations/20260609000001_baseline/migration.sql"
$bytes = [System.IO.File]::ReadAllBytes((Resolve-Path $p))
$bytes.Length
($bytes[0..1] | ForEach-Object { $_.ToString('X2') }) -join ' '
(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash
[System.Text.Encoding]::Unicode.GetString($bytes).Substring(0, 200)
```

### 4.3 每个迁移的 SQL 意图 / 生成方式 / 手写 SQL 风险 / 与当前 schema 的关系

对**每一个**迁移记录下列五栏（**这是 squash 的前置核对**，见迁移策略 §6.2 风险 R-9）：

| 迁移 | SQL 意图 | 生成 / 手写 | 是否含会被 squash 丢失的手写 DDL | 与当前 `schema.prisma` 的关系 |
|------|---------|------------|-------------------------------|------------------------------|
| `20260609000001_baseline` | 原始基础结构（**内容已丢失**，只剩报错转储） | 未知（内容不可读） | 不可判定：文件**不含 SQL**，因此 squash **不会**丢失"可读的手写 DDL"；但**原始内容已不可恢复**，只能由当前 schema 反推 | baseline 应覆盖除后三个迁移效果之外的**全部**当前模型 |
| `20260609000002_add_published_at` | `ALTER TABLE "Article" ADD COLUMN "publishedAt" TIMESTAMP(3);` | 生成（含 `-- AlterTable` 注释） | **否**（单条生成语句 + 注释） | 对应 `Article.publishedAt DateTime?` |
| `20260609000003_add_favorited_at` | `ALTER TABLE "Article" ADD COLUMN "favoritedAt" TIMESTAMP(3);` | 生成（无注释头，单条语句） | **否** | 对应 `Article.favoritedAt DateTime?` |
| `20260913000001_add_user_state_and_memory` | 建 `User` / `UserProfile` / `UserMemory` 三表 + 2 外键 + 3 索引（纯增量） | **生成**（Phase 6 命令：`prisma migrate diff --from-schema <Phase 5 schema> --to-schema prisma/schema.prisma --script`），文件头为**注释**，正文为生成的 DDL | **否**（除注释头外无手写语句） | 对应 `User` / `UserProfile` / `UserMemory` 三个模型（含 `@@unique` / `@@index`） |

> **核对结论（必须由执行者复核并记录）：** 三个后续迁移**没有**手写 DDL；squash **不会**静默丢失手工改动。这不改变"必须先逐文件核对"的要求。

### 4.4 只读数据库发现（**不得变更数据库状态**）

Phase 8 必须先对**真实数据库**做**只读**发现，再决定修复动作。至少采集：

- 当前表 / 列 / 索引 / 约束清单；
- `_prisma_migrations` 表：**已应用的迁移名列表**、`started_at` / `finished_at`、`rolled_back_at`、`applied_steps_count`、`logs`、`checksum`（若有）；
- **失败或未完成**的迁移记录（例如 `finished_at IS NULL`）；
- 真实 schema 形态**是否与 `prisma/schema.prisma` 一致**（用只读方式比对 / diff，不做任何写入）；
- 数据库**是否含真实用户 / 产品数据**（例如 `Word` / `WordReview` / `Article` / `ListeningScene` / `User` 的行数）。

**硬性限制：**

- **不得**在**决策门（Part 6）**通过之前执行 `prisma migrate resolve` / `migrate deploy` / `migrate reset` / `migrate dev` 或任何破坏性 SQL（`DROP` / `TRUNCATE` / `DELETE`）；
- **不得**打印或打包 `DATABASE_URL` 凭据；日志、截图、证据文档中出现连接串时必须**脱敏**（保留 host 尾段与 db 名，隐藏 user / password / 完整 host）；
- 只读查询优先使用**只读凭据 / 只读会话**（若可用），否则至少确保语句为只读 `SELECT`。

### 4.5 未决证据（必须显式标注，不得用推测填补）

沿用 Phase 7 的 **U-2**：生产库真实数据分布与 `_prisma_migrations` 的已应用 / 失败记录**尚未核实**。本阶段**负责**在只读发现中补齐它，并据此通过 / 拒绝决策门。

### 4.6 任务构建时实测的环境事实（供执行者对照；**必须重新核实**）

| # | 事实 | 证据 / 备注 |
|---|------|-------------|
| E-1 | `npx` / `npm` 的 PowerShell shim 被本机执行策略禁止 | `npx.ps1 cannot be loaded because running scripts is disabled on this system` → 一律使用 `npx.cmd` / `npm.cmd` |
| E-2 | Prisma CLI **当前不可运行** | `npx.cmd prisma --version` → `Cannot find module ...\node_modules\prisma\build\index.js`（`MODULE_NOT_FOUND`，exit 1）。`node_modules/prisma/build/` 存在但缺 `index.js` |
| E-3 | Prisma 版本字面值 | `node_modules/prisma/package.json` = `7.8.0`；`package.json` 声明 `prisma` / `@prisma/client` / `@prisma/adapter-neon` / `@prisma/adapter-pg` = `^7.8.0` |
| E-4 | Prisma 7 `migrate diff` 的可用参数 | 已移除的 `--to-schema-datamodel` 会直接报错（这正是损坏 baseline 的成因，见 4.2）。可用输入：`--from-empty` / `--to-empty` / `--from-schema` / `--to-schema` / `--from-migrations` / `--to-migrations` / `--from-config-datasource` / `--to-config-datasource`；另有 `-o/--output`、`--script`、`--exit-code` |
| E-5 | TypeScript 校验当前通过 | `npx.cmd tsc --noEmit` → **exit 0**（实测） |
| E-6 | 受保护测试当前**全绿**，但需要**非受限进程环境** | `npx.cmd vitest run` → `Test Files 40 passed (40)` / `Tests 544 passed (544)`。在**受限沙箱**中运行会在加载 `vitest.config.ts` 阶段失败（Vite `spawn EPERM`）—— 这是**环境限制**，不是仓库缺陷；执行者必须确认真实结果后再记录 |
| E-7 | 文档编码约定 | `docs/refactor/**`、`AGENTS.md`、`CLAUDE.md` 均为 **UTF-8 无 BOM**；新建文档与归档索引必须沿用该编码；**唯一例外**是被归档的**原始字节**（必须原样保留，如损坏 baseline 的 UTF-16LE + BOM） |
| E-8 | 受保护测试计数与 `TEST_STRATEGY.md` 的旧表不一致 | `TEST_STRATEGY.md` §1 的 "95 tests" 是 **Phase 2 快照**；当前实测为 **544**。本阶段**不改** `TEST_STRATEGY.md`（范围外），只记录差异；执行者以**实测**为准，并在证据文档中标注该已知偏差 |

---

## Part 5 — 阶段边界（Phase 8 Boundary）

Phase 8 **是** `Migration Chain Repair & Reproducible Baseline`。它**不是** Vocabulary Books 实现阶段。

**MUST：**

1. 只修复**迁移链 / 基线可复现性**：处置损坏的历史 baseline，使新环境可从零执行到当前 schema；
2. 在**空数据库**上完整执行迁移成功；在**生产形状克隆库**上 `migrate deploy` 后与 `prisma/schema.prisma` **双向 diff 为空**；在**第二个空库**上复现；
3. 对已存在的生产形状库使用 `migrate resolve --applied` 对齐基线（**不重放**）；
4. 归档并记录被 squash / 替换迁移的**逐文件 SHA-256 与内容摘要**，以及损坏文件的**原始字节与哈希**；
5. 写出**前滚 / 回滚剧本**并**实际演练**（Neon 分支或备份恢复）；
6. 保持应用**可运行**，并保留 Phase 2–6 受保护测试基线全绿。

**MUST NOT（本阶段禁止提前引入 / 越界）：**

- `VocabularyBook` / `BookEntry` / `BookEntryMeaning` / `BookEntryExample` / `LearnerEntryReview`
- `entryKey`、vocabulary-book importer、book selection UI
- SRS 重设计、cross-book behavior、data-source imports、AI vocabulary enrichment
- Themed Packs convergence
- Redis、vector databases / pgvector、RAG、LangChain、LangGraph
- Python services / workers、MCP、Agentic AI Coach
- 无关架构清理、机会主义重构

Phase 8 **必须保持当前生产 schema 语义不变**：`prisma/schema.prisma` 冻结（见 Part 11），应用行为、API、UI、数据归属与语义**一概不变**。

---

## Part 6 — 修复策略与决策门（Repair Strategy & Decision Gate）

Phase 7 已批准 **路线 B** 为**首选方向**：

> 把损坏的历史活动迁移链 **squash 成一份代表当前 schema 的合法 baseline**。

但 Phase 8 **仍必须验证**该路线与实际数据库的 `_prisma_migrations` 状态**兼容**，然后才执行。

### 6.1 两条互斥路线（设计已给出，见 `VOCABULARY_MIGRATION_STRATEGY.md` §6.2.2）

- **路线 A** — 只重建损坏的 baseline 到"当时的历史 schema 点"，后续三个迁移保留并依次执行。代价：baseline 内容**没有历史证据**，只能由当前 schema **反推**，必须显式标注为推断。
- **路线 B（推荐）** — 有意 squash 整条历史为**一份** baseline，被移除的目录**归档出活动链**；新环境只执行这一份 baseline。代价：迁移历史的**形态**被有意改写（必须留痕）。
- **路线 C（拒绝）** — 放弃迁移链改用 `db push`。理由：失去可审计的 schema 变更历史，与 `PORTFOLIO_ENGINEERING_CRITERIA.md` §3.12 的 "Production" 标准冲突。

### 6.2 决策门（**必须显式写出判定与依据**）

**Gate A —— 若真实数据库状态与已批准的 squash / baseline 策略兼容：**

- 按路线 B 执行（见 Part 7），完成 Part 9 的全部验证，并记录 `_prisma_migrations` 的转变；
- 路线 B 是首选；执行者**不得**在未说明理由的情况下偏离。

**Gate B —— 若实际 `_prisma_migrations` 证据使路线 B 不安全：**

- **在变更任何生产形状数据库之前停止**，把差异记录为**阻断性不一致**，交给外部评审；
- **不得**即兴发明破坏性变通方案；
- 允许的回应：改用**路线 A**（必须显式承认 baseline 为推断重建），或提出新的、经治理流程批准的方案。无论哪种，**都必须**先报告并取得用户 / 评审批准，再继续。

> **判定输入：** 只读发现的 `_prisma_migrations` 现状（已应用迁移名、失败记录、checksum）、真实 schema 与 `prisma/schema.prisma` 的一致程度、以及数据库是否含真实数据。**若发现真实 schema 与已批准 schema.prisma 存在不一致 → STOP（见 Part 11）。**

---

## Part 7 — 修复实施（REPAIR）：逐动作规范

> **变更性动作规范模板（每个动作都必须回答）：** 前置条件 / 目标数据库或环境 / 期望结果 / 验证 / 失败停止条件。未列出的变更性动作**不得**擅自执行。

### M-1 — 归档历史迁移目录（移出活动链）

| | 内容 |
|---|---|
| **前置条件** | 入口校验通过；Part 4 只读发现完成；决策门判定为 **Gate A**；归档目录位置已确定 |
| **目标** | 本地仓库（文件系统），**不涉及任何数据库** |
| **动作** | 把 `prisma/migrations/` 下**全部四个历史目录**（`20260609000001_baseline` / `20260609000002_add_published_at` / `20260609000003_add_favorited_at` / `20260913000001_add_user_state_and_memory`）**整体移动**到归档位置（见 Part 8）。**保持 `migration_lock.toml` 留在 `prisma/migrations/`** |
| **期望结果** | `prisma/migrations/` 只剩 `migration_lock.toml`（+ 即将新增的 baseline 目录）；归档位置包含四个原目录的原始字节 |
| **验证** | 归档前后逐文件 SHA-256 一致（与 Part 4.1 表比对）；归档文件字节数不变；活动链中不再出现旧目录名 |
| **失败停止** | 任何哈希不一致、或发现无法归档的文件 → 停止并报告（**不得**删除而非归档） |

**禁止：** 用 `rm` / 删除方式"清理"历史迁移。**只能移动 / 归档。**

### M-2 — 生成新的 squashed baseline（唯一活动 baseline）

| | 内容 |
|---|---|
| **前置条件** | M-1 完成；`prisma/schema.prisma` 已冻结并记录 SHA-256（见 Part 11）；Prisma CLI 可用 |
| **目标** | 本地仓库（生成一个迁移目录），**不涉及任何数据库** |
| **动作** | 新建排序最靠前的单目录（默认 `prisma/migrations/000000000000_squashed_baseline/`），用官方 squash 语义生成"空库 → 当前 schema"的**唯一** SQL。**必须用 CLI 的 `--output` 写文件，禁止用 PowerShell `>` / `Out-File` 重定向：**<br>`npx.cmd prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output prisma/migrations/000000000000_squashed_baseline/migration.sql`<br>（**执行前必须**按当前安装版本 `--help` 与官方文档核对确切参数；v7 已移除 `--to-schema-datamodel`） |
| **为什么禁止 `>` 重定向** | 现存损坏 baseline **正是该模式的产物**：把 `prisma migrate diff` 的 PowerShell 报错（`node.exe : ...` / `CategoryInfo` / `NativeCommandError`）**重定向进** `migration.sql`（见 4.2）。改用 `--output` + 事后字节校验，可从根上避免复现同一事故 |
| **期望结果** | 新目录含**合法 SQL**：建出当前 `schema.prisma` 的全部表 / 列 / 索引 / 约束 / 外键 / 默认值；编码为 UTF-8（无 UTF-16LE BOM、无 PowerShell 报错文本） |
| **验证** | ① 文件**不含** `node.exe` / `CategoryInfo` / `--to-schema-datamodel` 等报错痕迹；② 首字节**不是** `FF FE`；③ 重新生成该 SQL 与文件内容一致；④ 文件名排序**先于**任何未来迁移 |
| **失败停止** | 生成内容为空 / 报错 / 含非 SQL 文本 → 停止；**不得**手工编写 baseline 来"绕过"（除非批准的路线 A） |

**门禁：** baseline 必须**只**由 `schema.prisma` 生成。**不得**修改 `schema.prisma` 来迁就迁移（Part 11）。**不得**在生成后手工编辑 baseline SQL（除允许的注释头外）；若必须调整，需显式记录并重新验证。

### M-3 ～ M-5 — 隔离环境部署（空库 A / 空库 B / 生产形状克隆）

见 Part 9 的 V-1 / V-2 / V-4。**所有部署只发生在隔离数据库上**；**禁止**对真实生产库执行 baseline DDL 重放。

### M-6 — 对齐已存在的生产形状数据库（**最后一步，需用户明确批准**）

| | 内容 |
|---|---|
| **前置条件** | M-1 / M-2 完成；V-1 / V-2 / V-3 / V-4 / V-5 全部通过；**用户明确批准**对目标库执行；目标库身份已核实；已建立快照 / 分支 / 备份；已完成回滚演练（V-7） |
| **目标** | **指定的真实生产形状数据库**（身份必须在动作前显式打印并核对：host 尾段 + db 名，**脱敏**） |
| **动作** | 用 `prisma migrate resolve --applied 000000000000_squashed_baseline` 把新 baseline 标记为**已应用**（**不重放** baseline DDL），随后（如需要）`prisma migrate deploy` 只处理 baseline 之后的迁移 |
| **期望结果** | `_prisma_migrations` 中新增一条 `000000000000_squashed_baseline`（状态 applied）；**既有**历史迁移行**保持存在**；（官方语义）生产库不因 squash 而丢失其历史记录 |
| **验证** | 变更前后 `_prisma_migrations` 快照（脱敏）；真实 schema 与 `prisma/schema.prisma` diff 为空；关键表行数在变更前后**不变**；应用仍可运行 |
| **失败停止** | 目标库身份与预期不符 / 出现任何 `DROP` 或数据变化 / 出现未解决失败迁移 → **立即停止并回滚到快照** |

**硬性要求：** `migrate resolve --applied` 的确切行为必须**先**用当前安装的 Prisma 版本与官方文档核对；**不得**假设 Phase 7 的示例命令自动安全。该命令**只**写 `_prisma_migrations` 元数据、**不**执行 SQL；若观察到的行为与之不符 → 停止并报告。

---

## Part 8 — 历史 / 归档与证据要求（Archive & Evidence）

Squash **绝不能**破坏"解释迁移历史"的能力。必须产出**可审计的归档 / 证据产物**。

### 8.1 归档位置（**不得**留在活动链内）

- 归档目录（本任务选定；若执行者要更改需记录理由）：**`docs/refactor/migration-history-archive/phase-8/<原目录名>/`**；
- 归档内容：四个历史迁移目录的 `migration.sql` **原始字节**（含损坏 baseline 的 UTF-16LE + BOM 原样）；
- **不得**留在 `prisma/migrations/` 活动链内（避免非法迁移被新环境执行）；
- **不得**归档或提交：凭据、`.env`、数据库 dump、私有数据。

> 备选：若仓库根目录更符合既有组织方式，可用 `migration-history-archive/`；**无论位置如何，都必须满足"移出活动链 + 逐文件 SHA-256 + 内容摘要 + 被 Git 跟踪（或由 Git 历史保留）"**。

### 8.2 每条历史迁移必须保留的最小信息

对**每一个**被移除 / 被替换的迁移，至少保留：

| 字段 | 说明 |
|------|------|
| 原始路径 / 名称 | 例如 `prisma/migrations/20260609000002_add_published_at/migration.sql` |
| SHA-256 | 原始字节哈希（与 Part 4.1 表一致） |
| 编码 | UTF-8 / UTF-16LE（含 BOM 标记） |
| 用途 / 摘要 | 它当时建立 / 修改了什么 |
| 生成 or 手工 | 是否人为编辑 |
| 是否被新 baseline 取代 | 是 / 否，以及由新 baseline 的哪一部分承载 |
| 历史 → baseline 的映射 | 该迁移对当前 schema 的贡献如何体现在新 baseline 中 |

### 8.3 损坏 baseline 的专项证据

- **原始字节哈希**（`6B90BC5ACD5A94A8…`）；
- **为什么它是非法的**：UTF-16LE + BOM；内容是 PowerShell / Prisma 报错转储而不是 SQL；
- 它**无法**被 Prisma 执行（新环境第一步失败）；
- 其**原始内容不可恢复**（若选择路线 A，必须把重建内容标注为**推断**）。

### 8.4 明确要求

- squash 的原因与授权必须写入提交信息与文档（"因历史 baseline 损坏，经批准的 Phase 8 squash"，引用本任务与 ADR-022）；
- Git 历史本身也是证据（官方以"版本控制历史"作为取回手段），但与归档产物**并存**，不互相替代。

---

## Part 9 — 真实验证要求（VALIDATION）：**同阶段出口门**

**Phase 8 的完成**必须由**真实数据库验证**支撑。**不得**只用 `prisma validate`、或"迁移 SQL 看起来正确"来声称完成。

### V-1 空数据库 A

- 创建一个**隔离的空 PostgreSQL 数据库 / Neon 分支**（**不得**用生产库）；
- 记录其**身份**（脱敏：host 尾段 + db 名 / 分支名）与创建时间；
- 从零 `prisma migrate deploy` 执行修复后的迁移链；
- **必须成功**，记录完整输出（脱敏）。

### V-2 空数据库 B（独立复现）

- 在**第二个独立空数据库**上**重复** V-1；
- **必须成功**，且与 V-1 结果**一致**（证明可复现 / 可重放）；
- 记录两个库的身份区分与结果对比。

### V-3 Schema 等价

- 用**适当的 Prisma migrate diff 工作流**，把"迁移生成的结构"与 `prisma/schema.prisma` **双向**比对（即两个方向都必须为空差异）；
- **意外的结构差异必须为 0**；
- 记录命令、`--exit-code` 结果（空 = 0），以及完整输出（脱敏）；
- 命令参数必须按当前安装版本核实（v7 已移除 `--to-schema-datamodel`；使用 `--from-schema` / `--to-schema` / `--from-migrations` / `--to-migrations` / `--from-empty` / `--to-empty` 等）。

### V-4 生产形状克隆

- 使用**安全隔离的克隆 / 分支**（例如 Neon branch）复制**现有**数据库；
- **绝不允许**把 live primary 当作实验目标；
- 检查其 `_prisma_migrations` 状态；
- 在克隆上**演练**拟定的 baseline 对齐流程（M-6）；
- 验证**行数与关键结构不变式**被保留（记录关键表在演练前后的行数，必须一致）。

### V-5 迁移元数据

- 验证 `_prisma_migrations` 最终处于**一致状态**：**没有**未解决的失败迁移；
- 记录新 baseline 对齐后的状态（脱敏）；
- 记录"既有历史迁移行是否保留"（依官方 squash 语义，生产库保留其历史）。

### V-6 应用回归

- 运行**相关受保护测试**（至少 Phase 2–6 受保护基线；分层与命令归 `TEST_STRATEGY.md` 所有）：
  `npx.cmd vitest run`。**任务构建时实测基线 = `40 passed (40)` 文件 / `544 passed (544)` 测试**
  （见 4.6 E-6）；执行者**必须重新实测并把实测值写入证据文档**，若与此不符则**报告**而不是忽略；
- 受保护测试必须在**非受限进程环境**中运行：受限沙箱下 Vite 会在加载 `vitest.config.ts` 时以
  `spawn EPERM` 失败（环境限制，非仓库缺陷）；
- 按项目约定执行 `prisma validate` / `prisma generate`（**前提**：CLI 工具链已修复，见 Part 2）；
- 按当前项目约定执行 TypeScript 校验（`npx.cmd tsc --noEmit`；任务构建时实测 exit 0）；
- **应用行为不得改变**；
- 记录结果（files / tests 计数）。

### V-7 备份 / 恢复或 Neon 分支恢复演练

- 文档化：若对齐失败该**如何恢复**；
- **实际在隔离环境演示**该恢复流程；
- 记录**证据**（步骤 + 脱敏输出）。

### 验证门禁的硬性表述

> **Phase 8 不得仅凭 `prisma validate` 或"迁移 SQL 看起来正确"而声称完成。真实验证门是强制的。**

---

## Part 10 — Neon 安全（**必须显式保护当前 Neon 数据库**）

要求：

- **先检查（inspect first）**：任何动作前先只读发现目标库状态；
- **破坏性测试前先分支 / 克隆（branch / clone before destructive testing）**；
- **绝不**对真实应用库执行 `prisma migrate reset`；
- **绝不**删除生产表；
- **绝不**把 baseline 重放到**已填充**的 schema 上（对已有库只做 `migrate resolve --applied`，不重放 DDL）；
- **绝不**在日志 / 审核包中暴露 `DATABASE_URL`（脱敏规则见 Part 4.4）；
- 任何**变更性**迁移命令前，**核对目标数据库身份**（打印脱敏身份并人工确认）。

**若使用 Neon 分支**，必须文档化：

| 字段 | 说明 |
|------|------|
| 源分支 | 从哪个分支创建（脱敏） |
| 测试分支 | 分支名 / 标识（脱敏） |
| 用途 | 用于 V-1 / V-2 / V-4 / V-7 的哪一项 |
| 创建时间 | 时间戳 |
| 执行的验证 | 在该分支上跑了什么 |
| 何时可删除 | 临时分支的清理条件与时间点 |

**不要求付费 Neon 功能**：若等价的**隔离 PostgreSQL 验证环境**（本地 / 容器 / 免费层）能达到同样效果，允许使用它替代 Neon 分支。

---

## Part 11 — Prisma 基线对齐与 schema 冻结

### 11.1 已存在数据库的对齐机制

对已存在且已有当前 schema 的生产形状库，预期机制（概念上）是：

```bash
prisma migrate resolve --applied 000000000000_squashed_baseline
```

而**不是**把 baseline DDL 重放到已填充的数据库。但：

- 必须先按**当前安装的 Prisma 版本**与**当前官方文档**核实该命令的确切行为；
- 必须先核实实际 `_prisma_migrations` 状态；
- **不得**假设 Phase 7 的示例命令自动安全；
- 必须**先**在隔离的生产形状克隆上演练（V-4）；
- 必须记录 `_prisma_migrations` 的**确切转变**（before / after，脱敏）。

### 11.2 Schema 冻结（**不可协商**）

`prisma/schema.prisma` 在 Phase 8 期间**冻结 / 受保护**。目的在于：

> migrations → 复现**当前** schema

**而不是**：

> 为了让迁移方便，去改 schema

要求：

- 开始前记录 `prisma/schema.prisma` 的 **SHA-256**（任务构建时实测：5803 字节，`BE972D39B1208377DD3F1EE07F829F34A17F46251A13C0B075D5FBB4DE4A0754`）；
- 结束时再次记录；**必须逐字节相同**；
- 若发现**当前 `schema.prisma` 与实际已批准的生产 schema 不一致**：**STOP**，作为**阻断性不一致**上报；
- **不得**静默修改 `schema.prisma`；
- 详见 `ARCHITECTURE_RULES.md` 规则 EXT-003。

---

## Part 12 — 恢复演练（RECOVERY）

本阶段必须证明**失败是可安全逆转的**：

1. 写明**前滚（forward）**与**回滚（rollback）**步骤；
2. 明确 **RPO / RTO** 与具体操作（Neon 分支 / 快照 / 备份恢复）；
3. **实际在隔离环境演练**恢复流程（V-7），并记录证据；
4. 回滚剧本必须能回答："如果 M-6 在生产形状库上失败了，具体做什么、恢复到哪一点、如何验证恢复成功"；
5. **不得**把回滚写成"重新执行一遍迁移" —— 回滚目标是**恢复到变更前状态**。

---

## Part 13 — 文档产出（Documentation Outputs）

本阶段必须产出 / 更新（文件名以本节为准）：

| 文档 | 状态 | 内容 |
|------|------|------|
| `docs/refactor/tasks/phase-8-task.md` | **已存在（本文件）** | 范围权威 |
| `docs/refactor/MIGRATION_REPAIR_EVIDENCE.md` | **创建** | 迁移修复设计 + 再现性证据：损坏 baseline 字节 / 哈希 / 解释、逐迁移摘要与哈希、所选路线与理由、归档映射、新 baseline 内容摘要与哈希、`_prisma_migrations` before/after（脱敏）、V-1…V-7 结果、回滚剧本 |
| `docs/refactor/migration-history-archive/phase-8/**` | **创建** | 被移除迁移的原始字节归档（见 Part 8） |
| `docs/refactor/handoffs/phase-8-handoff.md` | **执行后创建** | 交接（含 guardrails、未决项、下一步） |
| `docs/refactor/reviews/phase-8-review.md` | **执行后创建** | 外部评审记录（含轨迹 v1 → …） |
| `docs/refactor/PHASE_STATUS.md` | **仅在执行实际开始 / 完成时更新** | 开始 → In Progress；提交评审 → In Review；批准收尾 → Completed / Approved，并置 Phase 9 = Ready / Not Started |
| `docs/refactor/DECISIONS.md` | **仅当确有新的架构 / 治理决策时** | 例如：偏离路线 B、引入新基线命名规则、或需要把"已执行 squash"记录为 ADR。**否则不动** |

**不要**为了占位而提前创建 handoff / review（除非项目协议在任务定义阶段要求）。**不要**在任务定义阶段改动 `PHASE_STATUS.md`（见 Part 17.3）。

---

## Part 14 — 验证命令与质量门禁

**发现阶段（只读）：**

```powershell
git status --short
git diff --stat
git diff --check
npx.cmd prisma --version      # 预期：当前因 CLI 入口缺失而失败（见 Part 2 / 4.6 E-2）
```

**修复后（本地，不接触真实生产库）：**

```powershell
npx.cmd prisma validate
npx.cmd prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output <path>   # 禁止 `>` 重定向（见 M-2）
npx.cmd tsc --noEmit
npx.cmd vitest run            # 任务构建时实测 544 passed；需非受限进程环境（见 4.6 E-6）
```

**真实验证（隔离环境）：** 见 Part 9 的 V-1 … V-7。

> **Shell 注意：** 本机一律使用 `npx.cmd` / `npm.cmd`（Part 2 已知环境风险 1：PowerShell 执行策略禁止 `.ps1` shim）。

**硬性要求：**

- 任何命令**未实际执行**就**不得**声称"已通过"；未运行必须说明原因；
- 记录命令、真实输出（脱敏）与退出码；
- 出现受保护基线回归 → 在解决或经评审明确接受前，**不得**关闭或批准本阶段；
- ESLint 历史错误**不**属于本阶段范围（不修，但也不得引入新的）。

---

## Part 15 — 评审与治理（REVIEW）

- Phase 8 必须遵循 `docs/refactor/PHASE_EXECUTION_PROTOCOL.md`；
- 执行者可以产出**证据与建议**，但**不得**把自己的工作标记为 Approved；
- **外部评审 + 用户明确批准**是唯一的闸门；
- 提交评审时 Phase 8 = **In Review**；Phase 9 保持 **Not Started**；
- 若外部评审返回 Changes Requested：留在当前阶段、保留评审历史、只做被要求的修正、重跑所需验证、重新生成评审证据、再次接受外部评审；
- **不得**自行批准、**不得**提交、**不得**推送（除非用户明确要求并确认目标远端 / 分支）。

### 15.1 审核包要求（Review Pack）

最终审核包必须包含足以**独立审计**迁移修复的证据：

- `phase-8-task.md`
- 迁移修复设计 / 证据（`docs/refactor/MIGRATION_REPAIR_EVIDENCE.md`）
- handoff
- review 记录
- 变更的迁移文件（新 baseline；被移除迁移的归档指针）
- 历史迁移哈希 / 归档证据
- `prisma/schema.prisma` 作为**比对证据**（冻结前后哈希一致）
- 验证命令结果
- **空库 A 结果**
- **空库 B 结果**
- **生产形状克隆结果**
- **migrate-diff 结果**
- `_prisma_migrations` **before / after 证据**（已移除秘密 / 私有数据）
- **恢复演练证据**
- 受保护回归测试结果
- `git status`
- `git diff --stat`
- 完整 Phase 8 diff
- manifest + 哈希校验

**绝不打包：**

- `.env`；数据库 URL；凭据；原始私有生产数据；`node_modules`；`.next`；无关的旧审核 ZIP。

打包边界：**以 Git 仓库根目录为项目边界**，不要打包父级工作区目录。

审核包命名与位置建议：`tmp/phase-8-review-pack-v<n>.zip`（`tmp/` 已被 `.gitignore` 排除，不入库；
沿用 Phase 1 / Phase 2 的既有实践）。包内文本必须为 **UTF-8 无 BOM**（见 4.6 E-7），
且**必须**在打包后重新打开归档、逐项核对清单、并对拷入文件做哈希校验。

---

## Part 16 — 任务质量检查（Task Quality Check，执行前自检）

执行者必须确认下列问题**全部**被显式回答，且回答位置可定位。缺任何一项 → 先补齐再继续：

1. 当前分支 / HEAD / 工作区与已批准基线是否一致？（Part 2）
2. Prisma CLI 是否真的可运行？版本是多少？（Part 2 工具链前置校验）
3. 哪些迁移是活动的？各自字节数 / 编码 / SHA-256？（Part 4.1）
4. 损坏 baseline 为什么非法？Prisma 能否执行它？谁依赖它？（Part 4.2）
5. 哪个历史迁移含会被 squash 丢失的**手写** SQL？（Part 4.3）
6. 真实库的 `_prisma_migrations` 里已应用 / 失败记录是什么？（Part 4.4）
7. 真实 schema 与 `prisma/schema.prisma` 是否一致？（Part 4.4 / Part 11.2）
8. 生产库是否含真实用户数据？（Part 4.4）
9. 决策门走 **Gate A** 还是 **Gate B**？依据是什么？（Part 6.2）
10. 新 baseline 的目录名与生成命令是什么？是否排序最先？（Part 7 M-2）
11. 归档放在哪里？逐文件哈希如何核验？（Part 8）
12. `_prisma_migrations` 对齐前后的状态差异是什么？（Part 9 V-5 / Part 11.1）
13. 空库 A / 空库 B / 生产形状克隆的**身份**与结果各是什么？（Part 9）
14. `migrate diff` 双向差异是否为 **0**？（Part 9 V-3）
15. `prisma/schema.prisma` 前后 SHA-256 是否相同？（Part 11.2）
16. 回滚剧本是否**实际演练**过？（Part 12 / V-7）
17. 受保护测试基线是否全绿？（Part 9 V-6）
18. 有没有泄露 `DATABASE_URL` / 凭据 / 私有数据？（Part 4.4 / Part 10 / Part 15.1）
19. 环境事实是否已**重新核实**（shell shim / Prisma CLI / 受保护测试计数 / 编码约定）？（Part 4.6 E-1 … E-8、Part 9 V-6）

---

## Part 17 — 状态管理、Git 纪律、完成报告

### 17.1 状态管理

- 开始：Phase 8 = **In Progress**（更新 `PHASE_STATUS.md`；Phase 9 保持 Not Started）
- 修复 + 验证完成、提交评审：Phase 8 = **In Review**；Phase 9 = **Not Started**
- **不得**自行标记 Completed / Approved（需要外部评审 + 用户批准）
- 收尾（外部批准后）：按 `PHASE_EXECUTION_PROTOCOL.md` §12 更新 `PHASE_STATUS.md`（Phase 8 = Completed / Approved；Phase 9 = Ready / Not Started），再创建已批准基线提交

### 17.2 Git 纪律

- 变更前记录 branch / HEAD / `git status --short` / `git diff --stat`；工作区必须干净；
- **不自动提交**；**不推送**；**不**使用破坏性 Git 命令（`reset --hard` / `checkout --` / 重写历史）；
- **不**重写既往已批准的提交；
- **不**修改 `prisma/schema.prisma`（EXT-003 冻结；见 Part 11.2）；
- squash 造成的迁移变更必须**显式**记录（提交信息 + 证据文档）。

### 17.3 本任务定义阶段的状态处理（对执行者的说明）

**任务定义阶段没有修改 `PHASE_STATUS.md`。** 依据：

- `PHASE_EXECUTION_PROTOCOL.md` **没有**定义"任务已定义 / 待批准"这一状态；
- 项目既有实践亦如此：Phase 7 的任务定义提交（`8279dff docs: define phase 7 vocabulary platform research`）**只**新增了 `docs/refactor/tasks/phase-7-task.md`，未改动任何其他文件；
- 因此 Phase 8 保持 **Ready / Not Started**，其 `PHASE_STATUS.md` 状态块由**实际开始执行时**的状态更新一并修正。

> **已知事实性偏差（记录在案，不在本阶段修正）：** `PHASE_STATUS.md` 的 Phase 8 状态块目前写着"任务书：尚未创建"。本任务创建后该表述**已过时**。按上述协议与既有实践，本任务**不**修改它；执行者开始 Phase 8 时应把该行更新为指向本任务书。

### 17.4 完成报告（必须返回）

1. 已验证的分支；
2. 已验证的 HEAD；
3. 初始 `git status`；
4. 检查过的文件清单；
5. 变更的文件清单；
6. 迁移修复结论摘要（所选路线、baseline 名称、`_prisma_migrations` 转变）；
7. V-1 … V-7 的真实结果（含空库 A / B / 克隆 / diff / 元数据 / 回归 / 恢复演练）；
8. 未解决问题（若有，标注 unresolved / inference）；
9. `git diff --stat`；
10. `git diff --check` 结果；
11. 显式确认 `prisma/schema.prisma` **未**变更（附前后 SHA-256）；
12. 显式确认**没有**产品功能 / API / UI / SRS 行为变更；
13. 显式确认**没有**泄露 `DATABASE_URL` / 凭据 / 私有数据。

---

## Part 18 — 验收标准（Acceptance Criteria）

最终活动迁移链必须**同时**满足（对应 Part 1 的目标与 `VOCABULARY_MIGRATION_STRATEGY.md` §6.2.4 的验收门）：

1. 迁移链从**一份合法可复现的 baseline**开始；
2. **完全空的隔离 PostgreSQL 数据库**能用 Prisma 迁移部署到达**与当前 `prisma/schema.prisma` 完全相同**的形态；
3. 该过程在**第二个独立空数据库**上**再次成功**；
4. 迁移生成的结构与 `prisma/schema.prisma` **无意外 drift**（双向 diff 为空）；
5. 已存在的**生产形状数据库**可以被**对齐**，且**不**向既有对象重放破坏性 baseline DDL；
6. 既有应用数据**不**被删除或变换；
7. 既有产品行为**不变**；
8. 即使旧迁移目录被移出**活动链**，历史迁移证据**仍可审计**。

并额外要求：

9. 任务书（本文件）存在且被遵守；一切范围外内容**未**被引入；
10. 验证结果齐全（Part 14 / Part 9），受保护测试基线全绿；
11. 归档证据 + 逐文件 SHA-256 + 损坏文件原始字节与哈希齐全；
12. `prisma/schema.prisma` 前后哈希一致；
13. Phase 8 = In Review（或按 §17.1 的对应状态）；**未**自行批准；**未**提交；**未**推送。

---

## 相关文档

- `AGENTS.md` / `CLAUDE.md` —— 会话入口与长期约束
- `docs/refactor/PHASE_EXECUTION_PROTOCOL.md` —— 跨会话执行治理（§4 / §8 / §9 / §12）
- `docs/refactor/MASTER_PLAN.md` —— 路线图与 Phase 8 章节
- `docs/refactor/MIGRATION_PLAN.md` —— Phase 8 迁移路径
- `docs/refactor/PHASE_STATUS.md` —— 阶段状态（Phase 8 = Ready / Not Started）
- `docs/refactor/DECISIONS.md` —— ADR-022（拆分与 squash 方向）、ADR-008（运维端点直连 Prisma 例外）
- `docs/refactor/EVALUATION_BASELINE.md` —— 迁移验证门（R-02）
- `docs/refactor/TEST_STRATEGY.md` —— 测试分层与运行命令
- `docs/refactor/PORTFOLIO_ENGINEERING_CRITERIA.md` —— §3.12 Production
- `docs/refactor/ARCHITECTURE_RULES.md` —— 规则 EXT-003（schema.prisma 冻结）
- `docs/refactor/VOCABULARY_MIGRATION_STRATEGY.md` —— §6 / §7 / §8.1（本阶段核心设计输入）
- `docs/refactor/handoffs/phase-7-handoff.md` / `docs/refactor/reviews/phase-7-review.md` —— 上一阶段交接与评审
