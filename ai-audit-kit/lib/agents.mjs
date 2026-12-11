/**
 * 四套独立小 Agent（LangChain 风格思考链 + 工具调用）
 *
 * H1 回归哨兵  · 深度范围：注入/动态执行/密钥/越权回归面
 * H2 AI 鉴定官 · 深度范围：T0~T5 参与度、结构指纹、模板节奏
 * H3 安全官    · 深度范围：可利用 sink、攻击路径（禁止空头 CSP/占位恐吓）
 * H4 评分官    · 深度范围：汇总 findings → 公式锁分 + 评语
 */
import { resolveLlm, resolveLlmFallbacks, isQuotaOrAuthError, friendlyQuotaMessage } from './secrets.mjs'
import { createToolContext, toolsForAgent, executeTool } from './tools.mjs'

const AGENTS = {
  regression: {
    id: 'regression',
    name: '回归哨兵',
    title: '回归检测扫描漏洞报告',
    mission:
      '你是回归哨兵 Agent。只研究：SQL/命令注入、eval、硬编码密钥、越权直取、无事务双写等「会让旧功能坏掉」的高危回归。先用工具取证，再下结论。禁止空谈。',
  },
  smell: {
    id: 'smell',
    name: 'AI 鉴定官',
    title: 'AI 味检测报告',
    mission:
      '你是 AI 鉴定官 Agent。只研究 AI 参与度：先 scan_smell_rules 与 analyze_structure_fingerprint，再解释证据。不得无视规则分数胡乱改档。',
  },
  security: {
    id: 'security',
    name: '安全官',
    title: '安全检查报告',
    mission:
      '你是安全官 Agent。只研究可利用安全问题。必须先 list_dangerous_sinks。没有 sink / 没有用户输入进 DOM 的证据时，禁止输出 CSP、SRI、href="#"、console.log 彩蛋这类预防性噪音当漏洞。',
  },
  score: {
    id: 'score',
    name: '评分官',
    title: '确定性代码评分报告',
    mission:
      '你是评分官 Agent。分数只能来自 compute_quality_score 工具。你负责解读扣分来源，禁止改分、禁止在有缺陷时说「满分优秀」。',
  },
}

async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms))
}

async function chatWithToolsOnce(llm, { messages, tools }, attempt = 1) {
  const payload = {
    model: llm.model,
    temperature: 0.1,
    messages,
    // 省 token：探测 8；带工具时也限制输出，避免长篇推理灌水
    max_tokens: tools ? 900 : 8,
  }
  if (tools) {
    payload.tools = tools
    payload.tool_choice = 'auto'
  }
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
    const err = new Error(`HTTP ${res.status}`)
    err.status = res.status
    err.body = t
    err.quota = isQuotaOrAuthError(res.status, t)
    if (!err.quota && attempt < 3 && res.status >= 500) {
      await sleep(700 * attempt)
      return chatWithToolsOnce(llm, { messages, tools }, attempt + 1)
    }
    throw err
  }
  return res.json()
}

/** 主通道失败自动试备用；全挂则抛 quota 错误供确定性降级 */
async function chatWithTools({ llm, fallbacks, messages, tools }) {
  const chain = [llm, ...(fallbacks || [])].filter(Boolean)
  let last = null
  for (let i = 0; i < chain.length; i++) {
    try {
      return await chatWithToolsOnce(chain[i], { messages, tools })
    } catch (e) {
      last = e
      if (e.quota) continue
      if (i < chain.length - 1) continue
      throw e
    }
  }
  const e = new Error(friendlyQuotaMessage(last?.body || ''))
  e.quota = true
  e.body = last?.body || ''
  throw e
}

function runDeterministicAgent(agent, ctx, onEvent) {
  emit(onEvent, 'thought', {
    harness: agent.id,
    text: '主通道不可用，改用确定性工具链取证（不改规则口径）。',
  })
  emit(onEvent, 'tool_call', { harness: agent.id, tool: 'get_file_stats', args: {} })
  const stats = executeTool(ctx, 'get_file_stats', {})
  emit(onEvent, 'tool_result', {
    harness: agent.id,
    tool: 'get_file_stats',
    resultPreview: JSON.stringify(stats),
  })

  if (agent.id === 'smell') {
    emit(onEvent, 'tool_call', { harness: agent.id, tool: 'scan_smell_rules', args: {} })
    const s = executeTool(ctx, 'scan_smell_rules', {})
    emit(onEvent, 'tool_result', {
      harness: agent.id,
      tool: 'scan_smell_rules',
      resultPreview: JSON.stringify({ score: s.score, tier: s.tierLabel, hits: (s.hits || []).length }),
    })
    emit(onEvent, 'tool_call', { harness: agent.id, tool: 'analyze_structure_fingerprint', args: {} })
    const fp = executeTool(ctx, 'analyze_structure_fingerprint', {})
    emit(onEvent, 'tool_result', {
      harness: agent.id,
      tool: 'analyze_structure_fingerprint',
      resultPreview: JSON.stringify(fp).slice(0, 400),
    })
    return {
      summary: `确定性鉴定：疑似度 ${s.score}`,
      score: s.score,
      tierLabel: s.tierLabel,
      reasoning: '本轮走规则引擎 + 结构指纹，分数可复现。',
      findings: s.hits,
      dimensions: s.dimensions,
      R: s.R,
    }
  }

  if (agent.id === 'regression' || agent.id === 'security') {
    const sinksFirst = agent.id === 'security'
    if (sinksFirst) {
      emit(onEvent, 'tool_call', { harness: agent.id, tool: 'list_dangerous_sinks', args: {} })
      const sinks = executeTool(ctx, 'list_dangerous_sinks', {})
      emit(onEvent, 'tool_result', {
        harness: agent.id,
        tool: 'list_dangerous_sinks',
        resultPreview: JSON.stringify(sinks).slice(0, 500),
      })
    }
    const cat = agent.id === 'regression' ? 'regression' : 'security'
    emit(onEvent, 'tool_call', { harness: agent.id, tool: 'scan_audit_rules', args: { category: cat } })
    const scanned = executeTool(ctx, 'scan_audit_rules', { category: cat })
    emit(onEvent, 'tool_result', {
      harness: agent.id,
      tool: 'scan_audit_rules',
      resultPreview: JSON.stringify({ findings: (scanned.findings || []).length }),
    })
    const findings = scanned.findings || []
    return {
      summary: findings.length ? `规则取证 ${findings.length} 条` : '未发现硬证据',
      riskLevel: findings.some((f) => f.sev === 'P0') ? 'critical' : findings.length ? 'medium' : 'low',
      findings,
      reasoning: '本轮走确定性规则取证。',
      attackSurface: sinksFirst ? '基于危险 sink 预扫描' : '',
    }
  }

  return { summary: '确定性评分占位', quality: 0, grade: 'F', narrative: '', priorities: [], dims: {} }
}

function safeJsonParse(s, fallback) {
  try {
    return JSON.parse(s)
  } catch {
    return fallback
  }
}

function emit(onEvent, type, payload) {
  if (typeof onEvent === 'function') onEvent({ type, ...payload, ts: Date.now() })
}

/**
 * 跑单个 Agent：思考 → 工具调用 → 再思考 → 最终 JSON
 */
async function runAgent(agentKey, ctx, opts = {}) {
  const agent = AGENTS[agentKey]
  const llm = opts.llm || resolveLlm(opts)
  const fallbacks = opts.fallbacks || []
  const onEvent = opts.onEvent
  const tools = toolsForAgent(agent.id)
  // 省 token：默认最多 2 轮（工具一轮 + 结论一轮），可 opts.maxRounds 覆盖
  const maxRounds = opts.maxRounds || 2
  const forceDeterministic = !!opts.forceDeterministic

  emit(onEvent, 'agent_start', {
    harness: agent.id,
    role: { id: agent.id, name: agent.name, title: agent.title, mission: agent.mission },
  })
  emit(onEvent, 'thought', {
    harness: agent.id,
    text: `开始深度研究：${agent.mission.slice(0, 80)}… 先规划工具调用。`,
  })

  if (forceDeterministic) {
    const final = runDeterministicAgent(agent, ctx, onEvent)
    const result = normalizeAgentResult(agent, final, ctx)
    result.llm = { ...(result.llm || {}), enabled: false, mode: 'deterministic' }
    emit(onEvent, 'agent_done', { harness: agent.id, summary: result.summaryText, stats: result.stats })
    return { agent, result, usage: { input: 0, output: 0 } }
  }

  const messages = [
    {
      role: 'system',
      content: [
        agent.mission,
        '你是可调用工具的研究 Agent。省 token：最多调用 1~2 个关键工具，不要穷举；拿到硬证据就立刻出最终 JSON。',
        '最终回合必须只输出 JSON（不要 Markdown），格式：',
        agent.id === 'smell'
          ? '{"summary":"","score":0,"tierLabel":"","reasoning":"思考链总结","findings":[{"sev":"T1","title":"","why":"","line":1,"snippet":"","source":"规则|AI","verdict":"confirmed"}],"dimensions":[{"label":"","score":0,"hits":0}]}'
          : agent.id === 'score'
            ? '{"summary":"","quality":0,"grade":"","narrative":"","priorities":[],"dims":{},"defectPenalty":0,"aiPenalty":0}'
            : '{"summary":"","riskLevel":"low|medium|high|critical","attackSurface":"","reasoning":"思考链总结","findings":[{"sev":"P0|P1|P2|P3","cat":"security|authz|regression","title":"","why":"","fix":"","line":1,"snippet":"","source":"规则|AI","verdict":"confirmed|doubted"}]}',
        '发现必须带源码 snippet；没有证据就 findings:[]。',
      ].join('\n'),
    },
    {
      role: 'user',
      content: `文件 ${ctx.filename}（${ctx.lines.length} 行）。轻量审查：先调最关键工具，再直接给结论 JSON。可用工具：${tools.map((t) => t.function.name).join(', ')}。`,
    },
  ]

  let final = null
  let usage = { input: 0, output: 0 }

  for (let round = 1; round <= maxRounds; round++) {
    emit(onEvent, 'thought', {
      harness: agent.id,
      text: `第 ${round}/${maxRounds} 轮推理：向模型请求下一步（工具或最终结论）。`,
    })

    let json
    try {
      json = await chatWithTools({
        llm,
        fallbacks,
        messages,
        tools,
      })
    } catch (e) {
      emit(onEvent, 'thought', {
        harness: agent.id,
        text: e.quota ? e.message : '推理通道异常，切换确定性工具链。',
      })
      final = runDeterministicAgent(agent, ctx, onEvent)
      break
    }
    usage.input += json.usage?.prompt_tokens || 0
    usage.output += json.usage?.completion_tokens || 0
    const msg = json.choices?.[0]?.message || {}
    messages.push({
      role: 'assistant',
      content: msg.content || null,
      tool_calls: msg.tool_calls || undefined,
    })

    if (msg.tool_calls && msg.tool_calls.length) {
      for (const call of msg.tool_calls) {
        const name = call.function?.name || ''
        const args = safeJsonParse(call.function?.arguments || '{}', {})
        emit(onEvent, 'tool_call', { harness: agent.id, tool: name, args })
        const result = executeTool(ctx, name, args)
        emit(onEvent, 'tool_result', {
          harness: agent.id,
          tool: name,
          resultPreview: JSON.stringify(result).slice(0, 900),
        })
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(result).slice(0, 12000),
        })
      }
      continue
    }

    const content = String(msg.content || '').trim()
    const cleaned = content.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
    final = safeJsonParse(cleaned, null)
    if (!final) {
      emit(onEvent, 'thought', {
        harness: agent.id,
        text: '模型未给出合法 JSON，要求其基于已有工具结果直接输出最终 JSON。',
      })
      messages.push({
        role: 'user',
        content: '请立刻只输出最终 JSON 结论，不要再调用工具。',
      })
      continue
    }
    break
  }

  if (!final) {
    // 兜底：用本地工具直接出结果，避免整链空白
    emit(onEvent, 'thought', { harness: agent.id, text: 'Agent 未能收敛，启用本地工具兜底。' })
    if (agent.id === 'smell') {
      const s = executeTool(ctx, 'scan_smell_rules', {})
      final = {
        summary: `规则兜底：疑似度 ${s.score}`,
        score: s.score,
        tierLabel: s.tierLabel,
        reasoning: 'LLM 未收敛，采用确定性规则分。',
        findings: s.hits,
        dimensions: s.dimensions,
        R: s.R,
        tier: { id: s.tier, label: s.tierLabel, tone: s.score >= 80 ? 'danger' : s.score >= 55 ? 'hot' : s.score >= 25 ? 'warn' : 'ok' },
      }
    } else if (agent.id === 'score') {
      final = { summary: '兜底评分', quality: 0, grade: 'F', narrative: '评分 Agent 未收敛', priorities: [], dims: {} }
    } else {
      const cat = agent.id === 'regression' ? 'regression' : 'security'
      const f = executeTool(ctx, 'scan_audit_rules', { category: cat }).findings || []
      final = { summary: '规则兜底', riskLevel: f.length ? 'medium' : 'low', findings: f, reasoning: 'LLM 未收敛' }
    }
  }

  // 规范化输出
  const result = normalizeAgentResult(agent, final, ctx)
  emit(onEvent, 'agent_done', {
    harness: agent.id,
    summary: result.summaryText,
    stats: result.stats,
  })
  return { agent, result, usage }
}

function normalizeAgentResult(agent, final, ctx) {
  if (agent.id === 'smell') {
    const local = executeTool(ctx, 'scan_smell_rules', {})
    // 以规则分为准，LLM 只解释；允许 ±8 展示微调
    let score = Number(final.score)
    if (!Number.isFinite(score)) score = local.score
    score = Math.max(local.score - 8, Math.min(local.score + 8, score))
    if (local.R === 0) score = Math.min(score, 18)
    const tierId = score >= 80 ? 'ai-gen' : score >= 55 ? 'ai-led' : score >= 25 ? 'assisted' : 'human'
    const labels = {
      human: '人类主导',
      assisted: '有 AI 辅助痕迹',
      'ai-led': 'AI 主导',
      'ai-gen': '高浓度疑似 AI 生成',
    }
    const tones = { human: 'ok', assisted: 'warn', 'ai-led': 'hot', 'ai-gen': 'danger' }
    const findings = (final.findings && final.findings.length ? final.findings : local.hits) || []
    return {
      role: { id: agent.id, name: agent.name, title: agent.title, mission: agent.mission },
      score,
      R: local.R,
      tier: { id: tierId, label: labels[tierId], tone: tones[tierId] },
      dimensions: final.dimensions?.length ? final.dimensions : local.dimensions,
      findings,
      llm: {
        enabled: true,
        reasoning: final.reasoning || final.summary || '',
        structureVerdict: final.summary || '',
      },
      summaryText: `${score} · ${labels[tierId]}`,
      stats: { total: findings.length },
    }
  }

  if (agent.id === 'score') {
    return {
      role: { id: agent.id, name: agent.name, title: agent.title, mission: agent.mission },
      quality: Number(final.quality) || 0,
      grade: final.grade || 'F',
      dims: final.dims || {},
      defectPenalty: Number(final.defectPenalty) || 0,
      aiPenalty: Number(final.aiPenalty) || 0,
      findings: [],
      llm: {
        enabled: true,
        narrative: final.narrative || final.summary || '',
        priorities: final.priorities || [],
      },
      summaryText: `${final.quality || 0} 分 · ${final.grade || 'F'}`,
      stats: { total: 0 },
    }
  }

  // regression / security：过滤预防性噪音
  let findings = Array.isArray(final.findings) ? final.findings : []
  findings = findings.filter((f) => {
    const t = `${f.title || ''}${f.why || ''}`
    if (/CSP|SRI|安全响应头|预防性|href="#"|控制台彩蛋|console\.log|招聘彩蛋/i.test(t) && !/innerHTML|eval|localStorage|注入|XSS|密钥/i.test(t)) {
      return false
    }
    return true
  })
  // 合并规则命中，避免 Agent 漏掉硬证据
  const cat = agent.id === 'regression' ? 'regression' : 'security'
  const ruleHits = executeTool(ctx, 'scan_audit_rules', { category: cat }).findings || []
  const seen = new Set(findings.map((f) => `${f.title}|${f.line}`))
  for (const r of ruleHits) {
    const key = `${r.title}|${r.line}`
    if (!seen.has(key)) findings.push(r)
  }

  const byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0, regression: 0 }
  for (const f of findings) byCat[f.cat || 'security'] = (byCat[f.cat || 'security'] || 0) + 1

  return {
    role: { id: agent.id, name: agent.name, title: agent.title, mission: agent.mission },
    findings,
    ruleHits,
    byCat,
    llm: {
      enabled: true,
      summary: final.summary || '',
      riskLevel: final.riskLevel || (findings.length ? 'medium' : 'low'),
      attackSurface: final.attackSurface || '',
      reasoning: final.reasoning || '',
    },
    stats: {
      total: findings.length,
      p0: findings.filter((f) => f.sev === 'P0').length,
      p1: findings.filter((f) => f.sev === 'P1').length,
      confirmed: findings.filter((f) => f.verdict !== 'doubted').length,
    },
    summaryText: `发现 ${findings.length}${final.riskLevel ? ` · ${final.riskLevel}` : ''}`,
  }
}

/**
 * 编排：四 Agent 串行（一个完成再开下一个）
 * H1 回归 → H2 AI 味 → H3 安全 → H4 评分
 */
export async function runAgentOrchestra(code, opts = {}) {
  const ctx = createToolContext(code, opts.filename || 'snippet.ts')
  const onEvent = opts.onEvent
  const chain = resolveLlmFallbacks(opts)
  const llm = chain[0]
  const fallbacks = chain.slice(1)

  // 启动前探测通道；额度/余额不足则整场确定性串行，避免每个 Agent 空转重试
  let forceDeterministic = !!opts.forceDeterministic
  if (!forceDeterministic) {
    try {
      await chatWithToolsOnce(llm, {
        messages: [
          { role: 'system', content: '只回复 ok' },
          { role: 'user', content: 'ping' },
        ],
        tools: undefined,
      })
    } catch (e) {
      let recovered = false
      if (e.quota || e.status >= 400) {
        for (const alt of fallbacks) {
          try {
            await chatWithToolsOnce(alt, {
              messages: [
                { role: 'system', content: '只回复 ok' },
                { role: 'user', content: 'ping' },
              ],
              tools: undefined,
            })
            chain[0] = alt
            recovered = true
            emit(onEvent, 'status', { message: '主通道繁忙，已切换备用通道' })
            break
          } catch {
            /* try next */
          }
        }
      }
      if (!recovered) {
        forceDeterministic = true
        emit(onEvent, 'status', {
          message: friendlyQuotaMessage(e.body || e.message || ''),
        })
      }
    }
  }

  const shared = {
    llm: chain[0],
    fallbacks: forceDeterministic ? [] : fallbacks.filter((x) => x.apiUrl !== chain[0].apiUrl),
    onEvent,
    forceDeterministic,
  }

  emit(onEvent, 'orchestra_start', {
    filename: ctx.filename,
    lines: ctx.lines.length,
    chars: ctx.code.length,
    engine: 'AIHub Agent Orchestra',
    mode: forceDeterministic ? 'sequential-deterministic' : 'sequential',
  })

  emit(onEvent, 'status', { message: '① 回归哨兵启动…' })
  const regression = await runAgent('regression', ctx, shared)

  emit(onEvent, 'status', { message: '① 完成 · ② AI 鉴定官启动…' })
  const smell = await runAgent('smell', ctx, shared)

  emit(onEvent, 'status', { message: '② 完成 · ③ 安全官启动…' })
  const security = await runAgent('security', ctx, shared)

  emit(onEvent, 'status', { message: '③ 完成 · ④ 评分官汇总…' })
  emit(onEvent, 'thought', {
    harness: 'score',
    text: '汇总回归/安全发现与 AI 疑似度，准备调用 compute_quality_score。',
  })
  const mergedFindings = [...regression.result.findings, ...security.result.findings]
  const preScore = executeTool(ctx, 'compute_quality_score', {
    findingsJson: JSON.stringify(mergedFindings),
    smellScore: smell.result.score,
  })

  emit(onEvent, 'agent_start', {
    harness: 'score',
    role: {
      id: 'score',
      name: AGENTS.score.name,
      title: AGENTS.score.title,
      mission: AGENTS.score.mission,
    },
  })
  emit(onEvent, 'tool_call', {
    harness: 'score',
    tool: 'compute_quality_score',
    args: { smellScore: smell.result.score, findings: mergedFindings.length },
  })
  emit(onEvent, 'tool_result', {
    harness: 'score',
    tool: 'compute_quality_score',
    resultPreview: JSON.stringify(preScore),
  })

  let narrative = `质量分 ${preScore.quality}（${preScore.grade}）：缺陷扣 ${preScore.defectPenalty}，AI 痕迹扣 ${preScore.aiPenalty}。`
  let priorities = mergedFindings.slice(0, 3).map((f) => `优先处理：[${f.sev}] ${f.title}`)
  if (!forceDeterministic) {
    try {
      const body = {
        model: shared.llm.model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              '你是评分官。分数已由工具算死。只输出 JSON：{"narrative":"150字点评扣分来源","priorities":["..."]}。禁止说满分优秀如果 quality<90。不要 Markdown。',
          },
          {
            role: 'user',
            content: `quality=${preScore.quality} grade=${preScore.grade} defectPenalty=${preScore.defectPenalty} aiPenalty=${preScore.aiPenalty} smell=${smell.result.score} findings=${mergedFindings.length}\n主要发现：${mergedFindings
              .slice(0, 8)
              .map((f) => `[${f.sev}] ${f.title}`)
              .join('；')}`,
          },
        ],
      }
      if (shared.llm.provider === 'deepseek') body.response_format = { type: 'json_object' }
      const res = await fetch(shared.llm.apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${shared.llm.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        const j = await res.json()
        const content = j.choices?.[0]?.message?.content || '{}'
        const parsed = safeJsonParse(String(content).replace(/^```json\s*|\s*```$/g, ''), {})
        if (parsed.narrative) narrative = parsed.narrative
        if (parsed.priorities?.length) priorities = parsed.priorities
      }
    } catch {
      /* keep deterministic narrative */
    }
  }

  const score = {
    agent: AGENTS.score,
    result: {
      role: {
        id: 'score',
        name: AGENTS.score.name,
        title: AGENTS.score.title,
        mission: AGENTS.score.mission,
      },
      quality: preScore.quality,
      grade: preScore.grade,
      dims: preScore.dims,
      defectPenalty: preScore.defectPenalty,
      aiPenalty: preScore.aiPenalty,
      findings: mergedFindings,
      llm: { enabled: true, narrative, priorities },
      summaryText: `${preScore.quality} 分 · ${preScore.grade}`,
      stats: { total: mergedFindings.length },
    },
    usage: { input: 0, output: 0 },
  }
  emit(onEvent, 'agent_done', { harness: 'score', summary: score.result.summaryText, stats: score.result.stats })

  const result = {
    meta: {
      filename: ctx.filename,
      generatedAt: new Date().toISOString(),
      ruleVersion: ctx.rulesVersion,
      lines: ctx.lines.length,
      chars: ctx.code.length,
      mode: forceDeterministic ? 'sequential-deterministic' : 'sequential-agent+sse',
      engine: 'AIHub Agent Orchestra',
    },
    harnesses: {
      regression: regression.result,
      smell: smell.result,
      security: security.result,
      score: score.result,
    },
    summary: {
      smellScore: smell.result.score,
      smellTier: smell.result.tier,
      quality: score.result.quality,
      grade: score.result.grade,
      regressionTotal: regression.result.stats.total,
      securityTotal: security.result.stats.total,
    },
  }

  emit(onEvent, 'orchestra_done', { summary: result.summary })
  return result
}

export { AGENTS }
