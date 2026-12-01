# 评测执行手册（拿到 ARK Key 后照做）

目标：用同一套 50 例标注集，跑出可写进材料的准确率、召回率、漏检率与误报率，并与规则层基线对比。

## 0. 前置

- 普通按量方舟 Key（`payg`），不要用 Agent Plan / Coding Plan 套餐 Key。
- 在 `<仓库目录>\.env.local` 写入：
  ```
  ARK_API_KEY=...
  ARK_KEY_TYPE=payg
  ```
- 确认服务能启动：`node server/index.cjs`，另开终端 `curl http://127.0.0.1:8009/api/demo/health`。

## 1. 先估算，不花钱

```powershell
node eval/run-eval.mjs --estimate
node eval/run-eval.mjs --estimate --limit 12
```

当前估算：50 例约 **0.15 元**（每例预留 900 输入 + 800 输出 token，实际以账单为准）；12 例约 0.035 元。

## 2. 先跑冒烟（12 例，约 2 分钟）

```powershell
node eval/run-eval.mjs --base-url http://127.0.0.1:8009 --limit 12 --out eval/report-smoke.md
```

看三件事：

1. 有没有 `MODEL_NOT_CONFIGURED` / `AGENT_PLAN_KEY_NOT_SUPPORTED`（Key 类型或未加载）；
2. 有没有大量 `INVALID_AI_OUTPUT`（提示词/结构问题）；
3. 报告里的 `线索级召回 / 精确率 / 合规负例误报` 是否在合理区间。

## 3. 跑全量（50 例，约 6–10 分钟）

```powershell
node eval/run-eval.mjs --base-url http://127.0.0.1:8009 --gap 3000 --retries 3 --raw eval/raw/run1 --out eval/report-run1.md
```

- `--gap 3000`：每例间隔 3 秒；账号额度紧时调到 5000。
- `--retries 3`：遇到 429/5xx/超时自动退避重试（8s、16s、24s），仍失败才记入“错误”。
- `--resume eval/raw/run1`：只补跑缺失的用例，已成功的直接复用，避免重复花钱。
- `--raw` 保存每例完整响应，报告数字可离线复算。

若出现 `MODEL_RATE_LIMIT` 且响应里是 `SetLimitExceeded`，说明账号给该模型设了“安全体验模式”用量上限，不是脚本限流；到方舟控制台调整或关闭上限后再续跑。重复性观察见 `docs/eval-repeatability.md`：同 37 例子集两次召回 80.8% vs 90.4%，案例检出均 94.6%。

## 4. 与基线对比

| 口径 | 规则层（--rules） | C01 回放 | 真实模型（50 例，temp=0，单次） |
| --- | --- | --- | --- |
| 线索召回 | 15/118 = 12.7% | 5/5 = 100% | 97/118 = 82.2% |
| 线索精确率 | 15/19 = 78.9% | 6/12 = 50.0% | 81/106 = 76.4% |
| 案例检出 | 13/43 = 30.2% | 1/1 | 41/43 = 95.3% |
| 合规负例误报 | 0/7 = 0% | — | 0/7 = 0% |

写材料时明确：

- 规则层是“地板”，不是竞品对比；
- C01 是团队构造案例，不能代表总体；
- 官方案例目前是“案情改编”，下一版换处罚决定书原文并补文号。

## 5. 失败处理

| 错误码 | 处理 |
| --- | --- |
| `MODEL_NOT_CONFIGURED` | `.env.local` 没被读到；确认文件在仓库根目录、无 BOM |
| `AGENT_PLAN_KEY_NOT_SUPPORTED` | 换普通按量 Key |
| `MODEL_RATE_LIMIT` | 调大脚本里的 1.2 秒间隔，或减少并发 |
| `INVALID_AI_OUTPUT` | 看 `eval/report-*.json` 的原始返回；多半是模型没按 JSON Schema 输出 |
| 大量 `LAW_CITATION_REVIEW` | 说明模型引用了未登记/未检索条款，引用回验生效；这不是脚本错误 |

## 6. 记录与归档

- 报告：`eval/report-v1.md` + `eval/report-v1.json`；
- 截图：结果页含“参考法条”与「AI 生成」角标；
- 账单：方舟控制台导出当日用量，写进材料“成本”一节；
- 更新 `docs/roadmap.md` 第 2 项，把“待跑”改成实测数字。

## 7. 复现命令（写进 README/PPT）

```powershell
npm test
npm run test:integration
npm run law:check
node eval/run-eval.mjs --validate
node eval/run-eval.mjs --rules --out eval/report-rules.md
node eval/run-eval.mjs --base-url http://127.0.0.1:8009 --out eval/report-v1.md
```




