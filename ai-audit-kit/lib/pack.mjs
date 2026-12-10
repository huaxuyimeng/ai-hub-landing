/**
 * 打包四类报告 → ZIP Buffer；本地可直接写到桌面文件夹。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import JSZip from 'jszip'
import { analyze, loadRules, getPublicCases } from './engine.mjs'
import { llmAssist, mergeLlm } from './llm.mjs'
import { renderAllPdfs, renderMarkdownReports } from './pdf.mjs'

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

export function desktopAuditDir(tag = stamp()) {
  return join(homedir(), 'Desktop', `AIHub代码审查报告_${tag}`)
}

export async function runAuditPipeline(code, opts = {}) {
  const filename = opts.filename || 'snippet.ts'
  const base = analyze(code, { filename })
  let llm = null
  if (opts.llm !== false) {
    llm = await llmAssist(code, base, { apiKey: opts.apiKey, model: opts.model })
  } else {
    llm = {
      enabled: false,
      mock: true,
      model: opts.model || 'none',
      reasoning: '已关闭 LLM 辅助',
      smellAdjust: 0,
      findings: [],
      rejected: [],
      usage: { input: 0, output: 0 },
    }
  }
  const result = mergeLlm(base, llm)
  return result
}

export async function buildReportZip(result, opts = {}) {
  const zip = new JSZip()
  const folderName = opts.folderName || `AIHub代码审查报告_${stamp()}`
  const root = zip.folder(folderName)

  root.file(
    'analysis.json',
    JSON.stringify(
      {
        meta: result.meta,
        smell: result.smell,
        audit: {
          total: result.audit.total,
          byCat: result.audit.byCat,
          findings: result.audit.findings,
        },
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
        rules: loadRules().version,
      },
      null,
      2,
    ),
  )

  const md = renderMarkdownReports(result)
  for (const item of Object.values(md)) {
    root.file(item.name, item.text)
  }

  let pdfError = null
  try {
    const pdfs = await renderAllPdfs(result)
    for (const f of pdfs) root.file(f.name, f.bytes)
  } catch (e) {
    pdfError = e.message || String(e)
    root.file(
      'PDF生成说明.txt',
      `PDF 未能生成：${pdfError}\n已附带同名 Markdown 报告，可用本地「npm run audit:desktop」在 Windows 上生成 PDF 到桌面。\n`,
    )
  }

  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  return {
    zip: bytes,
    folderName,
    pdfError,
    downloadName: `${folderName}.zip`,
  }
}

export async function exportToDesktop(code, opts = {}) {
  const result = await runAuditPipeline(code, opts)
  const dir = opts.outDir || desktopAuditDir()
  mkdirSync(dir, { recursive: true })

  writeFileSync(join(dir, 'analysis.json'), JSON.stringify(result, null, 2), 'utf8')
  const md = renderMarkdownReports(result)
  for (const item of Object.values(md)) {
    writeFileSync(join(dir, item.name), item.text, 'utf8')
  }

  let pdfs = []
  let pdfError = null
  try {
    pdfs = await renderAllPdfs(result)
    for (const f of pdfs) writeFileSync(join(dir, f.name), f.bytes)
  } catch (e) {
    pdfError = e.message || String(e)
    writeFileSync(join(dir, 'PDF生成说明.txt'), `PDF 未能生成：${pdfError}\n`, 'utf8')
  }

  const packed = await buildReportZip(result, { folderName: dir.split(/[/\\]/).pop() })
  writeFileSync(join(dir, packed.downloadName), packed.zip)

  return { dir, result, pdfCount: pdfs.length, pdfError, zipName: packed.downloadName }
}

export { getPublicCases, analyze }
