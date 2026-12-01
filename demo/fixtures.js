// 由 demo/build-fixtures.mjs 生成，请勿手改。
window.__YANHE_DEMO_FIXTURES__ = [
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
