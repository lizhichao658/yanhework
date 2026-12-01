# 言合 H5 文字体验版

这是言合的公开演示入口：一个不依赖微信客户端的网页，调用同一套 `server/` 审核服务，展示规则命中、模型线索、人工待办、平台稿与 AIGC 标识。

它只做文字检查（单次 ≤1500 字），不代替小程序里的图片、音频、视频与人工确认流程。

## 界面预览

![H5 首屏](../docs/screenshots/h5-shell.png)

![H5 结果页](../docs/screenshots/h5-result.png)

界面预览可用假数据复现，不花钱：

```powershell
node tools/preview-demo.cjs 8013
# 打开 http://127.0.0.1:8013/#sample
```

## 本地运行

```powershell
cd <仓库目录>
Copy-Item .env.local.example .env.local
# 编辑 .env.local：填入普通按量 ARK_API_KEY，并设置 ARK_KEY_TYPE=payg
# 追加：YANHE_PUBLIC_DEMO=1
npm run demo
# 打开 http://127.0.0.1:8009
```

没有 Key 时页面仍可打开，但提交会明确提示“公开演示暂未接入模型”，不会伪造结果。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `ARK_API_KEY` | 是 | 火山方舟普通按量 API Key（不能是 Agent Plan） |
| `ARK_KEY_TYPE` | 是 | 固定 `payg` |
| `YANHE_PUBLIC_DEMO` | 公开演示 | `1` 开启 `/api/demo/*` 与静态页 |
| `YANHE_DEMO_BUDGET_CNY` | 否 | 每日演示预算，默认 3，上限 30 |
| `YANHE_DEMO_PER_IP` | 否 | 每个 IP 每日次数，默认 3，范围 1–50 |
| `YANHE_DEMO_ORIGIN` | 否 | 额外允许的前端来源（默认同源与 localhost） |
| `YANHE_HOST` | 公网部署 | 容器内填 `0.0.0.0` |
| `YANHE_ACCESS_TOKEN` | 公网部署 | ≥24 位随机串，保护 `/api/review`；演示接口不需要它 |
| `YANHE_TRUST_PROXY` | 否 | 部署在反向代理后填 `1`，用 `X-Forwarded-For` 做单 IP 限额 |
| `REVIEW_BUDGET_CNY` | 否 | 总预算账本上限，默认 30 |

## 部署到 Render（示例）

1. 把本目录（不含 `node_modules`）推到 GitHub/Gitee。
2. Render → New → Web Service，Runtime 选 Node。
3. Build Command：`npm ci`；Start Command：`npm start`。
4. 环境变量按上表填写，`YANHE_HOST=0.0.0.0`、`YANHE_TRUST_PROXY=1`、`YANHE_PUBLIC_DEMO=1`。
5. 健康检查路径填 `/api/demo/health`。
6. 部署后打开根路径，确认额度条显示“今日剩余额度约 ¥3.00”。

Render 免费实例会休眠，首次打开可能等待几十秒；演示额度与 IP 计数存在内存里，重启会重置。若担心这一点，把 `YANHE_DEMO_BUDGET_CNY` 设小，并在方舟控制台设置用量告警。

## 安全边界

- 模型 Key 只在服务端；前端代码与静态资源不含任何密钥。
- `/api/review`、`/api/chat` 仍要求 `x-yanhe-token`；只有 `/api/demo/review` 对公众开放，且有每日预算、单 IP 次数、单并发与 1500 字限制。
- 页面带 CSP（仅允许同源脚本/样式），输出一律用 `textContent` 渲染，不拼 HTML。
- 不保存原文；预算账本只记录金额与状态，不记录文案内容。
- 演示不是法律意见，页脚与结果区都保留边界说明。

## 自检

```powershell
npm test                                  # 离线单测 + 演示接口/静态页测试
$env:MONGOMS_SYSTEM_BINARY='C:\path\to\mongod.exe'
npm run test:integration                  # 真实 mongod 存储集成测试
curl http://127.0.0.1:8009/api/demo/health
```

预期：`/api/demo/health` 返回 `enabled: true`、`remainingCny` 与 `perIp`；提交示例文案后返回 `result.findings` 和 `demo.remainingCny`。

