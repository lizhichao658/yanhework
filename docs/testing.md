# 测试说明：离线单测与 MongoDB 集成测试

## 两层测试

| 层 | 命令 | 依赖 | 当前结果 |
| --- | --- | --- | --- |
| 离线单测 | `npm test` | 无网络、无数据库、无付费 API | 445 passed / 30 files |
| MongoDB 集成测试 | `npm run test:integration` | 本机 mongod（单节点副本集） | 10 passed / 2 files（约 4 秒） |

`npm test` 用内存假库（`tests/cloud-store.test.js` 里的 `database()`：Map 当表、
structuredClone 隔离、Promise 串行队列）验证 store 逻辑；`npm run test:integration`
用真实 mongod 验证 `server/mongo-database.cjs` 适配器与 `createCloudStore` 的同一套
存储契约，覆盖真实事务、写冲突与回滚。

## 集成测试覆盖

- 适配器 `get` / `find`（按 `createdAt` 升序 + limit）/ `transaction`（提交、抛错回滚）
- 并发 `initialize` 只成功一次，另一个得到 `BUDGET_ALREADY_INITIALIZED`
- 同一 requestId 的 `createJob` 幂等；内容改变得到 `IDEMPOTENCY_CONFLICT`
- 12 路并发 `claimJob` 只允许 1 个成功，预算只预占一次
- 8 路并发 `finishJob` 只结算一次
- claim 超时恢复在下一单触发 `BUDGET_LIMIT` 时仍然提交（错误信封提交语义）
- `findQueued` 的创建顺序与 limit 边界
- 云端案例库（`tests/integration/mongo-cases.test.js`）：保存/列表/读取/软删除、两个 owner 隔离、同一 caseId upsert 保留 `createdAt`、`data`/`base64` 剥离

## 运行环境

- Node.js 20+（本机 Node 24.21.0 实测）。
- 首次运行由 `mongodb-memory-server-core` 下载 mongod 二进制（约 780 MB zip），缓存到
  `node_modules/.cache/mongodb-memory-server/`；之后复用。MongoDB 8.2.6 实测。
- 需要单节点副本集：`MongoMemoryReplSet` 会自动以 `--replSet` 启动，无需手工初始化。
- 国内网络或代理环境下载卡住时，任选一种：
  1. `MONGOMS_SYSTEM_BINARY=C:\path\to\mongod.exe` 指向本机已解压的 mongod；
  2. `MONGOMS_DOWNLOAD_MIRROR=...` 指向可用的二进制镜像；
  3. 先设置 `NODE_OPTIONS=--dns-result-order=ipv4first` 再重试（本机 Node 下载曾卡住，
     同一 URL 用 curl 正常）。
- 每个用例使用带随机后缀的独立数据库，结束后 `dropDatabase()`，不接触真实云环境。

## 适配器说明

`server/mongo-database.cjs` 实现 `get(collection, id)`、`find(collection, equality, limit)`
与 `transaction(callback)`，其中 `tx` 只暴露 `get/set`。`_id` 作为外部 id 存储（jobId、
ticketId 或 `budget`），读出时剥离 `_id`，使返回值与内存适配器一致。事务使用
`readConcern: snapshot` + `writeConcern: majority`；并发 upsert 可能以 duplicate key
（11000）或 WriteConflict（112）冲突，适配器对这两类错误与 `TransientTransactionError`
做有界重试，重跑回调后由 store 自己观察到赢家并返回业务错误。

## 文档与数字一致性

```bash
npm.cmd run docs:check        # 25 篇文档的链接、脚本、本机绝对路径
npm.cmd run docs:consistency  # 单测/集成/评测规模与文档数字是否一致
```

`docs:consistency` 会拦住过时的测试数与文件数、过期的评测规模、旧标题残留；它只查面向评审的文档，不查历史计划。

## 与生产的差异（如实说明）

线上存储仍是微信云开发 CloudBase：`server/cloud-database.cjs` 用 `wx-server-sdk` 的
`runTransaction`。MongoDB 适配器验证的是同一套 `get/find/transaction` 契约，证明
store 的并发、回滚、幂等逻辑在真实事务数据库上成立；它不能替代 CloudBase 真机验证。
`mongodb-memory-server-core` 没有 postinstall，`npm ci` 不会下载二进制；只有运行
`npm run test:integration` 时才惰性下载。

## 从 Git bundle 冷启动复现（2026-12-01 实测）

把仓库 bundle 克隆到空目录、不复制本机 `node_modules`，验证“评委/队友拿到仓库能独立跑起来”：

```bash
git clone docs/yanhe-repo.bundle yanhe-coldstart
cd yanhe-coldstart
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run law:check
npm run docs:check
npm run docs:consistency
node eval/run-eval.mjs --validate
npm run test:integration   # 需 MONGOMS_SYSTEM_BINARY 或首次下载 mongod
```

| 步骤 | 结果 |
| --- | --- |
| clone | HEAD `cd68bcf`，工作区干净 |
| `npm ci` | 644 packages，17.1 s |
| `npm test` | 445 passed / 30 files，1.19 s |
| `law:check` | 全部 lawRef 已登记，未引用已改号条款 |
| `docs:check` | 25 篇 ok |
| `docs:consistency` | 17 篇 ok（445 单测 / 30 文件；10 集成 / 2 文件；50 例） |
| `eval --validate` | 50 条通过（31 official / 12 constructed / 7 compliant） |
| `test:integration` | 10 passed / 2 files，4.41 s（真实 mongod） |

结论：仓库自包含，冷启动只依赖 npm registry 与本机 mongod（或首次下载）；没有“只在这台机器上通过”的隐式依赖。






## 离线演示四组样例冒烟（2026-12-01 实测）

`npm run demo:check` 用本机 Chrome 打开 `demo/index.html?sample=0..3`，检查场景、线索数与角标；四组均 PASS：

- sample=0：C01 真实模型回放，12 条线索，`真实模型回放` 角标；
- sample=1：非遗剪纸，3 条线索；
- sample=2：老字号糕点，3 条线索；
- sample=3：地方农产品，0 条线索（合规样例）。

该脚本依赖本机浏览器，不进 CI；发布前在 Windows 上跑一次即可。

## 发布前 preflight（2026-12-01 实测）

`npm run preflight` 一条命令串起发布前检查：

| 检查 | 内容 | 结果 |
| --- | --- | --- |
| 离线演示 | `?sample=0..3` 四组场景/线索数/回放角标 | 4/4 PASS |
| 静态站 | 首页、`/demo/`、`/eval/` | 三入口 PASS |
| 法规 | 26 条规则 lawRef 可解析 | 全部 ok |
| 文档 | 链接/命令/本机路径 | 25 篇 ok |
| 数字 | 测试规模/用例数一致 | 17 篇 ok |
| 评测集 | 50 条结构校验 | 通过 |

无浏览器环境用 `npm run preflight -- --skip-browser`；CI 不跑浏览器部分，只跑单测/法规/文档/评测。

发布包校验（2026-12-01 实测）：`npm run release:verify -- release` 六项 PASS——目录存在、7 个文件哈希、RELEASE.json、bundle HEAD、静态站 zip 四入口、preflight 报告 6 项；篡改 README 后哈希与大小两项 FAIL、退出码 1。









