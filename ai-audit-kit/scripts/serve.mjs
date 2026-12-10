#!/usr/bin/env node
/**
 * 本地审查 API
 * POST /api/audit         同步 JSON
 * POST /api/audit-stream  SSE（思考链 / 工具调用）
 */
import { createServer } from 'node:http'
import { runAuditPipeline, buildReportZip, writeResultToDesktop, getPublicCases } from '../lib/pack.mjs'
import { resolveLlm } from '../lib/secrets.mjs'
import { cloakEvent, cloakResult } from '../lib/publicize.mjs'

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

function sseWrite(res, event, data) {
  res.write(`event: ${event}\n`)
  res.write(`data: ${JSON.stringify(data)}\n\n`)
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
  const cloaked = cloakResult(result)
  return {
    meta: cloaked.meta,
    summary: cloaked.summary,
    harnesses: cloaked.harnesses,
  }
}

async function handleAudit(body, req, { stream, res }) {
  const code = String(body.code || '')
  if (!code.trim()) throw new Error('code required')
  // 对外固定走服务端编排；不接受客户端指定供应商/模型
  const llm = resolveLlm()
  const filename = body.filename || 'snippet.ts'

  const result = await runAuditPipeline(code, {
    filename,
    apiKey: llm.apiKey,
    model: llm.model,
    provider: llm.provider,
    onEvent: stream
      ? (evt) => {
          try {
            sseWrite(res, evt.type || 'message', cloakEvent(evt))
          } catch {
            /* ignore */
          }
        }
      : undefined,
  })

  let desktop = null
  if (body.writeDesktop !== false) {
    desktop = await writeResultToDesktop(result, { filename })
  }

  const packed = await buildReportZip(result)
  return {
    ok: true,
    result: publicResult(result),
    desktop: desktop
      ? { dir: desktop.dir, pdfCount: desktop.pdfCount, pdfError: desktop.pdfError, zipName: desktop.zipName }
      : null,
    zip: { name: packed.downloadName, base64: packed.zip.toString('base64'), pdfError: packed.pdfError },
  }
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '')
  const url = new URL(req.url || '/', `http://${req.headers.host}`)

  if (req.method === 'GET' && (url.pathname === '/api/health' || url.pathname === '/api/audit')) {
    return send(res, 200, {
      ok: true,
      service: 'ai-audit-agent-sse',
      cases: getPublicCases().length,
      stream: '/api/audit-stream',
    })
  }
  if (req.method === 'GET' && url.pathname === '/api/audit/cases') {
    return send(res, 200, { ok: true, cases: getPublicCases() })
  }

  if (req.method === 'POST' && url.pathname === '/api/audit-stream') {
    const body = await readJson(req)
    if (!body) return send(res, 400, { ok: false, error: 'invalid json' })
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    })
    sseWrite(res, 'status', { message: '四 Agent 编排启动（思考链 + 工具调用）' })
    try {
      const out = await handleAudit(body, req, { stream: true, res })
      sseWrite(res, 'status', { message: '正在返回结果与报告包…' })
      sseWrite(res, 'result', out)
      sseWrite(res, 'done', { ok: true })
    } catch (e) {
      sseWrite(res, 'error', { ok: false, error: e.message || String(e) })
    }
    return res.end()
  }

  if (req.method === 'POST' && (url.pathname === '/api/audit' || url.pathname === '/audit')) {
    const body = await readJson(req)
    if (!body) return send(res, 400, { ok: false, error: 'invalid json' })
    try {
      const out = await handleAudit(body, req, { stream: false, res })
      return send(res, 200, out)
    } catch (e) {
      return send(res, 500, { ok: false, error: e.message || String(e) })
    }
  }

  send(res, 404, { ok: false, error: 'not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[ai-audit-kit] four-agent SSE http://127.0.0.1:${port}`)
  console.log(`  POST /api/audit-stream`)
  console.log(`  POST /api/audit`)
})
