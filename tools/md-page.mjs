#!/usr/bin/env node
// 极简 Markdown → 单页 HTML（标题/段落/列表/表格/代码/加粗/行内代码），用于把评测报告挂到静态站。
export function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inline(s) {
  return escapeHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
}

function cells(line) {
  return line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
}

export function renderMarkdown(md, { title = "", subtitle = "" } = {}) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    if (line.startsWith("```")) {
      const buf = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith("```")) { buf.push(lines[i]); i += 1; }
      i += 1;
      out.push(`<pre><code>${escapeHtml(buf.join("\n"))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (line.startsWith("|")) {
      const head = cells(line);
      i += 1;
      if (i < lines.length && /^\|[\s:|-]+\|$/.test(lines[i])) i += 1;
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) { rows.push(cells(lines[i])); i += 1; }
      out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, "")); i += 1; }
      out.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, "")); i += 1; }
      out.push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`);
      continue;
    }
    if (line.startsWith(">")) {
      out.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`);
      i += 1;
      continue;
    }
    out.push(`<p>${inline(line)}</p>`);
    i += 1;
  }
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
:root { --green:#2f5747; --cream:#f7f5ec; --ink:#24312b; --muted:#66746c; --line:#d9d5c6; }
* { box-sizing: border-box; }
body { margin:0; background:var(--cream); color:var(--ink); font:15px/1.75 "Microsoft YaHei","PingFang SC",system-ui,sans-serif; }
.wrap { max-width: 960px; margin:0 auto; padding:52px 22px 80px; }
.top { display:flex; justify-content:space-between; gap:12px; align-items:center; border-bottom:1px solid var(--line); padding-bottom:14px; margin-bottom:26px; }
.top a { color:var(--green); text-decoration:none; font-size:14px; }
h1 { color:var(--green); font-size:28px; margin:0 0 6px; }
h2 { color:var(--green); font-size:20px; margin:30px 0 8px; }
h3 { color:var(--green); font-size:16px; margin:22px 0 6px; }
.sub { color:var(--muted); font-size:13px; margin:0 0 24px; }
table { border-collapse:collapse; width:100%; margin:14px 0 18px; font-size:13.5px; background:#fff; }
th, td { border:1px solid var(--line); padding:8px 10px; text-align:left; vertical-align:top; }
th { background:#e8f0e5; color:var(--green); }
code { background:#efede2; padding:1px 5px; border-radius:4px; }
pre { background:#efede2; padding:14px; border-radius:8px; overflow:auto; font-size:13px; }
blockquote { margin:14px 0; padding:10px 14px; border-left:4px solid #b4552d; background:#fbf6ef; color:var(--ink); }
ul, ol { padding-left:22px; }
li { margin:4px 0; }
a { color:var(--green); }
</style></head>
<body><div class="wrap">
<div class="top"><a href="../index.html">← 评审材料首页</a><a href="index.html">规则层评测报告</a></div>
<h1>${escapeHtml(title)}</h1>${subtitle ? `<p class="sub">${escapeHtml(subtitle)}</p>` : ""}
${out.join("\n")}
</div></body></html>`;
}

if (process.argv[1] && process.argv[1].endsWith("md-page.mjs")) {
  const fs = await import("node:fs");
  const [src, dst, title] = process.argv.slice(2);
  fs.writeFileSync(dst, renderMarkdown(fs.readFileSync(src, "utf8"), { title: title || "评测材料" }), "utf8");
  console.log("written:", dst);
}
