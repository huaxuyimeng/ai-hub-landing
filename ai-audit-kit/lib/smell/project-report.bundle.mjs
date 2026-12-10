// ai-audit-kit/lib/smell/project-report.ts
import { renderDoc } from "../report-kit.mjs";
function pct(n) {
  return `${n}%`;
}
function partRow(p) {
  return [
    p.name,
    p.kind === "organization" ? "\u2014" : p.files.length > 0 ? p.files.join("\n") : "\u2014",
    String(p.lines || "\u2014"),
    String(p.ownScore),
    String(p.score),
    `${p.tierEmoji} ${p.tierLabel}`
  ];
}
function stepBlock(s) {
  const out = [
    { t: "h2", text: `${s.step}. ${s.name}\u3000[\u8BC1\u636E\u5F3A\u5EA6\uFF1A${s.strength}]` },
    { t: "p", text: `\u95EE\uFF1A${s.question}`, muted: true },
    { t: "p", text: s.verdict }
  ];
  for (const e of s.evidence) out.push({ t: "bullet", text: e });
  return out;
}
function buildProjectDocModel(r) {
  const blocks = [];
  blocks.push({
    t: "p",
    text: `\u68C0\u6D4B\u5BF9\u8C61\uFF1A${r.name}\u3000|\u3000\u751F\u6210\u65F6\u95F4\uFF1A${r.generatedAt}\u3000|\u3000\u89C4\u5219\u7248\u672C\uFF1A${r.ruleVersion}`,
    muted: true
  });
  blocks.push({
    t: "p",
    text: `\u89C4\u6A21\uFF1A${r.stats.files} \u4E2A\u6587\u4EF6 \xB7 ${r.stats.lines} \u884C \xB7 ${r.stats.projects} \u4E2A\u72EC\u7ACB\u9879\u76EE \xB7 \u8BED\u8A00\uFF1A${r.stats.languages.join(" / ") || "\u2014"}`,
    muted: true
  });
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u4E00\u3001\u603B\u7591\u4F3C\u5EA6" });
  blocks.push({ t: "p", text: `\u6574\u4F53\u7591\u4F3C AI \u751F\u6210\uFF1A${r.score} / 100`, bold: true });
  blocks.push({ t: "p", text: `\u5224\u5B9A\u6863\u4F4D\uFF1A${r.tierEmoji} ${r.tierLabel}` });
  blocks.push({ t: "p", text: `AI \u53C2\u4E0E\u5EA6\u4F30\u8BA1\uFF1A${pct(r.aiInvolvement)} \u4EE5\u4E0A`, bold: true });
  blocks.push({ t: "p", text: `\u5224\u65AD\uFF1A${r.conclusion}` });
  blocks.push({ t: "p", text: `\u9879\u76EE\u4E0A\u4E0B\u6587\u5206\uFF08\u6574\u4F53\u7EC4\u7EC7\u4E0E\u6253\u5305\u65B9\u5F0F\uFF09\uFF1A${r.contextScore} / 100`, muted: true });
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u4E8C\u3001\u5224\u65AD\u987A\u5E8F\uFF08\u4E03\u6B65\uFF09" });
  for (const s of r.pipeline) blocks.push(...stepBlock(s));
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u4E09\u3001\u5206\u9879\u8BC4\u5206" });
  blocks.push({
    t: "table",
    head: ["\u90E8\u5206", "\u6587\u4EF6", "\u884C\u6570", "\u81EA\u8EAB\u8BC1\u636E\u5206", "\u7591\u4F3C AI \u5206", "\u6863\u4F4D"],
    rows: r.parts.map(partRow)
  });
  blocks.push({
    t: "p",
    text: "\u5206\u9879\u5206 = 0.6 \xD7 \u81EA\u8EAB\u8BC1\u636E\u5206 + 0.4 \xD7 \u9879\u76EE\u4E0A\u4E0B\u6587\u5206\uFF08\u6574\u4F53\u7EC4\u7EC7\u4E0E\u6253\u5305\u65B9\u5F0F\uFF09\uFF1B\u7EFC\u5408\u5206 = \u5404\u5206\u9879\u5206\u7684\u7B97\u672F\u5E73\u5747\u3002",
    muted: true
  });
  for (const p of r.parts) {
    if (p.basis.length === 0) continue;
    blocks.push({ t: "h2", text: `${p.name}\u3000${p.score} / 100` });
    blocks.push({ t: "p", text: `\u4E3B\u8981\u4F9D\u636E\uFF08\u81EA\u8EAB R=${p.R}\uFF0C\u547D\u4E2D ${p.hits.length} \u6761\uFF09\uFF1A`, muted: true });
    for (const b of p.basis) blocks.push({ t: "bullet", text: b });
  }
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u56DB\u3001\u8BC1\u636E\u6E05\u5355" });
  blocks.push({
    t: "table",
    head: ["\u5C42", "\u89C4\u5219", "\u6743\u91CD", "\u4F4D\u7F6E", "\u8BF4\u660E"],
    rows: r.evidence.map((h) => [
      h.layer,
      h.title,
      `${h.kind === "anti" ? "-" : "+"}${h.weight}`,
      `${h.file}:L${h.line}`,
      h.note ?? h.snippet ?? ""
    ])
  });
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u4E94\u3001\u4EBA\u5DE5\u75D5\u8FF9" });
  if (r.humanTraces.length === 0) {
    blocks.push({ t: "p", text: "\u672A\u53D1\u73B0\u660E\u663E\u7684\u4EBA\u5DE5\u6574\u7406\u75D5\u8FF9\u3002" });
  } else {
    for (const t of r.humanTraces) blocks.push({ t: "bullet", text: t });
  }
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u516D\u3001\u4E00\u53E5\u8BDD\u603B\u7ED3" });
  blocks.push({ t: "p", text: r.oneLiner, bold: true });
  blocks.push({ t: "spacer" });
  blocks.push({ t: "h1", text: "\u4E03\u3001\u65B9\u6CD5\u4E0E\u8FB9\u754C" });
  blocks.push({
    t: "p",
    text: "\u4E3B\u94FE\u8DEF\u96F6 token\uFF1A\u884C\u7EA7\u6B63\u5219 + \u590D\u5408\u8BA1\u6570 + \u7ED3\u6784/\u7EC4\u7EC7\u89C4\u5219\uFF0C\u540C\u8F93\u5165\u540C\u8F93\u51FA\uFF0C\u53EF\u590D\u73B0\u3002\u5206\u5C42\u7F6E\u4FE1\uFF1AT0 \u5143\u6570\u636E\u4E00\u7968\u5B9A\u6863\uFF0CT5 \u53CD\u4FE1\u53F7\u5F80\u4E0B\u538B\u5206\u3002"
  });
  blocks.push({
    t: "p",
    text: 'v1 \u8FB9\u754C\uFF08\u8BDA\u5B9E\u6807\u6CE8\uFF09\uFF1A\u672C\u62A5\u544A\u662F\u8BCD\u6CD5/\u884C\u7EA7\u4E0E\u7ED3\u6784\u8FD1\u4F3C\u5224\u5B9A\uFF0C\u4E0D\u542B AST \u8BED\u4E49\u6BD4\u5BF9\u3001\u4E0D\u542B git \u5386\u53F2\u626B\u63CF\u3001\u4E0D\u6821\u9A8C\u4F9D\u8D56\u6CE8\u518C\u8868\u3002\u5224\u5B9A\u7ED3\u679C\u662F\u6982\u7387\u6027\u7591\u4F3C\u5EA6\uFF0C\u4E0D\u662F"\u662F\u5426\u7531 AI \u751F\u6210"\u7684\u8BC1\u660E\u3002',
    muted: true
  });
  return { title: `\u9879\u76EE AI \u751F\u6210\u7591\u4F3C\u5EA6\u62A5\u544A \xB7 ${r.name}`, blocks };
}
async function renderProjectReport(r, format) {
  return renderDoc(buildProjectDocModel(r), format);
}
export {
  buildProjectDocModel,
  renderProjectReport
};
