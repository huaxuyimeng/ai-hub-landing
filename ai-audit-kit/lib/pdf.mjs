/**
 * 按四套 Harness 各出一份 PDF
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
  mkdirSync(cacheDir, { recursive: true })
  const res = await fetch(FONT_URL)
  if (!res.ok) throw new Error(`字体下载失败 ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(cache, buf)
  return buf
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
  let page = pdf.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN

  const write = (text, size, opts = {}) => {
    const color = opts.color || [0.08, 0.08, 0.1]
    const lines = wrapText(text, font, size, MAX_W - (opts.indent || 0))
    for (const ln of lines) {
      if (y - size < MARGIN) {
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

  write(title, 18, { gap: 10 })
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

function findingBlocks(list) {
  if (!list || !list.length) return [{ t: 'p', text: '本 Harness 未发现命中项。', muted: true }]
  const out = []
  for (const f of list) {
    out.push({ t: 'h2', text: `[${f.sev || f.layer || '-'}] ${f.title}` })
    out.push({
      t: 'p',
      text: `角色来源：${f.source || '规则'} · L${f.line || '-'} · ${f.cat || f.dim || ''} · ${f.verdict || ''}`,
    })
    if (f.snippet) out.push({ t: 'code', text: f.snippet })
    out.push({ t: 'p', text: `原因：${f.why || ''}` })
    if (f.fix) out.push({ t: 'p', text: `修复：${f.fix}` })
    out.push({ t: 'spacer' })
  }
  return out
}

export function buildReportModels(result) {
  const m = result.meta
  const H = result.harnesses
  const head = (role) => [
    { t: 'p', text: `Harness 角色：${role.name}（${role.title}）`, muted: true },
    { t: 'p', text: `职责：${role.mission}`, muted: true },
    { t: 'p', text: `目标文件：${m.filename}`, muted: true },
    { t: 'p', text: `生成时间：${m.generatedAt} · 规则 ${m.ruleVersion} · ${m.mode}`, muted: true },
    { t: 'spacer' },
  ]

  return {
    regression: {
      filename: '01-回归检测扫描漏洞报告.pdf',
      title: '回归检测扫描漏洞报告',
      blocks: [
        ...head(H.regression.role),
        { t: 'h1', text: '执行摘要' },
        {
          t: 'p',
          text: `发现 ${H.regression.stats.total} 条（P0 ${H.regression.stats.p0 || 0} / P1 ${H.regression.stats.p1 || 0}）。${H.regression.llm.summary || ''}`,
        },
        ...(H.regression.llm.riskLevel ? [{ t: 'p', text: `风险等级：${H.regression.llm.riskLevel}` }] : []),
        ...(H.regression.llm.reasoning ? [{ t: 'h1', text: '思考链' }, { t: 'p', text: H.regression.llm.reasoning }] : []),
        { t: 'h1', text: '发现列表（规则 + Agent）' },
        ...findingBlocks(H.regression.findings || []),
      ],
    },
    smell: {
      filename: '02-AI味检测报告.pdf',
      title: 'AI 味检测报告',
      blocks: [
        ...head(H.smell.role),
        { t: 'h1', text: '鉴定结论' },
        {
          t: 'p',
          text: `AI 疑似度 ${H.smell.score} / 100 · ${H.smell.tier.label} · 证据强度 R=${H.smell.R}`,
        },
        ...(H.smell.llm.smellAdjust
          ? [{ t: 'p', text: `LLM 档位微调：${H.smell.llm.smellAdjust > 0 ? '+' : ''}${H.smell.llm.smellAdjust}` }]
          : []),
        ...(H.smell.llm.structureVerdict
          ? [{ t: 'p', text: `结构节奏：${H.smell.llm.structureVerdict}` }]
          : []),
        { t: 'h1', text: '维度贡献' },
        ...(H.smell.dimensions || []).map((d) => ({ t: 'bullet', text: `${d.label}：${d.score}（命中 ${d.hits}）` })),
        { t: 'h1', text: 'AI 参与度信号（规则）' },
        ...findingBlocks(H.smell.findings),
        { t: 'h1', text: '鉴定官思考过程' },
        { t: 'p', text: H.smell.llm.reasoning || H.smell.llm.error || '（无）' },
      ],
    },
    security: {
      filename: '03-安全检查报告.pdf',
      title: '安全检查报告',
      blocks: [
        ...head(H.security.role),
        { t: 'h1', text: '执行摘要' },
        { t: 'p', text: H.security.llm.summary || `安全相关发现 ${H.security.stats.total} 条。` },
        ...(H.security.llm.attackSurface
          ? [{ t: 'p', text: `攻击面：${H.security.llm.attackSurface}` }]
          : []),
        {
          t: 'p',
          text: `类别：安全 ${(H.security.byCat && H.security.byCat.security) || 0} · 越权 ${(H.security.byCat && H.security.byCat.authz) || 0}`,
        },
        ...(H.security.llm.reasoning ? [{ t: 'h1', text: '思考链' }, { t: 'p', text: H.security.llm.reasoning }] : []),
        { t: 'h1', text: '发现列表（规则 + Agent）' },
        ...findingBlocks(H.security.findings || []),
      ],
    },
    score: {
      filename: '04-确定性代码评分报告.pdf',
      title: '确定性代码评分报告',
      blocks: [
        ...head(H.score.role),
        { t: 'h1', text: '综合评分（公式锁定，LLM 不改分）' },
        {
          t: 'p',
          text: `质量分 ${H.score.quality} / 100 · 等级 ${H.score.grade}`,
        },
        {
          t: 'p',
          text: `扣分明细：缺陷 ${H.score.defectPenalty} · AI 痕迹加权 ${H.score.aiPenalty}`,
        },
        { t: 'h1', text: '分项得分' },
        { t: 'bullet', text: `安全健壮性：${H.score.dims.security}` },
        { t: 'bullet', text: `权限隔离：${H.score.dims.authz}` },
        { t: 'bullet', text: `架构约定：${H.score.dims.architecture}` },
        { t: 'bullet', text: `类型边界：${H.score.dims.boundary}` },
        { t: 'bullet', text: `人类工程痕迹：${H.score.dims.aiHuman}` },
        { t: 'h1', text: '评分官评语' },
        { t: 'p', text: H.score.llm.narrative || H.score.llm.error || '（无）' },
        ...(H.score.llm.priorities || []).map((p) => ({ t: 'bullet', text: p })),
        { t: 'h1', text: '纳入计分的规则发现' },
        ...findingBlocks(H.score.findings),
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
    out[key] = { name: model.filename.replace(/\.pdf$/i, '.md'), text: lines.join('\n') }
  }
  return out
}
