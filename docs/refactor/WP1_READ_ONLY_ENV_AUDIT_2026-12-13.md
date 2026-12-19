# WP1 Task 0 · 环境与数据安全只读审计

**任务文件日期 2026 年 12 月 13 日｜核查完成 2026 年 12 月 15 日（北京时间）**
**状态：供 Ethan 与 ChatGPT 复核。后续实施尚未授权。**

**结论。** 本地 `.env` 的静态配置指向远程 Neon PostgreSQL，仓库中另有一个 SQLite 文件。应用通常使用前者的配置。实际运行进程和数据库实例仍为 **UNKNOWN**。最危险的路径是普通 Seed 会在有词汇数据时删除全部 `WordReview` 和 `Word`。开始任何写入验证之前，先明确授权一个与现有学习库隔离的目标，并让项目的维护入口在无法确认目标时拒绝继续。

**审计范围。** 已查看仓库源码、配置、脚本、迁移字节及系统只读网络信息。`.env` 在本地以内存解析，只输出连接目标类型、匿名标签及配置是否存在。SQLite 仅检查 16 字节签名。未启动应用或仓库脚本，没有向应用接口发请求，没有连接任何数据库，没有运行 Seed、Migration、Prisma CLI、构建或测试，也没有调用模型或语音服务。本报告是本轮唯一新增的文件。下文的源码路径相对于 `english-web/`，`../start.bat` 位于其外层工作区。

## A. 项目环境、入口和 Git

- **事实。** 分支 `refactor/portfolio-engineering-roadmap`，HEAD `e5b1b23c20addd4733cd2b0e030d6097a91507a0`。审计前未见已追踪或暂存差异。已有三份未跟踪文档：`docs/refactor/ROADMAP_2026-12.md`、`docs/refactor/ROADMAP_INPUT_AUDIT_2026-12-12.md`、`docs/refactor/tasks/phase-8-task.md`。均已保留。
- **事实。** 本机 Node.js **24.15.0**、npm **11.12.1**。锁文件为 Next.js **16.2.6**、React **19.2.4**、TypeScript **5.9.3**、Prisma **7.8.0**。`package.json` 未声明 `engines`；仓库现有 Reading 工作流使用 Node 20。审计未找到项目级 Dockerfile、Compose 或数据库容器配置。Git 范围及工作区常规路径均已查，跳过依赖、构建缓存和临时目录。机器上是否另有容器或独立运行配置为 **UNKNOWN**。
- **事实。** `next.config.ts:3` 没有自定义配置。 `tsconfig.json:3,7,8,11,21` 使用 ES2017 目标、严格类型、禁止编译器产出 JS、bundler 模块解析、`@/* → src/*`。Prisma 由 `prisma.config.ts:3–13` 指定 Schema、迁移路径、Seed 与连接变量。锁文件声明 Prisma CLI，但本机 `node_modules/prisma/build/index.js` 在核查时缺失；本轮未调用 CLI 或补装，实际可执行性仍待授权验证。

| 常用入口 | 配置与实际影响 | 级别与建议 |
|---|---|---|
| `dev`、`start`、`build` | `package.json:6–8` 分别调用 Next 的开发、运行与构建命令。应用访问 HTTP 页面后可能触发数据库。构建会使用 `next/font/google`，运行时模块也有连接副作用。 | **P1。** 启动或构建前先区分数据库目标与外联范围。 |
| `lint`、`test`、`test:watch` | `package.json:9–11` 对应 ESLint、Vitest 单次和监听模式。不属于本轮执行范围。 | 普通检查，后续仍需确认测试不会载入真实配置。 |
| `seed`、`push:reading`、`postinstall` | `package.json:12–14` 分别调用词库脚本、阅读摄取、Prisma Client 生成。安装过程可自动触发 `postinstall`。 | **P0** 涉及 Seed；**P1** 涉及摄取写入和生成产物。见 C 节。 |
| 工作区 `start.bat` | 第 3 行定位仓库，第 7 行按 3000 监听端口找 PID 并强制结束，未核对进程身份。第 11 行调用 `npm run dev`，第 19 行轮询本机页面，第 40 行请求 `/api/warmup` 并打开浏览器。 | **P1。** 可能关掉别的服务，并主动触发数据库查询。未来把启动、目标确认和可选预热分开，保留其他应用进程。 |

## B. 数据库配置与位置

| 入口或证据 | 已核实事实 | 不能由静态证据确认 |
|---|---|---|
| PostgreSQL 与 Prisma | `prisma/schema.prisma:1–8` 使用 PostgreSQL；Prisma Client 输出到 `src/generated/prisma`。`prisma.config.ts:3–13` 通过 `dotenv/config` 与 `DATABASE_URL` 为 CLI 配置连接。 | 实际已应用的 Schema、迁移记录、数据库是否在线及当前用户数据。 |
| 脱敏的本地配置 | 审计进程没有继承本次检查的连接变量。从仓库根目录识别到的运行环境文件是 `.env`，其中 `DATABASE_URL` 的主机属于远程 Neon 域，并带 pooler 标记，匿名标为 **T1**。`.env.example` 有另一份匿名目标 **T2**，仅作为样例配置看待。核查过 `DIRECT_URL`、`DATABASE_URL_UNPOOLED`、`SHADOW_DATABASE_URL`，未见它们出现在核对过的配置中。 | 另一个进程是否有继承变量覆盖、本机文件是否是那个进程的实际来源、真实实例／分支／库名、用途及隔离状态。**活跃目标 UNKNOWN。** |
| Web 运行时 | `src/lib/prisma.ts:9–25` 读取 `DATABASE_URL`，替换 pooler 标记并按需加查询超时后交给 `PrismaNeon`。第 33–40 行的模块初始化会发 `SELECT 1`。 `src/app/api/warmup/route.ts:4–11` 另有显式预热查询并可回传异常文本。 | 是否已发生连接、路由是否实际使用 T1、数据库端最终指向与当前可达性。 |
| Seed、Reading CLI 与 CI | `prisma/seed.ts:2817,3032` 直接将环境配置交给 Neon adapter。`src/infrastructure/db/standalone-prisma.ts:20–26` 为 Reading CLI 使用 `PrismaPg`，允许传参，默认用 `DATABASE_URL`。 `.github/workflows/daily-reading-push.yml:26–29` 注入其独立的 Secrets。 | CI 目标是否与本机相同、账户权限和用途。 |
| 本地数据库文件 | `dev.db` 大小 **1,482,752 字节**，16 字节签名为 SQLite，Git 忽略该文件。当前 Web Schema 与驱动走 PostgreSQL。 | 文件历史、内容或由哪个外部工具创建。本轮没有打开 SQLite 会话。 |

**推断与风险（P0）。** 照常从仓库启动且没有环境覆盖时，配置预期会使用远程 Neon。双击本地启动脚本时，远程配置仍可能被使用。未来授权必须明确隔离目标的用途、实例或分支，以及与学习库的区别。匿名类型标签不能充当写入许可。Next.js 与独立脚本的配置来源需分别确认。 [Next.js 环境变量加载顺序](https://nextjs.org/docs/pages/guides/environment-variables#environment-variable-load-order)

**Ethan 需要理解。** 数据库连接是应用到某个数据库服务器和库的通道，连接配置同时决定目的地和权限。Prisma 是应用用来描述表、生成访问代码及管理迁移的工具。这个项目在本机打开页面时仍可通过 Prisma 连接远端；桌面上的 `dev.db` 不能代替连接目标证据。

## C. Seed、Migration 和其他有副作用的入口

| 入口／证据 | 可造成的影响 | 级别与建议 |
|---|---|---|
| `npm run seed` 与 Prisma Seed 配置 · `package.json:12`、`prisma.config.ts:8–10` | 有预烘焙文件且没有 `--bake` 时进 `seedFromBaked`。词表非空则先无筛选删全部 `WordReview`，再删全部 `Word`，随后分批重新插入。历史词包、旧词 ID 及关联进度可丢失。 | **P0，最高风险。** 普通初始化保留已有数据。确认目标与重复执行都通过再启用。 |
| Seed 备用路径 · `prisma/seed.ts:2875,2931,2947,2967,3004,3029,3035,3086` | 缺烘焙文件或传 `--bake` 可进入备用流程，可能下载词典、按缓存情况调用模型或获取图片，写词汇缓存，并同样清掉旧 `WordReview` 和 `Word`。`--bake` 还会写最终烘焙文件。 | **P0。** 初始化、内容制备和重置分清。仅存在缓存不能使备用路径安全。 |
| 显式 SRS 重置 · `scripts/reset-srs.ts:5,9,11` | 按配置连接，清空全部 `WordReview` 和 `DailyProgress`。虽有独立脚本，普通 Seed 仍有破坏行为。 | **P0。** 在批准的隔离环境限定范围，验证差异与恢复。 |
| Migration · `README.md:118`、`prisma.config.ts:7–13`、`prisma/migrations/` | README 的部署入口会应用迁移。根基线不是 SQL 建表，随后两份迁移依赖既有表。手工推 Schema、重置迁移或标记旧迁移已执行均不证明原历史可复建。 | **P0。** 保留原件，拟订恢复方案，在后来获批的空库和带数据副本验证。 |
| Reading 定时／手动摄取 · `.github/workflows/daily-reading-push.yml:6,7,26`、`scripts/reading-push.ts:23,100`、`src/application/workflows/reading-pipeline.workflow.ts:701` | 工作流配置定时和手动触发。摄取可调用模型、创建文章并按上限删除旧文章及注释。仓储按创建时间选旧文，没有排除收藏，分开删除注释与正文。 | **P1。** 在隔离目标验证保留与原子性。CI 的目标及工作流是否启用仍为未知。 |
| 历史清理与听力维护 · `src/app/api/history/cleanup/route.ts:4,13,20`、`scripts/delete-short-scenes.ts:13,14`、`scripts/fix-zh-titles.js:9,15`、`scripts/translate-titles-raw.js:80` | 清理 API 会按日期清除全局学习标记。脚本可删除短听力内容或直接更新标题；生成音频脚本会写文件及更新音频地址。 | **P1。** 这些入口需要特别标识与隔离验证。查询类脚本也会实际连接，不能用于本轮证据。 |

**Seed 幂等性结论。** 普通 Seed 不是保留现有状态的幂等初始化。重复运行即使恢复相同的字面词表，也会重建记录并清除复习。已见分步删除和分批写入，失败还可能停在部分恢复状态。新任务应检查「已有用户状态保留」与「首次空库初始化」两种情况。

**迁移文件静态检查。** 不展示错误转储原文。对固定 SQL 文件读取字节与建／改／删表标记数量。

| 迁移 | 实测 |
|---|---|
| `20260609000001_baseline/migration.sql` | 3,060 字节，UTF-16LE BOM，检测到 3 个错误标记、0 条 DDL。SHA-256 `6b90bc5acd5a94a8ff6dc87d094ea3ec691ceae3d4850233df582bdcbc9e3bfd`。 |
| `20260609000002_add_published_at/migration.sql` | 75 字节，有一条结构变更，依赖已有文章表。 |
| `20260609000003_add_favorited_at/migration.sql` | 61 字节，有一条结构变更，依赖已有文章表。 |
| `20260913000001_add_user_state_and_memory/migration.sql` | 1,928 字节，检测到 8 条 DDL，提供用户及记忆增量。 |

**事实、推断和未知。** 当前迁移文件不能独立从零重建当前库结构。目标 Schema 可以作为未来重建方案的一个输入，但还要验证历史增量与现有形状。生产库已应用哪些迁移、现有库能否对齐、历史学习数据能否恢复均为 **UNKNOWN**，需要另获授权并使用合适的副本验证。

**Ethan 需要理解。** Seed 是放初始内容，像给空词库填词。Migration 是把库结构从上一版变到下一版，例如给文章加收藏时间。Baseline 是这串结构变更的起点。若第一份基线没有建文章表，后面的「给文章加字段」就缺少前提。词汇内容、复习数据和数据库结构要分别保护。

## D. 网络暴露与 API 授权

**事实。** `package.json:6,8` 和 `../start.bat:11` 均未传 `--hostname`。浏览器访问 `localhost:3000` 说明脚本探活的目标，不能证明服务端只监听回环接口。Next.js 文档的默认主机是通配地址，已安装代码也把可选主机传给监听器，见 `node_modules/next/dist/cli/next-dev.js:194–196` 和 `node_modules/next/dist/server/lib/start-server.js:267`。本轮系统监听和进程身份核查未取得可归属的有效结果，**真实绑定、防火墙、局域网或公网可达性均为 UNKNOWN**。没有主动探测端口或发应用请求。 [Next.js CLI 的 hostname 选项](https://nextjs.org/docs/app/api-reference/cli/next)

**事实。** 枚举了 22 个 Route 文件。扫描未找到有效的项目级入站代理或认证中间件，也未发现下面端点对调用者执行会话或权限检查。Assistant 的 `resolveCurrentUserId` 忽略请求并返回固定过渡 ID。模型请求的 Bearer 是应用发往模型方的凭据。外部代理是否有额外保护待核实。见 `src/bootstrap/identity.ts:22,39`、`src/app/api/assistant/route.ts:39`。

| 静态可达入口 | 方法与副作用 | 级别及后续处理 |
|---|---|---|
| `/api/words/themes/[theme]`、`/api/history/cleanup`、`/api/reading/push` | DELETE 删生成词及复习。POST 会改历史，或直接创建文章和词汇注释。分别见 `src/app/api/words/themes/[theme]/route.ts:5,25`、`src/app/api/history/cleanup/route.ts:4,10`、`src/app/api/reading/push/route.ts:4,13`。 | **P0（若非预期访问方可达）。** 本地演进先禁用不需要的管理写入口或加明确保护，词包见 F 节。 |
| `/api/words`、Reading 的 `read`／`favorite`／`vocab`、Listening 详情 | POST 分别更改复习、已读、收藏、加词或播放历史。听力完成还会补货，Reading 添加生词可走 AI 富化。见 `src/app/api/words/route.ts:113`、`src/app/api/reading/[id]/read/route.ts:15`、`src/app/api/reading/[id]/favorite/route.ts:15`、`src/app/api/reading/[id]/vocab/route.ts:149`、`src/app/api/listening/scenes/[id]/route.ts:35,42`。 | **P0（对外开放条件）。** 当前状态多为共享记录。权限与用户归属要分别验证。 |
| `/api/coach`、`/api/assistant`、`/api/scene/generate`、`/api/scene/recommend`、`/api/words/ai-train`、`/api/words/themes/generate` | POST 可发起模型调用。主题生成还写入新词。主要入口见同名目录下 `route.ts`，生成写入见 `src/app/api/words/themes/generate/route.ts:51–59`。 | **P0（外部可达时的成本和隐私）。** 明确调用权限和预算范围。 |
| `/api/warmup`、词汇队列／掌握／主题 GET、阅读 GET、听力 GET | 预热查数据库；其他 GET 可读内容或共享学习状态。参考 `src/app/api/warmup/route.ts:4`、`src/app/api/words/queues/route.ts:4`、`src/app/api/words/mastered/route.ts:4`、`src/app/api/reading/route.ts:4`、`src/app/api/listening/scenes/route.ts:4`。 | **P1。** 分开保护内容与个人状态，运维异常详情留在受控日志。 |

**Ethan 需要理解。** 绑定决定哪些网络接口接收请求。明确绑定回环时，通常只有本机能直接连。通配绑定可能让其他设备访问，仍取决于防火墙或转发。API 授权是服务端决定某位调用者能不能读、写或删除。关掉页面按钮只影响界面；控制权限要看实际接收请求的路由。

## E. 外部服务、发送内容和本机处理

下表列的是源码能确认的流向。实际是否发生由功能触发、环境与浏览器设置决定。**本轮无真实外联验证用户数据。**

| 路径 | 哪些数据可能离开本机／哪里处理 | 证据与级别 |
|---|---|---|
| 数据库 | 词汇、复习进度、文章、听力及用户档案／记忆的读写请求会发到配置的数据库。SQLite 文件存在不改变该路径。 | `src/lib/prisma.ts:9–25`、`prisma/schema.prisma:10,28,53,73,128`。**P0** 确认目标。 |
| Coach 与场景 | 第一次把场景角色、目标和会话历史发给模型，第二次把最近学习者句及模型回复用于翻译、纠错和提示。生成场景会发送自定义题目及可选参考，推荐会发送近期标签与排除标题。脱敏配置看见 DeepSeek 公共端点类别。 | `src/app/api/coach/route.ts:67,140,147,202,208`、`src/app/api/scene/generate/route.ts:6,24,84`、`src/app/api/scene/recommend/route.ts:12,45,54`。**P1** 记录实际发送范围。 |
| Assistant 与词汇 | Assistant 会送对话、词卡与有限学习上下文。词汇训练／词包生成与 Reading 生词富化会发词条、主题或例句需要的上下文。 | `src/application/use-cases/assistant/reply-to-assistant-query.use-case.ts:120–154`、`src/app/api/words/ai-train/route.ts:13,50`、`src/app/api/words/themes/generate/route.ts:83,153,216`、`src/app/api/reading/[id]/vocab/route.ts:8,47`。**P1**。 |
| 浏览器语音 | Coach 通过 `SpeechRecognition`／`webkitSpeechRecognition` 取转写文本，应用的提交请求使用文本。仓库未找到 Coach 上传原音频的路径，亦未强制在设备上识别。部分浏览器本身会把语音交给识别服务。朗读由浏览器 `speechSynthesis` 处理。 | `src/app/coach/page.tsx:192,427,503–523`。**P1** 实际识别和朗读供应商、音频去向及留存为未知。 [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) |
| 定时内容、TTS、图片与字体 | Reading 读取 The Conversation RSS 及条件性的原文，清理／提取程序在应用进程处理，内容可交给模型。听力补货请求模型生成场景，然后把英文台词交给 Edge TTS，写入本地音频。示例 Kokoro 脚本可获取模型。外部文章图片和构建字体也可能触发网络请求。 | `scripts/reading-push.ts:27`、`src/infrastructure/article-extraction/readability-article-extractor.ts:39,43`、`src/features/listening/lib/listening.ts:148,247,260`、`scripts/generate-sample-audio.ts:63`、`src/app/layout.tsx:2`。具体启用情况未知。 |
| 本地计算与调试 | SM-2 排期、界面状态和浏览器 `localStorage` 可在本地处理。结果持久化仍取决于数据库。Coach 发送时还会把完整消息写到浏览器控制台；后续应去掉该原文输出。 | `src/lib/sm2.ts`、`src/app/api/words/route.ts:168–190`、`src/app/coach/page.tsx:276,426`。**P1** 本机调试也要有隐私边界。 |

**Ethan 需要理解。** 本地执行描述程序在哪台机器上运行。数据处理位置要看每一步。你在本机点 Coach 发送，页面状态在本机更新，文本可到模型方，开麦转写可能经过浏览器的语音服务，复习记录仍可存入远端库。

## F. 生成词包删除怎样影响日常复习

1. **事实。** 词包界面会先从列表移除词包，再向 `/api/words/themes/[theme]` 发 DELETE，未确认返回成功，见 `src/app/words/themes/page.tsx:267–269`。
2. **事实。** 服务端只筛 `theme` 相同且 `source='generated'` 的 `Word`，取其 ID。然后删除这些 ID 的全部 `WordReview`，再删除相同 ID 的 `Word`。没有包成员独立表，也没有在这一入口核对哪些词或复习被其他路径使用。两次删除分开执行。见 `src/app/api/words/themes/[theme]/route.ts:12–26`、`prisma/schema.prisma:10,28,41`。
3. **事实。** 旧 Reading 加词按拼写查 `Word`，没有按来源隔离，若匹配某个生成词包词条，就可能在原 ID 创建日常复习。评分入口同样按 `wordId` 接受现有词。日常 `GET /api/words` 的到期复习查询（55、74 行）使用全局 `WordReview`，未按来源隔离，而独立队列统计有 `ielts` 过滤。已掌握列表也读取全局 `WordReview`。见 `src/app/api/reading/[id]/vocab/route.ts:87–101`、`src/app/api/words/route.ts:55,74,113–175`、`src/app/api/words/queues/route.ts:12–28`、`src/app/api/words/mastered/route.ts:4–6`。
4. **推断，P0。** 若一个主题的生成词 ID 已有到期或掌握记录，删除词包时，该 ID 相关的日常排期、重复次数和掌握状态会一起消失。如果第二次删除失败，可能留下词条而进度已被删。按拼写查词的 Assistant 或 Reading 音标补齐也可能失去一个可用来源。日期、数量和历史损失尚未查询。其他词包中同拼写但不同 ID 的词条不会仅因拼写相同被这个 DELETE 选中。

**建议。** 在独立 PackEntry 和数据归属建立前，若无法证明删除范围安全，先让现有服务端删除路径拒绝破坏性操作，并让界面据实际返回更新。用合成样例验证一个生成词同时拥有日常复习时，词条、复习和其他范围均保留。此建议属于后续实施。

## G. WP1 推荐实施顺序与授权

| 顺序 | 推荐工作及通过条件 | 需要另行授权的动作 |
|---|---|---|
| 1 | 建立明确的隔离目标和维护入口保护。以脱敏的实例或分支标识确认用途、所有者和与学习库的差别。先用纯逻辑或替身证明缺少目标、目标不匹配时写入路径拒绝继续。 | 业务代码改动需 Ethan 发出实施指令；创建或使用隔离库、实际连接和读写取决于另行授权。 |
| 2 | 修普通 Seed 的数据保护，先限制遗留生成词包硬删除。实现前后都以合成或获批副本检查旧词与复习关联。 | 实际执行 Seed、重置、调用写端点、运行内容脚本或变更库需明确范围与目标。 |
| 3 | 恢复迁移基线并复验。保留旧迁移哈希，在空库与带数据副本分别证明可重建、可安全对齐和可恢复。 | 执行 Migration、Schema 推送、任何备份导出／恢复、数据迁移或真实学习库操作需单独批准。 |
| 4 | 收紧本地暴露与启动脚本副作用。在隔离配置验证回环绑定、危险路由拒绝、预热行为和日志边界。 | 启动实际服务、发送 API 请求、改防火墙或端口转发、停止进程、发送真实用户文本或调用外部 AI／语音服务，须另行确定允许范围。 |

**建议下一项实施任务：WP1 Task 1 — 明确隔离数据库目标与项目维护命令的写入前置检查。** 第一批交付应是目标识别规则、缺失或不匹配时在连接和写入前拒绝、短版运维说明、以及不连数据库的合成测试。是否创建隔离库及之后的 Seed 或迁移验证由 Ethan 另行批准。此处只给出建议，等待 ChatGPT 与 Ethan 复核。

## H. 交接前需要知道的五件事

1. **当前配置指向远端 Neon，实际活跃实例未知。** `dev.db` 是 SQLite，与当前 PostgreSQL 路径分开。
2. **普通 Seed 是最高风险。** 两条路径都可能先清空词和复习，再尝试填数据。
3. **迁移基线无法从现有文件重建。** 首份是错误转储，后续文件依赖已有表。
4. **本地使用并不保证接口只有本机可达。** 默认启动未显式限定回环，Repo 内没有找到写入口的入站授权，真实可达性未知。
5. **旧词包 DELETE 可影响日常复习。** 旧功能共用 `Word.id`，服务端先删除相应 `WordReview`。

最先解决的是**隔离目标与写入的自动拒绝边界**，然后才验证数据保护和迁移。审计中未证实真实库数据是否受损，也未证实应用曾向外部设备开放。
