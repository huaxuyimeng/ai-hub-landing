/**
 * 项目级"查重式"报告渲染（服务端专用：依赖 docx / pdf-lib）
 *
 * 把 analyzeProject 的结构化结果铺成论文查重报告的版式：
 *   元信息 → 总疑似度 + AI 参与度 + 结论 → 七步判断顺序 → 分项评分表 → 证据清单 → 人工痕迹 → 一句话总结 → 方法与边界
 * 排版内核复用 src/lib/report/kit.ts（md/html/doc/docx/pdf 五种真格式）。
 */

import { renderDoc, type DocBlock, type DocFormat, type DocModel } from '../report-kit.mjs';
import type { ProjectPart, ProjectReport, ProjectStep } from './project.ts';

function pct(n: number): string {
  return `${n}%`;
}

function partRow(p: ProjectPart): string[] {
  return [
    p.name,
    p.kind === 'organization' ? '—' : p.files.length > 0 ? p.files.join('\n') : '—',
    String(p.lines || '—'),
    String(p.ownScore),
    String(p.score),
    `${p.tierEmoji} ${p.tierLabel}`,
  ];
}

function stepBlock(s: ProjectStep): DocBlock[] {
  const out: DocBlock[] = [
    { t: 'h2', text: `${s.step}. ${s.name}　[证据强度：${s.strength}]` },
    { t: 'p', text: `问：${s.question}`, muted: true },
    { t: 'p', text: s.verdict },
  ];
  for (const e of s.evidence) out.push({ t: 'bullet', text: e });
  return out;
}

export function buildProjectDocModel(r: ProjectReport): DocModel {
  const blocks: DocBlock[] = [];

  blocks.push({
    t: 'p',
    text: `检测对象：${r.name}　|　生成时间：${r.generatedAt}　|　规则版本：${r.ruleVersion}`,
    muted: true,
  });
  blocks.push({
    t: 'p',
    text: `规模：${r.stats.files} 个文件 · ${r.stats.lines} 行 · ${r.stats.projects} 个独立项目 · 语言：${r.stats.languages.join(' / ') || '—'}`,
    muted: true,
  });

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '一、总疑似度' });
  blocks.push({ t: 'p', text: `整体疑似 AI 生成：${r.score} / 100`, bold: true });
  blocks.push({ t: 'p', text: `判定档位：${r.tierEmoji} ${r.tierLabel}` });
  blocks.push({ t: 'p', text: `AI 参与度估计：${pct(r.aiInvolvement)} 以上`, bold: true });
  blocks.push({ t: 'p', text: `判断：${r.conclusion}` });
  blocks.push({ t: 'p', text: `项目上下文分（整体组织与打包方式）：${r.contextScore} / 100`, muted: true });

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '二、判断顺序（七步）' });
  for (const s of r.pipeline) blocks.push(...stepBlock(s));

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '三、分项评分' });
  blocks.push({
    t: 'table',
    head: ['部分', '文件', '行数', '自身证据分', '疑似 AI 分', '档位'],
    rows: r.parts.map(partRow),
  });
  blocks.push({
    t: 'p',
    text: '分项分 = 0.6 × 自身证据分 + 0.4 × 项目上下文分（整体组织与打包方式）；综合分 = 各分项分的算术平均。',
    muted: true,
  });
  for (const p of r.parts) {
    if (p.basis.length === 0) continue;
    blocks.push({ t: 'h2', text: `${p.name}　${p.score} / 100` });
    blocks.push({ t: 'p', text: `主要依据（自身 R=${p.R}，命中 ${p.hits.length} 条）：`, muted: true });
    for (const b of p.basis) blocks.push({ t: 'bullet', text: b });
  }

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '四、证据清单' });
  blocks.push({
    t: 'table',
    head: ['层', '规则', '权重', '位置', '说明'],
    rows: r.evidence.map((h) => [
      h.layer,
      h.title,
      `${h.kind === 'anti' ? '-' : '+'}${h.weight}`,
      `${h.file}:L${h.line}`,
      h.note ?? h.snippet ?? '',
    ]),
  });

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '五、人工痕迹' });
  if (r.humanTraces.length === 0) {
    blocks.push({ t: 'p', text: '未发现明显的人工整理痕迹。' });
  } else {
    for (const t of r.humanTraces) blocks.push({ t: 'bullet', text: t });
  }

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '六、一句话总结' });
  blocks.push({ t: 'p', text: r.oneLiner, bold: true });

  blocks.push({ t: 'spacer' });
  blocks.push({ t: 'h1', text: '七、方法与边界' });
  blocks.push({
    t: 'p',
    text: '主链路零 token：行级正则 + 复合计数 + 结构/组织规则，同输入同输出，可复现。分层置信：T0 元数据一票定档，T5 反信号往下压分。',
  });
  blocks.push({
    t: 'p',
    text: 'v1 边界（诚实标注）：本报告是词法/行级与结构近似判定，不含 AST 语义比对、不含 git 历史扫描、不校验依赖注册表。判定结果是概率性疑似度，不是"是否由 AI 生成"的证明。',
    muted: true,
  });

  return { title: `项目 AI 生成疑似度报告 · ${r.name}`, blocks };
}

export async function renderProjectReport(
  r: ProjectReport,
  format: DocFormat,
): Promise<{ bytes: Uint8Array; ext: string; mime: string }> {
  return renderDoc(buildProjectDocModel(r), format);
}
