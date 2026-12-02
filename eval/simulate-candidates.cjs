#!/usr/bin/env node
// 候选词条离线模拟：不改进生产词库，只估算“如果加入这 7 条规则”的召回增益与合规负例误报。
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const cases = JSON.parse(fs.readFileSync(path.join(root, "eval/cases.json"), "utf8"));
const rules = JSON.parse(fs.readFileSync(path.join(root, "eval/candidate-rules.json"), "utf8")).rules;
const baseline = JSON.parse(fs.readFileSync(path.join(root, "eval/report-live-50-t0.json"), "utf8"));
const missed = new Map(baseline.rows.filter((r) => r.expected > r.matched).map((r) => [r.id, r.expected - r.matched]));
const rawDir = path.join(root, "eval/replay/live-50-t0");
function norm(v) { return String(v || "").replace(/\s+/g, "").replace(/[，。；：、“”‘’（）()《》<>！？!?.,;:]/g, ""); }
function alreadyMatched(caseId, quote) {
  const file = path.join(rawDir, caseId + "-run.json");
  if (!fs.existsSync(file)) return false;
  const r = JSON.parse(fs.readFileSync(file, "utf8"));
  const texts = [];
  for (const f of r.findings || []) texts.push(f.quote, f.title, f.reason, f.suggestion, f.lawRef);
  const q = norm(quote);
  if (!q) return false;
  return texts.some((t) => {
    const x = norm(t);
    return x && (x.includes(q) || (q.includes(x) && x.length / q.length >= 0.6));
  });
}

const rows = [];
for (const rule of rules) {
  let labelHits = 0, caseHits = 0, cleanHits = 0;
  const hitCases = [], cleanCases = [], examples = [];
  for (const c of cases.cases) {
    const text = c.text || "";
    const hitPatterns = rule.patterns.filter((p) => text.includes(p));
    if (!hitPatterns.length) continue;
    if (c.type === "compliant") {
      cleanHits += 1;
      cleanCases.push(c.id);
      continue;
    }
    if (missed.has(c.id)) {
      caseHits += 1;
      hitCases.push(c.id);
      const labels = (c.expected || []).filter((e) => {
        const hit = hitPatterns.some((p) => (e.quote || "").includes(p) || p.includes(e.quote || ""));
        return hit && !alreadyMatched(c.id, e.quote);
      }).length;
      labelHits += labels;
      if (examples.length < 3) examples.push(`${c.id}:${hitPatterns.join("/")}`);
    }
  }
  rows.push({ id: rule.id, category: rule.category, caseHits, labelHits, cleanHits, hitCases, cleanCases, examples });
}

const totalNewLabels = rows.reduce((s, r) => s + r.labelHits, 0);
const totalClean = new Set(rows.flatMap((r) => r.cleanCases)).size;
const coveredCases = [...new Set(rows.flatMap((r) => r.hitCases))].sort();

const lines = [
  "# 候选词条离线模拟（不调用模型）",
  "",
  "> 仅估算“加入候选规则”的召回增益；候选未进入生产词库，lawRef 均标“待法务确认”。",
  "",
  `- 基线（report-live-50-t0）：召回 97/118，漏检案例 ${missed.size} 个（${[...missed.keys()].join("、")}）`,
  `- 候选覆盖的基线漏检案例：${coveredCases.length} 个（${coveredCases.join("、") || "无"}）`,
  `- 候选可新增命中的标注句：约 ${totalNewLabels} / 118`,
  `- 候选在 7 条合规负例上的误报：${totalClean} 例（${[...new Set(rows.flatMap((r) => r.cleanCases))].join("、") || "无"}）`,
  "",
  "| 候选 | 类别 | 覆盖漏检案例 | 新增标注 | 合规误报 | 例子 |",
  "| --- | --- | --- | --- | --- | --- |",
  ...rows.map((r) => `| ${r.id} | ${r.category} | ${r.caseHits}（${r.hitCases.join("、") || "—"}） | ${r.labelHits} | ${r.cleanHits}（${r.cleanCases.join("、") || "—"}） | ${r.examples.join("；") || "—"} |`),
  "",
  "## 怎么读",
  "",
  "- “新增标注”只统计基线漏检案例里的标注句，避免重复计数；",
  "- 合规误报按“案例”计，任一词条命中即算；",
  "- 数值是上限估算：真实模型可能同一句给多条线索，也可能给不同措辞；",
  "- 候选规则要进生产，至少还需要：法务确认 lawRef、补测试、对 50 例重跑验证。",
  "",
];

const out = path.join(root, "eval/report-candidates.md");
fs.writeFileSync(out, lines.join("\n"), "utf8");
console.log(lines.join("\n"));
console.log("\nwritten:", out);
