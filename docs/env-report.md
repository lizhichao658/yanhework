# 言合 · 环境核查报告

> **历史文档（2026-10-18）**：记录的是早期 uni-app 方案的初始化环境。当前实现已改为原生微信小程序 + 云开发 + 火山方舟豆包，测试数与运行方式以 `docs/testing.md` 为准；本页仅作过程留痕，不再代表现状。

- 核查日期：2026-10-18
- 项目目录：<历史项目目录>
- 执行方式：当前 Codex 会话禁止创建新进程，因此 npm / git / H5 启动需在用户终端执行；核心模块已用 Node 内置模块校验。

## 运行时与工具

| 项目 | 状态 | 记录 |
|---|---|---|
| Node.js | 已确认 | v24.21.0 |
| npm | 已确认 | 11.19.0；PowerShell 执行策略阻止 npm.ps1，暂用 `npm.cmd` |
| Git | 已确认 | git version 2.55.0.windows.2 |
| PowerShell 7 | 已安装，待最终确认 | `%LOCALAPPDATA%\Programs\PowerShell\7\pwsh.exe`；PATH 需重开终端后验证 |
| npm registry | 待验证 | 需要执行 `npm.cmd ping`；若失败切换到 `https://registry.npmmirror.com` |
| 微信开发者工具 | 待验证 | 需安装并确认可导入 `dist/build/mp-weixin` |
| 腾讯云 CloudBase | 待验证 | 需确认账号、环境和云函数部署权限 |
| DeepSeek 余额 | 待验证 | 不在此文件中记录 Key 或余额明细 |

## 依赖版本决议（2026-10-18）

- npm 的 `@dcloudio/*` `latest` 标签指向 Vue 2，直接安装会报 ERESOLVE。
- 已统一锁定 Vue 3 稳定版：`3.0.0-5020620260917001`。
- `vite` 锁定 `5.2.8`，`vue` 锁定 `3.4.21`，`@dcloudio/types` 锁定 `3.4.31`。

## 已完成的初始化

- 已创建 `.gitignore`，并将 `.env.local` 纳入忽略规则。
- 已创建 `.env.local.example`，不包含真实 Key。
- 已创建本地 `.env.local` 占位文件，当前值为测试占位符；正式运行前由负责人替换。
- `.git` 已初始化；尚未完成首次提交（当前会话无法创建新进程，git 命令需在用户终端执行）。

## 已完成的代码任务

- Task 1：uni-app 骨架文件已写入；依赖已安装，H5 已验证可启动。
- Task 2：`src/core/dictionary.json` 已写入 26 条种子词条，覆盖 11 个类目。
- Task 2：`src/core/dictionary-schema.js` 已实现词库校验。
- Task 3：`src/core/rule-engine.js` 已实现确定性检测、区间去重、场景过滤、`violationId` 与风险统计。
- Task 4：已加入 `MAX_INPUT_LENGTH = 3000`、营销性判定与输入边界测试。
- Task 5：首页已接入场景选择、示例、长度拦截与本地检测。
- Task 6：已实现原文高亮与违规清单组件。
- 4 个测试文件、41 个用例已通过 Vitest 1.6.0（等价内联配置）运行，失败 0、跳过 0。
- H5 开发服务器已验证可启动：`http://127.0.0.1:5173/`，Vite 首页与相关模块均返回 200。

## 测试配置修复（2026-10-18）

- 新增 `vitest.config.js`，固定 `environment: "node"` 与 `include: ["tests/**/*.test.js"]`。
- 原因：Vitest 默认加载 `vite.config.js`，其中 uni 插件会触发 `Failed to resolve vue/compiler-sfc`。
- 修复后 Vitest 不再加载 uni / Vue 插件；配置模块已单独导入校验。
- 运行结果：4 个测试文件、41 个用例，41 通过、0 失败、0 跳过。
- 说明：Codex 会话禁止创建新进程，因此以 Vitest 程序化 API 加等价内联配置执行；请在用户终端复跑 `npm.cmd test` 做最终确认。

## 待办

1. 在用户终端执行 `npm.cmd test`，确认修复后的官方命令全部通过；
2. 执行 `git branch -M main`；
3. 执行 `git add .` 后确认 `git status --porcelain` 中没有 `.env.local`；
4. 完成首次提交；
5. 执行 `npm.cmd run dev:h5`，复验首页检测与高亮；
6. 进入 Task 7：前端 API 层（超时、重试、错误码）。

## 安全说明

- 不在本报告、聊天或截图中记录真实 API Key。
- `.env.local` 已被 `.gitignore` 忽略；提交前仍应执行密钥扫描。
- 之前出现过的 DeepSeek Key 应按计划轮换，旧 Key 不继续使用。



