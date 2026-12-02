# 法规引用登记表（laws.json）

规则库的每条 `lawRef` 都对应一条可核对的法规条款。登记表解决三个问题：

1. **引用的条款是否存在**：法规名称、条号、项号逐条登记。
2. **引用的是不是当前版本**：记录版本与生效日期，改号条款显式标注。
3. **两份词库是否一致**：小程序端 `miniprogram/utils/dictionary.js` 与源词库 `src/core/dictionary.json` 的版本、`lawRef` 必须一致。

## 使用

```powershell
npm run law:check
```

输出每条规则的引用与核对结果；发现未登记、已改号、两份词库不一致时以非零退出。测试中也有同名断言（`tests/law-registry.test.js`）。

## 结构

- `laws[]`：法规元数据，含 `name`、`short`、`version`、`effectiveDate`、`sourceUrl`；`supersededArticles` 标注已改号条款。
- `articles[]`：条款正文。`textType: "exact"` 为逐字摘录；`"summary"` 为要点转述（平台规则与部分行政法规），不冒充原文。
- `refs{}`：`lawRef` 字符串到条款的映射，支持一条引用跨多部法规（如广告法第十三条 + 商标法第五十七条）。
- `deprecatedRefs{}`：已知的旧引用，解析时直接报错并给出替代条款。

## 本轮修正的 3 处过期引用

| 规则 | 旧引用 | 现引用 | 原因 |
| --- | --- | --- | --- |
| `DAT-001` 销量第一 | 反不正当竞争法第八条 | 反不正当竞争法第九条（2025 年修订） | 2025-10-15 起，第八条改为商业贿赂条款，虚假或引人误解的商业宣传移至第九条 |
| `HER-002` 非遗 | 非遗法第十三条、第十八条 | 非遗法第十八条 | 名录层级只规定在第十八条；第十三条是调查与档案，与“国家级/省级”表述无关 |
| `PRI-001` 原价 | 明码标价和禁止价格欺诈规定第十九条 | 规范促销行为暂行规定第二十一条 | “前七日内最低成交价”基准来自促销规定第二十一条；明码标价规定第十九条是价格欺诈的一般条款 |

核对入口：

- 广告法：https://www.gov.cn/guoqing/2021-10/29/content_5647620.htm
- 反不正当竞争法（2025 年修订）：https://paper.people.com.cn/rmrb/pad/content/202510/10/content_30108522.html
- 非遗法：https://www.shaanxi.gov.cn/zfxxgk/zfgb/2011/d10q_4151/201106/t20110603_1634690.html
- 规范促销行为暂行规定：https://www.gov.cn/zhengce/zhengceku/2020-11/06/content_5557730.htm

## 检索与上下文注入

`server/law-context.cjs` 按规则命中的 `lawRef` 召回法条：

- 去重、按命中顺序；只取 `textType: "exact"` 的原文，最多 4 条、单条 480 字、总计 1600 字。
- 解析失败或已改号的引用直接跳过，不猜测条号。
- Worker 在调用模型前把结果放进 `input.lawContext`；`ark.buildRequest` 把法条原文与“只能据此解释、不得扩展、不得引用未列出的条款”一起发送。
- 模型结果保留 `lawContext`（法规、条款、版本、生效日期、来源链接），H5 结果页显示「参考法条」，JSON 导出可追溯。
- **2026-12-02 修复**：本地 `server/index.cjs` 的 `validateInput` 此前只做规则分析、未注入 `lawContext`，导致 H5 与本地评测请求不带法条；云函数 `cloud-handlers.cjs` 路径一直正确。现已补上并加 `tests/service.test.js` 用例；2026-12-01 的 50 例真实基线因此不含法条上下文，法条引用维度需在额度恢复后复跑。

## 引用回验与降级

`server/law-citations.cjs` 在模型结果规范化后做三件事：

- 从线索/待办的标题、理由、建议、动作里识别 `《法规》第X条`（也识别词库中的简称，如“广告法第九条”）。
- 逐条查登记表：法规或条款不存在 → `unregistered`；属于已改号条款（如反法第八条）→ `superseded`；本次没有检索到该条 → `not_retrieved`；完全没有法条上下文却引用条款 → `unsupported`。
- 每个问题落一条人工待办（`LAW_CITATION_REVIEW`），标题写明法规与条号，阻断“待办清零”的确认；规则命中法条但一条原文都没检索到时，追加 `LAW_CONTEXT_UNAVAILABLE`，要求人工核对依据。

回验不修改模型原文，只追加待办与 `citationIssues` 元数据；误报由人工在待办里处理。

## 还没做

- 模型结构化字段里的 `lawRef`（当前 schema 没有该字段，回验的是正文引用）。
- 真实模型输出的抽样复盘：等 ARK Key 后跑 12 条评测，统计引用误报/漏报。
- 平台规则（微信/小红书）没有稳定公开条款号，目前按“现行 + 要点”登记，不冒充法律条文。


