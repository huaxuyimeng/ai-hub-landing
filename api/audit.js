/**
 * api/audit.js — POST /api/audit
 * 四套独立 Harness + 内置 DeepSeek Key → 四类 PDF ZIP
 */
import { runAuditPipeline, buildReportZip, getPublicCases } from '../ai-audit-kit/lib/pack.mjs'
import { DEFAULT_DEEPSEEK_KEY, DEFAULT_MODEL } from '../ai-audit-kit/lib/secrets.mjs'

export const config = { maxDuration: 120 }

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

function publicResult(result) {
  const H = result.harnesses
  return {
    meta: result.meta,
    summary: result.summary,
    harnesses: {
      regression: {
        role: H.regression.role,
        stats: H.regression.stats,
        findings: H.regression.findings,
        llm: {
          enabled: H.regression.llm.enabled,
          summary: H.regression.llm.summary,
          riskLevel: H.regression.llm.riskLevel,
          error: H.regression.llm.error || null,
        },
      },
      smell: {
        role: H.smell.role,
        score: H.smell.score,
        tier: H.smell.tier,
        R: H.smell.R,
        dimensions: H.smell.dimensions,
        findings: H.smell.findings,
        llm: {
          enabled: H.smell.llm.enabled,
          reasoning: H.smell.llm.reasoning,
          structureVerdict: H.smell.llm.structureVerdict,
          smellAdjust: H.smell.llm.smellAdjust,
          error: H.smell.llm.error || null,
        },
      },
      security: {
        role: H.security.role,
        stats: H.security.stats,
        byCat: H.security.byCat,
        findings: H.security.findings,
        llm: {
          enabled: H.security.llm.enabled,
          summary: H.security.llm.summary,
          attackSurface: H.security.llm.attackSurface,
          error: H.security.llm.error || null,
        },
      },
      score: {
        role: H.score.role,
        quality: H.score.quality,
        grade: H.score.grade,
        dims: H.score.dims,
        defectPenalty: H.score.defectPenalty,
        aiPenalty: H.score.aiPenalty,
        llm: {
          enabled: H.score.llm.enabled,
          narrative: H.score.llm.narrative,
          priorities: H.score.llm.priorities,
          passFail: H.score.llm.passFail,
          error: H.score.llm.error || null,
        },
      },
    },
  }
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
    return res.end(
      JSON.stringify({
        ok: true,
        service: 'ai-audit-four-harness',
        cases: getPublicCases().length,
        harnesses: ['regression', 'smell', 'security', 'score'],
      }),
    )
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
    const result = await runAuditPipeline(code, {
      filename: body.filename || 'snippet.ts',
      apiKey: body.apiKey || req.headers['x-api-key'] || DEFAULT_DEEPSEEK_KEY,
      model: body.model || DEFAULT_MODEL,
    })
    const packed = await buildReportZip(result)
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(
      JSON.stringify({
        ok: true,
        result: publicResult(result),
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
