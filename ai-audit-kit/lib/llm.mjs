/**
 * LLM 辅助审查（可选）：只做复核与补漏，不计分改写主链路。
 * 证据字段必须能在源码中找到，否则降为存疑。
 */

import { resolveLlm } from './secrets.mjs'

function evidenceOk(code, line, snippet) {
  const lines = code.split(/\r?\n/)
  if (!line || line < 1 || line > lines.length) return 'unverified'
  const target = String(snippet || '').split(/\r?\n/)[0].trim()
  if (!target) return 'unverified'
  const from = Math.max(0, line - 4)
  const to = Math.min(lines.length, line + 3)
  for (let i = from; i < to; i++) {
    if (lines[i].trim() === target || lines[i].includes(target.slice(0, Math.min(40, target.length)))) {
      return 'ok'
    }
  }
  if (code.includes(target.slice(0, Math.min(40, target.length)))) return 'mismatch'
  return 'unverified'
}

function buildPrompt(code, deterministic) {
  const hints = (deterministic.audit.findings || [])
    .slice(0, 12)
    .map((f) => `- [${f.sev}] ${f.id} L${f.line} ${f.title}`)
    .join('\n')
  return [
    '你是代码审查辅助复核员。确定性引擎已给出规则命中；请只补充漏检，并做简短研判。',
    '严格输出 JSON，不要 Markdown：',
    '{"reasoning":"简要思考","smellAdjust":-1|0|1,"findings":[{"category":"security|authz|txn|boundary|architecture","severity":"P0|P1|P2|P3","line":行号,"snippet":"该行原文","title":"标题","reason":"原因","fix":"修复"}]}',
    '规则：宁缺毋滥；snippet 必须是源码中真实出现的一行；最多 8 条；smellAdjust 只允许 -1/0/+1。',
    '',
    '确定性命中提示：',
    hints || '（无）',
    '',
    '待审代码：',
    '```',
    code.slice(0, 18000),
    '```',
  ].join('\n')
}

export async function llmAssist(code, deterministic, opts = {}) {
  const llm = resolveLlm({
    apiKey: opts.apiKey || process.env.GLM_CODING_API_KEY || process.env.DEEPSEEK_API_KEY || '',
    model: opts.model,
    provider: opts.provider,
  })
  if (!llm.apiKey) {
    return {
      enabled: false,
      mock: true,
      model: llm.model,
      reasoning: '未提供 API Key，跳过 LLM 辅助；仅输出确定性规则结论。',
      smellAdjust: 0,
      findings: [],
      rejected: [],
      usage: { input: 0, output: 0 },
    }
  }

  const body = {
    model: llm.model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: '你是严谨的代码审查辅助模型，只输出合法 JSON。不要 Markdown。' },
      { role: 'user', content: buildPrompt(code, deterministic) },
    ],
  }
  if (llm.provider === 'deepseek') body.response_format = { type: 'json_object' }

  const res = await fetch(llm.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${llm.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`LLM 请求失败 HTTP ${res.status}: ${text.slice(0, 200)}`)
  }
  const json = await res.json()
  const raw = String(json.choices?.[0]?.message?.content || '{}').replace(/^```json\s*|\s*```$/g, '')
  let parsed = {}
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = {}
  }

  const findings = []
  const rejected = []
  for (const f of parsed.findings || []) {
    const ev = evidenceOk(code, Number(f.line) || 0, f.snippet || '')
    const item = {
      id: `LLM-${f.category || 'security'}-${findings.length + 1}`,
      cat: f.category || 'security',
      sev: f.severity || 'P2',
      report: ['security', 'regression'],
      title: f.title || 'LLM 发现',
      why: f.reason || '',
      fix: f.fix || '',
      line: Number(f.line) || 0,
      snippet: String(f.snippet || '').slice(0, 160),
      source: 'AI',
      verdict: ev === 'ok' ? 'confirmed' : 'doubted',
      evidence: ev,
    }
    if (ev === 'unverified' && !item.snippet) {
      rejected.push({ title: item.title, reason: '缺少可核对证据' })
      continue
    }
    findings.push(item)
  }

  let smellAdjust = Number(parsed.smellAdjust || 0)
  if (![-1, 0, 1].includes(smellAdjust)) smellAdjust = 0

  return {
    enabled: true,
    mock: false,
    model: llm.model,
    provider: llm.label,
    reasoning: String(parsed.reasoning || '').slice(0, 2000),
    smellAdjust,
    findings,
    rejected,
    usage: {
      input: json.usage?.prompt_tokens || 0,
      output: json.usage?.completion_tokens || 0,
    },
  }
}

export function mergeLlm(result, llm) {
  if (!llm || llm.mock) {
    return { ...result, llm, meta: { ...result.meta, mode: 'deterministic' } }
  }

  const order = ['human', 'assisted', 'ai-led', 'ai-gen']
  let idx = order.indexOf(result.smell.tier.id)
  if (idx < 0) idx = 0
  idx = Math.max(0, Math.min(order.length - 1, idx + (llm.smellAdjust || 0)))
  const labels = {
    human: '人类主导',
    assisted: '有 AI 辅助痕迹',
    'ai-led': 'AI 主导',
    'ai-gen': '高浓度疑似 AI 生成',
  }
  const tones = { human: 'ok', assisted: 'warn', 'ai-led': 'hot', 'ai-gen': 'danger' }
  const tierId = order[idx]

  const extra = llm.findings || []
  const auditFindings = result.audit.findings.concat(extra)
  const byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0 }
  for (const f of auditFindings) byCat[f.cat] = (byCat[f.cat] || 0) + 1

  const merged = {
    ...result,
    smell: {
      ...result.smell,
      tier: { id: tierId, label: labels[tierId], tone: tones[tierId] },
      llmAdjust: llm.smellAdjust || 0,
    },
    audit: {
      findings: auditFindings,
      byCat,
      total: auditFindings.length,
    },
    buckets: {
      ...result.buckets,
      regression: auditFindings.filter((f) => (f.report || []).includes('regression') || f.sev === 'P0' || f.sev === 'P1'),
      security: auditFindings.filter((f) => f.cat === 'security' || f.cat === 'authz' || (f.report || []).includes('security')),
    },
    llm,
    meta: { ...result.meta, mode: 'deterministic+llm' },
  }
  return merged
}
