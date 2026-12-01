# -*- coding: utf-8 -*-
"""把 docs/capability-boundary.md 渲染成 DOCX（再用 Word 导 PDF）。

用法（在仓库根目录）：
  python docs/render-boundary.py
输出：
  docs/capability-boundary.docx
"""
import os
import re
import sys

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "docs", "capability-boundary.md")
DST = os.path.join(ROOT, "docs", "capability-boundary.docx")

GREEN = RGBColor(0x2F, 0x57, 0x47)
GREY = RGBColor(0x66, 0x66, 0x66)
ACCENT = RGBColor(0xB4, 0x55, 0x2D)


def set_cn_font(run, name="宋体", size=10.5, bold=False, color=None):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color


def shade(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tcPr.append(shd)


def add_inline(par, text, size=10.5, color=None):
    """支持 **粗体** 与 `代码`。"""
    parts = re.split(r"(\*\*.+?\*\*|`.+?`)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            run = par.add_run(part[2:-2])
            set_cn_font(run, "宋体", size, True, color)
        elif part.startswith("`") and part.endswith("`"):
            run = par.add_run(part[1:-1])
            set_cn_font(run, "Consolas", size - 0.5, False, ACCENT)
        else:
            run = par.add_run(part)
            set_cn_font(run, "宋体", size, False, color)


def build():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Cm(1.7)
    section.bottom_margin = Cm(1.6)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)

    normal = doc.styles["Normal"]
    normal.font.name = "宋体"
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")
    normal.paragraph_format.line_spacing = 1.12
    normal.paragraph_format.space_after = Pt(2)

    lines = open(SRC, encoding="utf-8").read().splitlines()
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue

        if line.startswith("```"):
            i += 1
            code = []
            while i < len(lines) and not lines[i].startswith("```"):
                code.append(lines[i])
                i += 1
            i += 1
            par = doc.add_paragraph()
            par.paragraph_format.left_indent = Cm(0.5)
            par.paragraph_format.space_before = Pt(3)
            par.paragraph_format.space_after = Pt(6)
            for idx, code_line in enumerate(code):
                run = par.add_run(code_line)
                set_cn_font(run, "Consolas", 9, False, GREY)
                if idx < len(code) - 1:
                    run.add_break()
            pPr = par._p.get_or_add_pPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:fill"), "F2F2F0")
            pPr.append(shd)
            continue

        if line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            if len(rows) >= 2 and set(rows[1][0]) <= set("-: "):
                header, body = rows[0], rows[2:]
            else:
                header, body = rows[0], rows[1:]
            table = doc.add_table(rows=1, cols=len(header))
            table.style = "Table Grid"
            table.alignment = WD_TABLE_ALIGNMENT.CENTER
            trPr = table.rows[0]._tr.get_or_add_trPr()
            tblHeader = OxmlElement("w:tblHeader")
            tblHeader.set(qn("w:val"), "true")
            trPr.append(tblHeader)
            for idx, text in enumerate(header):
                cell = table.rows[0].cells[idx]
                cell.text = ""
                par = cell.paragraphs[0]
                add_inline(par, text, 9.0, GREEN)
                for run in par.runs:
                    run.font.bold = True
                shade(cell, "E8F0E5")
            for row in body:
                cells = table.add_row().cells
                for idx, text in enumerate(row[: len(header)]):
                    par = cells[idx].paragraphs[0]
                    add_inline(par, text, 9.0)
            doc.add_paragraph().paragraph_format.space_after = Pt(2)
            continue

        if line.startswith("# "):
            par = doc.add_paragraph()
            par.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = par.add_run(line[2:].strip())
            set_cn_font(run, "黑体", 18, True, GREEN)
            par.paragraph_format.space_after = Pt(6)
        elif line.startswith("## "):
            par = doc.add_paragraph()
            run = par.add_run(line[3:].strip())
            set_cn_font(run, "黑体", 13, True, GREEN)
            par.paragraph_format.space_before = Pt(8)
            par.paragraph_format.space_after = Pt(4)
        elif line.startswith("### "):
            par = doc.add_paragraph()
            run = par.add_run(line[4:].strip())
            set_cn_font(run, "黑体", 11.5, True, GREEN)
            par.paragraph_format.space_before = Pt(6)
            par.paragraph_format.space_after = Pt(2)
        elif line.startswith("> "):
            par = doc.add_paragraph()
            par.paragraph_format.left_indent = Cm(0.4)
            add_inline(par, line[2:].strip(), 9.5, GREY)
        elif re.match(r"^\d+\.\s", line):
            par = doc.add_paragraph(style="List Number")
            add_inline(par, re.sub(r"^\d+\.\s", "", line))
        elif line.startswith("- "):
            par = doc.add_paragraph(style="List Bullet")
            add_inline(par, line[2:].strip())
        else:
            par = doc.add_paragraph()
            add_inline(par, line.strip())
        i += 1

    doc.save(DST)
    print("saved", DST)


if __name__ == "__main__":
    build()

