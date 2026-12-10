/**
 * 四类 PDF 报告渲染（pdf-lib + CJK 字体）
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

async function loadPdfLibs() {
  const { PDFDocument, rgb } = await import('pdf-lib')
  const fontkit = (await import('@pdf-lib/fontkit')).default
  return { PDFDocument, rgb, fontkit }
}

const FONT_CANDIDATES = [
  'C:/Windows/Fonts/simhei.ttf',
  'C:/Windows/Fonts/msyh.ttc',
  'C:/Windows/Fonts/simsun.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
]

const FONT_URL =
  process.env.AIHUB_CJK_FONT_URL ||
  'https://cdn.jsdelivr.net/gh/StellarCN/scp_zh@master/fonts/SimHei.ttf'

async function loadFontBytes() {
  for (const p of FONT_CANDIDATES) {
    if (existsSync(p)) return readFileSync(p)
  }
  const cacheDir = join(tmpdir(), 'aihub-audit')
  const cache = join(cacheDir, 'SimHei.ttf')
  if (existsSync(cache)) return readFileSync(cache)
  try {
    mkdirSync(cacheDir, { recursive: true })
    const res = await fetch(FONT_URL)
    if (!res.ok) throw new Error(`字体下载失败 ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    writeFileSync(cache, buf)
    return buf
  } catch (e) {
    throw new Error(`未找到中文字体，无法生成 PDF：${e.message}`)
  }
}

function pdfSafe(s) {
  return String(s ?? '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\t/g, '  ')
}

function wrapText(text, font, size, maxWidth) {
  const out = []
  for (const para of pdfSafe(text).split('\n')) {
    if (!para) {
      out.push('')
      continue
    }
    let line = ''
    for (const ch of para) {
      const next = line + ch
      if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
        out.push(line)
        line = ch
      } else line = next
    }
    if (line) out.push(line)
  }
  return out
}

async function renderBlocks(title, blocks) {
  const { PDFDocument, rgb, fontkit } = await loadPdfLibs()
  const fontBytes = await loadFontBytes()
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(fontBytes, { subset: true })

  const PAGE_W = 595.28
  const PAGE_H = 841.89
  const MARGIN = 48
  const MAX_W = PAGE_W - MARGIN * 2
  const BOTTOM = MARGIN
  let page = pdf.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN

  const write = (text, size, opts = {}) => {
    const color = opts.color || [0.08, 0.08, 0.1]
    const lines = wrapText(text, font, size, MAX_W - (opts.indent || 0))
    for (const ln of lines) {
      if (y - size < BOTTOM) {
        page = pdf.addPage([PAGE_W, PAGE_H])
        y = PAGE_H - MARGIN
      }
      if (ln) {
        page.drawText(ln, {
          x: MARGIN + (opts.indent || 0),
          y: y - size,
          size,
          font,
          color: rgb(color[0], color[1], color[2]),
        })
      }
      y -= size * 1.45
    }
    y -= opts.gap ?? 4
  }

  write(title, 18, { gap: 12 })
  for (const b of blocks) {
    if (b.t === 'h1') write(b.text, 14, { gap: 8 })
    else if (b.t === 'h2') write(b.text, 12, { gap: 6 })
    else if (b.t === 'p') write(b.text, b.muted ? 9.5 : 10.5, { color: b.muted ? [0.35, 0.35, 0.4] : [0.08, 0.08, 0.1], gap: 4 })
    else if (b.t === 'bullet') write(`· ${b.text}`, 10, { indent: 8, gap: 3 })
    else if (b.t === 'code') write(b.text, 9, { color: [0.2, 0.2, 0.25], indent: 6, gap: 4 })
    else if (b.t === 'spacer') y -= 8
  }

  return Buffer.from(await pdf.save())
}

function findingLines(list) {
  if (!list.length) return [{ t: 'p', text: '未发现命中项（公开体验规则集）。', muted: true }]
  const out = []
  for (const f of list) {
    out.push({ t: 'h2', text: `[${f.sev || f.layer || '-'}] ${f.title}` })
    out.push({ t: 'p', text: `来源：${f.source || '规则'} · 位置：L${f.line || '-'} · ${f.cat || f.dim || ''}` })
    if (f.snippet) out.push({ t: 'code', text: f.snippet })
    out.push({ t: 'p', text: `原因：${f.why || ''}` })
    if (f.fix) out.push({ t: 'p', text: `修复：${f.fix}` })
    out.push({ t: 'spacer' })
  }
  return out
}

export function buildReportModels(result) {
  const m = result.meta
  const llmNote = result.llm?.enabled
    ? `LLM 辅助：${result.llm.model}（in ${result.llm.usage.input} / out ${result.llm.usage.output}）`
    : 'LLM 辅助：未启用（仅确定性规则）'

  const commonHead = [
    { t: 'p', text: `目标文件：${m.filename}`, muted: true },
    { t: 'p', text: `生成时间：${m.generatedAt}`, muted: true },
    { t: 'p', text: `规则版本：${m.ruleVersion} · 模式：${m.mode}`, muted: true },
    { t: 'p', text: llmNote, muted: true },
    { t: 'spacer' },
  ]

  return {
    regression: {
      filename: '01-回归检测扫描漏洞报告.pdf',
      title: '回归检测扫描漏洞报告',
      blocks: [
        ...commonHead,
        { t: 'h1', text: '摘要' },
        {
          t: 'p',
          text: `高危/回归相关发现 ${result.buckets.regression.length} 条；全量多维发现 ${result.audit.total} 条。`,
        },
        { t: 'h1', text: '漏洞与回归命中' },
        ...findingLines(result.buckets.regression),
      ],
    },
    smell: {
      filename: '02-AI味检测报告.pdf',
      title: 'AI 味检测报告',
      blocks: [
        ...commonHead,
        { t: 'h1', text: '结论' },
        {
          t: 'p',
          text: `AI 疑似度 ${result.smell.score} / 100 · 档位：${result.smell.tier.label} · 证据强度 R=${result.smell.R}`,
        },
        ...(result.smell.llmAdjust
          ? [{ t: 'p', text: `LLM 档位微调：${result.smell.llmAdjust > 0 ? '+' : ''}${result.smell.llmAdjust}` }]
          : []),
        { t: 'h1', text: '维度贡献' },
        ...result.smell.dimensions.map((d) => ({ t: 'bullet', text: `${d.label}：${d.score}（命中 ${d.hits}）` })),
        { t: 'h1', text: 'AI 参与度信号' },
        ...findingLines(result.smell.hits),
        ...(result.llm?.reasoning
          ? [
              { t: 'h1', text: 'LLM 复核思考' },
              { t: 'p', text: result.llm.reasoning },
            ]
          : []),
      ],
    },
    security: {
      filename: '03-安全检查报告.pdf',
      title: '安全检查报告',
      blocks: [
        ...commonHead,
        { t: 'h1', text: '类别计数' },
        {
          t: 'p',
          text: `安全 ${result.audit.byCat.security || 0} · 越权 ${result.audit.byCat.authz || 0} · 事务 ${result.audit.byCat.txn || 0} · 边界 ${result.audit.byCat.boundary || 0} · 架构 ${result.audit.byCat.architecture || 0}`,
        },
        { t: 'h1', text: '安全相关发现' },
        ...findingLines(result.buckets.security),
        ...(result.llm?.findings?.length
          ? [
              { t: 'h1', text: 'LLM 增补发现' },
              ...findingLines(result.llm.findings),
            ]
          : []),
      ],
    },
    score: {
      filename: '04-确定性代码评分报告.pdf',
      title: '确定性代码评分报告',
      blocks: [
        ...commonHead,
        { t: 'h1', text: '综合评分' },
        {
          t: 'p',
          text: `质量分 ${result.score.quality} / 100 · 等级 ${result.score.grade}`,
        },
        {
          t: 'p',
          text: `扣分：缺陷 ${result.score.defectPenalty} · AI 痕迹加权 ${result.score.aiPenalty}`,
        },
        { t: 'h1', text: '分项得分' },
        { t: 'bullet', text: `安全健壮性：${result.score.dims.security}` },
        { t: 'bullet', text: `权限隔离：${result.score.dims.authz}` },
        { t: 'bullet', text: `架构约定：${result.score.dims.architecture}` },
        { t: 'bullet', text: `类型边界：${result.score.dims.boundary}` },
        { t: 'bullet', text: `人类工程痕迹：${result.score.dims.aiHuman}` },
        { t: 'h1', text: '影响评分的发现' },
        ...findingLines(result.buckets.scoreFindings.length ? result.buckets.scoreFindings : result.audit.findings),
      ],
    },
  }
}

export async function renderAllPdfs(result) {
  const models = buildReportModels(result)
  const files = []
  for (const key of ['regression', 'smell', 'security', 'score']) {
    const model = models[key]
    const bytes = await renderBlocks(model.title, model.blocks)
    files.push({ name: model.filename, bytes, key })
  }
  return files
}

export function renderMarkdownReports(result) {
  const models = buildReportModels(result)
  const out = {}
  for (const [key, model] of Object.entries(models)) {
    const lines = [`# ${model.title}`, '']
    for (const b of model.blocks) {
      if (b.t === 'h1') lines.push(`## ${b.text}`, '')
      else if (b.t === 'h2') lines.push(`### ${b.text}`, '')
      else if (b.t === 'p') lines.push(b.text, '')
      else if (b.t === 'bullet') lines.push(`- ${b.text}`)
      else if (b.t === 'code') lines.push('```', b.text, '```', '')
      else if (b.t === 'spacer') lines.push('')
    }
    out[key] = {
      name: model.filename.replace(/\.pdf$/i, '.md'),
      text: lines.join('\n'),
    }
  }
  return out
}
