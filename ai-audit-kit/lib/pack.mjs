/**
 * 四 Harness 打包：ZIP / 桌面文件夹（查重式 HTML/PDF/MD）
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import JSZip from 'jszip'
import { getPublicCases, loadHarnessRules } from './harnesses.mjs'
import { runAgentOrchestra } from './agents.mjs'
import { renderAllPdfs } from './pdf.mjs'
import { resolveLlm } from './secrets.mjs'

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

export function desktopAuditDir(tag = stamp()) {
  return join(homedir(), 'Desktop', `AIHub代码审查报告_${tag}`)
}

export async function runAuditPipeline(code, opts = {}) {
  const llm = resolveLlm(opts)
  const result = await runAgentOrchestra(code, {
    filename: opts.filename || 'snippet.ts',
    apiKey: llm.apiKey,
    model: llm.model,
    provider: llm.provider,
    onEvent: opts.onEvent,
  })
  // 供报告渲染回填确定性 smell / 查重模型
  result._sourceCode = code
  return result
}

async function renderArtifacts(result, opts = {}) {
  const code = opts.code || result._sourceCode || ''
  const filename = opts.filename || result.meta?.filename || 'snippet.ts'
  return renderAllPdfs(result, { code, filename })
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
            },
            findings: result.harnesses.regression.findings,
          },
          smell: {
            role: result.harnesses.smell.role,
            score: result.harnesses.smell.score,
            tier: result.harnesses.smell.tier,
            R: result.harnesses.smell.R,
            layers: result.harnesses.smell.layers,
            findings: result.harnesses.smell.findings,
          },
          security: {
            role: result.harnesses.security.role,
            stats: result.harnesses.security.stats,
            byCat: result.harnesses.security.byCat,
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
            },
          },
        },
        rules: loadHarnessRules().version,
      },
      null,
      2,
    ),
  )

  let pdfError = null
  let files = []
  try {
    files = await renderArtifacts(result, opts)
    for (const f of files) root.file(f.name, f.bytes)
  } catch (e) {
    pdfError = e.message || String(e)
    root.file('报告生成说明.txt', `报告未能生成：${pdfError}\n`)
  }

  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  return {
    zip: bytes,
    folderName,
    pdfError,
    downloadName: `${folderName}.zip`,
    fileCount: files.length,
  }
}

export async function writeResultToDesktop(result, opts = {}) {
  const dir = opts.outDir || desktopAuditDir()
  mkdirSync(dir, { recursive: true })

  writeFileSync(join(dir, 'analysis.json'), JSON.stringify(result, null, 2), 'utf8')

  let files = []
  let pdfError = null
  try {
    files = await renderArtifacts(result, opts)
    for (const f of files) writeFileSync(join(dir, f.name), f.bytes)
  } catch (e) {
    pdfError = e.message || String(e)
    writeFileSync(join(dir, '报告生成说明.txt'), `报告未能生成：${pdfError}\n`, 'utf8')
  }

  const packed = await buildReportZip(result, {
    folderName: dir.split(/[/\\]/).pop(),
    code: opts.code || result._sourceCode,
    filename: opts.filename || result.meta?.filename,
  })
  writeFileSync(join(dir, packed.downloadName), packed.zip)

  return {
    dir,
    result,
    pdfCount: files.filter((f) => f.name.endsWith('.pdf')).length,
    htmlCount: files.filter((f) => f.name.endsWith('.html')).length,
    pdfError,
    zipName: packed.downloadName,
  }
}

export async function exportToDesktop(code, opts = {}) {
  const result = opts.result || (await runAuditPipeline(code, opts))
  return writeResultToDesktop(result, { ...opts, code, filename: opts.filename || result.meta?.filename })
}

export { getPublicCases }
