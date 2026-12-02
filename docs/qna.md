# 评审现场 22 问：回答口径与证据

> 用法：答辩/路演前过一遍。每题都给“一句话回答 + 证据 + 不要说什么”。
> 原则：能给的数字给数字，给不了的直接说“还没跑”，不把规则层地板说成模型效果。

## 产品与定位

**Q1. 一句话说清它是什么？**
面向老字号、非遗项目和地方商家的发布前内容自检工作台：本地规则先筛，云端多模态模型给线索与人工待办，人逐条核验后才能确认、导出。
证据：`docs/capability-boundary.md`；`demo/index.html`。
不要说：它是“自动合规检测/一键通过”工具。

**Q2. 为什么不做成通用聊天机器人？**
通用对话给不出版权/法条/待办/留痕，也无法证明“人确认过”。言合把“机器发现、人做判断、结论回原文”做成状态机：待办不清零不能确认，改一个字旧确认失效。
证据：`miniprogram/pages/check/index.js`；`docs/cloud-cases.md`。

**Q3. 目标用户是谁？真的会用吗？**
三类：老字号/非遗传承人、地方商家、代运营/内容服务者。当前只有团队自测与 C01 案例，**还没有 3–5 名真实商家试用**，这是明确缺口。
证据：`eval/cases.json`；`docs/roadmap.md` 第 1 项。

## 技术与准确率

**Q4. 准确率多少？**
分两层说：规则层在 50 例标注集上召回 15/118（12.7%）、精确率 15/19（78.9%）、案例检出 13/43（30.2%）；真实模型 50 例（temperature=0，单次）召回 97/118（82.2%）、精确率 81/106（76.4%）、案例检出 41/43（95.3%）、合规负例误报 0/7。第二次跑到 37 例时账号触发用量上限；同 37 例子集两次召回 80.8% vs 90.4%、精确率 75.0% vs 75.7%、案例检出均 94.6%。结论：案例级稳定、召回有波动，单次 82.2% 不是稳定区间；正式材料写区间，不要说“准确率已达 XX%”。
证据：`eval/report-rules.md`；`eval/report-live-50-t0.md`；`docs/eval-repeatability.md`；`eval/README.md`；`docs/eval-runbook.md`。

**Q5. 规则召回才 12.7%，是不是没用？**
规则是零成本、不出网的第一层，负责挡住最明确的词（绝对化、资质、价格）；语义类（疗效、暗示、身份）本来就该模型补。规则对 7 条合规负例误报 0/7，说明它不“见词就报”。
证据：`docs/eval-gaps.md`（30 个规则完全未覆盖的案例、69 条标注）。

**Q6. 会不会误报很多？**
会。C01 里 12 条线索有 7 条没对上标注，其中 4 条是“非遗”正常引用被规则误报。所以结果页把“规则命中”和“AI 线索”分开，人工待办必须逐条处理；引用对不上原文会降级为 `INVALID_AI_REFERENCE`。50 例 temperature=0 运行中合规负例 0/7 误报，但另一轮里 N01 的“1956 年/现烤现售”被提示核验，严格口径仍算误报——这也是要保留人工确认的原因。
证据：`eval/report-c01.md`；`server/ark.cjs` 的 `normalizeResult`。

**Q7. 模型编造内容怎么办？**
audit-v1 真出过事故：把“多种口味”补成“多款口味”。v2 加三条硬约束（不补事实、引用必须回原文、不确定转人工），再叠 JSON Schema 严格校验、引用回验、失败转人工；生成稿一律标 AI 并追加事实复核待办。
证据：`prompts/audit-v2.md`；`docs/aigc-compliance.md`。

**Q8. 多模态是真的吗？**
文字全文、图片视觉、音频转写、视频 1fps 抽帧 + 音轨，四类都在真实云端各跑通一轮：51s / 66s / 44s / 50s。视频是 1fps 采样，不是逐帧，覆盖范围会在结果页标明。
证据：`docs/testing.md`；`eval/report-rules.md` 附真实运行数字。

**Q9. 延迟和成本？**
单次 44–66 秒；文字约 0.008 元，四模态各一轮合计约 0.026 元。预扣 0.1 元（纯文字）/13 元（带媒体），总预算 30 元、对话子预算 5 元。
证据：`server/config.cjs`；`docs/testing.md`。

**Q10. 为什么这么慢还说是产品？**
因为模型调用 30–50 秒，小程序请求只有 10–15 秒。设计上是 Gateway 收单立即返回 jobId，Worker 每分钟串行消费，前端 2 秒轮询；换来的是预算、任务、结果三者一致，失败可恢复。
证据：`docs/capability-boundary.md` 流程图；`server/cloud-handlers.cjs`。

## 法规与合规

**Q11. 法条依据权威吗？**
登记表里 11 部法规、18 条条款、20 条引用，逐字原文标 `exact` 并带版本、生效日期、来源链接；平台规则只有要点，标 `summary`，不冒充法律条文。
证据：`src/core/laws.json`；`npm run law:check`。

**Q12. 法条引用有没有错过？**
有，且已修：反不正当竞争法 2025 修订后虚假宣传从第八条移到第九条；非遗法层级是第十八条不是第十三条；原价口径出自《规范促销行为暂行规定》第二十一条而不是明码标价规定第十九条。旧引用登记为 `deprecatedRefs`，再引用会直接报错。
证据：`docs/law-registry.md`；`tests/law-registry.test.js`。

**Q13. 模型自己编法条怎么办？**
先给模型“本次检索到的法条”白名单，并要求只能按《法规》第X条格式引用；输出后再做引用回验：未登记、已改号、未检索、无法条上下文四类都会加人工待办，阻断“确认”。
证据：`server/law-citations.cjs`；`tests/law-citations.test.js`。

**Q14. 能说“这个文案合规”吗？**
不能。它只做辅助检查，不判断真伪与授权，不覆盖全部法规，不替代律师/平台审核。界面、导出、报告都写明了这一点。
证据：`docs/capability-boundary.md` 第 3 节。

**Q15. AIGC 标识做到哪一步？**
显式：结果页“AI 生成”角标、导出注记；隐式：`provider.aiMetadata`（method/provider/model/promptVersion/generatedAt）与 JSON 保留。XMP/水印/平台标签**没做**，已在合规文档里如实声明。
证据：`docs/aigc-compliance.md`；`tests/review-workflow.test.js`。

**Q16. 用户数据去哪了？**
云端按 openid 隔离，案例 `_id = owner__caseId`，只有云函数能读写；媒体走 1 小时签名 URL；案例可本机保存、可删除；除方舟模型外不把内容发给第三方。
证据：`docs/cloud-cases.md`；`miniprogram/pages/about/index.wxml`。

## 工程与复现

**Q17. 测试是真的吗？**
445 条离线单测 / 30 文件，10 条真实 mongod 集成 / 2 文件；冷启动从 git bundle 克隆到空目录，`npm ci` 后全部通过（17.1 s 安装、445/30、10/2）。
证据：`docs/testing.md` 的“从 Git bundle 冷启动复现”。

**Q18. 数据库到底是什么？**
生产是微信云开发 CloudBase 文档数据库（`yanhe_meta/jobs/uploads/cases`）+ 云存储；MongoDB 适配器只用于证明 `get/find/transaction` 契约在真实事务库上成立，不是生产库。
证据：`docs/cloud-cases.md`；`server/mongo-database.cjs`。

**Q19. 多用户怎么做的？**
owner 从云函数上下文取 openid，不信任端侧传入；案例按 owner 隔离，云端只返回摘要，打开才取全文；本机保存先成功、云端异步同步，失败不阻断。
证据：`tests/cloud-cases.test.js`；`tests/case-sync.test.js`。

## 竞争与边界

**Q20. 和句易、零克查词、平台自带检测比呢？**
没做正式竞品对比，不能声称更强。差异在定位：发布前工作台 + 法条依据 + 人工闭环 + 可导出留痕；平台工具更偏发布后/平台内规则。
证据：`docs/competition-matrix.md` 第 4 节。
不要说：“比 XX 准”。

**Q21. 现在最大的不足？**
三件：50 例真实模型只跑了 1 次 temperature=0，没有重复运行区间；没有公网真实模型 URL（缺 Render 账号）；没有真实商家试用与律师复核。离线演示只能证明交互与结果形态，单次评测也不能证明稳定效果。
证据：`docs/competition-matrix.md` 第 6 节 P0/P1。

**Q22. 下一步做什么？**
已跑完一次 50 例全量（temperature=0）；下一步再跑 1–2 次给区间，排查 C11/O25 漏检与 25 条误报，同时部署 Render、建云端集合/索引、找 3–5 名商家试用；再请律师复核 26 条规则与 18 条法条。
证据：`docs/eval-runbook.md`；`docs/online-acceptance.md`；`docs/cloud-cases.md`。




