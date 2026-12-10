/**
 * 四 Harness 打包：ZIP / 桌面文件夹
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import JSZip from 'jszip'
import { getPublicCases, loadHarnessRules } from './harnesses.mjs'
import { runAgentOrchestra } from './agents.mjs'
import { renderAllPdfs, renderMarkdownReports } from './pdf.mjs'
import { DEFAULT_DEEPSEEK_KEY, DEFAULT_MODEL } from './secrets.mjs'

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

export function desktopAuditDir(tag = stamp()) {
  return join(homedir(), 'Desktop', `AIHub代码审查报告_${tag}`)
}

export async function runAuditPipeline(code, opts = {}) {
  return runAgentOrchestra(code, {
    filename: opts.filename || 'snippet.ts',
    apiKey: opts.apiKey || DEFAULT_DEEPSEEK_KEY,
    model: opts.model || DEFAULT_MODEL,
    onEvent: opts.onEvent,
  })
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
        summary: result.summary,
        harnesses: {
          regression: {
            role: result.harnesses.regression.role,
            stats: result.harnesses.regression.stats,
            llm: {
              enabled: result.harnesses.regression.llm.enabled,
              summary: result.harnesses.regression.llm.summary,
              riskLevel: result.harnesses.regression.llm.riskLevel,
              usage: result.harnesses.regression.llm.usage,
            },
            findings: result.harnesses.regression.findings,
          },
          smell: {
            role: result.harnesses.smell.role,
            score: result.harnesses.smell.score,
            tier: result.harnesses.smell.tier,
            R: result.harnesses.smell.R,
            dimensions: result.harnesses.smell.dimensions,
            llm: {
              enabled: result.harnesses.smell.llm.enabled,
              reasoning: result.harnesses.smell.llm.reasoning,
              structureVerdict: result.harnesses.smell.llm.structureVerdict,
              smellAdjust: result.harnesses.smell.llm.smellAdjust,
              usage: result.harnesses.smell.llm.usage,
            },
            findings: result.harnesses.smell.findings,
          },
          security: {
            role: result.harnesses.security.role,
            stats: result.harnesses.security.stats,
            byCat: result.harnesses.security.byCat,
            llm: {
              enabled: result.harnesses.security.llm.enabled,
              summary: result.harnesses.security.llm.summary,
              attackSurface: result.harnesses.security.llm.attackSurface,
              usage: result.harnesses.security.llm.usage,
            },
            findings: result.harnesses.security.findings,
          },
          score: {
            role: result.harnesses.score.role,
            quality: result.harnesses.score.quality,
            grade: result.harnesses.score.grade,
            dims: result.harnesses.score.dims,
            llm: {
              enabled: result.harnesses.score.llm.enabled,
              narrative: result.harnesses.score.llm.narrative,
              priorities: result.harnesses.score.llm.priorities,
              passFail: result.harnesses.score.llm.passFail,
              usage: result.harnesses.score.llm.usage,
            },
          },
        },
        rules: loadHarnessRules().version,
      },
      null,
      2,
    ),
  )

  const md = renderMarkdownReports(result)
  for (const item of Object.values(md)) root.file(item.name, item.text)

  let pdfError = null
  try {
    const pdfs = await renderAllPdfs(result)
    for (const f of pdfs) root.file(f.name, f.bytes)
  } catch (e) {
    pdfError = e.message || String(e)
    root.file('PDF生成说明.txt', `PDF 未能生成：${pdfError}\n已附 Markdown。本地可用 npm run audit:desktop\n`)
  }

  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  return { zip: bytes, folderName, pdfError, downloadName: `${folderName}.zip` }
}

export async function writeResultToDesktop(result, opts = {}) {
  const dir = opts.outDir || desktopAuditDir()
  mkdirSync(dir, { recursive: true })

  writeFileSync(join(dir, 'analysis.json'), JSON.stringify(result, null, 2), 'utf8')
  const md = renderMarkdownReports(result)
  for (const item of Object.values(md)) writeFileSync(join(dir, item.name), item.text, 'utf8')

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

export async function exportToDesktop(code, opts = {}) {
  const result = opts.result || (await runAuditPipeline(code, opts))
  return writeResultToDesktop(result, opts)
}

export { getPublicCases }
