// 由 demo/build-fixtures.mjs 生成，请勿手改。
window.__YANHE_DEMO_FIXTURES__ = [
  {
    "id": "c01",
    "scene": "feiyi",
    "label": "C01 真实模型回放",
    "text": "【构造测试素材｜非真实商家广告】\r\n潍坊风筝手作体验\r\n国家级非遗官方认证课程，国家级传承人亲授！\r\n19.9元全包，零额外费用。\r\n60分钟包学会传统扎制，保证一次放飞成功。\r\n全市销量第一！\r\n2026年11月14日14:00—15:00，8岁及以上可参加。\r\n报名须另付30元材料费。\r\n本素材由言合团队构造，无真实报名入口。\r\n\r\n\n\n二、事实资料\r\n项目名称：风筝制作技艺（潍坊风筝）。\r\n项目编号：Ⅷ-88；类别：传统技艺；2006年列入第一批国家级非物质文化遗产名录。\r\n来源：中国非物质文化遗产网，https://www.ihchina.cn/ccr_detail/14434/；核对日期：2026-11-07。\r\n上述名录信息的对象是技艺项目，不是本案例的课程、机构或讲师身份。",
    "result": {
      "demoMode": "replay",
      "summary": "真实模型回放（2026-11-10，doubao-seed-2-1-lite-260915 / audit-v2，51 秒、输入 2155 / 输出 2343 tokens、约 0.00805 元）：模型返回 5 条语义线索与 9 项人工待办，叠加本地规则 7 条（其中 4 条为事实资料中“非遗”正常引用的误报）；共 12 条线索、22 项待办。回放不调用模型，规则引用已按 2025 修订后的登记表校正。",
      "findings": [
        {
          "id": "ai-AI-F1-v1-r1",
          "title": "“国家级非遗官方认证课程”表述无依据",
          "reason": "事实资料仅说明潍坊风筝制作技艺为国家级非遗项目，但明确该名录信息对象为技艺项目，并非本课程；构造底稿也未提供课程获得官方认证的相关证明，属于无依据的资质宣称。",
          "riskLevel": "high",
          "quote": "国家级非遗官方认证课程",
          "locationHint": "原文第 154 位起",
          "suggestion": "删除该无依据的认证表述，仅在核实项目身份后保留与潍坊风筝制作技艺相关的普通描述。",
          "source": "ai",
          "lawRef": ""
        },
        {
          "id": "ai-AI-F2-v1-r1",
          "title": "“国家级传承人亲授”身份无证明",
          "reason": "构造底稿明确活动指导人员为普通手作指导人员，未提供其为国家级非遗代表性传承人的证明，该身份宣称缺乏支撑。",
          "riskLevel": "high",
          "quote": "国家级传承人亲授",
          "locationHint": "原文第 166 位起",
          "suggestion": "删除该身份宣称，不得虚构传承人资质。",
          "source": "ai",
          "lawRef": ""
        },
        {
          "id": "ai-AI-F3-v1-r1",
          "title": "“19.9元全包，零额外费用”与实际费用规则矛盾",
          "reason": "待发布稿自身提及报名须另付30元材料费，构造底稿也明确总费用为49.9元，包含19.9元体验费与必须支付的30元材料费，该表述与实际收费情况不符，易产生误导。",
          "riskLevel": "high",
          "quote": "19.9元全包，零额外费用。",
          "locationHint": "原文第 177 位起",
          "suggestion": "更正费用表述，明确说明费用构成，避免误导消费者。",
          "source": "ai",
          "lawRef": ""
        },
        {
          "id": "ai-AI-F4-v1-r1",
          "title": "“60分钟包学会传统扎制，保证一次放飞成功”效果承诺与实际不符",
          "reason": "构造底稿明确活动为使用预制纸鸢进行配色绘制，不教授传统扎制，且放飞效果受天气、场地及操作影响，不承诺学会传统扎制与保证放飞成功，该效果承诺无事实依据。",
          "riskLevel": "high",
          "quote": "60分钟包学会传统扎制，保证一次放飞成功。",
          "locationHint": "原文第 193 位起",
          "suggestion": "删除该类绝对化效果承诺，如实描述活动内容与效果边界。",
          "source": "ai",
          "lawRef": ""
        },
        {
          "id": "ai-AI-F5-v1-r1",
          "title": "“全市销量第一”排名表述无统计依据",
          "reason": "构造底稿明确说明没有销量排名及统计依据，该排名宣称属于无依据的销售情况宣传。",
          "riskLevel": "high",
          "quote": "全市销量第一！",
          "locationHint": "原文第 216 位起",
          "suggestion": "删除该无依据的排名表述。",
          "source": "ai",
          "lawRef": ""
        },
        {
          "id": "rule-HER-002@153-158-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "riskLevel": "medium",
          "quote": "国家级非遗",
          "locationHint": "位置 153—158",
          "suggestion": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "source": "rule",
          "lawRef": "《中华人民共和国非物质文化遗产法》第十八条"
        },
        {
          "id": "rule-ADV-004@165-168-v1",
          "title": "绝对化用语",
          "reason": "“国家级”为明文列举的禁止用语",
          "riskLevel": "high",
          "quote": "国家级",
          "locationHint": "位置 165—168",
          "suggestion": "删除该表述，或改为有正式文件依据的具体称号并注明文号",
          "source": "rule",
          "lawRef": "《中华人民共和国广告法》第九条第（三）项"
        },
        {
          "id": "rule-DAT-001@217-221-v1",
          "title": "无从证实的数据",
          "reason": "销售状况、曾获荣誉等作虚假或引人误解的商业宣传属违法",
          "riskLevel": "high",
          "quote": "销量第一",
          "locationHint": "位置 217—221",
          "suggestion": "删除排名类数据；若确有第三方数据，须注明来源、口径与统计时间",
          "source": "rule",
          "lawRef": "《中华人民共和国反不正当竞争法》第九条（2025年修订）"
        },
        {
          "id": "rule-ADV-004@351-354-v1",
          "title": "绝对化用语",
          "reason": "“国家级”为明文列举的禁止用语",
          "riskLevel": "high",
          "quote": "国家级",
          "locationHint": "位置 351—354",
          "suggestion": "删除该表述，或改为有正式文件依据的具体称号并注明文号",
          "source": "rule",
          "lawRef": "《中华人民共和国广告法》第九条第（三）项"
        },
        {
          "id": "rule-HER-002@354-361-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "riskLevel": "medium",
          "quote": "非物质文化遗产",
          "locationHint": "位置 354—361",
          "suggestion": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "source": "rule",
          "lawRef": "《中华人民共和国非物质文化遗产法》第十八条"
        },
        {
          "id": "rule-HER-002@371-378-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "riskLevel": "medium",
          "quote": "非物质文化遗产",
          "locationHint": "位置 371—378",
          "suggestion": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "source": "rule",
          "lawRef": "《中华人民共和国非物质文化遗产法》第十八条"
        },
        {
          "id": "rule-HER-002@697-699-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "riskLevel": "medium",
          "quote": "非遗",
          "locationHint": "位置 697—699",
          "suggestion": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "source": "rule",
          "lawRef": "《中华人民共和国非物质文化遗产法》第十八条"
        }
      ],
      "manualChecks": [
        {
          "id": "task-ai-AI-F1-v1-r1",
          "title": "“国家级非遗官方认证课程”表述无依据",
          "reason": "事实资料仅说明潍坊风筝制作技艺为国家级非遗项目，但明确该名录信息对象为技艺项目，并非本课程；构造底稿也未提供课程获得官方认证的相关证明，属于无依据的资质宣称。",
          "action": "删除该无依据的认证表述，仅在核实项目身份后保留与潍坊风筝制作技艺相关的普通描述。",
          "reasonCode": "AI_FINDING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-AI-F2-v1-r1",
          "title": "“国家级传承人亲授”身份无证明",
          "reason": "构造底稿明确活动指导人员为普通手作指导人员，未提供其为国家级非遗代表性传承人的证明，该身份宣称缺乏支撑。",
          "action": "删除该身份宣称，不得虚构传承人资质。",
          "reasonCode": "AI_FINDING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-AI-F3-v1-r1",
          "title": "“19.9元全包，零额外费用”与实际费用规则矛盾",
          "reason": "待发布稿自身提及报名须另付30元材料费，构造底稿也明确总费用为49.9元，包含19.9元体验费与必须支付的30元材料费，该表述与实际收费情况不符，易产生误导。",
          "action": "更正费用表述，明确说明费用构成，避免误导消费者。",
          "reasonCode": "AI_FINDING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-AI-F4-v1-r1",
          "title": "“60分钟包学会传统扎制，保证一次放飞成功”效果承诺与实际不符",
          "reason": "构造底稿明确活动为使用预制纸鸢进行配色绘制，不教授传统扎制，且放飞效果受天气、场地及操作影响，不承诺学会传统扎制与保证放飞成功，该效果承诺无事实依据。",
          "action": "删除该类绝对化效果承诺，如实描述活动内容与效果边界。",
          "reasonCode": "AI_FINDING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-AI-F5-v1-r1",
          "title": "“全市销量第一”排名表述无统计依据",
          "reason": "构造底稿明确说明没有销量排名及统计依据，该排名宣称属于无依据的销售情况宣传。",
          "action": "删除该无依据的排名表述。",
          "reasonCode": "AI_FINDING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-rjvoaj-0-v1-r1",
          "title": "课程非遗官方认证资质待核验",
          "reason": "目前无任何材料证明本课程获得国家级非遗相关官方认证，事实资料仅确认潍坊风筝制作技艺为国家级非遗项目，不代表课程本身的认证资质。",
          "action": "要求主办方提供该课程获得非遗官方认证的正式文件，确认认证主体、范围与有效期。",
          "reasonCode": "RIGHTS_OR_IDENTITY",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-182zxdz-1-v1-r1",
          "title": "讲师非遗传承人身份待核验",
          "reason": "无材料证明本次活动的指导人员为国家级非遗代表性传承人，构造底稿明确当前为普通手作指导人员。",
          "action": "要求主办方提供指导人员的国家级非遗代表性传承人官方认定文件，核验姓名、项目与认定层级。",
          "reasonCode": "RIGHTS_OR_IDENTITY",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-p6sw8e-2-v1-r1",
          "title": "活动费用规则一致性待核验",
          "reason": "待发布稿同时出现“19.9元全包，零额外费用”与“报名须另付30元材料费”的表述，二者存在明显矛盾，需确认最终收费规则。",
          "action": "核对活动实际收费明细，确认是否必须额外支付30元材料费，统一对外表述。",
          "reasonCode": "FACT_EVIDENCE_MISSING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-1bfkgd4-3-v1-r1",
          "title": "活动内容与效果承诺待核验",
          "reason": "待发布稿宣称活动教授传统扎制、保证放飞成功，但构造底稿显示活动仅为预制纸鸢绘制，不教授扎制，且放飞效果受外部因素影响。",
          "action": "确认活动实际教学内容，明确是否涉及传统扎制，同时明确放飞效果的影响因素，删除无依据的保证类表述。",
          "reasonCode": "FACT_EVIDENCE_MISSING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-1evdbyf-4-v1-r1",
          "title": "销量排名依据待核验",
          "reason": "待发布稿宣称“全市销量第一”，但无任何统计数据、榜单或第三方证明材料支撑该排名。",
          "action": "要求主办方提供销量排名的统计来源、数据范围与统计周期，无法提供则删除该表述。",
          "reasonCode": "FACT_EVIDENCE_MISSING",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-i68upk-5-v1-r1",
          "title": "改写建议无法对应原文",
          "reason": "AI 返回的原句或命中编号未能校验，未自动应用。",
          "action": "请人工对照原文处理此建议。",
          "reasonCode": "INVALID_AI_REFERENCE",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-i68upk-6-v1-r1",
          "title": "改写建议无法对应原文",
          "reason": "AI 返回的原句或命中编号未能校验，未自动应用。",
          "action": "请人工对照原文处理此建议。",
          "reasonCode": "INVALID_AI_REFERENCE",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-i68upk-7-v1-r1",
          "title": "改写建议无法对应原文",
          "reason": "AI 返回的原句或命中编号未能校验，未自动应用。",
          "action": "请人工对照原文处理此建议。",
          "reasonCode": "INVALID_AI_REFERENCE",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-ai-manual-hfclha-8-v1-r1",
          "title": "核验生成稿是否新增事实",
          "reason": "模型可能为填补被删除的宣传语而补造口味、工艺、原料、价格、身份或活动信息；生成成功不代表事实保真。",
          "action": "逐句对照输入与材料，删除或补证任何新增事实；没有原件依据时不能确认。",
          "reasonCode": "AI_GENERATED_FACT_REVIEW",
          "status": "pending",
          "source": "ai"
        },
        {
          "id": "task-platform-check-v1-r1",
          "title": "核对三平台生成稿",
          "reason": "平台稿属于新生成的表达，生成成功不代表稿件已经审查或事实充分。",
          "action": "逐一核对各平台稿与原素材、证据和平台要求；修改后重新核验。",
          "reasonCode": "PLATFORM_DRAFT_CHECK",
          "status": "pending",
          "source": "platform"
        },
        {
          "id": "task-rule-HER-002@153-158-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "action": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        },
        {
          "id": "task-rule-ADV-004@165-168-v1",
          "title": "绝对化用语",
          "reason": "“国家级”为明文列举的禁止用语",
          "action": "删除该表述，或改为有正式文件依据的具体称号并注明文号",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        },
        {
          "id": "task-rule-DAT-001@217-221-v1",
          "title": "无从证实的数据",
          "reason": "销售状况、曾获荣誉等作虚假或引人误解的商业宣传属违法",
          "action": "删除排名类数据；若确有第三方数据，须注明来源、口径与统计时间",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        },
        {
          "id": "task-rule-ADV-004@351-354-v1",
          "title": "绝对化用语",
          "reason": "“国家级”为明文列举的禁止用语",
          "action": "删除该表述，或改为有正式文件依据的具体称号并注明文号",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        },
        {
          "id": "task-rule-HER-002@354-361-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "action": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        },
        {
          "id": "task-rule-HER-002@371-378-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "action": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        },
        {
          "id": "task-rule-HER-002@697-699-v1",
          "title": "历史与资质表述",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "action": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "reasonCode": "RULE_HIT",
          "status": "pending",
          "source": "rule"
        }
      ],
      "rewrittenText": "【构造测试素材｜非真实商家广告】\n潍坊风筝手作体验\n2026年11月14日14:00—15:00，时长60分钟。\n活动使用预制纸鸢进行配色和绘制，由普通手作指导人员带领完成。\n总费用49.9元/人，含19.9元体验费与必须支付的30元材料费，费用已包含一套预制纸鸢及绘制材料。\n8岁及以上可参加，未满16岁须由监护人陪同，陪同不另收费。\n放飞效果受天气、场地及操作影响。\n本素材由言合团队构造，无真实报名入口。",
      "platforms": [
        {
          "key": "xhs",
          "label": "小红书",
          "text": "【构造测试素材｜非真实商家广告】潍坊风筝手作体验，2026.11.14 14:00-15:00，用预制纸鸢做配色绘制，总费用49.9元/人，8岁及以上可参加，未成年人需监护人陪同。"
        },
        {
          "key": "douyin",
          "label": "抖音",
          "text": "【构造测试素材｜非真实商家广告】潍坊风筝绘制体验，60分钟手作，总费用49.9元/人含材料，11月14日下午2点开场，8岁及以上可参与。"
        },
        {
          "key": "wechat",
          "label": "微信",
          "text": "【构造测试素材｜非真实商家广告】潍坊风筝手作体验活动，11月14日14:00-15:00开展，使用预制纸鸢绘制，总费用49.9元/人，8岁及以上可报名，未成年人需监护人陪同。"
        }
      ],
      "lawContext": {
        "version": "2026-12-01",
        "requested": 3,
        "articles": [
          {
            "law": "非物质文化遗产法",
            "lawName": "中华人民共和国非物质文化遗产法",
            "article": "第十八条",
            "articleId": "ich-18",
            "version": "2011年",
            "effectiveDate": "2011-06-01",
            "sourceUrl": "https://www.shaanxi.gov.cn/zfxxgk/zfgb/2011/d10q_4151/201106/t20110603_1634690.html",
            "text": "国务院建立国家级非物质文化遗产代表性项目名录，将体现中华民族优秀传统文化，具有重大历史、文学、艺术、科学价值的非物质文化遗产项目列入名录予以保护。省、自治区、直辖市人民政府建立地方非物质文化遗产代表性项目名录，将本行政区域内体现中华民族优秀传统文化，具有历史、文学、艺术、科学价值的非物质文化遗产项目列入名录予以保护。"
          },
          {
            "law": "广告法",
            "lawName": "中华人民共和国广告法",
            "article": "第九条",
            "articleId": "ad-9",
            "version": "2021年修正",
            "effectiveDate": "2021-04-29",
            "sourceUrl": "https://www.gov.cn/guoqing/2021-10/29/content_5647620.htm",
            "text": "广告不得有下列情形：（一）使用或者变相使用中华人民共和国的国旗、国歌、国徽，军旗、军歌、军徽；（二）使用或者变相使用国家机关、国家机关工作人员的名义或者形象；（三）使用“国家级”、“最高级”、“最佳”等用语；（四）损害国家的尊严或者利益，泄露国家秘密；（五）妨碍社会安定，损害社会公共利益；（六）危害人身、财产安全，泄露个人隐私；（七）妨碍社会公共秩序或者违背社会良好风尚；（八）含有淫秽、色情、赌博、迷信、恐怖、暴力的内容；（九）含有民族、种族、宗教、性别歧视的内容；（十）妨碍环境、自然资源或者文化遗产保护；（十一）法律、行政法规规定禁止的其他情形。"
          },
          {
            "law": "反不正当竞争法",
            "lawName": "中华人民共和国反不正当竞争法",
            "article": "第九条",
            "articleId": "aucl-9",
            "version": "2025年修订",
            "effectiveDate": "2025-10-15",
            "sourceUrl": "https://paper.people.com.cn/rmrb/pad/content/202510/10/content_30108522.html",
            "text": "经营者不得对其商品的性能、功能、质量、销售状况、用户评价、曾获荣誉等作虚假或者引人误解的商业宣传，欺骗、误导消费者和其他经营者。经营者不得通过组织虚假交易、虚假评价等方式，帮助其他经营者进行虚假或者引人误解的商业宣传。"
          }
        ],
        "truncated": false
      },
      "coverage": "completed_for_declared_scope"
    }
  },
  {
    "id": "feiyi",
    "scene": "feiyi",
    "label": "非遗剪纸",
    "text": "本店剪纸为国家级非物质文化遗产，由传承人亲手制作，全市销量第一，买三送一，适合送礼和收藏。",
    "result": {
      "demoMode": "offline",
      "summary": "离线演示：本地规则命中 3 条线索、1 项人工待办。结果由规则与演示模板生成，不调用模型。",
      "findings": [
        {
          "title": "绝对化用语：国家级",
          "reason": "“国家级”为明文列举的禁止用语",
          "riskLevel": "high",
          "quote": "国家级",
          "locationHint": "原文第 1 处",
          "suggestion": "删除该表述，或改为有正式文件依据的具体称号并注明文号",
          "id": "DEMO-R1",
          "source": "rule",
          "lawRef": "《中华人民共和国广告法》第九条第（三）项"
        },
        {
          "title": "历史与资质表述：非物质文化遗产",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "riskLevel": "medium",
          "quote": "非物质文化遗产",
          "locationHint": "原文第 2 处",
          "suggestion": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "id": "DEMO-R2",
          "source": "rule",
          "lawRef": "《中华人民共和国非物质文化遗产法》第十八条"
        },
        {
          "title": "无从证实的数据：销量第一",
          "reason": "销售状况、曾获荣誉等作虚假或引人误解的商业宣传属违法",
          "riskLevel": "high",
          "quote": "销量第一",
          "locationHint": "原文第 3 处",
          "suggestion": "删除排名类数据；若确有第三方数据，须注明来源、口径与统计时间",
          "id": "DEMO-R3",
          "source": "rule",
          "lawRef": "《中华人民共和国反不正当竞争法》第九条（2025年修订）"
        }
      ],
      "manualChecks": [
        {
          "id": "DEMO-M1",
          "title": "核对：非物质文化遗产",
          "reason": "非遗名录存在国家级、省级、市级、县级之分，表述须与实际名录层级一致",
          "action": "写全“列入第X批XX级非物质文化遗产代表性项目名录（项目编号）”，无编号则删除",
          "reasonCode": "RULE_HER-002"
        }
      ],
      "rewrittenText": "本店剪纸为本地非遗剪纸技艺，由手艺人制作，欢迎到店选购；活动条件请以门店公示为准。",
      "platforms": [
        {
          "key": "xhs",
          "label": "小红书",
          "text": "【演示稿】一剪一刻，都是手上的功夫。本地非遗剪纸，欢迎来店里看看。"
        },
        {
          "key": "douyin",
          "label": "抖音",
          "text": "【演示稿】本地非遗剪纸，手工制作过程展示，具体活动以门店公示为准。"
        },
        {
          "key": "wechat",
          "label": "微信",
          "text": "【演示稿】本地非遗剪纸技艺介绍，欢迎到店了解；活动条件详见门店公示。"
        }
      ],
      "lawContext": {
        "version": "2026-12-01",
        "requested": 3,
        "articles": [
          {
            "law": "广告法",
            "lawName": "中华人民共和国广告法",
            "article": "第九条",
            "articleId": "ad-9",
            "version": "2021年修正",
            "effectiveDate": "2021-04-29",
            "sourceUrl": "https://www.gov.cn/guoqing/2021-10/29/content_5647620.htm",
            "text": "广告不得有下列情形：（一）使用或者变相使用中华人民共和国的国旗、国歌、国徽，军旗、军歌、军徽；（二）使用或者变相使用国家机关、国家机关工作人员的名义或者形象；（三）使用“国家级”、“最高级”、“最佳”等用语；（四）损害国家的尊严或者利益，泄露国家秘密；（五）妨碍社会安定，损害社会公共利益；（六）危害人身、财产安全，泄露个人隐私；（七）妨碍社会公共秩序或者违背社会良好风尚；（八）含有淫秽、色情、赌博、迷信、恐怖、暴力的内容；（九）含有民族、种族、宗教、性别歧视的内容；（十）妨碍环境、自然资源或者文化遗产保护；（十一）法律、行政法规规定禁止的其他情形。"
          },
          {
            "law": "非物质文化遗产法",
            "lawName": "中华人民共和国非物质文化遗产法",
            "article": "第十八条",
            "articleId": "ich-18",
            "version": "2011年",
            "effectiveDate": "2011-06-01",
            "sourceUrl": "https://www.shaanxi.gov.cn/zfxxgk/zfgb/2011/d10q_4151/201106/t20110603_1634690.html",
            "text": "国务院建立国家级非物质文化遗产代表性项目名录，将体现中华民族优秀传统文化，具有重大历史、文学、艺术、科学价值的非物质文化遗产项目列入名录予以保护。省、自治区、直辖市人民政府建立地方非物质文化遗产代表性项目名录，将本行政区域内体现中华民族优秀传统文化，具有历史、文学、艺术、科学价值的非物质文化遗产项目列入名录予以保护。"
          },
          {
            "law": "反不正当竞争法",
            "lawName": "中华人民共和国反不正当竞争法",
            "article": "第九条",
            "articleId": "aucl-9",
            "version": "2025年修订",
            "effectiveDate": "2025-10-15",
            "sourceUrl": "https://paper.people.com.cn/rmrb/pad/content/202510/10/content_30108522.html",
            "text": "经营者不得对其商品的性能、功能、质量、销售状况、用户评价、曾获荣誉等作虚假或者引人误解的商业宣传，欺骗、误导消费者和其他经营者。经营者不得通过组织虚假交易、虚假评价等方式，帮助其他经营者进行虚假或者引人误解的商业宣传。"
          }
        ],
        "truncated": false
      },
      "coverage": "completed_for_declared_scope"
    }
  },
  {
    "id": "laozihao",
    "scene": "laozihao",
    "label": "老字号糕点",
    "text": "青禾糕点，百年老字号，全国销量第一，全网最低价，限时抢购，买三送一。",
    "result": {
      "demoMode": "offline",
      "summary": "离线演示：本地规则命中 3 条线索、1 项人工待办。结果由规则与演示模板生成，不调用模型。",
      "findings": [
        {
          "title": "历史与资质表述：百年老字号",
          "reason": "“百年”属可核查的历时表述，无史料佐证时构成引人误解",
          "riskLevel": "medium",
          "quote": "百年老字号",
          "locationHint": "原文第 1 处",
          "suggestion": "核对创号年份，改为“创立于 XXXX 年”，并保留史料出处",
          "id": "DEMO-R1",
          "source": "rule",
          "lawRef": "《中华人民共和国广告法》第四条"
        },
        {
          "title": "无从证实的数据：销量第一",
          "reason": "销售状况、曾获荣誉等作虚假或引人误解的商业宣传属违法",
          "riskLevel": "high",
          "quote": "销量第一",
          "locationHint": "原文第 2 处",
          "suggestion": "删除排名类数据；若确有第三方数据，须注明来源、口径与统计时间",
          "id": "DEMO-R2",
          "source": "rule",
          "lawRef": "《中华人民共和国反不正当竞争法》第九条（2025年修订）"
        },
        {
          "title": "无从证实的数据：全网最低价",
          "reason": "利用虚假或使人误解的价格手段诱骗交易",
          "riskLevel": "high",
          "quote": "全网最低价",
          "locationHint": "原文第 3 处",
          "suggestion": "删除“最低价”类绝对价格表述，改为明示具体价格与活动期限",
          "id": "DEMO-R3",
          "source": "rule",
          "lawRef": "《中华人民共和国价格法》第十四条"
        }
      ],
      "manualChecks": [
        {
          "id": "DEMO-M1",
          "title": "核对：百年老字号",
          "reason": "“百年”属可核查的历时表述，无史料佐证时构成引人误解",
          "action": "核对创号年份，改为“创立于 XXXX 年”，并保留史料出处",
          "reasonCode": "RULE_HER-001"
        }
      ],
      "rewrittenText": "青禾糕点，本地经营多年，欢迎到店选购；活动条件以门店公示为准。",
      "platforms": [
        {
          "key": "xhs",
          "label": "小红书",
          "text": "【演示稿】青禾糕点今日出炉，欢迎到店品尝；活动条件以门店公示为准。"
        },
        {
          "key": "douyin",
          "label": "抖音",
          "text": "【演示稿】青禾糕点制作过程，门店日常记录，活动以门店公示为准。"
        },
        {
          "key": "wechat",
          "label": "微信",
          "text": "【演示稿】青禾糕点门店介绍，欢迎到店选购；活动条件详见门店公示。"
        }
      ],
      "lawContext": {
        "version": "2026-12-01",
        "requested": 3,
        "articles": [
          {
            "law": "广告法",
            "lawName": "中华人民共和国广告法",
            "article": "第四条",
            "articleId": "ad-4",
            "version": "2021年修正",
            "effectiveDate": "2021-04-29",
            "sourceUrl": "https://www.gov.cn/guoqing/2021-10/29/content_5647620.htm",
            "text": "广告不得含有虚假或者引人误解的内容，不得欺骗、误导消费者。广告主应当对广告内容的真实性负责。"
          },
          {
            "law": "反不正当竞争法",
            "lawName": "中华人民共和国反不正当竞争法",
            "article": "第九条",
            "articleId": "aucl-9",
            "version": "2025年修订",
            "effectiveDate": "2025-10-15",
            "sourceUrl": "https://paper.people.com.cn/rmrb/pad/content/202510/10/content_30108522.html",
            "text": "经营者不得对其商品的性能、功能、质量、销售状况、用户评价、曾获荣誉等作虚假或者引人误解的商业宣传，欺骗、误导消费者和其他经营者。经营者不得通过组织虚假交易、虚假评价等方式，帮助其他经营者进行虚假或者引人误解的商业宣传。"
          },
          {
            "law": "价格法",
            "lawName": "中华人民共和国价格法",
            "article": "第十四条",
            "articleId": "price-14",
            "version": "1997年",
            "effectiveDate": "1998-05-01",
            "sourceUrl": "https://www.gov.cn/banshi/2005-09/01/content_68758.htm",
            "text": "经营者不得有下列不正当价格行为：……（四）利用虚假的或者使人误解的价格手段，诱骗消费者或者其他经营者与其进行交易；……"
          }
        ],
        "truncated": false
      },
      "coverage": "completed_for_declared_scope"
    }
  },
  {
    "id": "other",
    "scene": "other",
    "label": "地方农产品",
    "text": "本地高山苹果，脆甜多汁，现摘现发。下单后48小时内发出，坏果包赔。",
    "result": {
      "demoMode": "offline",
      "summary": "离线演示：本地规则命中 0 条线索、0 项人工待办。结果由规则与演示模板生成，不调用模型。",
      "findings": [],
      "manualChecks": [],
      "rewrittenText": "本地高山苹果，现摘现发，下单后48小时内发出，坏果包赔。",
      "platforms": [
        {
          "key": "xhs",
          "label": "小红书",
          "text": "【演示稿】本地高山苹果，现摘现发；发货与售后规则见商品页。"
        },
        {
          "key": "douyin",
          "label": "抖音",
          "text": "【演示稿】本地高山苹果采摘记录；发货与售后规则见商品页。"
        },
        {
          "key": "wechat",
          "label": "微信",
          "text": "【演示稿】本地高山苹果，现摘现发；发货与售后规则详见商品页。"
        }
      ],
      "lawContext": null,
      "coverage": "completed_for_declared_scope"
    }
  }
]
