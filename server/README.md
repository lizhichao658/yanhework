# 言合本地审核服务

需要 Node.js 20+、ffprobe。当前电脑已发现这两个程序。此服务默认仅绑定 `127.0.0.1:8009`，不向公网开放。

```powershell
cd '<仓库目录>'
npm.cmd run dev:service
```

没有模型 Key 时服务仍可启动，`GET /api/health` 会返回 `configured:false`。提交审核返回明确错误，由小程序生成“需人工核验”，不会返回虚构的模型结果。

## 普通方舟 API

用户目前持有 Agent Plan／Coding Plan 套餐 Key，不能用于当前小程序普通按量接口。真实联调需普通方舟按量 API Key。不要发送到聊天，不要写入小程序。

将 `server/.env.example` 复制为 `server/.env.local`（已有文件时保留并手动修改）。填写普通 API Key，确认 `ARK_KEY_TYPE=payg`。当前实现只启用已核验能力与价格的 `doubao-seed-2-1-lite-260915`，不自动改用 Pro。启动脚本只加载服务目录中的本地配置，不读取旧的项目根 `.env.local`。

普通 API 地址为 `https://ark.cn-beijing.volces.com/api/v3`。Agent Plan 的 `/api/plan/v3` 地址被显式拒绝，配置缺失时不会尝试从套餐取额度。

小程序“说明”页的服务地址填 `http://127.0.0.1:8009`，仅用于当前电脑开发工具。手机需可访问的服务端地址；正式部署需 HTTPS、访问控制与微信相应域名设置。非本机绑定要求独立访问口令 `YANHE_ACCESS_TOKEN`，不得使用模型 Key；小程序相应服务设置中填入该独立口令。

## 范围与限制

- 一次一份媒体，可附带文字；关联多文件的跨素材任务尚未实现。
- 文字最多 3000 字；图片最多 8 MB，JPG/PNG/WebP；音视频最多 20 MB、60 秒，MP3/WAV/AAC/M4A、MP4/MOV 等支持范围由真实内容校验。
- ffprobe 验证实际格式、可解码帧、尺寸、时长与音轨。其检验不是全片逐帧审核；剩余媒体内容仍需模型与人工核对。
- 模型输出结构、引用原句、建议编号与覆盖说明都经过服务端校验；失败、截断、空输出不会当成通过。
- 图片识字、语音转写和视觉描述采用豆包模型辅助提取，尚无独立 OCR/ASR 基准；模型位置提示不作为已核验的精确坐标/秒数。原件人工核验保留。
- 视频按 1 FPS 请求采样；有音轨但无法验证可解码时不会自动标为“无音轨”。仅真正没有音轨时可以不适用音频核验。
- 不自动编辑原图片、视频、音轨。文字稿修改不会替换原媒体。
- 输入媒体写入短时临时目录，校验后清理；模型接收上传内容，其保留规则以实际服务条款为准。服务器不在日志或预算记录中保存完整正文、媒体编码或模型 Key。

## 预算保护

默认总额上限 30 元、单请求并发、不自动重试。服务在调用前做保守预占：短文本 0.1 元，媒体 13 元；模型返回完整用量后，按 Lite 普通在线参考单价估算并释放多余占用。媒体预占按模型最大上下文的音频高价估算留量，不代表一次媒体必定花费 13 元。

无法确定用量、调用失败、进程中断时保留预占，防止错误地把未知费用当作零。预算日志位于忽略的 `server/runtime/budget.jsonl`；重启不会重置。核对控制台账单前不要删除日志重置额度。

当前参考每百万 token：非音频输入 0.8 元、音频输入 12 元、输出 2.7 元（2026-10-23 核验）。费用以控制台最新规则为准，本地预算记录不覆盖账户中其他调用或云资源费用。

## 验证

```powershell
npm.cmd test                 # 445 项离线单测：不联网、不连数据库、不调用付费 API
npm.cmd run test:integration # 10 项 MongoDB 集成测试：真实 mongod + 副本集事务
npm.cmd run law:check        # 26 条规则的 lawRef 是否已登记、是否引用已改号条款
node eval/run-eval.mjs --replay <dir>   # 回放评测，见 eval/README.md
```

离线单测使用本地媒体与合成模型响应，不发起真实付费调用。集成测试验证 `server/mongo-database.cjs`
适配器与 `createCloudStore` 的存储契约（并发抢单、结算幂等、超时恢复、事务回滚），需要本机
mongod 或由 `mongodb-memory-server-core` 首次运行时下载；网络受限时用
`MONGOMS_SYSTEM_BINARY` 指向本机 mongod。详见 `docs/testing.md`。

## 公开演示（H5）

`YANHE_PUBLIC_DEMO=1` 时，同一服务在根路径提供 `web/` 文字体验页，并开放两个限流接口：

- `GET /api/demo/health`：演示开关、今日剩余额度、IP 限额。
- `POST /api/demo/review`：文字 ≤1500 字，每日预算（默认 3 元）与单 IP 次数（默认 3）双重限制。

`/api/review`、`/api/chat` 不受影响，仍要求 `x-yanhe-token`。部署步骤、环境变量与安全边界见 `web/README.md`。

四类素材已在真实云端各跑通过一轮；C01 文字案例另有回放评测基线（召回 5/5，精确率 5/12）。两者都不是全量准确率基准，不能把单轮跑通当作全面验收。

## 云端案例库

`yanheGateway` 的 `cases.list/get/save/delete` 提供按 openid 隔离的案例同步；集合 `yanhe_cases` 需在云开发控制台手工创建并建 `owner + updatedAt` 索引。数据字段、限制与小程序同步行为见 `docs/cloud-cases.md`。


参考：[模型列表](https://docs.volcengine.com/docs/ark/model-list?lang=en)、[Chat API](https://docs.volcengine.com/docs/ark/chat-api?lang=zh&redirect=1)、[音频理解](https://docs.volcengine.com/docs/ark/audio-understanding?lang=en)、[价格](https://docs.volcengine.com/docs/ark/model-pricing?lang=en&redirect=1)、[Agent Plan 使用范围](https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=en)。





