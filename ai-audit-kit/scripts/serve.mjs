#!/usr/bin/env node
import { createServer } from 'node:http'
import { runAuditPipeline, buildReportZip, exportToDesktop, getPublicCases } from '../lib/pack.mjs'
import { DEFAULT_DEEPSEEK_KEY, DEFAULT_MODEL } from '../lib/secrets.mjs'

const port = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : 8791)

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': Buffer.isBuffer(body) ? 'application/zip' : 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key',
    ...headers,
  })
  res.end(data)
}

async function readJson(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

function publicResult(result) {
  const H = result.harnesses
  return {
    meta: result.meta,
    summary: result.summary,
    harnesses: {
      regression: { role: H.regression.role, stats: H.regression.stats, findings: H.regression.findings, llm: { enabled: H.regression.llm.enabled, summary: H.regression.llm.summary, riskLevel: H.regression.llm.riskLevel, error: H.regression.llm.error || null } },
      smell: { role: H.smell.role, score: H.smell.score, tier: H.smell.tier, R: H.smell.R, dimensions: H.smell.dimensions, findings: H.smell.findings, llm: { enabled: H.smell.llm.enabled, reasoning: H.smell.llm.reasoning, structureVerdict: H.smell.llm.structureVerdict, smellAdjust: H.smell.llm.smellAdjust, error: H.smell.llm.error || null } },
      security: { role: H.security.role, stats: H.security.stats, byCat: H.security.byCat, findings: H.security.findings, llm: { enabled: H.security.llm.enabled, summary: H.security.llm.summary, attackSurface: H.security.llm.attackSurface, error: H.security.llm.error || null } },
      score: { role: H.score.role, quality: H.score.quality, grade: H.score.grade, dims: H.score.dims, defectPenalty: H.score.defectPenalty, aiPenalty: H.score.aiPenalty, llm: { enabled: H.score.llm.enabled, narrative: H.score.llm.narrative, priorities: H.score.llm.priorities, passFail: H.score.llm.passFail, error: H.score.llm.error || null } },
    },
  }
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '')
  const url = new URL(req.url || '/', `http://${req.headers.host}`)

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return send(res, 200, { ok: true, service: 'ai-audit-four-harness', cases: getPublicCases().length })
  }
  if (req.method === 'GET' && url.pathname === '/api/audit/cases') {
    return send(res, 200, { ok: true, cases: getPublicCases() })
  }
  if (req.method === 'POST' && (url.pathname === '/api/audit' || url.pathname === '/audit')) {
    const body = await readJson(req)
    if (!body) return send(res, 400, { ok: false, error: 'invalid json' })
    const code = String(body.code || '')
    if (!code.trim()) return send(res, 400, { ok: false, error: 'code required' })
    try {
      const apiKey = body.apiKey || req.headers['x-api-key'] || DEFAULT_DEEPSEEK_KEY
      const result = await runAuditPipeline(code, {
        filename: body.filename || 'snippet.ts',
        apiKey,
        model: body.model || DEFAULT_MODEL,
      })
      let desktop = null
      if (body.writeDesktop !== false) {
        desktop = await exportToDesktop(code, {
          filename: body.filename || 'snippet.ts',
          apiKey,
          model: body.model || DEFAULT_MODEL,
        })
      }
      const packed = await buildReportZip(result)
      return send(res, 200, {
        ok: true,
        result: publicResult(result),
        desktop: desktop
          ? { dir: desktop.dir, pdfCount: desktop.pdfCount, pdfError: desktop.pdfError, zipName: desktop.zipName }
          : null,
        zip: { name: packed.downloadName, base64: packed.zip.toString('base64'), pdfError: packed.pdfError },
      })
    } catch (e) {
      return send(res, 500, { ok: false, error: e.message || String(e) })
    }
  }
  send(res, 404, { ok: false, error: 'not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[ai-audit-kit] four-harness http://127.0.0.1:${port}`)
})
