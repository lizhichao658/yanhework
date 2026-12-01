# 发布前自检报告

- 生成时间：2026/12/1 23:12:18（UTC+8）
- 生成时 HEAD（不含报告自身提交）：`bfbc380`
- 环境：win32 / Node v24.21.0
- 浏览器：Google Chrome 158.0.8127.37
- 结论：**全部通过**

## 检查项

| 检查 | 结果 |
| --- | --- |
| demo:check | PASS |
| 静态站三入口 | PASS |
| 法规引用 | PASS |
| 文档链接与命令 | PASS |
| 文档数字一致性 | PASS |
| 评测集校验 | PASS |

## 复现

```bash
npm run preflight              # 含离线演示四组样例（需浏览器）
npm run preflight -- --skip-browser
```

说明：离线演示与静态站检查不调用模型、不联网；静态站为临时本地 HTTP 服务，检查完即关闭。


