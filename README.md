# 言合 · 老字号与非遗内容检查与多平台改写助手

面向老字号、非遗项目和地方商家的**发布前内容合规自检工作台**：本地规则先筛，云端多模态模型给线索与改写建议，人工逐条核验后才能确认导出。

> 定位：辅助检查，不判断真伪、不替代律师或平台审核、不构成法律意见。

## 现在能看什么

| 入口 | 说明 |
| --- | --- |
| `demo/index.html` | 离线评审演示，四组样例（含 C01 真实模型回放），双击即可，不联网、不调用模型 |
| `docs/capability-boundary.pdf` | 两页能力边界：能做什么、不做什么、证据到哪一步 |
| `deck/言合-答辩-8页.pdf` | 8 页评审 deck |
| `eval/README.md` | 50 例标注集、规则层基线、真实模型 50 例（temperature=0）结果与口径 |
| `docs/competition-evidence.md` | 五项能力的证据、命令与缺口 |

静态评审站（已上线）：<https://lizhichao658.github.io/yanhework/>。

## 快速开始

```bash
npm ci --ignore-scripts
npm test                 # 445 passed / 30 files
npm run law:check        # 26 条规则引用全部可解析
npm run demo:check      # 离线演示四组样例（需本机 Chrome）
npm run preflight       # 发布前一条命令：演示+静态站+法规+文档+评测
```

真实模型（需要普通按量 ARK Key，写入根目录 `.env.local`）：

```bash
ARK_API_KEY=... ARK_KEY_TYPE=payg npm run dev:service
node eval/run-eval.mjs --base-url http://127.0.0.1:8009 --limit 12
```

详见 `docs/deploy-h5.md`、`docs/eval-runbook.md`、`docs/online-acceptance.md`。

## 技术栈

- 原生微信小程序：审核 / 案例 / 说明三页
- 微信云开发：Gateway 收单即返、Worker 每分钟串行消费、Admin 配置与预算
- 云数据库：`yanhe_meta` / `yanhe_jobs` / `yanhe_uploads` / `yanhe_cases`
- 火山方舟 Ark：`doubao-seed-2-1-lite-260915`，JSON Schema 严格输出
- 测试：vitest 离线单测 + mongodb-memory-server 真实事务集成测试

## 边界（必读）

- 50 例真实模型已跑一次（temperature=0）：召回 82.2%、案例检出 95.3%，但只有单次结果，不能当稳定区间；规则层 12.7% 召回是地板；
- 真实模型公网 H5 需 Render + ARK Key，仓库内有 `render.yaml` / `Dockerfile`；
- 云端案例需在云开发控制台创建 `yanhe_cases` 集合与 `owner + updatedAt` 索引；
- 官方案例为监管公开案例的案情改编，不是处罚决定书原文。

## 文档索引

- `docs/competition-matrix.md`：三项竞赛方向逐条对照
- `docs/qna.md`：22 个现场问答口径
- `docs/submission-copy.md`：报名表一句话 / 300 字 / 500 字
- `docs/law-registry.md`：法规登记、引用回验、降级
- `docs/cloud-cases.md`：云端案例数据模型与接口
- `docs/testing.md`：测试与冷启动复现
- `docs/roadmap.md`：五项能力状态与下一步



