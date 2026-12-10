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
import { resolveLlm } from './secrets.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const DATA = join(ROOT, '..', 'data')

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
    // 每次新建正则，避免 lastIndex 污染；尽量扫全文件多处命中
    let re
    try {
      const flags = `${rule.flags || ''}${String(rule.flags || '').includes('g') ? '' : 'g'}`
      re = new RegExp(rule.pattern, flags)
    } catch {
      continue
    }
    let m
    let n = 0
    while ((m = re.exec(code)) && n < 12) {
      findings.push({
        id: rule.id,
        cat: rule.cat || rule.dim || 'general',
        sev: rule.sev || rule.layer || 'INFO',
        layer: rule.layer,
        dim: rule.dim,
        title: n === 0 ? rule.title : `${rule.title}（第 ${n + 1} 处）`,
        why: rule.why,
        fix: rule.fix || '',
        weight: rule.w || 0,
        line: lineOf(code, m.index),
        snippet: String(m[0] || '').slice(0, 160),
        source: '规则',
        verdict: 'confirmed',
      })
      n += 1
      if (!re.global) break
    }
  }
  return findings
}

async function chatJson({ apiKey, model, system, user, provider }, attempt = 1) {
  const llm = resolveLlm({ apiKey, model, provider })
  const payload = {
    model: llm.model,
    temperature: 0.15,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  }
  if (llm.provider === 'deepseek') payload.response_format = { type: 'json_object' }
  const res = await fetch(llm.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    if (attempt < 3 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 600 * attempt))
      return chatJson({ apiKey, model, system, user, provider }, attempt + 1)
    }
    throw new Error(`${llm.label} HTTP ${res.status}: ${t.slice(0, 240)}`)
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

/** 给 LLM 的代码摘录：头尾拼接，避免大文件只看前半段瞎猜 */
function excerptForLlm(code, maxChars = 28000) {
  const s = String(code || '')
  if (s.length <= maxChars) return s
  const head = Math.floor(maxChars * 0.65)
  const tail = maxChars - head - 80
  return `${s.slice(0, head)}\n\n/* … 中间省略 ${s.length - head - Math.max(0, tail)} 字符 … */\n\n${s.slice(-Math.max(0, tail))}`
}

function evidenceGate(code, finding) {
  const lines = code.split(/\r?\n/)
  const line = Number(finding.line) || 0
  const snip = String(finding.snippet || '').split(/\r?\n/)[0].trim()
  const needle = snip.slice(0, Math.min(32, snip.length))

  // 无 snippet：若标题/原因提到的危险 API 确实在源码里，降为存疑保留；否则驳回
  const sinkHint = /(innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\s*\(|localStorage|sessionStorage|\$queryRawUnsafe)/i
  if (!snip) {
    const blob = `${finding.title || ''} ${finding.why || ''}`
    if (sinkHint.test(blob) && sinkHint.test(code)) {
      return { ...finding, verdict: 'doubted', evidence: 'sink-present-no-snippet', sev: finding.sev === 'P0' ? 'P1' : finding.sev || 'P2', note: '危险 API 存在但缺原文行，降为存疑' }
    }
    return { ...finding, verdict: 'rejected', evidence: 'unverified', note: '无原文证据，已驳回' }
  }

  // snippet 在全文任意位置出现 → 确认（不因行号偏差误杀）
  if (needle && code.includes(needle)) {
    if (line > 0 && line <= lines.length) {
      const from = Math.max(0, line - 5)
      const to = Math.min(lines.length, line + 4)
      for (let i = from; i < to; i++) {
        if (lines[i].includes(needle)) return { ...finding, verdict: 'confirmed', evidence: 'ok' }
      }
      return { ...finding, verdict: 'confirmed', evidence: 'snippet-elsewhere', note: '原文存在，行号已校正为存证' }
    }
    return { ...finding, verdict: 'confirmed', evidence: 'snippet-ok' }
  }

  // 完全编造 → 驳回
  return { ...finding, verdict: 'rejected', evidence: 'not-in-source', note: '证据不在源码中，已驳回' }
}

function keepFinding(f) {
  return f && f.verdict !== 'rejected'
}

function scoreFromFindings(findings) {
  const list = (findings || []).filter((f) => f.verdict === 'confirmed' || f.verdict === 'doubted')
  const weight = (f) => {
    const base = f.sev === 'P0' ? 28 : f.sev === 'P1' ? 14 : f.sev === 'P2' ? 8 : 5
    return f.verdict === 'doubted' ? Math.round(base * 0.55) : base
  }
  // 多处同类命中也累计，避免「localStorage 用了十几次却只扣 3 分」
  return Math.min(90, list.reduce((s, f) => s + weight(f), 0))
}

function listSinks(code) {
  const specs = [
    { re: /\.innerHTML\s*[+]?=/g, label: 'innerHTML 赋值' },
    { re: /insertAdjacentHTML\s*\(/g, label: 'insertAdjacentHTML' },
    { re: /\.outerHTML\s*[+]?=/g, label: 'outerHTML 赋值' },
    { re: /document\.write(ln)?\s*\(/g, label: 'document.write' },
    { re: /\beval\s*\(|new\s+Function\s*\(/g, label: 'eval/Function' },
    { re: /localStorage\.(getItem|setItem)/g, label: 'localStorage 读写' },
    { re: /sessionStorage\.(getItem|setItem)/g, label: 'sessionStorage 读写' },
    { re: /\$queryRawUnsafe\s*\(/g, label: 'queryRawUnsafe' },
  ]
  const out = []
  for (const s of specs) {
    const re = new RegExp(s.re.source, s.re.flags)
    let m
    let c = 0
    const lines = []
    while ((m = re.exec(code)) && c < 8) {
      lines.push(lineOf(code, m.index))
      c += 1
    }
    if (c) out.push({ label: s.label, count: c, lines })
  }
  return out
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
      provider: ctx.provider,
      system: [
        `你是「${role.name}」，专责回归漏洞扫描。`,
        role.mission,
        '铁律：只报告源码里能逐字找到的证据；禁止猜测「未展示的渲染/后端」。没有证据就 findings:[]。',
        '输出 JSON：{"summary":"一句话结论","riskLevel":"critical|high|medium|low","findings":[{"severity":"P0|P1|P2","line":行号,"snippet":"该行原文完整拷贝","title":"标题","reason":"为何是回归风险","fix":"修复","regressionHint":"可能破坏的既有行为"}]}',
        '最多 8 条。',
      ].join('\n'),
      user: `已有规则命中：\n${ruleHits.map((f) => `- ${f.id} L${f.line} ${f.title}`).join('\n') || '（无）'}\n\n代码：\n\`\`\`\n${excerptForLlm(code)}\n\`\`\``,
    })
    const findings = (out.parsed.findings || [])
      .map((f, i) =>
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
      .filter(keepFinding)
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
      provider: ctx.provider,
      system: [
        `你是「${role.name}」。`,
        role.mission,
        '证据已由规则引擎给出，你不得改写证据，只判断结构节奏与 ±1 档微调。',
        '若规则 R=0 且代码有口语注释/死代码/半成品，smellAdjust 必须 ≤0。',
        '输出 JSON：{"reasoning":"思考过程","structureVerdict":"结构节奏结论","smellAdjust":-1|0|1,"confidence":"high|medium|low","missedSignals":[{"title":"","why":""}]}',
      ].join('\n'),
      user: `规则得分 ${score}，档位 ${tier.label}，R=${R}。\n命中：\n${ruleHits.map((h) => `- [${h.layer}] ${h.title} L${h.line}`).join('\n') || '（无）'}\n\n代码：\n\`\`\`\n${excerptForLlm(code)}\n\`\`\``,
    })
    let adj = Number(out.parsed.smellAdjust || 0)
    if (![-1, 0, 1].includes(adj)) adj = 0
    // 只允许 ±12 分微调，禁止无证据抬到 55；档位必须由分数推导，禁止分档分裂
    if (adj !== 0) score = Math.max(0, Math.min(100, Math.round((score + adj * 12) * 10) / 10))
    tier = tierOf(score)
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
  const sinks = listSinks(code)

  let llm = { enabled: false, findings: [], summary: '', usage: { input: 0, output: 0 } }
  try {
    const sinkText = sinks.length
      ? sinks.map((s) => `- ${s.label} ×${s.count}（行 ${s.lines.join(', ')}）`).join('\n')
      : '（预扫描未检出常见危险 API；仍需检查权限/校验缺失）'
    const out = await chatJson({
      apiKey: ctx.apiKey,
      model: ctx.model,
      provider: ctx.provider,
      system: [
        `你是「${role.name}」。`,
        role.mission,
        '优先围绕「预扫描危险 API」写发现；snippet 必须是源码真实一行。',
        '禁止空口假设「如果用了 innerHTML」——预扫描没有就不要硬编 XSS。',
        '若预扫描已有 localStorage / innerHTML，必须评估存储型 XSS / 缺校验，并给出真实行号。',
        '输出 JSON：{"summary":"","attackSurface":"基于可见代码","findings":[{"severity":"P0|P1|P2|P3","category":"security|authz","line":1,"snippet":"该行原文完整拷贝","title":"","reason":"","fix":"","exploitability":"high|medium|low"}]}',
        '最多 10 条。',
      ].join('\n'),
      user: `预扫描危险 API：\n${sinkText}\n\n规则命中：\n${ruleHits.map((f) => `- ${f.id} L${f.line} ${f.title}`).join('\n') || '（无）'}\n\n代码：\n\`\`\`\n${excerptForLlm(code, 36000)}\n\`\`\``,
    })
    const findings = (out.parsed.findings || [])
      .map((f, i) =>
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
      .filter(keepFinding)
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
    stats: { total: all.length, confirmed: all.filter((f) => f.verdict === 'confirmed').length },
  }
}

/** ── H4 确定性评分官 ───────────────────────────────────── */
async function harnessScore(code, ctx, siblings) {
  const role = {
    id: 'score',
    name: '评分官',
    title: '确定性代码评分',
    mission: '汇总 H1/H2/H3 的确认+存疑发现折成质量分；LLM 只写评语，不改分数。',
  }

  const regFindings = (siblings.regression && siblings.regression.findings) || []
  const secFindings = (siblings.security && siblings.security.findings) || []
  const smellScore = Number((siblings.smell && siblings.smell.score) || 0)
  const merged = regFindings.concat(secFindings)

  // 缺陷扣分吃 H1+H3（含 LLM 经证据门后的结果），不再只看本地正则
  const defectPenalty = scoreFromFindings(merged)
  const aiPenalty = Math.round(Math.min(30, smellScore * 0.3))
  let quality = Math.max(0, Math.min(100, Math.round(100 - defectPenalty - aiPenalty)))
  // 有确认级安全/回归发现时，禁止粉饰成 A
  const hard = merged.filter((f) => f.verdict === 'confirmed' && (f.sev === 'P0' || f.sev === 'P1'))
  const anySec = merged.filter((f) => f.verdict !== 'rejected')
  if (hard.length && quality > 78) quality = 78
  if (anySec.length >= 3 && quality > 88) quality = 88
  if (anySec.length && quality >= 95) quality = 92
  let grade = 'A'
  if (quality < 90) grade = 'B'
  if (quality < 75) grade = 'C'
  if (quality < 60) grade = 'D'
  if (quality < 40) grade = 'F'

  const secN = secFindings.filter((f) => f.cat === 'security' && f.verdict !== 'rejected').length
  const authzN = secFindings.filter((f) => f.cat === 'authz' && f.verdict !== 'rejected').length
  const dims = {
    security: Math.max(0, 100 - secN * 18),
    authz: Math.max(0, 100 - authzN * 22),
    architecture: Math.max(0, 100 - merged.filter((f) => f.cat === 'architecture').length * 18),
    boundary: Math.max(0, 100 - merged.filter((f) => f.cat === 'boundary').length * 14),
    aiHuman: Math.max(0, Math.round(100 - smellScore)),
  }

  let llm = { enabled: false, narrative: '', usage: { input: 0, output: 0 } }
  try {
    const out = await chatJson({
      apiKey: ctx.apiKey,
      model: ctx.model,
      provider: ctx.provider,
      system: [
        `你是「${role.name}」。分数已由公式算死（已计入安全官/回归哨兵发现），你只写评语，禁止改分、禁止说「满分无问题」如果缺陷扣分>0。`,
        '输出 JSON：{"narrative":"150字内评语，必须点名主要扣分来源","priorities":["优先修什么"],"passFail":"pass|warn|fail"}',
      ].join('\n'),
      user: `质量分 ${quality}（${grade}），缺陷扣 ${defectPenalty}，AI 痕迹扣 ${aiPenalty}。\n分项：${JSON.stringify(dims)}\n回归 ${(siblings.regression && siblings.regression.stats && siblings.regression.stats.total) || 0} 条，安全 ${secFindings.length} 条，AI 疑似度 ${smellScore}（${(siblings.smell && siblings.smell.tier && siblings.smell.tier.label) || ''}）。\n主要发现：\n${merged
        .slice(0, 8)
        .map((f) => `- [${f.sev}] ${f.title} (${f.verdict})`)
        .join('\n') || '（无）'}`,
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
    findings: merged,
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
  const llm = resolveLlm(opts)
  const filename = opts.filename || 'snippet.ts'
  const ctx = { ...rules, apiKey: llm.apiKey, model: llm.model, provider: llm.provider }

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
      provider: llm.label,
      model: llm.model,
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
