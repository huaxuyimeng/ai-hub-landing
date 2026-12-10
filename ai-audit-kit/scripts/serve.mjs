#!/usr/bin/env node
/**
 * 本地审查 API（默认 127.0.0.1:8791）
 * POST /api/audit  { code, filename?, apiKey?, model?, llm?, writeDesktop? }
 */
import { createServer } from 'node:http'
import { runAuditPipeline, buildReportZip, exportToDesktop, getPublicCases } from '../lib/pack.mjs'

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

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '')

  const url = new URL(req.url || '/', `http://${req.headers.host}`)

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return send(res, 200, { ok: true, service: 'ai-audit-kit', cases: getPublicCases().length })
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
      const apiKey = body.apiKey || req.headers['x-api-key'] || process.env.DEEPSEEK_API_KEY || ''
      const result = await runAuditPipeline(code, {
        filename: body.filename || 'snippet.ts',
        apiKey,
        model: body.model || 'deepseek-chat',
        llm: body.llm !== false,
      })

      let desktop = null
      if (body.writeDesktop) {
        desktop = await exportToDesktop(code, {
          filename: body.filename || 'snippet.ts',
          apiKey,
          model: body.model || 'deepseek-chat',
          llm: body.llm !== false,
        })
      }

      const packed = await buildReportZip(result)
      return send(res, 200, {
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
        desktop: desktop
          ? { dir: desktop.dir, pdfCount: desktop.pdfCount, pdfError: desktop.pdfError, zipName: desktop.zipName }
          : null,
        zip: {
          name: packed.downloadName,
          base64: packed.zip.toString('base64'),
          pdfError: packed.pdfError,
        },
      })
    } catch (e) {
      return send(res, 500, { ok: false, error: e.message || String(e) })
    }
  }

  send(res, 404, { ok: false, error: 'not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[ai-audit-kit] http://127.0.0.1:${port}`)
  console.log(`  POST /api/audit`)
  console.log(`  GET  /api/audit/cases`)
})
