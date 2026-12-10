/**
 * api/audit.js — POST /api/audit
 *
 * 入参：{ code, filename?, apiKey?, model?, llm? }
 * 出参：{ ok, result, zip: { name, base64, pdfError } }
 *
 * 确定性规则必跑；有 apiKey（或环境变量 DEEPSEEK_API_KEY）时启用 LLM 辅助。
 * 返回四类报告 ZIP（PDF 优先；字体不可用时退回 Markdown 并注明）。
 */
import { runAuditPipeline, buildReportZip, getPublicCases } from '../ai-audit-kit/lib/pack.mjs'

export const config = {
  maxDuration: 120,
}

async function readBody(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object') return resolve(req.body)
    let chunks = []
    let n = 0
    req.on('data', (d) => {
      n += d.length
      if (n > 400_000) {
        req.destroy()
        resolve(null)
        return
      }
      chunks.push(d)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        resolve(null)
      }
    })
    req.on('error', () => resolve(null))
  })
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Api-Key')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    return res.end()
  }

  if (req.method === 'GET') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: true, service: 'ai-audit', cases: getPublicCases().length }))
  }

  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: false, error: 'method not allowed' }))
  }

  const body = await readBody(req)
  if (!body) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: false, error: 'invalid json' }))
  }

  const code = String(body.code || '')
  if (!code.trim()) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: false, error: 'code required' }))
  }

  try {
    const apiKey = body.apiKey || req.headers['x-api-key'] || process.env.DEEPSEEK_API_KEY || ''
    const result = await runAuditPipeline(code, {
      filename: body.filename || 'snippet.ts',
      apiKey,
      model: body.model || process.env.DEFAULT_MODEL || 'deepseek-chat',
      llm: body.llm !== false,
    })
    const packed = await buildReportZip(result)
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(
      JSON.stringify({
        ok: true,
        result: {
          meta: result.meta,
          smell: result.smell,
          audit: result.audit,
          score: result.score,
          llm: result.llm
            ? {
                enabled: result.llm.enabled,
                mock: result.llm.mock,
                model: result.llm.model,
                reasoning: result.llm.reasoning,
                smellAdjust: result.llm.smellAdjust,
                usage: result.llm.usage,
                findings: result.llm.findings,
              }
            : null,
        },
        zip: {
          name: packed.downloadName,
          base64: packed.zip.toString('base64'),
          pdfError: packed.pdfError,
        },
      }),
    )
  } catch (e) {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: false, error: e.message || String(e) }))
  }
}
