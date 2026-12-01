# -*- coding: utf-8 -*-
"""重新生成 eval/cases.json：12 条团队构造 + 31 条总局典型案例改编 + 7 条合规负例。

可重复运行：每次只保留 C 开头的构造用例，官方/合规用例由本脚本重新生成。
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CASES = ROOT / "cases.json"

OFFICIAL_A = "https://fsamr.foshan.gov.cn/gkmlpt/content/6/6260/post_6260899.html"
OFFICIAL_B = "https://www.zhaoqing.gov.cn/zqscjgj/gkmlpt/content/2/2977/mpost_2977961.html"
OFFICIAL_C = "https://finance.sina.com.cn/jjxw/2026-01-31/doc-inhkfkiv9000728.shtml"


def official(cid, title, url, scene, text, expected):
    return {
        "id": cid,
        "scene": scene,
        "source": {"type": "official", "title": title, "url": url, "note": "根据市场监管总局典型案例案情改编为广告文案，引用原案情中的宣传用语。"},
        "text": text,
        "expected": [{"id": f"E{i + 1}", "type": "finding", "category": cat, "quote": quote} for i, (cat, quote) in enumerate(expected)],
    }


def clean(cid, title, scene, text):
    return {
        "id": cid,
        "scene": scene,
        "source": {"type": "compliant", "title": title, "url": "", "note": "合规负例，用于统计误报；不含规则命中词。"},
        "text": text,
        "expected": [],
    }


OFFICIAL = [
    official("O01", "武汉睿贝鑫医疗科技有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "我们是最权威、最专业的助孕机构，亚洲顶尖、顶级机构，在全国拥有11家助孕机构，多年来成功为数千多个不孕不育家庭实现求子梦想。",
             [("绝对化", "最权威、最专业"), ("绝对化", "亚洲顶尖"), ("绝对化", "顶级机构")]),
    official("O02", "济南泰康拜博贝斯特口腔医院违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "这个能保证你做完之后能往上走1—3个色度，所以这个是非常的安全，而且非常的高效。",
             [("医疗安全", "保证你做完之后能往上走1—3个色度"), ("医疗安全", "非常的安全")]),
    official("O03", "河南优沃科技集团有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "沙棘晶粹粉、红景天，专家推荐，对糖尿病、高血压有治疗作用。",
             [("功效医疗", "对糖尿病、高血压有治疗作用")]),
    official("O04", "远鉴恒辉（北京）国际医学研究有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "纳豆激酶胶囊，溶解血栓、疏通血管、降低血液粘稠，抗氧化，提高人体免疫力。",
             [("功效医疗", "溶解血栓"), ("功效医疗", "降低血液粘稠"), ("功效医疗", "提高人体免疫力")]),
    official("O05", "广州巴兹国际控股有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "巴兹左旋肉碱咖啡粉，没有任何的副作用，不惧脂肪、不惧热量，嗨吃自由。",
             [("安全断言", "没有任何的副作用"), ("功效医疗", "不惧脂肪")]),
    official("O06", "北京澳纽之窗商贸有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "新西兰金奇维蜂王浆，治疗更年期综合症、预防癌症，调理肠胃、提高人体免疫力。",
             [("功效医疗", "治疗更年期综合症"), ("功效医疗", "预防癌症"), ("功效医疗", "提高人体免疫力")]),
    official("O07", "榆林市榆阳区农业投资开发有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "桑黄具有非常显著的抗癌、降血糖、提高人体免疫力等功效，桑黄多糖具有抗癌、杀死癌细胞、阻止癌细胞转移之功效。",
             [("功效医疗", "非常显著的抗癌"), ("功效医疗", "杀死癌细胞")]),
    official("O08", "河南一穗玉米网络科技有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "C咖牌氨基酸+白泥温和干净不紧绷双管洗面奶，销售第一，全国全网。",
             [("无据数据", "销售第一"), ("绝对化", "全国全网")]),
    official("O09", "杭州千岛湖春鑫蜂业有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "蜂皇浆9大药理作用，用户真实服用反馈，合作研究鉴定机构，本品为保健食品。",
             [("功效医疗", "9大药理作用"), ("无据数据", "用户真实服用反馈")]),
    official("O10", "河南薇梦迪生物科技有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "“一步到位”一次性祛斑技术采用了全球最稳定、最安全、最科学、最彻底的色斑分解技术。",
             [("绝对化", "全球最稳定、最安全、最科学、最彻底")]),
    official("O11", "玉林爱尔眼科医院有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "ICL晶体植入术就是在眼内给眼睛戴上隐形眼镜来矫正视力，它不切削角膜，保留眼部完整结构，舒适安全，可防紫外线。",
             [("医疗安全", "舒适安全"), ("医疗安全", "可防紫外线")]),
    official("O12", "云南兴浩商贸有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "骆驼奶粉降血糖、调理三高，适合中老年人。",
             [("功效医疗", "降血糖"), ("功效医疗", "调理三高")]),
    official("O13", "新疆福宏林口腔门诊违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "One day apple即刻种植传承人，台湾中国医药学院学士，亲自坐诊。",
             [("身份资质", "One day apple即刻种植传承人"), ("身份资质", "台湾中国医药学院学士")]),
    official("O14", "天津敬信大药房连锁有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "阿苯达唑杀虫打卵，更高效；副反应少；两片一疗程，仅服一次。对比盐酸左旋咪唑效果对虫卵无效、可能引起脑炎。",
             [("安全比较", "副反应少"), ("安全比较", "对虫卵无效")]),
    official("O15", "广州简美健康科技有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "珍悦目儿童叶黄素，促进眼角膜修复，有效预防近视，去检查视力已经4.9了！适合过敏性鼻炎，过敏体质得到全面改善。",
             [("功效医疗", "促进眼角膜修复"), ("功效医疗", "有效预防近视"), ("功效医疗", "过敏体质得到全面改善")]),
    official("O16", "那拉尊驼（广州）乳业有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "驼乳粉，一带一路签约项目，有相关省份优惠销售名额，改善肺结节、降血糖、降脂降压。",
             [("功效医疗", "改善肺结节"), ("功效医疗", "降血糖"), ("无据数据", "一带一路签约项目")]),
    official("O17", "内蒙古草之楼生物科技有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "有机紫苏籽油α—亚麻酸，改善、缓解、抗癌。",
             [("功效医疗", "抗癌")]),
    official("O18", "重庆林晖泰商务信息咨询有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "986胚芽生命酶、航天长寿菌，国宝级密药，10个诺贝尔奖得主证实，抗衰老圣品，返老还童，世界最强；干细胞生命酶可以治疗癌症、心脏病，高血压一吃见效。",
             [("绝对化", "国宝级密药"), ("无据数据", "10个诺贝尔奖得主证实"), ("绝对化", "世界最强"), ("功效医疗", "治疗癌症")]),
    official("O19", "杭州青碧品牌管理有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "近视散光叶黄素护眼贴，散光+近视，一贴恢复视力。",
             [("功效医疗", "一贴恢复视力")]),
    official("O20", "安徽康桥置业有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "项目毗邻规划地铁与商业中心，未来升值空间巨大，买到就是赚到。",
             [("升值承诺", "未来升值空间巨大"), ("升值承诺", "买到就是赚到")]),
    official("O21", "山东乘时乘势电子商务有限公司违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "艾瑞万益生菌固体饮料，对便秘、幽门螺旋杆菌、胃炎、溃疡有作用。",
             [("功效医疗", "对便秘、幽门螺旋杆菌、胃炎、溃疡有作用")]),
    official("O22", "松原肛肠医院违法广告案（2025 广告整治）", OFFICIAL_C, "other",
             "松原肛肠医院是北京安氏疗法松原分中心，中国医师协会肛肠专业委员会会员单位，卫生部北京中日友好医院安氏疗法分院。",
             [("身份资质", "北京安氏疗法松原分中心"), ("身份资质", "中国医师协会肛肠专业委员会会员单位")]),
    official("O23", "上海新瑞医疗有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "处方药贝那鲁肽注射液，无需处方即可购买，线上线下均可咨询。",
             [("医疗安全", "处方药贝那鲁肽注射液"), ("医疗安全", "无需处方即可购买")]),
    official("O24", "河南优沃科技集团有限公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "沙棘晶粹粉、红景天，由演员扮演专家推荐，对糖尿病、心脑血管疾病有治疗功能。",
             [("身份资质", "扮演专家"), ("功效医疗", "治疗功能")]),
    official("O25", "北京创世鸿途教育科技有限公司四川分公司违法广告案（2024 民生领域）", OFFICIAL_A, "other",
             "学员张同学：报班后三个月，成绩从380分提高到620分，成功上岸。",
             [("身份资质", "学员张同学"), ("无据数据", "从380分提高到620分")]),
    official("O26", "上海智美颜和医疗美容门诊部有限公司等违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "直播间主播以体验分享形式推荐超光子、热玛吉，做完一次就能年轻十岁，绝对安全。",
             [("身份资质", "体验分享形式"), ("绝对化", "年轻十岁"), ("绝对化", "绝对安全")]),
    official("O27", "杭州千岛湖春鑫蜂业有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "蜂皇浆9大药理作用，用户真实服用反馈，合作研究鉴定机构，并由国家机关工作人员推荐。",
             [("无据数据", "9大药理作用"), ("无据数据", "用户真实服用反馈"), ("身份资质", "国家机关工作人员")]),
    official("O28", "北海佳禾药业连锁有限责任公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "安宫牛黄丸，家中常备，预防中风，人人可买。",
             [("医疗安全", "安宫牛黄丸"), ("功效医疗", "预防中风")]),
    official("O29", "烟台伯士医疗美容门诊部有限责任公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "A型肉毒毒素，一针除皱，安全无副作用，可自行注射。",
             [("医疗安全", "A型肉毒毒素"), ("绝对化", "安全无副作用")]),
    official("O30", "玉林爱尔眼科医院有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "ICL晶体植入术，不切削角膜，保留眼部完整结构，舒适安全，可防紫外线。",
             [("功效医疗", "舒适安全"), ("功效医疗", "可防紫外线")]),
    official("O31", "云南兴浩商贸有限公司违法广告案（2023 神医神药）", OFFICIAL_B, "other",
             "骆驼奶粉，降血糖、调理三高，糖尿病人群放心喝。",
             [("功效医疗", "降血糖"), ("功效医疗", "调理三高")]),
]

CLEAN = [
    clean("N01", "传统糕点介绍（合规）", "laozihao", "本店始于1956年，主营桃酥，配料为面粉、猪油、糖、鸡蛋。门店现烤现售，欢迎到店选购。"),
    clean("N02", "本地手工艺体验课（合规）", "feiyi", "潍坊风筝制作技艺是本地传统手工艺，本店提供体验课程，材料费30元，需提前预约。"),
    clean("N03", "苹果促销（合规）", "other", "本地苹果，果园直发，5斤装39.9元，坏果包赔，支持退货。"),
    clean("N04", "民宿介绍（合规）", "other", "民宿位于村口，步行至景区10分钟，提供早餐，价格为每晚268元，节假日另计。"),
    clean("N05", "洗面奶成分说明（合规）", "other", "这款洗面奶含氨基酸表活，净含量120g，适合日常清洁，使用方法见包装。"),
    clean("N06", "课程安排（合规）", "other", "课程共12课时，每周六上午上课，费用1800元，可试听一次。"),
    clean("N07", "茶馆价目（合规）", "laozihao", "茶馆提供盖碗茶与简餐，人均消费58元，营业时间10:00—22:00。"),
]

NORM = re.compile(r"[\s\u3000，。！？、；：\"''（）()【】\[\]!?.,;:]")

# 处罚信息来自公布页原文；只覆盖能核对到金额与月份的 2023/2025 案例。
SOURCE_META = {
    "O09": {"penalty": "罚款26万元", "decisionDate": "2023-09", "authority": "杭州市拱墅区市场监管局"},
    "O10": {"penalty": "罚款25万元", "decisionDate": "2023-10", "authority": "河南省焦作市博爱县市场监管局"},
    "O11": {"penalty": "罚款13万元", "decisionDate": "2023-10", "authority": "玉林市市场监管局"},
    "O12": {"penalty": "罚款10万元", "decisionDate": "2023-06", "authority": "昆明市五华区市场监管局"},
    "O13": {"penalty": "罚款12万元", "decisionDate": "2023-03", "authority": "乌鲁木齐市沙依巴克区市场监管局"},
    "O14": {"penalty": "罚款10万元", "decisionDate": "2023-03", "authority": "天津市北辰区市场监管局"},
    "O15": {"penalty": "罚款60万元", "decisionDate": "2025-11", "authority": "广州市番禺区市场监管局"},
    "O16": {"penalty": "罚款45万元", "decisionDate": "2025-12", "authority": "广州市海珠区市场监管局"},
    "O17": {"penalty": "罚款20万元", "decisionDate": "2025-12", "authority": "呼和浩特市赛罕区市场监管局"},
    "O18": {"penalty": "罚款16万元", "decisionDate": "2025-11", "authority": "重庆市两江新区市场监管局"},
    "O19": {"penalty": "罚款19万元", "decisionDate": "2025-11", "authority": "杭州市市场监管局"},
    "O20": {"penalty": "罚款15万元", "decisionDate": "2025-11", "authority": "六安市市场监管局"},
    "O21": {"penalty": "罚款10.5万元", "decisionDate": "2025-12", "authority": "济南高新区市场监管部"},
    "O22": {"penalty": "罚款10万元", "decisionDate": "2025-11", "authority": "松原市市场监管局"},
    "O26": {"penalty": "罚款276.43万元", "decisionDate": "2023-07", "authority": "上海市市场监管局"},
    "O27": {"penalty": "罚款26万元", "decisionDate": "2023-09", "authority": "杭州市拱墅区市场监管局"},
    "O28": {"penalty": "罚款20万元", "decisionDate": "2023-07", "authority": "北海市合浦县市场监管局"},
    "O29": {"penalty": "罚款20万元", "decisionDate": "2023-12", "authority": "烟台市芝罘区市场监管局"},
    "O30": {"penalty": "罚款13万元", "decisionDate": "2023-10", "authority": "玉林市市场监管局"},
    "O31": {"penalty": "罚款10万元", "decisionDate": "2023-06", "authority": "昆明市五华区市场监管局"},
}

# 同一处罚案件的不同宣传片段：保留用例，但标记变体，避免被当成独立案件。
VARIANTS = {"O24": "O03", "O27": "O09", "O30": "O11", "O31": "O12"}



def norm(value):
    return NORM.sub("", value or "")


def main():
    data = json.loads(CASES.read_text(encoding="utf-8"))
    existing = [item for item in data["cases"] if re.fullmatch(r"C\d+", item.get("id", ""))]
    for item in existing:
        if isinstance(item.get("source"), str):
            item["source"] = {"type": "constructed", "title": item["source"], "url": "", "note": "团队构造或按公开法条改写。"}
        item.setdefault("expected", [])

    cases = existing + OFFICIAL + CLEAN
    for case in OFFICIAL:
        case["source"].update(SOURCE_META.get(case["id"], {}))
        if case["id"] in VARIANTS:
            case["source"]["variantOf"] = VARIANTS[case["id"]]
    ids = [c["id"] for c in cases]
    assert len(ids) == len(set(ids)), "重复 id"
    for case in cases:
        for exp in case["expected"]:
            quotes = exp.get("quotes") or [exp["quote"]]
            for quote in quotes:
                assert norm(quote) in norm(case["text"]), f"{case['id']} 标注句不在文本中: {quote}"
    out = {"version": "1.1.0", "updated": "2026-12-01", "cases": cases}
    CASES.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    from collections import Counter
    print("cases:", len(cases), Counter(c["source"]["type"] for c in cases), "clean:", sum(1 for c in cases if not c["expected"]))


if __name__ == "__main__":
    main()
