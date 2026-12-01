# AIGC 标识与合规说明（言合）

本文件对照《人工智能生成合成内容标识办法》（2025-09-01 施行）说明本作品的标识实现、边界与待补项，供参赛材料与答辩引用。

## 1. 哪些内容是 AI 生成的

| 内容 | 是否 AI 生成 | 标识位置 |
| --- | --- | --- |
| 风险线索（findings） | 否（规则命中 + 模型提示，均要求引用原文） | 来源标签：规则 / AI |
| 人工待办（manualChecks） | 否（核验清单） | 无 |
| 改写建议（suggestions） | 是 | 结果页角标、导出段落注记 |
| 整稿改写（rewrittenText） | 是 | 结果页角标、导出段落注记 |
| 三平台稿（platforms） | 是 | 平台稿标题角标、导出段落注记 |
| 问问言合回答 | 是 | 对话区注明“仅供参考” |

## 2. 显式标识

- 小程序结果页：AI 来源建议、整稿改写、三平台稿均带「AI 生成」角标；顶部说明条给出模型与提示词版本。
- H5 演示页：同样角标；「参考法条」区注明“仅辅助解释风险，不构成法律意见”。
- 导出 Markdown / Word：改写建议与平台稿段落前有 `【AI 生成】` 与注记；报告末尾有完整标识说明。
- 导出 JSON：保留 `provider.aiGenerated`、`provider.aiMetadata`（method/provider/model/promptVersion/generatedAt），以及 `provider.model`、`provider.promptVersion`。

## 3. 隐式标识（元数据）

`provider.aiMetadata` 是应用层隐式标识：

```json
{
  "aiGenerated": true,
  "aiMetadata": {
    "method": "model-rewrite",
    "provider": "volcengine-ark",
    "model": "doubao-seed-2-1-lite-260915",
    "promptVersion": "audit-v2",
    "generatedAt": 1793000000000
  }
}
```

- 只在确实生成改写/平台稿时写入；仅返回风险线索时 `aiGenerated=false`、`aiMetadata=null`。
- 生成时间取会话 `updatedAt`，与 `provider.run`、`revision` 一起可追溯。
- 导出的 JSON 是完整会话，元数据随文件保存；Word/Markdown 头部同时写明生成方式。

## 4. 未做与边界

- 未在图片/视频文件内写入标准元数据（如 XMP），也未嵌入数字水印；本作品只处理文字素材，导出物是 JSON/Word/Markdown。
- 平台侧发布时的“AI 生成”勾选/标签由发布者完成，工具不能代替；说明页与导出注记均提示保留标识。
- 标识不等于内容合规：仍需人工逐条核验、平台规则复检与发布前确认。
- 引用法条只用于解释风险，不构成法律意见。

## 5. 参赛自检清单

- [ ] 结果页能看到「AI 生成」角标（改写、平台稿）
- [ ] 导出 JSON 含 `provider.aiMetadata`
- [ ] 导出 Word/Markdown 含 `【AI 生成】` 与生成方式
- [ ] 说明页含 AIGC 标识说明
- [ ] 演示视频中出现上述标识
- [ ] 材料中明确“标识不代表合规”

## 6. 相关代码

- `miniprogram/utils/review-workflow.js`：`attachProvider` 写入 `aiGenerated/aiMetadata`；`toMarkdown` 输出标识。
- `miniprogram/utils/report-content.js`：`buildSummary` 生成 Word/报告标识段。
- `miniprogram/pages/check/index.wxml`、`index.wxss`：角标与提示。
- `web/app.js`、`web/style.css`：H5 角标与参考法条区。
- `tests/review-workflow.test.js`、`tests/report-content.test.js`、`tests/miniprogram-flow.test.js`：标识测试。


