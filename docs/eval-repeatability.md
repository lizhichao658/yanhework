# 真实模型评测的重复性观察（2026-12-02）

## 为什么单独记一页

50 例基线是 **temperature=0 的单次运行**。为了判断它是否稳定，2026-12-02 凌晨又跑了一次；第二次跑到第 37 例时账号触发方舟的用量上限，模型服务被暂停：

```json
{"error":{"code":"SetLimitExceeded","message":"Your account ... has reached the set usage limit for the [doubao-seed-2-1-lite] model, and the model service has been paused. ... adjust or close the \"Safe Experience Mode\"."}}
```

所以第二次只有 37 例有效。把这 37 例单独拿出来，和第一次同一批 37 例回放对比，得到一组可比较的重复性数据。

## 同一 37 例子集，两次运行

| 指标 | 第一次（50 例中的这 37 例） | 第二次（37 例） |
| --- | --- | --- |
| 线索召回 | 84/104 = 80.8% | 94/104 = 90.4% |
| 线索精确率 | 69/92 = 75.0% | 78/103 = 75.7% |
| 案例检出 | 35/37 = 94.6% | 35/37 = 94.6% |
| 按案去重 | 34/36 = 94.4% | 34/36 = 94.4% |

两次的模型、提示词、匹配口径、`temperature=0` 都相同。

## 结论

- **案例级检出稳定**：两次都是 94.6%（去重 94.4%），说明“这个案例有没有被发现问题”比“具体命中几条”稳定。
- **精确率稳定**：75.0% vs 75.7%，约 25 条误报，主要是规则对“非遗/国家级”等正常引用的误报和模型多给的提示。
- **召回波动明显**：80.8% vs 90.4%，差 9.6 个百分点。即使 `temperature=0`，模型返回的线索条数与措辞仍会变，单次召回不能当作稳定值。
- 对外应写区间或“多次运行的中位数”，并注明运行次数；只写 82.2% 会高估确定性。

## 账号层面的问题（影响线上演示）

`SetLimitExceeded` 是账号为模型设置的用量上限，不是代码限流。需要到火山方舟控制台的「模型激活 / 安全体验模式」里调整或关闭上限，否则：

- 评测无法完整重跑；
- Render 上的真实模型 H5 在额度用完后也会返回 503/429，评委看到的是“模型未配置/额度用完”，而不是产品能力。

## 复现命令

```bash
# 第一次 50 例（原始响应已在 eval/raw/live-50-t0/）
node eval/run-eval.mjs --replay eval/replay/live-50-t0 --out eval/report-live-50-t0.md

# 第二次只跑到 37 例，失败例可用 --resume 续跑（额度恢复后）
node eval/run-eval.mjs --base-url http://127.0.0.1:8021 \
  --resume eval/raw/live-50-t0-run2 --gap 5000 --retries 3 \
  --out eval/report-live-50-t0-run2.md

# 同 37 例对比
node eval/run-eval.mjs --replay eval/replay/live-50-t0 --only C01,C02,... --out eval/report-live-50-t0-subset37.md
```

第二次的 37 份原始响应在 `eval/raw/live-50-t0-run2/`；第一次的 50 份在 `eval/raw/live-50-t0/`。两组都未提交密钥，模型名与提示词版本在报告头。

> 2026-12-02 10:07 复测：单 token 请求仍返回 429 SetLimitExceeded（账号 2133136407，doubao-seed-2-1-lite 被暂停）。需在方舟控制台「模型激活」页调整或关闭安全体验模式后再续跑；这不是本仓库脚本的限流。

