# 言合 · 离线评审演示

给评审现场准备的单页演示：不联网、不调用模型、不需要 Key。打开 `index.html` 即可看到四组内置样例的完整结果形态（风险线索、人工待办、参考法条、改写建议与三平台稿）。

四组样例：

- **C01 真实模型回放**：2026-11-10 真实云端结果（豆包 `doubao-seed-2-1-lite-260915` / `audit-v2`），5 条语义线索 + 7 条规则线索、22 项待办，页面标「真实模型回放 / 模型回放改写 / 模型回放稿」。其中 4 条规则线索是事实资料里“非遗”正常引用的误报，保留以展示规则与模型的差异。
- 非遗剪纸、老字号糕点、地方农产品：本地规则 26 条 / 11 类实时计算，标「离线演示 / 演示改写 / 演示稿」。

## 打开方式

- 双击 `打开离线演示.cmd`（推荐），或
- 直接用浏览器打开本目录的 `index.html`；
- 想直接看 C01 真实模型回放：打开 `index.html?sample=0`（`sample=1/2/3` 分别是非遗剪纸、老字号糕点、地方农产品）。

页面顶部的「离线演示」条会提示结果来源；样例之外的内容会匹配最接近的一组演示结果，不会上传。

## 它展示什么

- 真实模型回放的语义线索、风险等级、引用原文与改写建议；
- 本地规则命中的线索与规则依据；
- 人工待办、参考法条（条款 / 版本 / 生效日期 / 来源链接）；
- 改写与三平台稿，以及对应的「真实模型回放 / 演示」标注；
- 导出完整 JSON 的交互。

## 它不证明什么

- 不证明真实模型准确率，也不替代在线 H5 / 小程序；
- C01 回放是 2026-11-10 的一次真实结果，不是 50 例评测；规则引用已按 2025 修订后的登记表校正，模型原文未改写；
- 另外三组由 `build-fixtures.mjs` 用本地规则与演示模板生成；
- 真实评测见 `eval/README.md` 与 `docs/eval-gaps.md`。

## 重新生成

```bash
node demo/build-fixtures.mjs
```

C01 回放夹具来自比赛材料里的 `C01-run.json`（不在本仓库）：

```bash
node demo/import-c01.mjs <C01-run.json 路径>
node demo/build-fixtures.mjs
```

`import-c01.mjs` 只做字段映射与当前词库 `lawRef` 校正，不调用模型；生成后的 `demo/fixtures/c01.json` 随仓库提交。

## 发布成公开链接（GitHub Pages）

仓库推到 GitHub 后，在 **Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**，再推一次 `main`（或手动跑 `pages` workflow）。发布的是 `tools/build-site.mjs` 组装的评审站：

```
https://<用户名>.github.io/<仓库名>/          # 落地页
https://<用户名>.github.io/<仓库名>/demo/     # 本页
https://<用户名>.github.io/<仓库名>/eval/     # 规则层评测报告
```

发布后可用静态检查确认：

```bash
node tools/check-deploy.mjs https://<用户名>.github.io/<仓库名>/ --static
```
