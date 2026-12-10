/**
 * 查重式报告组装：总疑似度 / 占比 / 七步 / 分项表 / 证据表 / 代码块
 */
import { scanSmellFiles } from './smell/detector.bundle.mjs'
import { analyzeProject } from './smell/project.bundle.mjs'
import { buildProjectDocModel } from './smell/project-report.bundle.mjs'
import { renderDoc, renderHtmlDoc, renderMarkdownDoc } from './report-kit.mjs'

const LAYER_LABEL = {
  T0: 'T0 元数据',
  T1: 'T1 视觉样式',
  T2: 'T2 注释文案',
  T3: 'T3 结构复合',
  T4: 'T4 统计命名',
  T5: 'T5 反信号',
}

function aiInvolvementFromScore(score) {
  return Math.max(0, Math.min(99, Math.round(score * 0.95 + (score >= 80 ? 5 : 0))))
}

function layerBars(layers) {
  const entries = Object.entries(layers || {})
  const total = entries.reduce((n, [, v]) => n + Number(v || 0), 0) || 1
  return {
    t: 'bars',
    rows: entries.map(([k, v]) => {
      const count = Number(v || 0)
      const ratio = Math.round((count / total) * 100)
      return {
        label: LAYER_LABEL[k] || k,
        count,
        pct: `${ratio}%`,
        ratio,
      }
    }),
  }
}

/** 单文件 AI 味 → 查重式 DocModel */
export function buildSmellPlagiarismModel(smell, opts = {}) {
  const name = opts.name || smell.perFile?.[0]?.file || 'snippet'
  const involvement = aiInvolvementFromScore(smell.score)
  const blocks = []

  blocks.push({
    t: 'p',
    text: `检测对象：${name}　|　生成时间：${opts.generatedAt || new Date().toISOString()}　|　规则版本：${smell.ruleVersion}`,
    muted: true,
  })
  blocks.push({
    t: 'p',
    text: `规模：${smell.stats.files} 个文件 · ${smell.stats.lines} 行 · 信号 ${smell.stats.signalHits} · 反信号 ${smell.stats.antiHits}`,
    muted: true,
  })

  blocks.push({ t: 'spacer' })
  blocks.push({ t: 'h1', text: '一、总疑似度' })
  blocks.push({
    t: 'scorebox',
    cards: [
      { value: `${smell.score} / 100`, label: '整体疑似 AI 生成' },
      { value: `${involvement}%+`, label: 'AI 参与度估计' },
      { value: `R=${smell.R}`, label: '证据强度' },
    ],
  })
  blocks.push({ t: 'badge', text: smell.tierLabel })
  blocks.push({
    t: 'p',
    text: `判定档位：${smell.tierLabel}`,
    bold: true,
  })
  if (smell.fingerprint?.detail) {
    blocks.push({ t: 'p', text: `指纹：${smell.fingerprint.detail}` })
  }

  blocks.push({ t: 'spacer' })
  blocks.push({ t: 'h1', text: '二、六层信号占比' })
  blocks.push(layerBars(smell.layers))
  blocks.push({
    t: 'p',
    text: '浓度公式：A = 100 × (1 − e^(−R/40))；R = Σ(权重 × 层系数) − Σ(反信号)。T0 一票定档，T5 压分。',
    muted: true,
  })

  blocks.push({ t: 'spacer' })
  blocks.push({ t: 'h1', text: '三、文件热力' })
  blocks.push({
    t: 'table',
    head: ['文件', '行数', '疑似行', '疑似度'],
    rows: (smell.perFile || []).map((f) => [f.file, String(f.lines), String(f.suspectLines), String(f.score)]),
  })

  blocks.push({ t: 'spacer' })
  blocks.push({ t: 'h1', text: '四、证据清单（按权重）' })
  blocks.push({
    t: 'table',
    head: ['层', '规则', '权重', '位置', '说明'],
    rows: (smell.evidence || []).slice(0, 40).map((h) => [
      h.layer,
      h.title,
      `${h.kind === 'anti' ? '-' : '+'}${h.weight}`,
      `${h.file}:L${h.line}`,
      h.note || '',
    ]),
  })

  blocks.push({ t: 'spacer' })
  blocks.push({ t: 'h1', text: '五、证据代码块' })
  for (const h of (smell.evidence || []).slice(0, 12)) {
    blocks.push({ t: 'h2', text: `[${h.layer}] ${h.title}　@${h.file}:L${h.line}` })
    if (h.snippet) blocks.push({ t: 'code', text: h.snippet })
    if (h.note) blocks.push({ t: 'p', text: h.note, muted: true })
  }

  blocks.push({ t: 'spacer' })
  blocks.push({ t: 'h1', text: '六、方法与边界' })
  blocks.push({
    t: 'p',
    text: '主链路零 token：行级正则 + 复合计数 + 色域判定，同输入同输出。本报告是概率性疑似度，不是“是否由 AI 生成”的证明。',
    muted: true,
  })

  return { title: `AI 生成疑似度报告 · ${name}`, blocks }
}

/** 增强项目查重模型：补占比条 + 代码块 */
export function enhanceProjectDocModel(project, smell) {
  const base = buildProjectDocModel(project)
  const insertAt = base.blocks.findIndex((b) => b.t === 'h1' && String(b.text).includes('判断顺序'))
  const extra = [
    { t: 'spacer' },
    { t: 'h1', text: '一附、六层信号占比' },
    layerBars(smell?.layers || { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 }),
  ]
  // scorebox after 总疑似度 header content
  const headIdx = base.blocks.findIndex((b) => b.t === 'h1' && String(b.text).includes('总疑似度'))
  if (headIdx >= 0) {
    base.blocks.splice(headIdx + 1, 0, {
      t: 'scorebox',
      cards: [
        { value: `${project.score} / 100`, label: '整体疑似 AI 生成' },
        { value: `${project.aiInvolvement}%+`, label: 'AI 参与度估计' },
        { value: `${project.contextScore} / 100`, label: '项目上下文分' },
      ],
    })
    base.blocks.splice(headIdx + 2, 0, { t: 'badge', text: project.tierLabel })
  }
  if (insertAt >= 0) base.blocks.splice(insertAt, 0, ...extra)
  else base.blocks.push(...extra)

  // evidence code samples
  const codeHits = (project.evidence || []).filter((h) => h.snippet).slice(0, 10)
  if (codeHits.length) {
    base.blocks.push({ t: 'spacer' })
    base.blocks.push({ t: 'h1', text: '证据代码摘录' })
    for (const h of codeHits) {
      base.blocks.push({ t: 'h2', text: `[${h.layer}] ${h.title}　@${h.file}:L${h.line}` })
      base.blocks.push({ t: 'code', text: h.snippet })
    }
  }
  return base
}

export function analyzeForReports(code, filename = 'snippet.ts') {
  const files = [{ filename, code }]
  const smell = scanSmellFiles(files)
  const project = analyzeProject(String(filename).replace(/\.[^.]+$/, '') || 'target', [{ rel: filename, code }], {})
  return { smell, project }
}

export async function renderPlagiarismArtifacts(code, opts = {}) {
  const filename = opts.filename || 'snippet.ts'
  const { smell, project } = analyzeForReports(code, filename)
  const projectModel = enhanceProjectDocModel(project, smell)
  const smellModel = buildSmellPlagiarismModel(smell, {
    name: filename,
    generatedAt: opts.generatedAt || new Date().toISOString(),
  })

  const formats = opts.formats || ['html', 'pdf', 'md']
  const out = []
  for (const format of formats) {
    const a = await renderDoc(projectModel, format)
    out.push({
      key: 'project',
      name: `00-项目AI生成疑似度报告.${a.ext}`,
      bytes: a.bytes,
      format,
    })
    const b = await renderDoc(smellModel, format)
    out.push({
      key: 'smell',
      name: `02-AI味检测报告.${a.ext}`,
      bytes: b.bytes,
      format,
    })
  }
  return { smell, project, projectModel, smellModel, files: out }
}

export { renderHtmlDoc, renderMarkdownDoc }
