# 三项竞赛要求 × 言合证据对照

> 用途：报名、答辩或填表时直接查“这条要求对应哪个文件、哪条命令、哪张截图”。
> 判定口径：✅ 有可运行实现与可复现证据；⚠️ 部分满足或需补材料；❌ 当前不成立。现场问答口径见 `docs/qna.md`。

## 0. 一句话与现状

言合是面向老字号、非遗项目和地方商家的**发布前内容自检工作台**：本地 26 条规则先筛，云端豆包多模态模型给线索与人工待办，人逐条核验后才能确认、导出。

| 能力 | 状态 | 主要证据 | 还缺什么 |
| --- | --- | --- | --- |
| 公网可体验入口 | ✅ 静态站已上线 | `demo/` 离线站、`web/` H5、`_site/` 评审站、`render.yaml`；<https://lizhichao658.github.io/yanhework/> | 真实模型 URL 需 Render 账号 |
| 30–50 条评测 | ✅ 标注 + 规则 + 真实模型 50 例 | `eval/cases.json` 50 条、`eval/report-rules.md`、`eval/report-live-50-t0.md`、`docs/eval-gaps.md` | 真实模型只跑了 1 次（temperature=0），需重复给区间 |
| AIGC 标识与合规 | ✅ | `docs/aigc-compliance.md`、结果页角标、导出注记、4 条测试 | XMP/水印未做（已在文档声明） |
| 多用户与云端案例 | ✅ 代码/集成测试 | `server/cloud-cases.cjs`、`miniprogram/utils/case-sync.js`、7+4+2+3 条测试 | 云开发控制台建集合/索引 + 双账号真机 |
| 法规 RAG | ✅ 可核对引用 | `src/core/laws.json`、`server/law-context.cjs`、`law-citations.cjs`、`law:check` | 引用误报/漏报未按维度拆分；真实模型抽样复盘待做 |

工程基线：`npm test` 445 / 30 files；`npm run test:integration` 10 / 2 files；`npm run law:check` 26 条；`docs:check` 25 篇；`docs:consistency` 17 篇。

## 1. 方向一：AI 创新应用开发（首选）

| 要求 | 判定 | 证据 | 缺口 |
| --- | --- | --- | --- |
| 基于大模型 API | ✅ | `server/ark.cjs` 调 `https://ark.cn-beijing.volces.com/api/v3/chat/completions`，模型 `doubao-seed-2-1-lite-260915` | 无 |
| 至少一种大模型实现核心功能 | ✅ | 风险线索、待办、改写、平台稿均由模型产出；规则只做本地初筛 | 无 |
| RAG / 知识增强 | ✅（轻量） | 26 条规则命中的 `lawRef` → 法条登记表召回（最多 4 条/1600 字）注入上下文；`server/law-context.cjs` | 不是向量库；未做语义检索 |
| 提示词工程 | ✅ | `prompts/audit-v2.md`、`chat-v1.md`；audit-v1 “多款口味”事故后加三条硬约束（`docs/law-registry.md`） | 无 |
| 多模态 | ✅ | 文字全文、图片视觉、音频转写、视频 1fps 抽帧；四类各跑通一轮（51/66/44/50 秒） | 视频仅为 1fps 采样 |
| 形态：小程序 / App / Web / 桌面 | ✅ | 原生微信小程序 3 页 + H5 + 离线静态站 + 开发者工具工程 | 静态站已上线；真实模型入口待 Render 部署 |
| 完整架构：前端/后端/存储 | ✅ | `miniprogram/`、`server/`（Gateway/Worker/Admin）、CloudBase 文档库 + 云存储、本机案例 | 控制台集合/索引待建 |
| 运行稳定、交互流畅 | ⚠️ | 队列串行、180 秒租约、失败转人工、预算账本；单次 44–66 秒 | 串行约 60 单/小时；冷启动未压测 |
| 用户体验 | ✅ | 三页信息架构、状态机、失败文案、离线演示；`docs/screenshots/h5-result.png`、`h5-offline.png` | 未做真实商家可用性测试 |

结论：**强匹配**。评审能直接打开离线演示与 50 例真实模型评测报告；真实模型入口只差 Render 账号（Key 已用于评测）。

## 2. 方向二：创新交互与智能体应用（不建议）

| 要求 | 判定 | 说明 |
| --- | --- | --- |
| 语音 / 手势 / AR / VR 交互 | ❌ | 音频是“被审核素材”，不是交互方式；无手势、AR/VR |
| 具备自主任务规划的 Agent | ❌ | 固定 8 步流水线，无 planner、无工具选择、无多轮自主决策 |
| 大模型任务规划 + 工具调用 | ❌ | 只有单次结构化审核调用与“问问言合”问答 |
| 数字人角色扮演 + 知识库 | ❌ | 无数字人 |
| 可运行原型 | ✅ | 小程序 / H5 / 离线站均可运行 |

结论：**不建议报方向二**。若强行改造，至少需要 function calling + planner + 工具注册，约 3–5 天且会削弱现有“人负责确认”的定位。

## 3. 方向三：传统软件应用开发（备选）

| 要求 | 判定 | 证据 | 缺口 |
| --- | --- | --- | --- |
| 不强制 AI | ⚠️ | 可把 AI 降为“可选增强”，规则与人工闭环仍成立 | 产品叙事需重写 |
| 企业管理 / 信息管理 / 生活服务 | ✅ | 面向商家发布前合规，属企业服务类 | 无 |
| 成熟框架 + 数据库 | ✅ | 小程序原生 + Node 云函数 + CloudBase 文档库；`server/mongo-database.cjs` 为测试适配器 | 生产不是 MySQL/MongoDB |
| 完整架构、功能完整 | ✅ | 三云函数、案例库、预算账本、导出；`docs/cloud-cases.md` | 云端案例需控制台配置 |
| 文档：需求/功能/数据库/原型/架构 | ⚠️ | 有 `docs/capability-boundary.md`、`cloud-cases.md`、`law-registry.md`、`testing.md` | 缺正式需求分析、界面原型、数据库设计三件套 |

结论：**可作备选**，但需补 3–4 份传统软件文档并弱化 AI 叙事；工作量约 1–2 天。

## 4. 通用评分维度映射

| 维度 | 言合证据 |
| --- | --- |
| 创新性 | 规则→法条→模型→人工四层；“待办清零才能确认”的状态机；引用回验与降级 |
| 实用性 | 老字号/非遗/地方商家真实场景；C01 潍坊风筝案例；三平台稿与 Word/JSON 留痕 |
| 完成度 | 小程序 + H5 + 离线站 + 云函数 + 案例库 + 预算；50 例标注集 |
| 工程质量 | 445 单测 / 10 集成 / 24 条法规测试；docs 与数字一致性检查；CI |
| 合规与边界 | AIGC 标识、隐私说明、法条来源与版本、明确“不构成法律意见” |

## 5. 三分钟评审路径

1. 打开 `言合-评审材料-静态站.zip` → `index.html`；
2. 点「离线评审演示」，提交样例，看线索/待办/法条/「演示改写」标注；
3. 点「评测报告」，看 50 例逐例命中与规则层基线，确认“不是模型效果”；
4. 点「能力边界 PDF」，核对“不做什么”与证据到哪一步；
5. 需要源码时 `git clone yanhe-repo.bundle`，按 `README-移交说明.md` 跑命令。

## 6. 缺口清单

**P0（阻塞参赛材料）**

- 公网真实模型 URL：Render 账号；静态站已上线 <https://lizhichao658.github.io/yanhework/>；
- 云端案例：云开发控制台建 `yanhe_cases` 集合与 `owner + updatedAt` 索引，双账号真机验收。

**P1（影响说服力）**

- 50 例真实模型再跑 1–2 次，给召回/精确率区间并解释波动；

- 3–5 名真实商家试用反馈；
- 律师/法务对 26 条规则与 18 条法条的复核；
- AIGC 隐式标识（XMP/水印）与平台标签；
- 传统软件三件套文档（若报方向三）。

**P2（长期）**

- 法条向量检索与语义召回；
- 独立账号体系与团队空间；
- Worker 并发与冷启动压测。

## 7. 复现命令

```bash
npm.cmd test
npm.cmd run test:integration   # 需 MONGOMS_SYSTEM_BINARY 或首次下载
npm.cmd run law:check
npm.cmd run docs:check
npm.cmd run docs:consistency
node eval/run-eval.mjs --validate
npm.cmd run eval:rules
npm.cmd run eval:gaps
```










