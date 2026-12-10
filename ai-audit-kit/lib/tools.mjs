/**
 * 四 Agent 共享工具箱（LangChain 风格：工具描述 + 本地执行）
 * 每个 Agent 只挂自己研究范围需要的子集。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const DATA = join(ROOT, '..', 'data')

function loadRules() {
  return JSON.parse(readFileSync(join(DATA, 'rules.json'), 'utf8'))
}

function lineOf(code, index) {
  if (index < 0) return 1
  return code.slice(0, index).split(/\r?\n/).length
}

function compile(rules) {
  return (rules || []).map((r) => ({ ...r, re: null, pattern: r.pattern, flags: r.flags || '' }))
}

export function createToolContext(code, filename = 'snippet.ts') {
  const rulesDoc = loadRules()
  const smell = compile(rulesDoc.smell)
  const audit = compile(rulesDoc.audit)
  const lines = String(code || '').split(/\r?\n/)
  return {
    code: String(code || ''),
    filename,
    lines,
    rulesVersion: rulesDoc.version,
    smell,
    audit,
  }
}

function runRegexAll(code, pattern, flags, cap = 20) {
  const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g')
  const hits = []
  let m
  while ((m = re.exec(code)) && hits.length < cap) {
    hits.push({
      line: lineOf(code, m.index),
      snippet: String(m[0]).slice(0, 160),
      index: m.index,
    })
  }
  return hits
}

/** OpenAI/DeepSeek function-calling schemas */
export const TOOL_DEFS = {
  get_file_stats: {
    name: 'get_file_stats',
    description: '获取待审代码的行数、字符数、文件名与规则版本',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  read_code_slice: {
    name: 'read_code_slice',
    description: '按行号读取源码片段，用于核对证据',
    parameters: {
      type: 'object',
      properties: {
        startLine: { type: 'integer', minimum: 1 },
        endLine: { type: 'integer', minimum: 1 },
      },
      required: ['startLine', 'endLine'],
    },
  },
  search_code: {
    name: 'search_code',
    description: '用正则在全文搜索，返回行号与片段',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string' },
        flags: { type: 'string', description: '正则 flags，默认 i' },
        max: { type: 'integer', minimum: 1, maximum: 30 },
      },
      required: ['pattern'],
    },
  },
  scan_audit_rules: {
    name: 'scan_audit_rules',
    description: '运行确定性审计规则。category=regression|security|all',
    parameters: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: ['regression', 'security', 'all'] },
      },
      required: ['category'],
    },
  },
  scan_smell_rules: {
    name: 'scan_smell_rules',
    description: '运行 AI 味 / 参与度 T0~T5 规则，返回命中与疑似度分数',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  list_dangerous_sinks: {
    name: 'list_dangerous_sinks',
    description: '预扫描危险 API：innerHTML/eval/localStorage/SQL 等及行号',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  analyze_structure_fingerprint: {
    name: 'analyze_structure_fingerprint',
    description: '统计落地页模板指纹：毛玻璃/emoji/渐变/section 节奏等',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  compute_quality_score: {
    name: 'compute_quality_score',
    description: '根据 findings JSON 与 AI 疑似度计算确定性质量分与等级',
    parameters: {
      type: 'object',
      properties: {
        findingsJson: { type: 'string', description: 'findings 数组的 JSON 字符串' },
        smellScore: { type: 'number' },
      },
      required: ['findingsJson', 'smellScore'],
    },
  },
}

export function toolsForAgent(agentId) {
  const map = {
    regression: ['get_file_stats', 'search_code', 'read_code_slice', 'scan_audit_rules', 'list_dangerous_sinks'],
    smell: ['get_file_stats', 'search_code', 'read_code_slice', 'scan_smell_rules', 'analyze_structure_fingerprint'],
    security: ['get_file_stats', 'search_code', 'read_code_slice', 'scan_audit_rules', 'list_dangerous_sinks'],
    score: ['get_file_stats', 'compute_quality_score', 'scan_audit_rules', 'scan_smell_rules'],
  }
  return (map[agentId] || []).map((name) => ({
    type: 'function',
    function: TOOL_DEFS[name],
  }))
}

function scanRules(ctx, category) {
  const out = []
  for (const rule of ctx.audit) {
    const reports = rule.report || []
    if (category === 'regression' && !(reports.includes('regression') || ['P0', 'P1'].includes(rule.sev))) continue
    if (category === 'security' && !(rule.cat === 'security' || rule.cat === 'authz' || reports.includes('security'))) continue
    const hits = runRegexAll(ctx.code, rule.pattern, rule.flags || '')
    hits.forEach((h, i) => {
      out.push({
        id: rule.id,
        title: i ? `${rule.title}（第 ${i + 1} 处）` : rule.title,
        cat: rule.cat,
        sev: rule.sev,
        why: rule.why,
        fix: rule.fix || '',
        line: h.line,
        snippet: h.snippet,
        source: '规则',
        verdict: 'confirmed',
      })
    })
  }
  return out
}

function scanSmell(ctx) {
  const hits = []
  let R = 0
  for (const rule of ctx.smell) {
    const found = runRegexAll(ctx.code, rule.pattern, rule.flags || '', 12)
    found.forEach((h, i) => {
      hits.push({
        id: rule.id,
        layer: rule.layer,
        dim: rule.dim,
        title: i ? `${rule.title}（第 ${i + 1} 处）` : rule.title,
        why: rule.why,
        weight: rule.w,
        line: h.line,
        snippet: h.snippet,
        source: '规则',
        sev: rule.layer,
        verdict: 'confirmed',
      })
      R += rule.w
    })
  }
  if (R < 0) R = 0
  const score = Math.round(100 * (1 - Math.exp(-R / 18)) * 10) / 10
  let tier = 'human'
  let tierLabel = '人类主导'
  if (score >= 80) {
    tier = 'ai-gen'
    tierLabel = '高浓度疑似 AI 生成'
  } else if (score >= 55) {
    tier = 'ai-led'
    tierLabel = 'AI 主导'
  } else if (score >= 25) {
    tier = 'assisted'
    tierLabel = '有 AI 辅助痕迹'
  }
  const dims = {}
  for (const h of hits) {
    if (!dims[h.dim]) dims[h.dim] = { label: h.dim, score: 0, hits: 0 }
    dims[h.dim].score += Math.max(0, h.weight || 0)
    dims[h.dim].hits += 1
  }
  const dimensions = Object.values(dims).map((d) => ({
    label: d.label,
    score: Math.min(100, Math.round(d.score * 8)),
    hits: d.hits,
  }))
  return { score, R, tier, tierLabel, hits, dimensions }
}

export function executeTool(ctx, name, args = {}) {
  switch (name) {
    case 'get_file_stats':
      return {
        filename: ctx.filename,
        lines: ctx.lines.length,
        chars: ctx.code.length,
        rulesVersion: ctx.rulesVersion,
      }
    case 'read_code_slice': {
      const start = Math.max(1, Number(args.startLine) || 1)
      const end = Math.min(ctx.lines.length, Number(args.endLine) || start)
      const slice = ctx.lines.slice(start - 1, end).map((t, i) => `${start + i}| ${t}`)
      return { start, end, text: slice.join('\n') }
    }
    case 'search_code': {
      const hits = runRegexAll(ctx.code, String(args.pattern || ''), args.flags || 'i', Number(args.max) || 20)
      return { count: hits.length, hits }
    }
    case 'scan_audit_rules':
      return { findings: scanRules(ctx, args.category || 'all') }
    case 'scan_smell_rules':
      return scanSmell(ctx)
    case 'list_dangerous_sinks': {
      const specs = [
        { label: 'innerHTML', pattern: '\\.innerHTML\\s*[+]?=' },
        { label: 'insertAdjacentHTML', pattern: 'insertAdjacentHTML\\s*\\(' },
        { label: 'outerHTML', pattern: '\\.outerHTML\\s*[+]?=' },
        { label: 'document.write', pattern: 'document\\.write(ln)?\\s*\\(' },
        { label: 'eval/Function', pattern: '\\beval\\s*\\(|new\\s+Function\\s*\\(' },
        { label: 'localStorage', pattern: '(?:window\\.)?localStorage\\.(getItem|setItem)' },
        { label: 'queryRawUnsafe', pattern: '\\$queryRawUnsafe\\s*\\(' },
        { label: 'hardcoded_sk', pattern: 'sk-[a-zA-Z0-9]{10,}' },
      ]
      return {
        sinks: specs
          .map((s) => {
            const hits = runRegexAll(ctx.code, s.pattern, 'g', 12)
            return hits.length ? { label: s.label, count: hits.length, lines: hits.map((h) => h.line), samples: hits.slice(0, 3) } : null
          })
          .filter(Boolean),
      }
    }
    case 'analyze_structure_fingerprint': {
      const glass = runRegexAll(ctx.code, 'backdrop-filter\\s*:\\s*blur|backdrop-blur', 'gi', 20)
      const emoji = runRegexAll(ctx.code, '[🚀✨🎯💡🔥⭐️🌟💬🌐🎵✉️]', 'gu', 30)
      const gradient = runRegexAll(ctx.code, 'gradient|from-(purple|violet|indigo)', 'gi', 20)
      const hero = /hero[\s\S]{0,300}(features|pricing)/i.test(ctx.code)
      const cta = /(get started|立即开始|免费试用|cta)/i.test(ctx.code)
      return {
        glassCount: glass.length,
        emojiCount: emoji.length,
        gradientCount: gradient.length,
        hasHeroFeaturesRhythm: hero,
        hasCtaCopy: cta,
        note: '高 glass+emoji+gradient+hero 节奏通常是营销页 AI 模板指纹',
      }
    }
    case 'compute_quality_score': {
      let findings = []
      try {
        findings = JSON.parse(args.findingsJson || '[]')
      } catch {
        findings = []
      }
      const smellScore = Number(args.smellScore) || 0
      const weight = (f) => {
        const base = f.sev === 'P0' ? 28 : f.sev === 'P1' ? 14 : f.sev === 'P2' ? 8 : 4
        return f.verdict === 'doubted' ? Math.round(base * 0.55) : base
      }
      const usable = findings.filter((f) => f.verdict !== 'rejected')
      let defectPenalty = Math.min(90, usable.reduce((s, f) => s + weight(f), 0))
      const aiPenalty = Math.round(Math.min(35, smellScore * 0.32))
      let quality = Math.max(0, Math.min(100, Math.round(100 - defectPenalty - aiPenalty)))
      const hard = usable.filter((f) => f.verdict === 'confirmed' && (f.sev === 'P0' || f.sev === 'P1'))
      if (hard.length && quality > 78) quality = 78
      if (usable.length >= 3 && quality > 88) quality = 88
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
          security: Math.max(0, 100 - usable.filter((f) => f.cat === 'security').length * 16),
          authz: Math.max(0, 100 - usable.filter((f) => f.cat === 'authz').length * 20),
          architecture: Math.max(0, 100 - usable.filter((f) => f.cat === 'architecture').length * 16),
          boundary: Math.max(0, 100 - usable.filter((f) => f.cat === 'boundary').length * 12),
          aiHuman: Math.max(0, Math.round(100 - smellScore)),
        },
      }
    }
    default:
      return { error: `unknown tool: ${name}` }
  }
}
