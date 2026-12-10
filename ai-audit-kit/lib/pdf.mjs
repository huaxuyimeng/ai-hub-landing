/**
 * 报告渲染：查重式主报告（表格 / 代码块 / 占比）+ 其余 Harness 同版式
 */
import { renderDoc } from './report-kit.mjs'
import { renderPlagiarismArtifacts, buildSmellPlagiarismModel } from './plagiarism-reports.mjs'

function findingTable(list) {
  if (!list?.length) {
    return [{ t: 'p', text: '本报告未发现命中项。', muted: true }]
  }
  return [
    {
      t: 'table',
      head: ['级别', '标题', '位置', '判定', '来源'],
      rows: list.slice(0, 40).map((f) => [
        String(f.sev || f.layer || '-'),
        String(f.title || ''),
        `L${f.line || '-'}`,
        String(f.verdict || ''),
        String(f.source || ''),
      ]),
    },
    { t: 'spacer' },
    { t: 'h1', text: '证据代码摘录' },
    ...list.slice(0, 12).flatMap((f) => {
      const blocks = [{ t: 'h2', text: `[${f.sev || f.layer || '-'}] ${f.title}　L${f.line || '-'}` }]
      if (f.snippet) blocks.push({ t: 'code', text: f.snippet })
      if (f.why) blocks.push({ t: 'p', text: `原因：${f.why}`, muted: true })
      if (f.fix) blocks.push({ t: 'p', text: `修复：${f.fix}`, muted: true })
      return blocks
    }),
  ]
}

function harnessMeta(result, role) {
  const m = result.meta || {}
  return [
    {
      t: 'p',
      text: `检测对象：${m.filename || '-'}　|　生成时间：${m.generatedAt || '-'}　|　引擎：${m.engine || 'AIHub Agent Orchestra'}`,
      muted: true,
    },
    { t: 'p', text: `角色：${role?.name || ''}（${role?.title || ''}）`, muted: true },
    { t: 'spacer' },
  ]
}

export function buildHarnessDocModels(result) {
  const H = result.harnesses
  return {
    regression: {
      nameBase: '01-回归检测扫描漏洞报告',
      model: {
        title: '回归检测扫描漏洞报告',
        blocks: [
          ...harnessMeta(result, H.regression.role),
          { t: 'h1', text: '一、执行摘要' },
          {
            t: 'scorebox',
            cards: [
              { value: String(H.regression.stats?.total ?? 0), label: '发现总数' },
              { value: String(H.regression.stats?.p0 ?? 0), label: 'P0' },
              { value: String(H.regression.stats?.p1 ?? 0), label: 'P1' },
            ],
          },
          { t: 'p', text: H.regression.llm?.summary || '', bold: true },
          ...(H.regression.llm?.riskLevel
            ? [{ t: 'p', text: `风险等级：${H.regression.llm.riskLevel}` }]
            : []),
          { t: 'h1', text: '二、发现表' },
          ...findingTable(H.regression.findings || []),
        ],
      },
    },
    security: {
      nameBase: '03-安全检查报告',
      model: {
        title: '安全检查报告',
        blocks: [
          ...harnessMeta(result, H.security.role),
          { t: 'h1', text: '一、执行摘要' },
          {
            t: 'scorebox',
            cards: [
              { value: String(H.security.stats?.total ?? 0), label: '安全发现' },
              { value: String(H.security.byCat?.security ?? 0), label: 'security' },
              { value: String(H.security.byCat?.authz ?? 0), label: 'authz' },
            ],
          },
          { t: 'p', text: H.security.llm?.summary || '' },
          ...(H.security.llm?.attackSurface
            ? [{ t: 'p', text: `攻击面：${H.security.llm.attackSurface}` }]
            : []),
          { t: 'h1', text: '二、发现表' },
          ...findingTable(H.security.findings || []),
        ],
      },
    },
    score: {
      nameBase: '04-确定性代码评分报告',
      model: {
        title: '确定性代码评分报告',
        blocks: [
          ...harnessMeta(result, H.score.role),
          { t: 'h1', text: '一、综合评分' },
          {
            t: 'scorebox',
            cards: [
              { value: `${H.score.quality} / 100`, label: '质量分' },
              { value: String(H.score.grade), label: '等级' },
              { value: String(H.score.defectPenalty ?? 0), label: '缺陷扣分' },
            ],
          },
          { t: 'h1', text: '二、分项占比表' },
          {
            t: 'table',
            head: ['维度', '得分', '占比（归一）'],
            rows: (() => {
              const dims = H.score.dims || {}
              const entries = Object.entries(dims)
              const sum = entries.reduce((n, [, v]) => n + Number(v || 0), 0) || 1
              return entries.map(([k, v]) => [k, String(v), `${Math.round((Number(v) / sum) * 100)}%`])
            })(),
          },
          { t: 'h1', text: '三、评语' },
          { t: 'p', text: H.score.llm?.narrative || '（无）', bold: true },
          ...(H.score.llm?.priorities || []).map((p) => ({ t: 'bullet', text: p })),
          { t: 'h1', text: '四、纳入计分的发现' },
          ...findingTable(H.score.findings || []),
        ],
      },
    },
  }
}

export async function renderAllPdfs(result, opts = {}) {
  const code = opts.code || ''
  const filename = opts.filename || result.meta?.filename || 'snippet.ts'
  const files = []

  if (code.trim()) {
    const plag = await renderPlagiarismArtifacts(code, {
      filename,
      generatedAt: result.meta?.generatedAt,
      formats: ['pdf', 'html', 'md'],
    })
    for (const f of plag.files) files.push({ name: f.name, bytes: Buffer.from(f.bytes), key: f.key })
    // sync smell harness numbers to deterministic engine if present
    if (result.harnesses?.smell && plag.smell) {
      result.harnesses.smell.score = plag.smell.score
      result.harnesses.smell.tier = {
        id: plag.smell.tier,
        label: plag.smell.tierLabel,
        tone: plag.smell.score >= 80 ? 'danger' : plag.smell.score >= 55 ? 'hot' : 'warn',
      }
      result.harnesses.smell.R = plag.smell.R
      result.harnesses.smell.layers = plag.smell.layers
      result.summary.smellScore = plag.smell.score
      result.summary.smellTier = result.harnesses.smell.tier
    }
  } else if (result.harnesses?.smell) {
    const model = buildSmellPlagiarismModel(
      {
        ruleVersion: result.meta?.ruleVersion || 'smell',
        score: result.harnesses.smell.score,
        tierLabel: result.harnesses.smell.tier?.label,
        R: result.harnesses.smell.R,
        layers: result.harnesses.smell.layers || { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 },
        fingerprint: result.harnesses.smell.fingerprint || {},
        evidence: (result.harnesses.smell.findings || []).map((f) => ({
          layer: f.layer || f.sev || 'T2',
          title: f.title,
          weight: f.weight || 4,
          kind: 'signal',
          file: result.meta?.filename || 'snippet',
          line: f.line || 1,
          snippet: f.snippet || '',
          note: f.why || '',
        })),
        perFile: [
          {
            file: result.meta?.filename || 'snippet',
            lines: result.meta?.lines || 0,
            suspectLines: (result.harnesses.smell.findings || []).length,
            score: result.harnesses.smell.score,
          },
        ],
        stats: {
          files: 1,
          lines: result.meta?.lines || 0,
          signalHits: (result.harnesses.smell.findings || []).length,
          antiHits: 0,
        },
      },
      { name: result.meta?.filename },
    )
    for (const format of ['pdf', 'html', 'md']) {
      const rendered = await renderDoc(model, format)
      files.push({ name: `02-AI味检测报告.${rendered.ext}`, bytes: Buffer.from(rendered.bytes), key: 'smell' })
    }
  }

  const harnesses = buildHarnessDocModels(result)
  for (const [key, item] of Object.entries(harnesses)) {
    for (const format of ['pdf', 'html', 'md']) {
      const rendered = await renderDoc(item.model, format)
      files.push({ name: `${item.nameBase}.${rendered.ext}`, bytes: Buffer.from(rendered.bytes), key })
    }
  }
  return files
}

export function renderMarkdownReports(result) {
  const models = buildHarnessDocModels(result)
  const out = {}
  for (const [key, item] of Object.entries(models)) {
    // async-less md only via renderDoc sync path
    out[key] = { name: `${item.nameBase}.md`, model: item.model }
  }
  return out
}

export { buildSmellPlagiarismModel }
