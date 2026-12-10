/**
 * api/audit-stream.js — POST /api/audit-stream
 * SSE：四 Agent 思考链 / 工具调用 / 发现 / 最终结果 + ZIP
 */
import { runAuditPipeline, buildReportZip } from '../ai-audit-kit/lib/pack.mjs'
import { resolveLlm } from '../ai-audit-kit/lib/secrets.mjs'
import { cloakEvent, cloakResult } from '../ai-audit-kit/lib/publicize.mjs'

export const config = { maxDuration: 300 }

function sse(res, event, data) {
  res.write(`event: ${event}\n`)
  res.write(`data: ${JSON.stringify(data)}\n\n`)
}

async function readBody(req) {
  return new Promise((resolve) => {
    if (req.body && typeof req.body === 'object') return resolve(req.body)
    let chunks = []
    let n = 0
    req.on('data', (d) => {
      n += d.length
      if (n > 500_000) {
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

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    return res.end()
  }

  if (req.method === 'GET') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: true, service: 'ai-audit-agent-sse', stream: '/api/audit-stream' }))
  }

  if (req.method !== 'POST') {
    res.statusCode = 405
    return res.end('method not allowed')
  }

  const body = await readBody(req)
  if (!body || !String(body.code || '').trim()) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify({ ok: false, error: 'code required' }))
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  })

  const send = (event, data) => {
    try {
      sse(res, event, data)
    } catch {
      /* client gone */
    }
  }

  send('status', { message: '四 Agent 编排启动（思考链 + 工具调用）' })

  try {
    const llm = resolveLlm()
    const result = await runAuditPipeline(body.code, {
      filename: body.filename || 'snippet.ts',
      apiKey: llm.apiKey,
      model: llm.model,
      provider: llm.provider,
      onEvent: (evt) => send(evt.type || 'message', cloakEvent(evt)),
    })

    send('status', { message: '正在打包四类 PDF 报告…' })
    const packed = await buildReportZip(result)
    const cloaked = cloakResult(result)
    send('result', {
      ok: true,
      result: {
        meta: cloaked.meta,
        summary: cloaked.summary,
        harnesses: cloaked.harnesses,
      },
      zip: {
        name: packed.downloadName,
        base64: packed.zip.toString('base64'),
        pdfError: packed.pdfError,
      },
    })
    send('done', { ok: true })
  } catch (e) {
    const msg = String(e && e.message ? e.message : e)
    const safe =
      /审查引擎|超时|timeout|429|503|502|ECONN|fetch failed|abort/i.test(msg)
        ? msg.slice(0, 160)
        : '审查流程中断，请稍后重试'
    console.error('[audit-stream]', msg)
    send('error', { ok: false, error: safe })
  }

  res.end()
}
