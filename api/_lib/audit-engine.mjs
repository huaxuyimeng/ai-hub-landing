/**
 * api/_lib/audit-engine.mjs — AIHub 代码审查共享引擎
 *
 * 同一份口径服务三端：
 *   1. api/audit.js        — Vercel serverless（LLM 辅助审查 API）
 *   2. tools/audit-report-cli.mjs — 本地 CLI（桌面批量出 PDF）
 *   3. 前端 audit-demo.js  — 浏览器本地扫描（同规则 JSON：assets/data/audit-rules.json）
 *
 * 数据源：assets/data/audit-rules.json（规则）/ audit-cases.json（官方案例）
 * 评分公式：score = round(100 * (1 - exp(-R / 18)) * 10) / 10，R 为命中权重之和（T5 反信号为负权重）。
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = resolve(__dirname, '..', '..', 'assets', 'data')

let _rulesCache = null
let _casesCache = null

export function loadRules() {
  if (!_rulesCache) {
    _rulesCache = JSON.parse(readFileSync(join(DATA_DIR, 'audit-rules.json'), 'utf8'))
  }
  return _rulesCache
}

export function loadCases() {
  if (!_casesCache) {
    _casesCache = JSON.parse(readFileSync(join(DATA_DIR, 'audit-cases.json'), 'utf8'))
  }
  return _casesCache
}

export function compileRules(rules) {
  return rules
    .map((r) => {
      try {
        return { ...r, re: new RegExp(r.pattern, r.flags || '') }
      } catch {
        return null
      }
    })
    .filter(Boolean)
}

export function tierOf(score, tiers) {
  const list = tiers || loadRules().tiers
  for (const t of list) {
    if (score < t.max) return { id: t.id, label: t.label, tone: t.tone }
  }
  const last = list[list.length - 1]
  return { id: last.id, label: last.label, tone: last.tone }
}

/** AI 参与度扫描（AI 味检测） */
export function scanSmell(code, rules) {
  const R_all = rules || loadRules()
  const compiled = compileRules(R_all.smellRules)
  const hits = []
  let R = 0
  for (const rule of compiled) {
    if (!rule.re.test(code)) continue
    hits.push({ id: rule.id, layer: rule.layer, dim: rule.dim, title: rule.title, why: rule.why, weight: rule.w })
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
  let dimList = Object.keys(dims).map((k) => ({
    label: dims[k].label,
    score: Math.min(100, Math.round(dims[k].score * 8)),
    hits: dims[k].n,
  }))
  if (!dimList.length) {
    dimList = [
      { label: '视觉样式', score: 8, hits: 0 },
      { label: '文案注释', score: 10, hits: 0 },
      { label: '命名结构', score: 12, hits: 0 },
    ]
  }
  return { score, R, tier: tierOf(score, R_all.tiers), hits, dimensions: dimList }
}

/** 多维缺陷扫描（回归/漏洞/安全/越权/事务/边界/架构） */
export function scanAudit(code, rules) {
  const R_all = rules || loadRules()
  const compiled = compileRules(R_all.auditRules)
  const findings = []
  for (const rule of compiled) {
    if (!rule.re.test(code)) continue
    findings.push({ id: rule.id, cat: rule.cat, sev: rule.sev, title: rule.title, why: rule.why, fix: rule.fix })
  }
  const byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0 }
  for (const f of findings) byCat[f.cat] = (byCat[f.cat] || 0) + 1
  const bySev = { P0: 0, P1: 0, P2: 0, P3: 0 }
  for (const f of findings) bySev[f.sev] = (bySev[f.sev] || 0) + 1
  return { findings, byCat, bySev, total: findings.length }
}

/** 完整确定性结果（附代码指纹，保证可复现） */
export function buildResult(code, rules) {
  code = code || ''
  return {
    smell: scanSmell(code, rules),
    audit: scanAudit(code, rules),
    lines: code.split(/\r?\n/).length,
    chars: code.length,
    sha1: createHash('sha1').update(code, 'utf8').digest('hex'),
    analyzedAt: new Date().toISOString(),
  }
}

const CAT_LABEL = { security: '安全', authz: '越权', txn: '事务', boundary: '边界', architecture: '架构' }
export { CAT_LABEL }

/**
 * LLM 辅助审查（DeepSeek OpenAI 兼容协议）。
 * key 来源优先级：显式参数 > DEEPSEEK_API_KEY 环境变量。缺失时返回 {available:false}。
 * LLM 只做复核与补充解释，不改变确定性评分——口径与主仓 audit 一致。
 */
export async function llmReview(code, result, opts = {}) {
  const key = opts.apiKey || process.env.DEEPSEEK_API_KEY || ''
  const baseUrl = (opts.baseUrl || process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '')
  const model = opts.model || process.env.DEFAULT_MODEL || 'deepseek-chat'
  if (!key) return { available: false, reason: '未配置 DeepSeek API Key（请求头 X-Api-Key 或服务端 DEEPSEEK_API_KEY）' }

  const rules = loadRules()
  const smell = result.smell
  const audit = result.audit
  const system = [
    '你是 AIHub 代码审查的 LLM 复核助手。前端已经完成确定性规则扫描，你只做三件事：',
    '1. 对确定性结论做解释性复核（是否同意、有无误报风险）；',
    '2. 补充规则扫不到的风险点（逻辑漏洞、并发、数据一致性、依赖供应链）；',
    '3. 给出可执行修复建议。',
    '严格输出 JSON，不要输出任何其他文本。JSON 结构：',
    '{"summary": string(120字以内总体结论), "agreeScore": boolean, "aiFlavorComment": string(80字以内), ',
    ' "securityNotes": string[](安全检查补充，每条30字内，可为空数组), "risks": [{"title": string, "detail": string, "sev": "P0"|"P1"|"P2"|"P3"}](最多5条), ',
    ' "suggestions": string[](最多5条，每条40字内)}',
  ].join('\n')
  const user = [
    `【确定性扫描结果】AI 疑似度 ${smell.score}（${smell.tier.label}），证据强度 R=${smell.R}。`,
    `【多维发现】共 ${audit.total} 条：${audit.findings.map((f) => `${CAT_LABEL[f.cat] || f.cat}/${f.sev}/${f.title}`).join('；') || '无'}`,
    `【待审代码】（${result.lines} 行，sha1=${result.sha1}）\n${code.slice(0, 6000)}`,
  ].join('\n')

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 50000)
  try {
    const resp = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.3,
        max_tokens: 900,
        response_format: { type: 'json_object' },
      }),
      signal: ctrl.signal,
    })
    if (!resp.ok) {
      const t = await resp.text().catch(() => '')
      return { available: false, reason: `LLM API ${resp.status}：${t.slice(0, 160)}` }
    }
    const data = await resp.json()
    const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || ''
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch {
      const m = /\{[\s\S]*\}/.exec(text)
      parsed = m ? JSON.parse(m[0]) : null
    }
    if (!parsed) return { available: false, reason: 'LLM 返回无法解析为 JSON' }
    return {
      available: true,
      model,
      summary: String(parsed.summary || ''),
      agreeScore: parsed.agreeScore !== false,
      aiFlavorComment: String(parsed.aiFlavorComment || ''),
      securityNotes: Array.isArray(parsed.securityNotes) ? parsed.securityNotes.slice(0, 6).map(String) : [],
      risks: Array.isArray(parsed.risks)
        ? parsed.risks.slice(0, 5).map((r) => ({ title: String(r.title || ''), detail: String(r.detail || ''), sev: String(r.sev || 'P2') }))
        : [],
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 5).map(String) : [],
    }
  } catch (e) {
    return { available: false, reason: `LLM 请求失败：${String((e && e.message) || e).slice(0, 160)}` }
  } finally {
    clearTimeout(timer)
  }
}
