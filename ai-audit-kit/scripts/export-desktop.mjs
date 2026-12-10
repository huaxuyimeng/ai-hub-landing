#!/usr/bin/env node
/**
 * 本地一键：审查代码 → 四类 PDF + analysis.json 写到桌面文件夹
 *
 * 用法：
 *   node ai-audit-kit/scripts/export-desktop.mjs
 *   node ai-audit-kit/scripts/export-desktop.mjs --case vulnApi
 *   node ai-audit-kit/scripts/export-desktop.mjs --file path/to/code.ts --key sk-...
 *   npm run audit:desktop
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { exportToDesktop, getPublicCases } from '../lib/pack.mjs'

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name)
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1]
  return fallback
}

const caseId = arg('--case', 'vulnApi')
const file = arg('--file')
const apiKey = arg('--key', process.env.DEEPSEEK_API_KEY || '')
const model = arg('--model', process.env.DEFAULT_MODEL || 'deepseek-chat')
const noLlm = process.argv.includes('--no-llm')

let code = ''
let filename = 'snippet.ts'
if (file) {
  code = readFileSync(resolve(file), 'utf8')
  filename = resolve(file).split(/[/\\]/).pop()
} else {
  const c = getPublicCases().find((x) => x.id === caseId) || getPublicCases()[0]
  code = c.code
  filename = c.filename
  console.log(`[export-desktop] 使用案例：${c.label} (${c.id})`)
}

const out = await exportToDesktop(code, {
  filename,
  apiKey,
  model,
  llm: !noLlm,
})

console.log(`[export-desktop] 已写入桌面文件夹：`)
console.log(`  ${out.dir}`)
console.log(`  PDF：${out.pdfCount} 份${out.pdfError ? `（失败：${out.pdfError}）` : ''}`)
console.log(`  ZIP：${out.zipName}`)
console.log(`  AI 疑似度：${out.result.smell.score} · ${out.result.smell.tier.label}`)
console.log(`  多维发现：${out.result.audit.total} · 评分：${out.result.score.quality}(${out.result.score.grade})`)
