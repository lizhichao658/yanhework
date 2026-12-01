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

## 4. 上线前人工清单

- [ ] 仓库已推送，Render Blueprint 部署成功
- [ ] `ARK_API_KEY` 为普通按量 Key，且只在平台环境变量里
- [ ] 
ode tools/check-deploy.mjs <url>` 全 PASS
- [ ] 浏览器打开 `/#sample` 能看到线索、待办、参考法条、演示改写
- [ ] 离线演示四组样例正常：`npm run demo:check` 4/4（或解压离线包后依次点四个样例）
- [ ] 手机 4G/5G 打开同 URL，布局不溢出（可对照 `docs/screenshots/h5-mobile.png`）
- [ ] 额度与错误文案可见（连续提交到 429 为止，确认提示不吓人）
- [ ] 截图保存：首页、结果页、health JSON、check-deploy 输出
- [ ] 评审前一天访问一次，避免冷启动
- [ ] Key 若在聊天/截图/旧压缩包出现过，已在方舟控制台轮换

## 4.1 静态站（GitHub Pages）

离线演示与规则报告可先发静态站：`node tools/check-deploy.mjs https://<用户名>.github.io/<仓库名>/ --static`。会检查落地页、`/demo/`、`/eval/`，并跳过 CSP 与接口。

没有网络时用离线包：`npm run site:zip`，解压后双击 `index.html`；包内同样有演示、报告与 PDF。想直接看 C01 回放，打开 `demo/index.html?sample=0`，或跑 `npm run demo:check` 做四组冒烟。

## 5. 证据怎么留

```bash
curl -s https://<服务名>.onrender.com/api/demo/health | tee docs/evidence-health.json
node tools/check-deploy.mjs https://<服务名>.onrender.com | tee docs/evidence-deploy.txt
```

两条命令的输出直接进答辩材料；脚本退出码 0 才代表通过。不要用“页面能打开”代替接口验收。

## 6. 与小程序体验版的关系

H5 是评委无需登录的入口；小程序体验版用于展示真机交互（相机、录音、文件选择、云端案例同步）。两者共用同一套服务端与提示词，验收标准一致；体验版需要把评委微信号加入体验成员，见 `docs/deploy-h5.md` 的备选方案。


