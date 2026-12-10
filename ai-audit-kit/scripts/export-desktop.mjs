#!/usr/bin/env node
/**
 * 四 Agent 全跑 + GLM Coding Plan → 桌面文件夹四份 PDF
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { exportToDesktop, getPublicCases } from '../lib/pack.mjs'
import { resolveLlm } from '../lib/secrets.mjs'

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name)
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1]
  return fallback
}

const caseId = arg('--case', 'aiLanding')
const file = arg('--file')
const llm = resolveLlm({ apiKey: arg('--key'), model: arg('--model'), provider: arg('--provider') })
const apiKey = llm.apiKey
const model = llm.model

let code = ''
let filename = 'snippet.ts'
if (file) {
  code = readFileSync(resolve(file), 'utf8')
  filename = resolve(file).split(/[/\\]/).pop()
} else {
  const c = getPublicCases().find((x) => x.id === caseId) || getPublicCases()[0]
  code = c.code
  filename = c.filename
  console.log(`[export-desktop] 案例：${c.label} (${c.id})`)
}

console.log(`[export-desktop] 启动四 Agent + ${llm.label}（${model}）…`)
const out = await exportToDesktop(code, { filename, apiKey, model, provider: llm.provider })
const S = out.result.summary
const H = out.result.harnesses

console.log(`[export-desktop] 桌面文件夹：`)
console.log(`  ${out.dir}`)
console.log(`  PDF：${out.pdfCount} 份${out.pdfError ? `（${out.pdfError}）` : ''}`)
console.log(`  H1 回归哨兵：${H.regression.stats.total} 条 · LLM=${H.regression.llm.enabled}`)
console.log(`  H2 AI鉴定官：${S.smellScore} · ${S.smellTier.label} · LLM=${H.smell.llm.enabled}`)
console.log(`  H3 安全官：${H.security.stats.total} 条 · LLM=${H.security.llm.enabled}`)
console.log(`  H4 评分官：${S.quality}(${S.grade}) · LLM=${H.score.llm.enabled}`)
