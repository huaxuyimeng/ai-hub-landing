#!/usr/bin/env node
/**
 * 本地审查：API + 静态页同端口（避免 Failed to fetch）
 * GET  /*                  落地页静态资源
 * POST /api/audit          同步 JSON
 * POST /api/audit-stream   SSE（思考链 / 工具调用）
 */
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runAuditPipeline, buildReportZip, writeResultToDesktop, getPublicCases } from '../lib/pack.mjs'
import { resolveLlm } from '../lib/secrets.mjs'
import { cloakEvent, cloakResult } from '../lib/publicize.mjs'

const port = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : 8791)
const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
}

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

function safeStaticPath(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0] || '/')
  if (p === '/' || p === '') p = '/index.html'
  if (p.endsWith('/')) p += 'index.html'
  // /audit → audit.html
  if (!extname(p) && existsSync(join(ROOT, p.slice(1) + '.html'))) p += '.html'
  const full = normalize(join(ROOT, p.replace(/^\//, '')))
  if (!full.startsWith(ROOT)) return null
  return full
}

function serveStatic(req, res, url) {
  const full = safeStaticPath(url.pathname)
  if (!full || !existsSync(full) || !statSync(full).isFile()) {
    return send(res, 404, { ok: false, error: 'not found' })
  }
  const ext = extname(full).toLowerCase()
  const buf = readFileSync(full)
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
  })
  res.end(buf)
}

async function handleAudit(body, req, { stream, res }) {
  const code = String(body.code || '')
  if (!code.trim()) throw new Error('code required')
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
    desktop = await writeResultToDesktop(result, { filename, code })
  }

  const packed = await buildReportZip(result, { code, filename })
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
      page: `http://127.0.0.1:${port}/audit.html`,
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
    sseWrite(res, 'status', { message: '四 Agent 串行编排启动…' })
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

  if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
    return serveStatic(req, res, url)
  }

  send(res, 404, { ok: false, error: 'not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[ai-audit-kit] http://127.0.0.1:${port}/audit.html`)
  console.log(`  POST /api/audit-stream`)
  console.log(`  POST /api/audit`)
})
