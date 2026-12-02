# H5 公网体验入口部署（Render）

目标：评委打开一个 HTTPS 链接就能提交文字、看到风险线索与参考法条，不需要加微信、不需要装开发者工具。

当前状态：页面与演示接口已在本机验收（`docs/screenshots/h5-shell.png`、`h5-result.png`）；**尚未部署公网**，缺一个仓库与一个普通按量 ARK Key。

## 1. 前置条件

- 一个 GitHub 或 Gitee 仓库（公开或私有均可；Render 需要能拉取）。
- 一个 Render 账号（免费实例即可）。
- 一个**普通按量**方舟 ARK Key（`ARK_KEY_TYPE=payg`）。Agent Plan / Coding Plan 套餐 Key 会被服务端拒绝。
- 本仓库已包含 `render.yaml`，Render 可一键按 Blueprint 创建。

## 2. 推仓库

在 `<仓库目录>`：

```powershell
git init
git add -A
git commit -m "yanhe: H5 demo + law context + cloud cases"
git branch -M main
git remote add origin https://github.com/<you>/yanhe.git
git push -u origin main
```

确认 `.env.local`、`node_modules`、`assets/audio` 没有进仓库（`.gitignore` 已覆盖；再 `git status` 检查一次）。

## 3. 在 Render 创建

1. Render Dashboard → **New** → **Blueprint** → 选仓库。
2. Render 读取 `render.yaml`，创建 `yanhe-demo` Web Service。
3. 在 Environment 里填 `ARK_API_KEY`（`sync: false` 会留空让你填）。
4. 其余变量已由 `render.yaml` 设好：
   - `YANHE_PUBLIC_DEMO=1`
   - `YANHE_DEMO_BUDGET_CNY=3`、`YANHE_DEMO_PER_IP=3`
   - `YANHE_TRUST_PROXY=1`、`YANHE_HOST=0.0.0.0`
   - `YANHE_ACCESS_TOKEN` 自动生成（只影响 `/api/review`，演示接口不需要）
5. Deploy，等健康检查通过。

## 4. 验证

```powershell
curl https://<service>.onrender.com/api/demo/health
# {"ok":true,"enabled":true,"configured":true,...}

curl -X POST https://<service>.onrender.com/api/demo/review `
  -H "Content-Type: application/json" `
  -d "{\"text\":\"本店剪纸为国家级非物质文化遗产，全市销量第一。\",\"scene\":\"feiyi\"}"
```

浏览器打开 `https://<service>.onrender.com/#sample`，应看到示例自动跑出结果、参考法条与「AI 生成」角标。

## 5. 成本与限制

- 演示接口每日预算默认 **3 元**，单 IP 每日 **3 次**，单次 1500 字；超限返回明确错误码。
- 纯文字一次约 0.008 元；3 元约可跑 300 余次，实际受单 IP 限制。
- Render 免费实例 15 分钟无请求会休眠，首次打开约 30–60 秒冷启动；答辩前先访问一次预热。
- 服务不保存原文；日志只记录状态码与耗时，不记录正文。
- Key 只放服务端环境变量，绝不进前端或仓库；泄露后立即在方舟控制台轮换。

## 6. 备选

- **微信体验版**：适合展示原生小程序完整四模态；需要把评委微信号加入体验成员，且每个版本要重新上传审核（体验版不需要发布审核）。
- **Docker**：仓库含 `Dockerfile`，可部署到 Railway / Fly.io / 自建服务器；启动命令 `node server/index.cjs`，暴露 8009。
- **Cloudflare Workers**：当前是 Node HTTP 服务，不能直接跑；需要改写为 Workers 入口，暂不建议。

## 7. 部署后要做

- 把公网 URL 写进 README、PPT 与演示视频；
- 用手机 4G/5G 各打开一次，确认 CORS、限流与错误文案；
- 截图存档到 `docs/screenshots/`，并在 `docs/roadmap.md` 第 1 项标记“已上线”。




## 8. 上线前 10 项检查（Render + 方舟）

1. 方舟控制台「模型激活」页：`doubao-seed-2-1-lite-260915` 已开通，普通按量计费；如看到 `SetLimitExceeded` / “安全体验模式”，先调整或关闭该上限，否则线上第一次真实审核就会 429。
2. Render 环境变量：`ARK_API_KEY`（sync: false）、`ARK_KEY_TYPE=payg`、`YANHE_PUBLIC_DEMO=1`、`YANHE_HOST=0.0.0.0`、`YANHE_ACCESS_TOKEN`（≥24 位，`/api/review` 用）、`YANHE_DEMO_BUDGET_CNY=3`、`YANHE_DEMO_PER_IP=3`、`YANHE_TRUST_PROXY=1`。
3. 健康检查：`GET /api/demo/health` 返回 `ok:true` 且 `configured:true`；`remainingCny` 接近 3。
4. 立刻做一次冒烟：`POST /api/demo/review` 传 50–100 字样例，确认 `findings` 非空、`model` 与 `promptVersion` 正确、耗时在 30–60 秒。
5. 打开首页：提交按钮、结果卡片、`参考法条`、`AI 生成` 角标、导出 JSON 均可见；手机 4G 再试一次。
6. 失败路径：临时把 Key 改错，确认页面显示“未配置/失败请人工核验”，而不是显示“未发现问题”。
7. 预算：`docs/` 的演示页写清“每日 3 元、单 IP 3 次”；用完显示 429 文案，不静默失败。
8. 隐私：页面边界说明与小程序说明页一致；不收集手机号、不保存原文到第三方；日志不打印 Key。
9. 回滚：保留上一版 Render deploy；改坏时一键回滚，并把 `docs/roadmap.md` 第 1 项改回“未上线”。
10. 证据：`node tools/check-deploy.mjs https://<your-app>.onrender.com` 全 PASS；截图存 `docs/screenshots/`；把 URL 写进 README、`docs/competition-evidence.md` 与报名表。

> 冷启动：Render 免费实例空闲后会休眠，首次请求可能 30–60 秒；演示前先打开一次预热。真实模型调用还受方舟账号额度约束，和 Render 无关。
