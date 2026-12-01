# 言合完善路线图（2026-12）

目标：把「实训作品」提升为可参加其他竞赛、可对外演示、可复核的产品。开发以本仓库为准；交付副本 `01-完整源码` 在里程碑同步（最近一次见 `docs/improvement-log.md`）。三项竞赛要求的逐条对照见 `docs/competition-matrix.md`；现场问答口径见 `docs/qna.md`。

## 状态总览

| 工作流 | 状态 | 证据 | 还缺什么 |
| --- | --- | --- | --- |
| 1. AIGC 显式标识 | 显式 + 隐式元数据完成 | 角标、导出注记、`provider.aiMetadata`；`docs/aigc-compliance.md`；`npm test` 含 6 条标识用例 | 真机目视验收 |
| 2. 准确率与漏检率评测 | 50 例标注集 + 校验器 + 规则层基线 + 真实模型 50 例（temperature=0，单次） | `eval/cases.json`、`eval/run-eval.mjs`（`--validate/--rules/--estimate/--limit`）、`eval/report-live-50-t0.md`、`docs/eval-runbook.md` | 再跑 1–2 次给区间；官方案例换决定书原文 |
| 3. 公网可体验入口 | H5 页面、演示接口、部署文件、离线评审演示（含 C01 真实模型回放）、Pages 评审站（演示+规则报告+PDF）完成 | `web/`、`demo/`、`render.yaml`、`Dockerfile`、`docs/deploy-h5.md`、`docs/git-and-deploy.md`、截图、4 条接口测试 | 仓库 + Render 账号 + ARK Key；上线后真实端到端 |
| 4. 多用户与云端案例 | 云端案例库与同步完成（待控制台建集合/索引） | `server/cloud-cases.cjs`、`miniprogram/utils/case-sync.js`、`docs/cloud-cases.md`、13 条单测 + 3 条 Mongo 集成 | 真机双账号验收、控制台建集合与索引 |
| 5. 规则库升级为法规 RAG | 检索、注入、引用回验与降级完成；待模型实测 | `src/core/laws.json`、`server/law-registry.cjs`、`server/law-context.cjs`、`server/law-citations.cjs`、24 条法规测试、H5/小程序「参考法条」区、离线演示 | 真实模型输出抽样与误报复盘 |

## 1. AIGC 显式标识

- 结果页：AI 来源建议与三平台稿加「AI 生成」角标；改写区块加说明条，写明模型与提示词版本。
- 导出：Markdown/Word 的改写与平台稿段落带 `> AI 生成内容…` 注记；JSON 保留 `provider.model`、`provider.aiGenerated`、`provider.aiMetadata`（method/provider/model/promptVersion/generatedAt）。
- 说明页：新增「AI 生成内容怎么标识？」卡片。
- 隐式元数据：`attachProvider` 只在确实生成改写/平台稿时写入；`docs/aigc-compliance.md` 对照《标识办法》列明“哪些是 AI 生成、标识在哪、未做什么”。
- 仍待：在微信开发者工具里目视确认角标不挤压布局。

## 2. 评测

- 用例集 v1.1.0：50 条（31 条市场监管总局典型案例改编、12 条团队构造、7 条合规负例），共 119 条 finding 标注 + 1 条 manual 标注；`node eval/run-eval.mjs --validate` 校验 id 唯一、标注句在原文、官方案例有来源链接、负例无标注。
- 指标：线索级召回/精确率、案例级检出率、合规负例误报率；负例不计入检出率分母。
- C01 回放：召回 5/5，精确率 6/12（6 条未对上标注，其中 4 条是“非遗”正常引用的规则误报），K6 人工项未命中。
- 真实模型 50 例（temperature=0，2026-12-01，单次）：召回 97/118（82.2%）、精确率 81/106（76.4%）、案例检出 41/43（95.3%）、按案去重 37/39（94.9%）、合规负例误报 0/7；漏 C11、O25 两例。此前未固定 temperature 的两次运行波动明显，报告只把这一次作为基线。
- 规则层基线（`--rules`，不花钱）：50 例召回 15/118（12.7%）、精确率 15/19（78.9%）、案例检出 13/43（30.2%）、按案件去重 12/39（30.8%）、合规负例误报 0/7；说明规则对合规文案不误报，但疗效/身份/价格类主要靠模型补。
- 规则漏检清单：`docs/eval-gaps.md`（`npm run eval:gaps`）逐案列出规则完全未覆盖的 30 个案例、类别与标注数，作为模型评测的检查表。
- 费用：`--estimate` 估算 50 例约 0.15 元、12 例约 0.035 元；执行顺序、失败码与归档见 `docs/eval-runbook.md`。
- 下一步：
  1. 用处罚决定书原文替换“案情改编”，补文号与日期。
  2. 每条正例跑 2–3 次，报告写模型/提示词版本与运行次数、均值与区间。
  3. 按类别分别报精确率，区分“规则误报”与“模型误报”。

## 3. 公网入口

- 形态：`web/` 静态页 + 同源 `server/index.cjs`。
- 接口：`GET /api/demo/health`、`POST /api/demo/review`；每日预算（默认 3 元）、单 IP 次数（默认 3）、1500 字、单并发。
- 安全：模型 Key 只在服务端；`/api/review` 仍要访问口令；演示页有 CSP、输出用 `textContent`。
- 本地已验：页面 200、健康检查、假数据结果页截图、4 条接口测试。
- 本地仓库已 `git init`（main）；`docs/yanhe-repo.bundle` 可离线克隆后推送。
- 持续集成：`.github/workflows/ci.yml`，说明见 `docs/ci.md`；参赛证据索引见 `docs/competition-evidence.md`。
- 离线演示的公开入口：`.github/workflows/pages.yml` 把评审站（`demo/` + 规则报告 + 能力边界 PDF）发到 GitHub Pages，验收用 `node tools/check-deploy.mjs <pages-url> --static`。
- 部署后自检：`node tools/check-deploy.mjs <url>`；验收清单见 `docs/online-acceptance.md`。
- 推送仓库与上线步骤见 `docs/git-and-deploy.md`、`docs/deploy-h5.md`（Render Blueprint + 环境变量 + 验证命令）；仓库已含 `render.yaml`、`Dockerfile`、`.dockerignore`。
- 真实 Key 到位后先本地跑 12 例冒烟（见 `docs/eval-runbook.md`），再上线做一次真实端到端。

## 4. 多用户与云端案例（已实现，待真机验收）

- 集合 `yanhe_cases`，`_id = owner + "__" + caseId`；软删除；列表只返回摘要。
- 云函数 `cases.list/get/save/delete`，owner 来自 `getWXContext()`，不信任端侧。
- 本机仍是离线缓存（最近 30 条），云端上限 50 条；保存/删除先本机、后异步同步，失败不阻断。
- 案例页 `onShow` 拉取增量：仅对云端 `updatedAt` 更新的条目取完整会话。
- 数据边界与索引配置见 `docs/cloud-cases.md`。
- 验收：并发写入用 50 条上限与软删除测试覆盖；跨账号隔离有单测；真机双账号仍需手工走一遍。
- 仍需：控制台建集合 `yanhe_cases` 与索引 `owner + updatedAt`；隐私说明补“云端保存、按账号隔离、可删除”。

## 5. 法规 RAG（进行中）

- 已完成：11 部法规 / 18 条条款 / 20 条引用的登记表；每条 lawRef 可解析到法规版本、生效日期、来源 URL、条文原文或要点；`npm run law:check` 防止未登记与已改号引用。
- 本轮审计发现并修正 3 处过期引用：
  - `DAT-001`：反不正当竞争法 2025 年修订后，虚假宣传从第八条移到第九条（2025-10-15 施行）。
  - `HER-002`：非遗名录层级只对应非遗法第十八条，删去无关的第十三条。
  - `PRI-001`：“原价”前七日基准来自《规范促销行为暂行规定》第二十一条，不是明码标价规定第十九条。
- 下一步：按规则命中召回 3–5 条法条注入模型上下文；AI 输出增加 `lawRef` 字段并回验；检索不到时降级为“无法确认依据”。
- 风险：法条版本更新、平台规则非法律、模型引用错配。

详见 `docs/law-registry.md`。

## 复现命令

```powershell
npm test
# 改成你的 mongod.exe；也可以不设，让 mongodb-memory-server 自行下载
$env:MONGOMS_SYSTEM_BINARY='C:\path\to\mongod.exe'
npm run test:integration
npm run law:check
node eval/run-eval.mjs --validate
node eval/run-eval.mjs --estimate
node eval/run-eval.mjs --rules --out eval/report-rules.md
node eval/run-eval.mjs --replay "<C01 的 02-输出目录>" --only C01 --out eval/report-c01.md
node tools/preview-demo.cjs 8013   # 打开 http://127.0.0.1:8013/#sample
```














