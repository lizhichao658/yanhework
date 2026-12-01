# 言合 · 离线评审演示

给评审现场准备的单页演示：不联网、不调用模型、不需要 Key。打开 `index.html` 即可看到三组内置样例的完整结果形态（风险线索、人工待办、参考法条、演示改写与三平台稿）。

## 打开方式

- 双击 `打开离线演示.cmd`（推荐），或
- 直接用浏览器打开本目录的 `index.html`。

页面顶部的「离线演示」条会提示结果来源；样例之外的内容会匹配最接近的一组演示结果，不会上传。

## 它展示什么

- 本地规则 26 条 / 11 类命中的线索与规则依据；
- 人工待办、参考法条（条款 / 版本 / 生效日期 / 来源链接）；
- 演示改写与三平台稿，以及「演示改写 / 演示稿」标注（不是模型实时输出）；
- 导出完整 JSON 的交互。

## 它不证明什么

- 不证明真实模型准确率，也不替代在线 H5 / 小程序；
- 内置结果由 `build-fixtures.mjs` 用本地规则与演示模板生成，页面已如实标注；
- 真实评测见 `eval/README.md` 与 `docs/eval-gaps.md`。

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

GitHub Pages 不能设置自定义响应头，所以 `--static` 会跳过 CSP 与接口检查，但会检查落地页、`demo/` 与 `eval/` 三个入口。这是“离线演示”的公网入口，不调用模型；真实模型入口仍需 Render + ARK Key。

没有网络或不想开 Pages 时，可以打包成离线 zip：

```bash
npm run site:zip
# docs/言合-评审材料-静态站.zip，解压后双击 index.html
```

## 重新生成

```bash
node demo/build-fixtures.mjs
```

修改样例文案后重跑即可更新 `fixtures.js`；`app.js` / `style.css` 与在线 H5 同源，离线差异只在 `demo-shim.js` 与角标文案。
