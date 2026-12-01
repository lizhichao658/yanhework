# 推到远端并部署 H5

本目录已经是本地 Git 仓库（`main` 分支），`.env.local`、`node_modules/`、构建产物都已忽略。目的：让你把代码推到一个公开仓库，再用 Render 免费实例起一个可访问的 H5 演示。

## 1. 建远端仓库并推送

在 Gitee 或 GitHub 新建一个**公开**仓库（不要勾选自动生成 README），然后：

```bash
git remote add origin https://gitee.com/<你的账号>/yanhe.git
git push -u origin main
```

如果只用 GitHub：

```bash
git remote add origin https://github.com/<你的账号>/yanhe.git
git push -u origin main
```

当前提交：`git log -1 --oneline` 查看。

## 2. Render 部署

> 只想给评委一个不花钱、不联网的入口：先看第 2.3 节的离线演示，再决定是否部署真实模型。

### 2.1 生成移交发布包（本地，无需账号）

```bash
npm run release:build -- --out <输出目录>
```

输出：`yanhe-repo.bundle`（完整 Git 历史）、`言合-评审材料-静态站.zip`（离线演示+规则报告+PDF）、`言合-能力边界与评测说明.pdf`、`SHA256SUMS.txt`、`RELEASE.json`、`README-移交说明.md`。把整个目录拷给队友或上传网盘即可，对方用 `git clone yanhe-repo.bundle` 就能复现。

发布前会自动跑一次离线演示冒烟：用本机 Chrome/Edge 打开四组样例（`sample=0..3`），检查场景、线索数与回放角标，4/4 通过才继续打包。没有浏览器或 CI 环境加 `--skip-demo` 跳过。更完整的发布前检查用 `npm run preflight`（见 `docs/ci.md`）。打包结尾会自动跑 `release:verify`，哈希/HEAD/zip/报告任一不一致都会中止。

拿到发布包的人可以一条命令核对“没被改过”：

```bash
npm run release:verify -- <发布包目录>
```

它会检查 `SHA256SUMS.txt` 逐文件哈希、`RELEASE.json` 与清单一致、`git bundle` 可验证且 HEAD 一致、静态站 zip 的四入口齐全、`发布前自检报告` 结论为“全部通过”。任何一项不一致都会退出码 1。

### 2.2 Render 真实模型部署（需要 ARK Key）

1. 注册 Render，选 **New → Blueprint**，连接刚推的仓库；
2. Render 会读取 `render.yaml`：`npm ci --omit=dev`、`node server/index.cjs`、健康检查 `/api/demo/health`；
3. 在 Environment 里填 `ARK_API_KEY`（普通按量 Key，不能是套餐 Key）；`ARK_KEY_TYPE=payg` 已写好；
4. 首次部署后打开 `https://<服务名>.onrender.com/`，右上角应显示“今日剩余额度约 ¥3.00 · 每 IP 3 次”；
5. 打开 `/#sample` 可直接跑一条非遗样例；
6. 用 `curl https://<服务名>.onrender.com/api/demo/health` 验证，返回 `{"ok":true,...}` 即成功。

免费实例 15 分钟无访问会休眠，冷启动约 30–60 秒；评审前一天先访问一次唤醒。

### 2.3 只发布离线演示（GitHub Pages，无需 Key）

如果暂时没有 ARK Key、也不想开 Render，可以先把 `demo/` 发成公开静态页：

1. 仓库推到 GitHub；
2. **Settings → Pages → Source** 选 **GitHub Actions**；
3. 推送 `main`（或手动跑 `pages` workflow），地址为 `https://<用户名>.github.io/<仓库名>/`，下面有 `/demo/`（离线演示）与 `/eval/`（规则层评测报告）；
4. 验收：`node tools/check-deploy.mjs https://<用户名>.github.io/<仓库名>/ --static`；
5. 没网/没账号时：`npm run site:zip` 生成 `docs/言合-评审材料-静态站.zip`，解压双击 `index.html` 即可。

这个入口只展示内置样例，页面明确标注“离线演示”，不调用模型；真实模型入口仍走 Render。GitHub Pages 不支持自定义响应头，静态检查会跳过 CSP 与接口。
## 3. 没有远端账号时

仓库里带了一个 `docs/yanhe-repo.bundle`（Git bundle），可以离线复制到另一台机器再推：

```bash
git clone docs/yanhe-repo.bundle yanhe
cd yanhe
git remote add origin https://gitee.com/<你的账号>/yanhe.git
git push -u origin main
```

也可以直接把整个目录压缩上传到支持 Git 导入的平台（Gitee/GitHub 都支持导入已有仓库，但 bundle 更稳）。

## 4. 安全与轮换

- `.env.local`、`ARK_API_KEY` 不入库；仓库里只有 `.env.local.example`；
- 若 Key 曾出现在聊天、截图或旧压缩包中，部署前在方舟控制台轮换一次；
- 公网演示默认每天 3 元、单 IP 3 次、单次 1500 字；额度用完接口返回 429；
- 需要限制访问时设 `YANHE_ACCESS_TOKEN`，但公开演示页走 `/api/demo/*`，不要求口令。

## 5. 部署后自检

```bash
curl -s https://<服务名>.onrender.com/api/demo/health
curl -s -X POST https://<服务名>.onrender.com/api/demo/review \
  -H "content-type: application/json" \
  -d '{"text":"本店剪纸为国家级非物质文化遗产，全市销量第一。","scene":"feiyi"}'
```

第二条会真实调用方舟并产生约 0.008 元费用；返回 `ok:true` 且 `result.findings` 非空即打通。完整边界见 `docs/capability-boundary.md`，成本见 `docs/eval-runbook.md`。







