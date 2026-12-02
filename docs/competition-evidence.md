# 参赛证据索引（言合）

按常见评审维度整理“做了什么、证据在哪、怎么复现、还差什么”。所有命令在仓库根目录执行；Windows 用 `npm.cmd`。按三项竞赛方向逐条对照（方向一/二/三判定与缺口）见 `docs/competition-matrix.md`；现场问答口径见 `docs/qna.md`。

## 填表速查（可直接改写）

| 能力 | 可写的一句话 | 证据文件 | 一条命令 |
|---|---|---|---|
| 公网可体验入口 | 已完成离线演示、静态评审站（已上线 <https://lizhichao658.github.io/yanhework/>）与离线 zip；真实模型 H5 代码与部署文件就绪，待 Render 账号。 | `docs/deploy-h5.md`、`docs/online-acceptance.md` | `npm run release:verify -- <发布包目录>` |
| 30–50 例评测 | 50 例标注集（31 官方改编 / 12 构造 / 7 合规）；规则层召回 12.7%；真实模型 50 例（temperature=0）召回 82.2%、精确率 76.4%、案例检出 95.3%、合规负例误报 0/7；同 37 例子集二次运行召回 90.4%、案例仍 94.6%。 | `eval/README.md`、`eval/report-live-50-t0.md`、`docs/eval-repeatability.md`、`docs/eval-gaps.md` | `npm run eval:rules`；`node eval/run-eval.mjs --base-url <url>` |
| AIGC 标识 | 显式角标 + 隐式元数据（模型 / 提示词 / 生成时间），Word/JSON 导出保留标识。 | `docs/aigc-compliance.md` | `npm test -- review-workflow report-content` |
| 多用户与云端案例 | 云端案例按 owner 隔离，每人 50 条、软删除、单条 ≤200KB，本机先存后异步同步。 | `docs/cloud-cases.md` | `npm run test:integration` |
| 法规 RAG | 登记 11 部法规 / 18 条 / 20 条引用；命中法条注入上下文、引用回验、检索不到降级。 | `docs/law-registry.md` | `npm run law:check` |

## 3 分钟评审路径

1. 双击 `demo/打开离线演示.cmd`（或直接打开 `demo/index.html?sample=0`）：不联网、不调模型，先看 C01 真实模型回放（12 条线索 / 22 项待办 / 0.008 元）；
2. 有公网 URL 时打开 `https://<服务名>.onrender.com/#sample`：真实模型审核；
3. 看 `docs/capability-boundary.md`（2 页 PDF）：能做什么、不做什么、证据到哪一步。

## 五项能力

| 能力 | 状态 | 主要证据 | 复现 |
|---|---|---|---|
| 1. 公网可体验入口 | 在线 H5、离线演示、Pages 评审站（<https://lizhichao658.github.io/yanhework/>）、离线 zip 完成；真实模型公网 URL 待 Render 账号 | `web/`、`demo/`、`docs/言合-评审材料-静态站.zip`、`render.yaml`、`Dockerfile`、`docs/deploy-h5.md`、`docs/online-acceptance.md`、截图 5 张 | `node tools/check-deploy.mjs <url>`（静态页加 `--static`） |
| 2. 30–50 例评测 | 50 例标注集 + 校验器 + 规则层基线 + 按案去重；真实模型 50 例（temperature=0）已跑并留原始响应；静态报告可公网/离线访问 | `eval/cases.json`、`eval/README.md`、`eval/report-rules.md`、`eval/report-live-50-t0.md`、`eval/raw/live-50-t0/`、`docs/eval-gaps.md`、`tests/eval-cases.test.js` | `node eval/run-eval.mjs --validate`；`npm run eval:rules`；`node eval/run-eval.mjs --base-url <url> --out eval/report-live-50-t0.md` |
| 3. AIGC 标识与合规 | 显式角标 + 隐式元数据 + 合规说明 | `miniprogram/utils/review-workflow.js`、`report-content.js`、`docs/aigc-compliance.md`、4 条测试 | `npm test -- review-workflow report-content` |
| 4. 多用户与云端案例 | 代码与测试完成；控制台集合/索引与双账号真机待办 | `server/cloud-cases.cjs`、`miniprogram/utils/case-sync.js`、`docs/cloud-cases.md`、7+4+3 条测试 | `npm run test:integration` |
| 5. 法规 RAG | 登记、检索、注入、引用回验、降级完成；真实模型抽样待办 | `src/core/laws.json`、`server/law-registry.cjs`、`law-context.cjs`、`law-citations.cjs`、`docs/law-registry.md`、24 条法规测试 | `npm run law:check` |

## 工程与可复现

- 单测 445 / 30 文件；Mongo 集成 10 / 2 文件；`law:check` 26 条规则全 ok；`docs:check` 25 篇文档 ok。
- 评测集校验：50 条 = 31 官方改编 + 12 团队构造 + 7 合规负例，119 finding + 1 manual。
- 规则层基线：线索召回 15/118=12.7%、精确率 15/19=78.9%、案例检出 13/43=30.2%、按案去重 12/39=30.8%、合规负例误报 0/7。
- 真实模型 50 例（temperature=0，2026-12-01）：线索召回 97/118=82.2%、精确率 81/106=76.4%（25 条误报）、案例检出 41/43=95.3%、按案去重 37/39=94.9%、合规负例误报 0/7；漏 C11、O25 两例。此前未固定 temperature 的两次运行波动明显（召回 83.1%/90.7%、案例 93.0%/100%），因此报告只把 temperature=0 的单次结果作为基线，并注明样本量。
- 重复性：第二次跑到 37 例时账号触发方舟用量上限（SetLimitExceeded），同 37 例子集两次运行召回 80.8% vs 90.4%、精确率 75.0% vs 75.7%、案例检出均 94.6%；说明案例级稳定、召回有波动，对外应写区间。详见 `docs/eval-repeatability.md`。
- 真实云端四模态：文字 51s/12 线索/22 待办/0.00805 元；图片 66s/10/18；音频 44s/1/8；视频 50s/2/14。
- CI：`.github/workflows/ci.yml`；说明 `docs/ci.md`。
- 部署自检：`tools/check-deploy.mjs`；清单 `docs/online-acceptance.md`。
- 离线演示自检：`npm run demo:check` 打开四组样例（C01 回放 / 非遗 / 老字号 / 农产品），检查场景、线索数与回放角标，2026-12-01 实测 4/4 PASS；`release:build` 会自动执行（无浏览器加 `--skip-demo`）。
- 发布前一条命令：`npm run preflight`（四组演示 + 静态站三入口 + 法规 + 文档 + 评测集；无浏览器加 `--skip-browser`）；2026-12-01 实测全部通过。

- 发布包一键校验：`npm run release:verify -- <发布包目录>`（SHA256、bundle HEAD、zip 四入口、报告结论；任一不一致退出码 1）。

## 明确还没做的

- 50 例真实模型的重复运行（当前只跑了一次 temperature=0，需再跑 1–2 次给区间）；
- 公网真实模型 URL（静态站已上线；缺 Render 账号）；
- 云开发控制台建 `yanhe_cases` 集合与索引、双账号真机验收；
- 法规 RAG 的引用误报/漏报单独统计（50 例里未按引用维度拆分）；
- 旧参赛 zip 未重建（源码已领先于 2026-11-12 的包）。

## 一句话

机器负责发现和提示，人负责核实和确认，所有结论都能回到原文；现在有 50 例真实模型单次结果（召回 82.2%、案例检出 95.3%），同 37 例子集二次运行召回 90.4%、案例仍 94.6%，说明案例级稳定、召回有波动；样本与运行次数仍不足以宣称“准确率已达标”，也不构成法律意见。

















