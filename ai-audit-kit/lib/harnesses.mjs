/**
 * 四套独立 Harness（四个角色 · 四套规则/提示词 · 四份报告）
 *
 * H1 回归哨兵   → 01-回归检测扫描漏洞报告
 * H2 AI 鉴定官  → 02-AI味检测报告
 * H3 安全官     → 03-安全检查报告
 * H4 评分官     → 04-确定性代码评分报告
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_DEEPSEEK_KEY, DEFAULT_MODEL } from './secrets.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const DATA = join(ROOT, '..', 'data')
const API_URL = 'https://api.deepseek.com/chat/completions'

function loadJson(name) {
  return JSON.parse(readFileSync(join(DATA, name), 'utf8'))
}

function lineOf(code, index) {
  if (index < 0) return 1
  return code.slice(0, index).split(/\r?\n/).length
}

function compile(rules) {
  return (rules || []).map((r) => ({
    ...r,
    re: new RegExp(r.pattern, r.flags || ''),
  }))
}

function tierOf(score) {
  if (score < 25) return { id: 'human', label: '人类主导', tone: 'ok' }
  if (score < 55) return { id: 'assisted', label: '有 AI 辅助痕迹', tone: 'warn' }
  if (score < 80) return { id: 'ai-led', label: 'AI 主导', tone: 'hot' }
  return { id: 'ai-gen', label: '高浓度疑似 AI 生成', tone: 'danger' }
}

function hitRules(code, rules) {
  const findings = []
  for (const rule of rules) {
    const m = rule.re.exec(code)
    if (!m) continue
    findings.push({
      id: rule.id,
      cat: rule.cat || rule.dim || 'general',
      sev: rule.sev || rule.layer || 'INFO',
      layer: rule.layer,
      dim: rule.dim,
      title: rule.title,
      why: rule.why,
      fix: rule.fix || '',
      weight: rule.w || 0,
      line: lineOf(code, m.index),
      snippet: String(m[0] || '').slice(0, 160),
      source: '规则',
      verdict: 'confirmed',
    })
  }
  return findings
}

async function chatJson({ apiKey, model, system, user }) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  })
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    throw new Error(`DeepSeek HTTP ${res.status}: ${t.slice(0, 240)}`)
  }
  const json = await res.json()
  const raw = json.choices?.[0]?.message?.content || '{}'
  let parsed = {}
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = { raw }
  }
  return {
    parsed,
    usage: {
      input: json.usage?.prompt_tokens || 0,
      output: json.usage?.completion_tokens || 0,
    },
    model: json.model || model,
  }
}

function evidenceGate(code, finding) {
  const lines = code.split(/\r?\n/)
  const line = Number(finding.line) || 0
  const snip = String(finding.snippet || '').split(/\r?\n/)[0].trim()
  if (!line || !snip) return { ...finding, verdict: 'doubted', evidence: 'unverified' }
  const from = Math.max(0, line - 4)
  const to = Math.min(lines.length, line + 3)
  for (let i = from; i < to; i++) {
    const cur = lines[i].trim()
    if (cur === snip || cur.includes(snip.slice(0, Math.min(48, snip.length)))) {
      return { ...finding, verdict: 'confirmed', evidence: 'ok' }
    }
  }
  return { ...finding, verdict: 'doubted', evidence: 'mismatch' }
}

/** ── H1 回归哨兵 ───────────────────────────────────────── */
async function harnessRegression(code, ctx) {
  const role = {
    id: 'regression',
    name: '回归哨兵',
    title: '回归检测 · 扫描漏洞',
    mission: '盯住会让系统「以前能跑、现在出事」的高危回归：注入、动态执行、硬编码密钥、越权直取、无事务双写。',
  }
  const rules = ctx.audit.filter((r) => (r.report || []).includes('regression') || ['P0', 'P1'].includes(r.sev))
  const ruleHits = hitRules(code, rules)

  let llm = { enabled: false, findings: [], summary: '', usage: { input: 0, output: 0 } }
  try {
    const out = await chatJson({
      apiKey: ctx.apiKey,
      model: ctx.model,
      system: [
        `你是「${role.name}」，专责回归漏洞扫描。`,
        role.mission,
        '只报告可复现、有源码证据的高危问题。输出 JSON：',
        '{"summary":"一句话结论","riskLevel":"critical|high|medium|low","findings":[{"severity":"P0|P1|P2","line":行号,"snippet":"该行原文","title":"标题","reason":"为何是回归风险","fix":"修复","regressionHint":"可能破坏的既有行为"}]}',
        '最多 10 条；没有就 findings:[].',
      ].join('\n'),
      user: `已有规则命中：\n${ruleHits.map((f) => `- ${f.id} L${f.line} ${f.title}`).join('\n') || '（无）'}\n\n代码：\n\`\`\`\n${code.slice(0, 16000)}\n\`\`\``,
    })
    const findings = (out.parsed.findings || []).map((f, i) =>
      evidenceGate(code, {
        id: `H1-LLM-${i + 1}`,
        cat: 'regression',
        sev: f.severity || 'P1',
        title: f.title || '回归风险',
        why: `${f.reason || ''}${f.regressionHint ? `（回归面：${f.regressionHint}）` : ''}`,
        fix: f.fix || '',
        line: f.line,
        snippet: f.snippet,
        source: 'AI',
      }),
    )
    llm = {
      enabled: true,
      summary: out.parsed.summary || '',
      riskLevel: out.parsed.riskLevel || 'medium',
      findings,
      usage: out.usage,
      model: out.model,
    }
  } catch (e) {
    llm = { enabled: false, error: e.message, findings: [], summary: 'LLM 调用失败，仅保留规则命中。', usage: { input: 0, output: 0 } }
  }

  const all = ruleHits.concat(llm.findings || [])
  return {
    role,
    status: 'done',
    ruleHits,
    llm,
    findings: all,
    stats: {
      total: all.length,
      p0: all.filter((f) => f.sev === 'P0').length,
      p1: all.filter((f) => f.sev === 'P1').length,
      confirmed: all.filter((f) => f.verdict === 'confirmed').length,
    },
  }
}

/** ── H2 AI 鉴定官 ───────────────────────────────────────── */
async function harnessSmell(code, ctx) {
  const role = {
    id: 'smell',
    name: 'AI 鉴定官',
    title: 'AI 味 / 参与度鉴定',
    mission: '用 T0~T5 分层证据判断「像不像 AI 写的」；LLM 只做结构节奏复核与 ±1 档微调。',
  }
  const ruleHits = hitRules(code, ctx.smell)
  let R = 0
  for (const h of ruleHits) R += h.weight || 0
  if (R < 0) R = 0
  let score = Math.round(100 * (1 - Math.exp(-R / 18)) * 10) / 10
  let tier = tierOf(score)

  const dims = {}
  for (const h of ruleHits) {
    const k = h.dim || '其他'
    if (!dims[k]) dims[k] = { label: k, score: 0, hits: 0 }
    dims[k].score += Math.max(0, h.weight || 0)
    dims[k].hits += 1
  }
  const dimensions = Object.values(dims).map((d) => ({
    label: d.label,
    score: Math.min(100, Math.round(d.score * 8)),
    hits: d.hits,
  }))

  let llm = { enabled: false, reasoning: '', smellAdjust: 0, usage: { input: 0, output: 0 } }
  try {
    const out = await chatJson({
      apiKey: ctx.apiKey,
      model: ctx.model,
      system: [
        `你是「${role.name}」。`,
        role.mission,
        '证据已由规则引擎给出，你不得改写证据，只判断结构模板化与档位微调。',
        '输出 JSON：{"reasoning":"思考过程","structureVerdict":"结构节奏结论","smellAdjust":-1|0|1,"confidence":"high|medium|low","missedSignals":[{"title":"","why":""}]}',
      ].join('\n'),
      user: `规则得分 ${score}，档位 ${tier.label}，R=${R}。\n命中：\n${ruleHits.map((h) => `- [${h.layer}] ${h.title} L${h.line}`).join('\n') || '（无）'}\n\n代码：\n\`\`\`\n${code.slice(0, 16000)}\n\`\`\``,
    })
    let adj = Number(out.parsed.smellAdjust || 0)
    if (![-1, 0, 1].includes(adj)) adj = 0
    const order = ['human', 'assisted', 'ai-led', 'ai-gen']
    let idx = Math.max(0, order.indexOf(tier.id))
    idx = Math.max(0, Math.min(3, idx + adj))
    const labels = {
      human: '人类主导',
      assisted: '有 AI 辅助痕迹',
      'ai-led': 'AI 主导',
      'ai-gen': '高浓度疑似 AI 生成',
    }
    const tones = { human: 'ok', assisted: 'warn', 'ai-led': 'hot', 'ai-gen': 'danger' }
    tier = { id: order[idx], label: labels[order[idx]], tone: tones[order[idx]] }
    // 若规则几乎没命中但 LLM 认为很 AI，抬一点展示分（不伪造证据）
    if (score < 40 && adj > 0) score = Math.min(95, score + 18 * adj)
    if (score < 15 && (out.parsed.structureVerdict || '').includes('模板')) score = Math.max(score, 55)
    llm = {
      enabled: true,
      reasoning: out.parsed.reasoning || '',
      structureVerdict: out.parsed.structureVerdict || '',
      smellAdjust: adj,
      confidence: out.parsed.confidence || 'medium',
      missedSignals: out.parsed.missedSignals || [],
      usage: out.usage,
      model: out.model,
    }
  } catch (e) {
    llm = { enabled: false, error: e.message, reasoning: 'LLM 调用失败，仅规则分。', smellAdjust: 0, usage: { input: 0, output: 0 } }
  }

  return {
    role,
    status: 'done',
    score,
    R,
    tier,
    dimensions: dimensions.length
      ? dimensions
      : [
          { label: '视觉样式', score: 0, hits: 0 },
          { label: '文案注释', score: 0, hits: 0 },
          { label: '命名结构', score: 0, hits: 0 },
        ],
    findings: ruleHits,
    llm,
  }
}

/** ── H3 安全官 ─────────────────────────────────────────── */
async function harnessSecurity(code, ctx) {
  const role = {
    id: 'security',
    name: '安全官',
    title: '安全检查',
    mission: '专审注入 / XSS / 密钥泄露 / 越权 / 开放重定向等安全面；与回归哨兵分工：你更关注可利用性与攻击路径。',
  }
  const rules = ctx.audit.filter((r) => r.cat === 'security' || r.cat === 'authz' || (r.report || []).includes('security'))
  const ruleHits = hitRules(code, rules)

  let llm = { enabled: false, findings: [], summary: '', usage: { input: 0, output: 0 } }
  try {
    const out = await chatJson({
      apiKey: ctx.apiKey,
      model: ctx.model,
      system: [
        `你是「${role.name}」。`,
        role.mission,
        '输出 JSON：{"summary":"","attackSurface":"攻击面概述","findings":[{"severity":"P0|P1|P2|P3","category":"security|authz","line":1,"snippet":"原文","title":"","reason":"","fix":"","exploitability":"high|medium|low"}]}',
        '必须有证据行；最多 12 条。',
      ].join('\n'),
      user: `规则命中：\n${ruleHits.map((f) => `- ${f.id} L${f.line} ${f.title}`).join('\n') || '（无）'}\n\n代码：\n\`\`\`\n${code.slice(0, 16000)}\n\`\`\``,
    })
    const findings = (out.parsed.findings || []).map((f, i) =>
      evidenceGate(code, {
        id: `H3-LLM-${i + 1}`,
        cat: f.category || 'security',
        sev: f.severity || 'P2',
        title: f.title || '安全问题',
        why: `${f.reason || ''}${f.exploitability ? `（可利用性 ${f.exploitability}）` : ''}`,
        fix: f.fix || '',
        line: f.line,
        snippet: f.snippet,
        source: 'AI',
      }),
    )
    llm = {
      enabled: true,
      summary: out.parsed.summary || '',
      attackSurface: out.parsed.attackSurface || '',
      findings,
      usage: out.usage,
      model: out.model,
    }
  } catch (e) {
    llm = { enabled: false, error: e.message, findings: [], summary: 'LLM 调用失败，仅规则命中。', usage: { input: 0, output: 0 } }
  }

  const all = ruleHits.concat(llm.findings || [])
  const byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0 }
  for (const f of all) byCat[f.cat] = (byCat[f.cat] || 0) + 1

  return {
    role,
    status: 'done',
    ruleHits,
    llm,
    findings: all,
    byCat,
    stats: { total: all.length, confirmed: all.filter((f) => f.verdict !== 'doubted').length },
  }
}

/** ── H4 确定性评分官 ───────────────────────────────────── */
async function harnessScore(code, ctx, siblings) {
  const role = {
    id: 'score',
    name: '评分官',
    title: '确定性代码评分',
    mission: '把规则命中折成可复现的质量分与等级；LLM 只写评语，不改分数。',
  }
  const auditHits = hitRules(code, ctx.audit)
  const smellHits = hitRules(code, ctx.smell)
  let R = 0
  for (const h of smellHits) R += h.weight || 0
  if (R < 0) R = 0
  const smellScore = Math.round(100 * (1 - Math.exp(-R / 18)) * 10) / 10

  const p0 = auditHits.filter((f) => f.sev === 'P0').length
  const p1 = auditHits.filter((f) => f.sev === 'P1').length
  const p2 = auditHits.filter((f) => f.sev === 'P2').length
  const defectPenalty = Math.min(70, p0 * 25 + p1 * 12 + p2 * 6)
  const aiPenalty = Math.round(smellScore * 0.25)
  const quality = Math.max(0, Math.min(100, Math.round(100 - defectPenalty - aiPenalty)))
  let grade = 'A'
  if (quality < 90) grade = 'B'
  if (quality < 75) grade = 'C'
  if (quality < 60) grade = 'D'
  if (quality < 40) grade = 'F'

  const dims = {
    security: Math.max(0, 100 - auditHits.filter((f) => f.cat === 'security').length * 20),
    authz: Math.max(0, 100 - auditHits.filter((f) => f.cat === 'authz').length * 25),
    architecture: Math.max(0, 100 - auditHits.filter((f) => f.cat === 'architecture').length * 20),
    boundary: Math.max(0, 100 - auditHits.filter((f) => f.cat === 'boundary').length * 15),
    aiHuman: Math.max(0, Math.round(100 - smellScore)),
  }

  let llm = { enabled: false, narrative: '', usage: { input: 0, output: 0 } }
  try {
    const out = await chatJson({
      apiKey: ctx.apiKey,
      model: ctx.model,
      system: [
        `你是「${role.name}」。分数已由确定性公式算死，你只写评语，禁止改分。`,
        '输出 JSON：{"narrative":"150字内评语","priorities":["优先修什么"],"passFail":"pass|warn|fail"}',
      ].join('\n'),
      user: `质量分 ${quality}（${grade}），缺陷扣 ${defectPenalty}，AI 痕迹扣 ${aiPenalty}。\n分项：${JSON.stringify(dims)}\n回归发现 ${(siblings.regression && siblings.regression.stats.total) || 0}，安全发现 ${(siblings.security && siblings.security.stats.total) || 0}，AI 疑似度 ${(siblings.smell && siblings.smell.score) || smellScore}。`,
    })
    llm = {
      enabled: true,
      narrative: out.parsed.narrative || '',
      priorities: out.parsed.priorities || [],
      passFail: out.parsed.passFail || (quality >= 75 ? 'pass' : quality >= 50 ? 'warn' : 'fail'),
      usage: out.usage,
      model: out.model,
    }
  } catch (e) {
    llm = { enabled: false, error: e.message, narrative: 'LLM 评语失败；分数仍有效。', usage: { input: 0, output: 0 } }
  }

  return {
    role,
    status: 'done',
    quality,
    grade,
    defectPenalty,
    aiPenalty,
    dims,
    findings: auditHits,
    smellScore,
    llm,
  }
}

export function loadHarnessRules() {
  const doc = loadJson('rules.json')
  return {
    version: doc.version,
    smell: compile(doc.smell),
    audit: compile(doc.audit),
  }
}

export function loadCases() {
  return loadJson('cases.json')
}

export function getPublicCases() {
  return (loadCases().cases || []).map((c) => ({
    id: c.id,
    label: c.label,
    filename: c.filename,
    kind: c.kind,
    code: c.code,
  }))
}

/**
 * 并行跑满四套 Harness
 */
export async function runFourHarnesses(code, opts = {}) {
  const rules = loadHarnessRules()
  const apiKey = opts.apiKey || DEFAULT_DEEPSEEK_KEY
  const model = opts.model || DEFAULT_MODEL
  const filename = opts.filename || 'snippet.ts'
  const ctx = { ...rules, apiKey, model }

  if (!String(code || '').trim()) {
    throw new Error('code required')
  }

  // H1/H2/H3 并行；H4 依赖前三者摘要
  const [regression, smell, security] = await Promise.all([
    harnessRegression(code, ctx),
    harnessSmell(code, ctx),
    harnessSecurity(code, ctx),
  ])
  const score = await harnessScore(code, ctx, { regression, smell, security })

  return {
    meta: {
      filename,
      generatedAt: new Date().toISOString(),
      ruleVersion: rules.version,
      lines: code.split(/\r?\n/).length,
      chars: code.length,
      mode: 'four-harness+llm',
      model,
    },
    harnesses: {
      regression,
      smell,
      security,
      score,
    },
    // 兼容旧 UI 汇总卡
    summary: {
      smellScore: smell.score,
      smellTier: smell.tier,
      quality: score.quality,
      grade: score.grade,
      regressionTotal: regression.stats.total,
      securityTotal: security.stats.total,
    },
  }
}
