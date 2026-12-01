# 言合标题字体

`yanhe-ink-serif.woff` 是由 Google Fonts 官方仓库的 Noto Serif SC 可变字体制作的固定标题子集，固定字重600。派生字体更名为 Yanhe Ink Serif；原字体版权与完整 SIL Open Font License 1.1 随 `OFL-NotoSerifSC.txt` 保留，原始字体的版权/许可元数据也留在字库中。

`miniprogram/styles/ink-font.wxss` 以 Data URL 内嵌同一份 WOFF，无需外部字体域名、启动下载或网络请求。根样式导入该文件后，仅对固定的首页、案例页、说明页大标题及“言合”品牌使用 `.ink-heading`。用户输入、动态案例标题、审核正文保持系统无衬线字体。

优先用 WOFF，是为减少旧版 iOS 的 WOFF2 兼容风险。若终端不支持字体解码或内嵌字体，回退到系统宋体/衬线，不阻塞输入或审核；仍需在开发者工具及目标手机上目视确认。子集未包含的新增标题文字也会回退，更新标题时应重新构建，而不能将此字体用于任意长文。

依据：

- Google Fonts 官方字体及许可：https://github.com/google/fonts/tree/main/ofl/notoserifsc
- 微信官方 API typings 的 `LoadFontFaceOption.source` 明确支持 HTTPS 或 Data URL：https://github.com/wechat-miniprogram/api-typings/blob/master/types/wx/lib.wx.api.d.ts
- 腾讯官方字体文档及格式兼容说明：https://intl.cloud.tencent.com/zh/document/product/1219/57757

本包未使用、复制或分发 Windows 的商业字体。字体转换及代码由 AI 辅助完成；来源、哈希、字集和大小见 `font-manifest.json`。
