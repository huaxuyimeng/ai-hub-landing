/**
 * 确定性审查引擎（零 token）：规则 JSON → AI 参与度 + 多维发现 + 四类报告素材
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const DATA = join(ROOT, '..', 'data')

function loadJson(name) {
  return JSON.parse(readFileSync(join(DATA, name), 'utf8'))
}

function compileRules(rulesDoc) {
  const smell = (rulesDoc.smell || []).map((r) => ({
    ...r,
    re: new RegExp(r.pattern, r.flags || ''),
  }))
  const audit = (rulesDoc.audit || []).map((r) => ({
    ...r,
    re: new RegExp(r.pattern, r.flags || ''),
  }))
  return { version: rulesDoc.version, smell, audit }
}

function tierOf(score) {
  if (score < 25) return { id: 'human', label: '人类主导', tone: 'ok' }
  if (score < 55) return { id: 'assisted', label: '有 AI 辅助痕迹', tone: 'warn' }
  if (score < 80) return { id: 'ai-led', label: 'AI 主导', tone: 'hot' }
  return { id: 'ai-gen', label: '高浓度疑似 AI 生成', tone: 'danger' }
}

function lineOf(code, index) {
  if (index < 0) return 1
  return code.slice(0, index).split(/\r?\n/).length
}

function scanSmell(code, smellRules) {
  const hits = []
  let R = 0
  for (const rule of smellRules) {
    const m = rule.re.exec(code)
    if (!m) continue
    hits.push({
      id: rule.id,
      layer: rule.layer,
      dim: rule.dim,
      title: rule.title,
      why: rule.why,
      weight: rule.w,
      line: lineOf(code, m.index),
      snippet: (m[0] || '').slice(0, 120),
    })
    R += rule.w
  }
  if (R < 0) R = 0
  const score = Math.round(100 * (1 - Math.exp(-R / 18)) * 10) / 10
  const dims = {}
  for (const h of hits) {
    if (!dims[h.dim]) dims[h.dim] = { label: h.dim, score: 0, n: 0 }
    dims[h.dim].score += Math.max(0, h.weight)
    dims[h.dim].n += 1
  }
  let dimList = Object.values(dims).map((d) => ({
    label: d.label,
    score: Math.min(100, Math.round(d.score * 8)),
    hits: d.n,
  }))
  if (!dimList.length) {
    dimList = [
      { label: '视觉样式', score: 0, hits: 0 },
      { label: '文案注释', score: 0, hits: 0 },
      { label: '命名结构', score: 0, hits: 0 },
    ]
  }
  return { score, R, tier: tierOf(score), hits, dimensions: dimList }
}

function scanAudit(code, auditRules) {
  const findings = []
  for (const rule of auditRules) {
    const m = rule.re.exec(code)
    if (!m) continue
    findings.push({
      id: rule.id,
      cat: rule.cat,
      sev: rule.sev,
      report: rule.report || ['security'],
      title: rule.title,
      why: rule.why,
      fix: rule.fix,
      line: lineOf(code, m.index),
      snippet: (m[0] || '').slice(0, 160),
      source: '规则',
      verdict: 'confirmed',
    })
  }
  const byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0 }
  for (const f of findings) byCat[f.cat] = (byCat[f.cat] || 0) + 1
  return { findings, byCat, total: findings.length }
}

function scorecard(smell, audit) {
  const p0 = audit.findings.filter((f) => f.sev === 'P0').length
  const p1 = audit.findings.filter((f) => f.sev === 'P1').length
  const p2 = audit.findings.filter((f) => f.sev === 'P2').length
  const defectPenalty = Math.min(70, p0 * 25 + p1 * 12 + p2 * 6)
  const aiPenalty = Math.round(smell.score * 0.25)
  const quality = Math.max(0, Math.min(100, Math.round(100 - defectPenalty - aiPenalty)))
  let grade = 'A'
  if (quality < 90) grade = 'B'
  if (quality < 75) grade = 'C'
  if (quality < 60) grade = 'D'
  if (quality < 40) grade = 'F'
  return {
    quality,
    grade,
    defectPenalty,
    aiPenalty,
    dims: {
      security: Math.max(0, 100 - (audit.byCat.security || 0) * 20),
      authz: Math.max(0, 100 - (audit.byCat.authz || 0) * 25),
      architecture: Math.max(0, 100 - (audit.byCat.architecture || 0) * 20),
      boundary: Math.max(0, 100 - (audit.byCat.boundary || 0) * 15),
      aiHuman: Math.max(0, Math.round(100 - smell.score)),
    },
  }
}

export function loadRules() {
  return compileRules(loadJson('rules.json'))
}

export function loadCases() {
  return loadJson('cases.json')
}

export function analyze(code, opts = {}) {
  const rules = opts.rules || loadRules()
  const filename = opts.filename || 'snippet.ts'
  const smell = scanSmell(code || '', rules.smell)
  const audit = scanAudit(code || '', rules.audit)
  const score = scorecard(smell, audit)
  const lines = (code || '').split(/\r?\n/).length
  const chars = (code || '').length

  const regression = audit.findings.filter((f) => (f.report || []).includes('regression'))
  const security = audit.findings.filter((f) => (f.report || []).includes('security') || f.cat === 'security' || f.cat === 'authz')

  return {
    meta: {
      filename,
      generatedAt: new Date().toISOString(),
      ruleVersion: rules.version,
      lines,
      chars,
      mode: 'deterministic',
    },
    smell,
    audit,
    score,
    buckets: {
      regression,
      security,
      smellHits: smell.hits,
      scoreFindings: audit.findings.filter((f) => (f.report || []).includes('score') || f.cat === 'boundary' || f.cat === 'architecture'),
    },
  }
}

export function getPublicCases() {
  const doc = loadCases()
  return (doc.cases || []).map((c) => ({
    id: c.id,
    label: c.label,
    filename: c.filename,
    kind: c.kind,
    code: c.code,
  }))
}
