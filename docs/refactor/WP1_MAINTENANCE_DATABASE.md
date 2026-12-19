# WP1 Task 1 · 数据库维护前置检查

## 维护命令如何选库

应用日常运行读取 `DATABASE_URL`。审计发现本地配置指向远程 Neon，实际运行进程连接的实例仍待核对。维护命令需要单独配置以下两个变量。缺少任一项、格式错误、地址不匹配，或解析到已知学习库时，命令会在创建连接前报错退出。

| 变量 | 如何填写 |
| --- | --- |
| `MAINTENANCE_DATABASE_URL` | 获批隔离库的 PostgreSQL 连接串。作为私密配置保存，包含用户名和库名。 |
| `MAINTENANCE_DATABASE_TARGET` | 从已获批的隔离库资料单独核对得到的 `host:port/database`。写小写主机名和显式端口，库名区分大小写。例如 `wp1.example.invalid:5432/english_wp1`。 |

命令从仓库根目录运行。CLI 使用 `dotenv` 加载 `.env`，当前进程中的变量优先。需要本地执行时，可在当前终端临时设置维护变量。终端使用完毕后关闭会话或清除这两个变量。流程和证据只记录脱敏的实例或分支、数据库用途、批准的操作和所有者。

目标检查只读取字符串，使用主机、端口和库名对照。连接串省略端口时按 PostgreSQL 的 `5432` 处理。连接参数允许 `sslmode`、`channel_binding`、`connect_timeout`、`schema` 和 `pgbouncer`，拒绝重复参数及可能覆盖目标的 `host`、`dbname` 等参数。如果提供了 `DATABASE_URL`，额外防止维护连接复用同一个学习库。Neon 的 pooled/direct 主机名和常用本地回环地址在此比较中视为同一目标。真实目标身份、DNS 别名、权限及分支的数据来源需要在数据库管理端核对。Neon 驱动的旧脚本还需要它支持的连接方式。

## 适用入口

| 入口 | 本次接入的检查与限制 |
| --- | --- |
| `npm run seed`、`prisma db seed` | 在检查隔离目标后，从预制文件初始化空词汇与复习表。检查与分批插入在同一事务中完成。任一表已有数据时整次跳过。缺少或不符合要求的预制文件会报错。 |
| `npm run seed -- --bake` | 单独准备本地预制文件和相关缓存。可能下载词典、调用模型或获取图片。此路径仅准备文件。 |
| `npm run db:migrate:deploy` | 使用独立 Prisma 配置。默认配置支持客户端生成和调用受检查的 Seed，且没有数据库连接地址。迁移基线仍待修复。[Prisma 7 配置参考](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference) |
| `npm run push:reading` 及同一 CLI 的 GitHub Actions 调用 | 在创建 Reading 依赖或抓取内容之前检查。Actions 需要仓库 Secret `MAINTENANCE_DATABASE_URL` 和变量 `MAINTENANCE_DATABASE_TARGET`。现有 `DATABASE_URL` Secret 可用于比对学习库，`DEEPSEEK_API_KEY` 用于原有模型调用。缺少隔离配置时任务会报错退出。 |
| SRS 重置、删除短听力场景、修复或翻译标题、批量或示例听力生成 | 在建立连接前检查。部分脚本通过模型或 TTS 生成内容，并写入音频文件。 |

本检查的范围是上表中的仓库维护入口。日常应用 API、启动预热、独立的只读脚本、带显式连接覆盖的 Prisma CLI 以及其他数据库客户端各有自己的配置和行为。后续任务分别处理应用入口、迁移复建和数据保护。

普通 Seed 仅用于首次初始化。批量补充已有词库需要可验证的词条身份与冲突规则，当前入口会拒绝补充和重置参数。`scripts/reset-srs.ts` 是独立的破坏性操作，清除 `WordReview` 和 `DailyProgress`，需要与普通初始化分开授权。遗留词包删除目前返回 `409`，因为共享 `Word` 及复习记录缺少可证明的专属归属。

可离线复查 `npm test -- tests/maintenance-database.test.ts`。测试用合成 PostgreSQL 地址检查缺失、目标不匹配、连接参数覆盖、同库别名和 Prisma 配置，并用数据库与语音替身确认批量听力保存场景和音频地址时使用同一个客户端。下一次使用真实隔离库前，先确认获批的实例或分支、数据用途和操作范围。
