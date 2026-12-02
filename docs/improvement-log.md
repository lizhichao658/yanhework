# 言合能力完善记录（2026-12-01）

本记录对应当前开发副本 `yanhe-finaltest`，并已同步到交付源码目录 `01-完整源码`。五项能力按“能离线验证的先做完、依赖外部账号的列清楚”推进。对外边界说明见 `docs/capability-boundary.md`（另有同名 `.docx`/`.pdf`，2 页，可用 `docs/render-boundary.py` 重新生成）。

## 总览

| 能力 | 状态 | 证据 |
| --- | --- | --- |
| AIGC 显式/隐式标识 | 代码与测试完成 | 4 条 UI 测试、`docs/aigc-compliance.md` |
| 30–50 条案例评测 | 50 条标注集 + 规则基线 + 真实模型 50 例（temp=0，单次） | `eval/cases.json` v1.1.0、`eval/report-rules.md`、`eval/report-live-50-t0.md`、C01 回放 |
| 公网 H5 入口 | 代码、截图、部署文件、离线评审演示（含 C01 真实模型回放）完成，公网 URL 待账号 | `web/`、`render.yaml`、`docs/deploy-h5.md` |
| 多用户/云端案例 | 代码与 Mongo 集成测试完成，云开发控制台待建集合 | `server/cloud-cases.cjs`、`docs/cloud-cases.md` |
| 法规 RAG | 登记、检索、注入、引用回验与降级完成 | `src/core/laws.json`、`server/law-*.cjs`、24 条相关测试 |

## 1. AIGC 标识

- 显式：结果页 AI 建议、整稿改写、三平台稿均带「AI 生成」角标；导出 Markdown/Word 带说明；JSON 保留 `provider.model`、`promptVersion`。
- 隐式：`provider.aiMetadata` 记录生成方式、模型、提示词版本、生成时间；说明页与合规文档写明标识位置。
- 合规材料：`docs/aigc-compliance.md` 列出生成内容清单、未做项（XMP/水印/平台标签）与参赛自检清单。
- 测试：`tests/report-content.test.js`、`tests/miniprogram-flow.test.js`、`tests/review-workflow.test.js`。

## 2. 评测集与基线

- 50 条：31 条官方案例改编（2023 神医神药 12、2024 民生 11、2025 广告整治 8）+ 12 条构造 + 7 条合规负例；119 条 finding 标注 + 1 条 manual 标注。
- 校验：`node eval/run-eval.mjs --validate`（id/场景/URL/标注句/负例）。
- 规则层地板（不调模型）：召回 15/118=12.7%、精确率 15/19=78.9%、案例检出 13/43=30.2%、按案件去重 12/39=30.8%、合规负例误报 0/7。
- C01 回放（真实云端结果）：召回 5/5=100%、精确率 6/12=50.0%、案例检出 1/1、K6 人工项未命中。
- 规则漏检清单：`docs/eval-gaps.md`（`npm run eval:gaps`），列出规则完全未覆盖的 30 个案例与类别，用于检查模型补充情况。
- 真实 50 例：`node eval/run-eval.mjs --base-url ... --estimate` 预估约 0.15 元；需普通按量 ARK Key。
- 说明：官方案例为案情改编，不是处罚决定书原文；2023/2025 案例已补 `penalty/decisionDate/authority`，4 组同一案件的不同宣传片段用 `source.variantOf` 标记；报告同时给“按用例”和“按案件去重”两种口径。

## 3. 公网 H5- `web/index.html`、`web/app.js`、`web/style.css`：文字体验版、三场景、样例、结果区、参考法条、AI 角标、导出 JSON。
- 服务端：`/api/demo/health`、`/api/demo/review`；每日预算 3 元、单 IP 3 次、1500 字、单并发；`/api/review` 仍需口令。
- 部署：`render.yaml`、`Dockerfile`、`docs/deploy-h5.md`；本地按生产配置验证 health 200、未配 Key 时 review 返回 503 `MODEL_NOT_CONFIGURED`。
- 截图：`docs/screenshots/h5-shell.png`、`h5-result.png`、`h5-mobile.png`、`h5-offline.png`、`h5-offline-c01.png`、`h5-offline-mobile.png`。- 部署验收：`tools/check-deploy.mjs` 一条命令检查首页/CSP/健康/额度/真实审核，清单见 `docs/online-acceptance.md`。- Git：本地仓库 `main` 已初始化，`docs/yanhe-repo.bundle`（2.3 MB）可离线克隆；推送与 Render 步骤见 `docs/git-and-deploy.md`。- 离线评审演示：`demo/index.html`（双击 `demo/打开离线演示.cmd`），内置三组夹具、不联网；重生成 `node demo/build-fixtures.mjs`，说明见 `demo/README.md`。
- 待办：GitHub/Gitee 仓库 + Render（或微信体验版）与 ARK Key。

## 4. 多用户与云端案例

- `yanhe_cases` 集合：owner 隔离、每人 50 条、单条 ≤200KB、软删除、列表摘要、打开取全文。
- 小程序：本机先行、云端异步同步；失败不阻断；删除软删；隐私说明改为“按账号隔离、云端保存、可删除”。
- 测试：7 条 repo 单测 + 4 条同步单测 + 2 条 Gateway 路由 + 3 条真实 mongod 集成。
- 待办：云开发控制台创建 `yanhe_cases` 与 `owner + updatedAt` 索引；双账号真机验收。

## 5. 法规 RAG

- `src/core/laws.json`：11 部法规、18 条条款、20 条引用；`exact` 为逐字原文，`summary` 为要点；平台规则不冒充法律条文。
- 修正：反不正当竞争法（2025 修订）第八条→第九条；非遗法只引第十八条；价格比较引《规范促销行为暂行规定》第二十一条。
- 链路：规则命中 lawRef → `buildLawContext` 最多 4 条/1600 字 → `ark` 注入并约束“不得引用未列条款” → 结果保留 `lawContext` → 客户端展示参考法条。
- 回验：`law-citations.cjs` 识别模型引用，分未登记/已改号/未检索/无依据四类，写入待办阻断确认；检索不到时追加 `LAW_CONTEXT_UNAVAILABLE`。
- 测试：8 条登记 + 7 条检索 + 9 条回验 = 24 条。

## 验证汇总

```powershell
npm.cmd test                 # 445 passed / 30 files
npm.cmd run test:integration # 10 passed / 2 files
npm.cmd run law:check        # 26 条全 ok
node eval/run-eval.mjs --validate
node eval/run-eval.mjs --rules
npm.cmd run eval:gaps
npm.cmd run docs:check      # 25 篇文档，检查链接/命令/本机路径
```

## 交付副本同步

- 已同步 `server/`、`miniprogram/`、`tests/`、`src/`、`eval/`、`web/`、`tools/`、`prompts/`、`docs/` 及根配置文件到 `07_工程与运行指引/01-完整源码`。
- 同步后逐文件 SHA256 比对：0 处不一致；未复制 `node_modules`、`.env.local`、`assets`。
- 交付源码无 `node_modules`，运行测试需在开发副本或先 `npm ci`。














