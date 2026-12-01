# 公网部署验收清单

用于 Render/自建服务部署后、或评审前一天自检。脚本：`tools/check-deploy.mjs`；一条命令给出 PASS/FAIL，任一 FAIL 退出码为 1。

## 1. 一条命令

```bash
node tools/check-deploy.mjs https://<服务名>.onrender.com
```

本地演练（不花钱、不调模型）：

```bash
node tools/preview-demo.cjs 8013
node tools/check-deploy.mjs http://127.0.0.1:8013
```

只看页面与健康接口、不触发真实审核：

```bash
node tools/check-deploy.mjs https://<服务名>.onrender.com --skip-review
```

## 2. 检查项

| 检查 | 通过标准 | 常见失败 |
|---|---|---|
| 首页可访问 | HTTP 200，页面含“言合”“提交检查” | 502、空白页、构建产物缺失 |
| CSP 响应头 | 含 `default-src` | 反向代理剥离响应头 |
| 健康接口 | `ok:true`、`enabled:true` | 服务未起、路由未注册 |
| 公开演示 | `enabled=true` | 未设 `YANHE_PUBLIC_DEMO=1` |
| 额度配置 | `perIp≥1`、`dailyBudgetCny≥0` | 环境变量拼写错误 |
| 演示审核 | `findings` 非空、`coverage` 合法、`model` 为豆包 | 503 未配 Key、429 额度用尽、超时 |
| 响应时间 | 单次审核 < 60 秒（脚本超时默认 60 秒） | 冷启动、模型排队 |

## 3. 常见状态码

- `503 MODEL_NOT_CONFIGURED`：没有 `ARK_API_KEY`，或 Key 类型不是普通按量（套餐 Key 会被服务端拒绝）。
- `429`：当日 3 元额度或单 IP 3 次用完；次日重置，或临时调 `YANHE_DEMO_BUDGET_CNY` / `YANHE_DEMO_PER_IP`。
- `502/504`：Render 冷启动（免费实例 15 分钟休眠），等 30–60 秒重试；仍失败看平台日志。
- 页面能开但提交报“演示服务未连接”：健康接口失败或 `YANHE_PUBLIC_DEMO` 未开。

## 4. 发布包自检（不部署也能验）

拿到评审发布包后，在仓库里跑：

```bash
npm run release:verify -- <发布包目录>
```

检查 `SHA256SUMS.txt` 逐文件哈希、`RELEASE.json` 与清单一致、`git bundle` HEAD 一致、静态站 zip 四入口、`发布前自检报告` 结论为“全部通过”；任一不一致退出码 1。评审当天也可先跑 `npm run preflight`，再跑 `npm run release:verify -- release`。


