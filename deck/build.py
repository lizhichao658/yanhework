# -*- coding: utf-8 -*-
"""生成言合 8 页答辩 deck（16:9，PPTX）。运行：python deck/build.py"""
import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "deck", "assets")
OUT = os.path.join(ROOT, "deck", "言合-答辩-8页.pptx")

BG = RGBColor(0xF7, 0xF5, 0xEC)
INK = RGBColor(0x22, 0x2B, 0x26)
GREEN = RGBColor(0x2F, 0x57, 0x47)
LIGHT = RGBColor(0xE8, 0xF0, 0xE5)
ACCENT = RGBColor(0xB4, 0x55, 0x2D)
GRAY = RGBColor(0x6B, 0x6F, 0x69)
LINE = RGBColor(0xE0, 0xDC, 0xCC)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
FONT = "微软雅黑"

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)


def slide_base(label):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    bg = s.background.fill
    bg.solid()
    bg.fore_color.rgb = BG
    bar = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(0.22), prs.slide_height)
    bar.fill.solid(); bar.fill.fore_color.rgb = GREEN; bar.line.fill.background()
    tx(s, 0.65, 0.42, 8.0, 0.35, label, 11.5, True, GREEN)
    tx(s, 0.65, 6.98, 6.0, 0.3, "言合 · 第 01 组 · 2026-12", 9.5, False, GRAY)
    n = len(prs.slides._sldIdLst)
    tx(s, 11.9, 6.98, 0.8, 0.3, f"{n:02d}", 9.5, False, GRAY, align=PP_ALIGN.RIGHT)
    return s


def tx(s, x, y, w, h, text, size=14, bold=False, color=INK, align=PP_ALIGN.LEFT,
       spacing=1.2, anchor=MSO_ANCHOR.TOP):
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    lines = text.split("\n")
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        r = p.add_run(); r.text = line
        r.font.name = FONT; r.font.size = Pt(size); r.font.bold = bold
        r.font.color.rgb = color
    return box


def card(s, x, y, w, h, title, body, accent=GREEN, fill=WHITE, title_size=15, body_size=11.5):
    shp = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.adjustments[0] = 0.05
    shp.fill.solid(); shp.fill.fore_color.rgb = fill
    shp.line.color.rgb = LINE; shp.line.width = Pt(0.75)
    tx(s, x + 0.22, y + 0.2, w - 0.4, 0.35, title, title_size, True, accent)
    tx(s, x + 0.22, y + 0.68, w - 0.4, h - 0.85, body, body_size, False, INK, spacing=1.3)


def image(s, path, x, y, max_w, max_h):
    iw, ih = Image.open(path).size
    scale = min(max_w / iw, max_h / ih)
    w, h = iw * scale, ih * scale
    s.shapes.add_picture(path, Inches(x + (max_w - w) / 2), Inches(y + (max_h - h) / 2), Inches(w), Inches(h))


# 1 封面
s = slide_base("AI 创新应用开发 · 评审答辩")
tx(s, 0.85, 1.25, 6.6, 0.4, "老字号 · 非遗 · 地方商家", 13, True, ACCENT)
tx(s, 0.85, 1.75, 5.6, 1.1, "言合", 66, True, GREEN)
tx(s, 0.9, 2.95, 6.0, 1.2, "发布前内容检查\n与多平台改写助手", 24, True, INK, spacing=1.15)
tx(s, 0.9, 4.3, 5.8, 0.8, "机器发现、人做判断、结论回原文。", 15, False, GRAY, spacing=1.3)
tx(s, 0.9, 5.55, 5.8, 1.0, "第 01 组\nAI 创新应用开发 · 2026 年 12 月", 13, False, GRAY, spacing=1.5)
image(s, os.path.join(A, "architecture.png"), 7.1, 1.45, 5.9, 5.2)

# 2 问题
s = slide_base("01 / 问题")
tx(s, 0.65, 0.95, 11.8, 0.8, "发布前最怕的，不是没检查，而是“看起来检查过了”", 31, True, INK)
items = [
    ("绝对化用语", "“全国第一”“国家级”\n一写就踩广告法红线"),
    ("无据销量与资质", "“销量第一”“官方认证”\n拿不出依据就是虚假宣传"),
    ("价格前后矛盾", "19.9 元全包，\n到店另付 30 元材料费"),
    ("功效与身份越界", "普通商品说疗效，\n非遗传承人身份随口用"),
]
for i, (t, b) in enumerate(items):
    card(s, 0.65 + i * 3.08, 2.05, 2.85, 1.95, t, b, accent=ACCENT, title_size=14, body_size=11)
tx(s, 0.65, 4.25, 11.8, 0.6, "更麻烦的是：大模型在改写时可能“补事实”，把“手工制作”写成“古法传承”，把模糊产地写成具体产地。", 14, False, INK)
band = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.65), Inches(5.05), Inches(11.9), Inches(1.15))
band.adjustments[0] = 0.08; band.fill.solid(); band.fill.fore_color.rgb = GREEN; band.line.fill.background()
tx(s, 0.95, 5.2, 11.3, 0.4, "所以言合不做“一键检测、一键通过”的黑盒工具。", 17, True, WHITE)
tx(s, 0.95, 5.65, 11.3, 0.4, "它做的是一个工作台：规则先筛、模型提示、人工逐条核验，待办清零才能确认。", 12, False, LIGHT)

# 3 方案
s = slide_base("02 / 方案")
tx(s, 0.65, 0.95, 11.8, 0.7, "三层防线：规则挡住明确的，模型发现语义的，人保留判断权", 27, True, INK)
cols = [
    ("① 本地规则", "26 条 / 11 类\n不上传、零成本\n< 50 毫秒", "先挡住最明确的问题"),
    ("② 多模态审核", "文字 / 图片 / 音频 / 视频\n给线索、待办、改写\n引用必须对回原文", "模型只提示，不下结论"),
    ("③ 人工核验", "逐条核验、复检、确认\n待办清零才允许导出\n改一个字即失效", "把判断权留给人"),
]
for i, (t, b, foot) in enumerate(cols):
    x = 0.65 + i * 4.02
    card(s, x, 1.85, 3.8, 2.15, t, b, title_size=15, body_size=11)
    tx(s, x + 0.22, 3.55, 3.4, 0.3, foot, 10.5, True, ACCENT)
image(s, os.path.join(A, "flow.png"), 0.65, 4.2, 7.3, 2.55)
tx(s, 8.25, 4.3, 4.3, 0.35, "为什么必须串行？", 14, True, GREEN)
tx(s, 8.25, 4.72, 4.35, 1.9, "小程序请求 10–15 秒上限，模型调用 30–50 秒。\nGateway 收单即返，Worker 每分钟串行消费，预算、任务、结果三者始终一致；超时 180 秒转人工，不自动重试。", 10.5, False, INK, spacing=1.25)

# 4 架构
s = slide_base("03 / 架构")
tx(s, 0.65, 0.95, 11.8, 0.7, "原生小程序 + 云开发 + 方舟：少组件、可复现、成本可控", 27, True, INK)
image(s, os.path.join(A, "architecture.png"), 0.55, 1.65, 8.9, 5.15)
tx(s, 9.55, 1.8, 3.3, 0.35, "端", 12, True, GREEN)
tx(s, 9.55, 2.15, 3.3, 0.8, "3 个页面：审核 / 案例 / 说明\n本地规则、轮询、人工确认", 10.5, False, INK, spacing=1.25)
tx(s, 9.55, 3.15, 3.3, 0.35, "云", 12, True, GREEN)
tx(s, 9.55, 3.5, 3.3, 0.9, "Gateway 收单即返\nWorker 定时串行消费\nAdmin 配置与预算账本", 10.5, False, INK, spacing=1.25)
tx(s, 9.55, 4.65, 3.3, 0.35, "数据", 12, True, GREEN)
tx(s, 9.55, 5.0, 3.3, 0.8, "CloudBase 文档库 3 集合\n云存储签名 URL（1 小时）", 10.5, False, INK, spacing=1.25)
tx(s, 9.55, 6.0, 3.3, 0.35, "模型", 12, True, GREEN)
tx(s, 9.55, 6.35, 3.3, 0.6, "豆包 doubao-seed-2-1-lite-260915\nJSON Schema 严格输出", 10.5, False, INK, spacing=1.25)

# 5 数据
s = slide_base("04 / 数据与多用户")
tx(s, 0.65, 0.95, 11.8, 0.7, "四个云端集合 + 一个本机兜底：预算与任务强一致", 27, True, INK)
rows = [
    ("yanhe_meta", "预算单例：总额 30 元、已用、当前任务、对话子预算 5 元"),
    ("yanhe_jobs", "任务全生命周期：状态机、素材、结果、用量、预留/结算"),
    ("yanhe_uploads", "上传凭证：一次任务最多一个，1 小时有效，消费后不可复用"),
    ("yanhe_cases", "云端案例：owner__caseId，每人 50 条，软删除，会话 ≤ 200KB"),
]
for i, (n, d) in enumerate(rows):
    y = 1.6 + i * 1.0
    r = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.65), Inches(y), Inches(8.1), Inches(0.84))
    r.adjustments[0] = 0.08; r.fill.solid(); r.fill.fore_color.rgb = WHITE
    r.line.color.rgb = LINE; r.line.width = Pt(0.75)
    tx(s, 0.9, y + 0.16, 2.0, 0.35, n, 13, True, GREEN)
    tx(s, 2.95, y + 0.1, 5.6, 0.62, d, 9.8, False, INK, spacing=1.2)
tx(s, 0.65, 5.75, 8.2, 0.8, "关系：jobId 串起任务与凭证；案例 _id = owner__caseId；meta 单例做全局串行；端侧只留缓存，不直连数据库。", 9.8, False, GRAY, spacing=1.3)
tx(s, 9.15, 1.65, 3.55, 0.35, "隔离", 12, True, GREEN)
tx(s, 9.15, 2.0, 3.6, 1.2, "owner 由云函数上下文取，不信任端侧传入；只有云函数能读写。", 10.2, False, INK, spacing=1.3)
tx(s, 9.15, 3.25, 3.55, 0.35, "案例", 12, True, GREEN)
tx(s, 9.15, 3.6, 3.6, 1.2, "本机最多 30 条兜底；云端最多 50 条；先存本机再异步同步，失败不阻断。", 10.2, False, INK, spacing=1.3)
tx(s, 9.15, 4.85, 3.55, 0.35, "预算", 12, True, GREEN)
tx(s, 9.15, 5.2, 3.6, 1.2, "纯文字预扣 0.1 元、带媒体 13 元；总预算 30 元；失败保留占用不自动清零。", 10.2, False, INK, spacing=1.3)

# 6 模型
s = slide_base("05 / 大模型工程")
tx(s, 0.65, 0.95, 11.8, 0.7, "把“会编”的模型，约束成可校验的组件", 28, True, INK)
cols = [
    ("输入", "场景 + 原文\n规则命中（最多 40 条）\n命中的法条原文（最多 4 条）", GREEN),
    ("约束", "三硬条：不补事实 / 引用回原文 / 不确定转人工\nJSON Schema strict + 服务端二次校验\n引用必须能对回原文，否则降级人工", ACCENT),
    ("失败", "素材/模型/网络失败 → 写清原因转人工\n法条引用未登记/已改号 → 加待办\n绝不写“未发现问题”", GREEN),
]
for i, (t, b, c) in enumerate(cols):
    card(s, 0.65 + i * 4.02, 1.9, 3.8, 2.55, t, b, accent=c, title_size=15, body_size=10.8)
stats = [("4 模态", "文字/图片/音频/视频"), ("44–66 s", "单次真实云端"), ("0.008 元", "文字单次"), ("30 元", "总预算上限")]
for i, (n, l) in enumerate(stats):
    x = 0.65 + i * 3.08
    tx(s, x, 4.95, 2.9, 0.6, n, 24, True, GREEN)
    tx(s, x, 5.55, 2.9, 0.35, l, 10.5, False, GRAY)
tx(s, 0.65, 6.15, 11.9, 0.5, "audit-v1 真出过“多款口味”编造事故；v2 的三条硬约束就是从这次事故来的。", 11.5, False, GRAY)

# 7 证据
s = slide_base("06 / 证据")
tx(s, 0.65, 0.95, 11.8, 0.7, "不是“跑通过”，而是可复现的数字与边界", 28, True, INK)
nums = [("50", "条标注集", "31 官方改编 / 12 构造 / 7 合规"), ("445", "离线单测", "30 个文件，1.1 秒"),
        ("10", "Mongo 集成", "2 个文件，真实事务"), ("82.2%", "真实模型召回", "99 / 118；案例 95.3%")]
for i, (n, l, sub) in enumerate(nums):
    x = 0.65 + i * 3.08
    tx(s, x, 1.8, 2.9, 0.8, n, 34, True, GREEN)
    tx(s, x, 2.62, 2.9, 0.3, l, 11.5, True, INK)
    tx(s, x, 2.95, 2.9, 0.3, sub, 9, False, GRAY)
tx(s, 0.65, 3.55, 7.4, 0.35, "C01 单例模型回放", 12, True, GREEN)
tx(s, 0.65, 3.9, 7.2, 1.4, "召回 5/5（100%）、精确率 6/12（50.0%）；6 条未对上标注，其中 4 条是“非遗”正常引用被规则误报；K6 未成年监护人工项未命中。", 10.5, False, INK, spacing=1.3)
tx(s, 0.65, 4.55, 7.2, 0.7, "规则层 12.7% 是地板，模型补语义；两者都只给线索，最终结论仍由人确认。", 10.5, False, GRAY, spacing=1.3)
tx(s, 0.65, 5.35, 7.2, 1.0, "50 例真实模型（temperature=0，单次）：召回 82.2% / 精确率 76.4% / 案例 95.3% / 合规负例 0/7。未重复运行，不能宣称稳定准确率。", 10.5, True, ACCENT, spacing=1.25)
card(s, 8.05, 3.5, 4.65, 2.6, "复现命令",
     "npm.cmd test\nnpm.cmd run test:integration\nnpm.cmd run law:check\nnode eval/run-eval.mjs --rules\n\n真实 50 例：见 eval/README.md", body_size=10.5)
tx(s, 0.65, 6.3, 7.2, 0.35, "证据文件：eval/report-live-50-t0.md · eval/report-rules.md · docs/eval-gaps.md", 9.5, False, GRAY)

# 8 边界
s = slide_base("07 / 边界与下一步")
tx(s, 0.65, 0.95, 11.8, 0.7, "能演示，但还不是成熟商用产品", 29, True, INK)
tx(s, 0.65, 1.8, 5.6, 0.35, "明确不做", 13, True, ACCENT)
tx(s, 0.65, 2.2, 5.8, 2.5, "① 不判断内容真伪与授权状态\n② 不保证覆盖全部法规与平台规则\n③ 不替代律师、平台审核或行政认定\n④ 不对模型准确率作绝对承诺", 11.5, False, INK, spacing=1.5)
tx(s, 6.7, 1.8, 5.8, 0.35, "还缺什么", 13, True, ACCENT)
tx(s, 6.7, 2.2, 5.9, 2.5, "① 50 例再跑 1–2 次，给区间\n② 公网真实模型入口（缺 Render 账号）\n③ 云端集合/索引与双账号真机\n④ 真实商家试用与律师复核", 11.5, False, INK, spacing=1.5)
tx(s, 0.65, 3.55, 11.9, 0.5, "当前证据能证明流程与工程可信，但单次评测还不足以宣称“准确率已达标”。", 13, True, GREEN)
band = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.65), Inches(4.95), Inches(11.9), Inches(1.15))
band.adjustments[0] = 0.08; band.fill.solid(); band.fill.fore_color.rgb = GREEN; band.line.fill.background()
tx(s, 0.95, 5.1, 11.3, 0.4, "下一步：Key → 12 例冒烟 → 50 例全量 → 部署 Render → 真实试用 → 律师复核", 14, True, WHITE)
tx(s, 0.95, 5.6, 11.3, 0.4, "机器负责发现和提示，人负责核实和确认，所有结论都能回到原文。", 11.5, False, LIGHT)
tx(s, 0.65, 6.35, 11.9, 0.35, "冻结证据与命令见 docs/competition-matrix.md、docs/qna.md；离线演示与规则报告在 08_评审发布包。", 9.5, False, GRAY)

prs.save(OUT)
print("saved", OUT, os.path.getsize(OUT))



