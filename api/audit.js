/**
 * api/audit.js — POST /api/audit
 * 四 Agent + 内置智谱 GLM Coding Plan（glm-5.3-flash）→ 四类 PDF ZIP
 */
import { runAuditPipeline, buildReportZip, getPublicCases } from '../ai-audit-kit/lib/pack.mjs'
import { resolveLlm } from '../ai-audit-kit/lib/secrets.mjs'

export const config = { maxDuration: 300 }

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
  return {
    meta: result.meta,
    summary: result.summary,
    harnesses: result.harnesses,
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
        service: 'ai-audit-four-agent',
        cases: getPublicCases().length,
        agents: ['regression', 'smell', 'security', 'score'],
        stream: '/api/audit-stream',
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
    const llm = resolveLlm({
      apiKey: body.apiKey || req.headers['x-api-key'],
      model: body.model,
      provider: body.provider,
    })
    const result = await runAuditPipeline(code, {
      filename: body.filename || 'snippet.ts',
      apiKey: llm.apiKey,
      model: llm.model,
      provider: llm.provider,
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
