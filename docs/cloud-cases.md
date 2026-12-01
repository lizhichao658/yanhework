# 云端案例库（多用户）

本机 `wx.storage` 仍是离线缓存；`yanhe_cases` 集合是按 openid 隔离的云端主库，换设备登录同一微信账号可以拉取。

## 数据模型

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `_id` | string | `owner + "__" + caseId`，由云函数生成 |
| `schemaVersion` | number | 当前为 1 |
| `owner` | string | 云函数从 `getWXContext().OPENID` 取得，不信客户端 |
| `caseId` | string | 审核会话 id（`review-<时间戳>-<hash>`） |
| `title` | string | 原始文案前 80 字或素材名 |
| `scene` | string | `laozihao` / `feiyi` / `other` |
| `modality` | string | `text` / `image` / `audio` / `video` |
| `revision` | number | 会话版本号 |
| `pendingCount` | number | 待人工核验数量 |
| `findingCount` | number | 线索数量 |
| `session` | object | 完整会话（已剥离 `data`/`base64`） |
| `createdAt` / `updatedAt` | number | 毫秒时间戳 |
| `deletedAt` | number \| null | 软删除标记 |

- 单条限制 50 条、单条会话序列化后 ≤ 200 KB。
- 列表只返回摘要；打开某条时才取完整会话，避免一次拉取全部正文。
- 删除为软删除（`deletedAt`），列表与读取都会过滤，便于审计与恢复。
- 会话里的 `data`、`base64` 在服务端再次剥离，防止把图片二进制塞进文档。

## 云函数接口

全部走 `yanheGateway`，`action` 前缀 `cases.`：

```js
{ action: 'cases.list', limit: 30 }
{ action: 'cases.get', caseId }
{ action: 'cases.save', session }
{ action: 'cases.delete', caseId }
```

- 身份由云函数上下文决定；未在 `YANHE_ALLOWED_OPENIDS` 的账号会被拒绝。
- 案例操作不触发模型、不占用审核预算、不需要 Worker 就绪。
- 保存是幂等 upsert：同一 `caseId` 覆盖内容但保留 `createdAt`。

## 控制台配置

1. 在云开发数据库新建集合 `yanhe_cases`，权限设为“仅管理端可读写”（客户端只经云函数）。
2. 建索引：`owner` 升序 + `updatedAt` 降序（列表查询与排序）。
3. 无需新增云函数，Gateway 已包含路由；更新 `yanheGateway` 代码后生效。

## 小程序行为

- 案例页 `onShow` 拉取 `cases.list`，只对云端更新的条目调用 `cases.get`，合并进本机缓存（最近 30 条）。
- 保存案例：先写本机，再异步 `cases.save`；失败只把提示改为“云端待同步”，不阻断本机保存。
- 删除案例：先删本机，再异步 `cases.delete`；失败提示“云端删除未完成”。
- 未启用云开发或接口失败时，页面继续显示本机缓存，不出现空白页。

## 已知边界

- 本机缓存 30 条、云端 50 条；超过 30 条时本机只保留最近 30 条，云端仍在。
- 两个设备同时修改同一案例时按 `updatedAt` 后写覆盖，没有字段级合并。
- 原媒体文件不随案例长期保存，导出报告仍需保留原文件。
- 集合与索引需要在云开发控制台手工创建，代码不会自动建集合。

## 复现命令

```powershell
npm.cmd test
npm.cmd run test:integration
```


