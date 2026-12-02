# 持续集成（GitHub Actions）

工作流：`.github/workflows/ci.yml`（测试）与 `.github/workflows/pages.yml`（评审站静态发布：落地页 + 离线演示 + 规则报告），推送到 `main` 时自动跑。

## 默认任务：单测 + 法规 + 文档 + 评测校验

```bash
npm ci --ignore-scripts
npm test
npm run law:check
npm run docs:check
npm run docs:consistency
node eval/run-eval.mjs --validate
node eval/run-eval.mjs --rules --out eval/report-rules.ci.md
```

覆盖：445 项离线单测、26 条规则引用审计、25 篇文档链接、数字一致性检查、50 例评测集结构。全程不联网、不调模型、不产生费用。

## 本地发布前：一条命令

```bash
npm run preflight                 # 需要本机 Chrome/Edge
npm run preflight -- --skip-browser   # 无浏览器环境，跳过 UI 冒烟
```

依次检查：离线演示四组样例（`?sample=0..3`）、静态站三入口（首页 / `/demo/` / `/eval/`）、`law:check`、`docs:check`、`docs:consistency`、`eval --validate`。任一失败退出码为 1；CI 没有浏览器，所以只在本地发布前跑。

## 手动任务：MongoDB 集成

在 Actions 页面点 **Run workflow** 才会执行，避免每次 PR 都下载约 100 MB 的 mongod：

```bash
MONGOMS_DOWNLOAD_MIRROR=https://fastdl.mongodb.org MONGOMS_VERSION=8.2.6 npm run test:integration
```

覆盖：真实 mongod 单节点副本集、事务回滚、并发抢单、预算幂等、云端案例库。

## 为什么集成测试不默认跑

- GitHub 托管 runner 没有预装 mongod，首次要下载二进制；
- 集成测试起真实副本集，耗时约 4–10 分钟；
- 日常改动大多只影响端侧/规则/文档，单测已能挡住。

要改成每次 PR 都跑，把 `integration.jobs.if` 一行删掉即可。

## 本地等价命令

```bash
npm.cmd test
npm.cmd run law:check
npm.cmd run docs:check
node eval/run-eval.mjs --validate
MONGOMS_SYSTEM_BINARY=C:\path\to\mongod.exe npm.cmd run test:integration
```

Windows 下建议用 `npm.cmd`，避免 PowerShell 执行策略拦截 `npm.ps1`。

## 失败时看什么

| 失败任务 | 先看 | 常见原因 |
|---|---|---|
| `npm test` | 第一个失败用例 | 规则/提示词/序列化改动没同步测试 |
| `law:check` | 词库 lawRef 与 `laws.json` | 法条改号或拼写不一致 |
| `docs:check` | 报错的文件与链接 | 文档里的相对路径写错 |
| `--validate` | 第几条用例 | 标注句不在 text、负例有标注、URL 非 https |
| integration | mongod 下载日志 | 镜像不可达、版本变量拼错 |

CI 通过不等于公网可用；公网验收用 `tools/check-deploy.mjs`，见 `docs/online-acceptance.md`。












