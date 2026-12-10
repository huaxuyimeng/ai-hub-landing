/**
 * 查重式报告排版内核：md / html / doc / pdf
 * （对齐主项目 src/lib/report/kit.ts 的块模型与样式）
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export function renderMarkdownDoc(m) {
  const out = [`# ${m.title}`, '']
  for (const b of m.blocks) {
    switch (b.t) {
      case 'h1':
        out.push(`## ${b.text}`, '')
        break
      case 'h2':
        out.push(`### ${b.text}`, '')
        break
      case 'p':
        out.push(b.bold ? `**${b.text}**` : b.text, '')
        break
      case 'bullet':
        out.push(`- ${b.text}`)
        break
      case 'code':
        out.push('```', b.text, '```', '')
        break
      case 'table':
        out.push(`| ${b.head.join(' | ')} |`)
        out.push(`|${b.head.map(() => '---').join('|')}|`)
        for (const r of b.rows) out.push(`| ${r.join(' | ')} |`)
        out.push('')
        break
      case 'spacer':
        out.push('')
        break
    }
  }
  return out.join('\n')
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 论文查重式视觉：蓝色章节标题、表格、代码块、占比条 */
const HTML_STYLE = `
@page{margin:18mm}
body{font-family:"Microsoft YaHei","PingFang SC","Noto Sans CJK SC","SimSun",sans-serif;font-size:11pt;line-height:1.65;color:#111;margin:28px;max-width:920px}
h1{font-size:20pt;margin:0 0 10px;color:#0f172a}
h2{font-size:14pt;margin:22px 0 8px;color:#1d4ed8;border-bottom:2px solid #bfdbfe;padding-bottom:4px}
h3{font-size:12pt;margin:14px 0 6px;color:#1e40af}
.meta{color:#64748b;font-size:10pt;margin:2px 0}
.scorebox{display:flex;gap:16px;flex-wrap:wrap;margin:12px 0 8px}
.scorecard{border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;min-width:160px;background:linear-gradient(180deg,#f8fafc,#fff)}
.scorecard .n{font-size:22pt;font-weight:700;color:#b91c1c;line-height:1.1}
.scorecard .l{font-size:10pt;color:#475569;margin-top:4px}
table{border-collapse:collapse;width:100%;margin:10px 0;font-size:10pt}
th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left;vertical-align:top}
th{background:#eff6ff;color:#1e3a8a;font-weight:600}
tr:nth-child(even) td{background:#f8fafc}
.bar{height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;margin-top:4px}
.bar>i{display:block;height:100%;background:#2563eb}
code,pre{font-family:Consolas,"Sarasa Mono SC","Courier New",monospace;font-size:9.5pt}
pre{background:#0f172a;color:#e2e8f0;border:1px solid #1e293b;border-radius:6px;padding:10px 12px;white-space:pre-wrap;word-break:break-all;margin:8px 0}
.muted{color:#64748b}
.strength{display:inline-block;font-size:9pt;color:#1d4ed8;background:#dbeafe;border-radius:4px;padding:1px 6px;margin-left:6px}
ul{margin:4px 0 8px 18px;padding:0}
li{margin:2px 0}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:10pt;background:#fee2e2;color:#991b1b;font-weight:600}
`

function renderHtmlBody(m) {
  const out = [`<h1>${esc(m.title)}</h1>`]
  for (const b of m.blocks) {
    switch (b.t) {
      case 'h1':
        out.push(`<h2>${esc(b.text)}</h2>`)
        break
      case 'h2': {
        const text = String(b.text)
        const marked = text.replace(/\[证据强度：([^\]]+)\]/g, '<span class="strength">证据强度：$1</span>')
        out.push(`<h3>${marked}</h3>`)
        break
      }
      case 'p':
        if (b.scorecard) {
          out.push(
            `<div class="scorecard"><div class="n">${esc(b.scorecard.value)}</div><div class="l">${esc(b.scorecard.label)}</div></div>`,
          )
        } else {
          out.push(
            `<p class="${b.muted ? 'muted meta' : ''}">${b.bold ? `<b>${esc(b.text)}</b>` : esc(b.text)}</p>`,
          )
        }
        break
      case 'scorebox':
        out.push('<div class="scorebox">')
        for (const c of b.cards || []) {
          out.push(
            `<div class="scorecard"><div class="n">${esc(c.value)}</div><div class="l">${esc(c.label)}</div></div>`,
          )
        }
        out.push('</div>')
        break
      case 'bullet':
        out.push(`<li>${esc(b.text)}</li>`)
        break
      case 'code':
        out.push(`<pre><code>${esc(b.text)}</code></pre>`)
        break
      case 'table':
        out.push('<table><thead><tr>')
        for (const h of b.head) out.push(`<th>${esc(h)}</th>`)
        out.push('</tr></thead><tbody>')
        for (const r of b.rows) {
          out.push('<tr>')
          for (const c of r) out.push(`<td>${esc(c).replace(/\n/g, '<br>')}</td>`)
          out.push('</tr>')
        }
        out.push('</tbody></table>')
        break
      case 'bars':
        out.push('<table><thead><tr><th>层</th><th>命中</th><th>占比</th><th>分布</th></tr></thead><tbody>')
        for (const row of b.rows || []) {
          out.push(
            `<tr><td>${esc(row.label)}</td><td>${esc(row.count)}</td><td>${esc(row.pct)}</td><td><div class="bar"><i style="width:${Number(row.ratio) || 0}%"></i></div></td></tr>`,
          )
        }
        out.push('</tbody></table>')
        break
      case 'spacer':
        out.push('<p></p>')
        break
      case 'badge':
        out.push(`<p><span class="badge">${esc(b.text)}</span></p>`)
        break
    }
  }
  // wrap consecutive li
  return out
    .join('\n')
    .replace(/(?:<li>[\s\S]*?<\/li>\n?)+/g, (block) => `<ul>\n${block}</ul>\n`)
}

export function renderHtmlDoc(m) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${esc(m.title)}</title>
<style>${HTML_STYLE}</style>
</head>
<body>
${renderHtmlBody(m)}
</body>
</html>
`
}

export function renderWordHtmlDoc(m) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<title>${esc(m.title)}</title>
<style>${HTML_STYLE}</style>
</head>
<body>
${renderHtmlBody(m)}
</body>
</html>`
}

const FONT_CANDIDATES = [
  'C:/Windows/Fonts/simhei.ttf',
  'C:/Windows/Fonts/msyh.ttc',
  'C:/Windows/Fonts/simsun.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
]
const FONT_URL =
  process.env.AIHUB_CJK_FONT_URL ||
  'https://cdn.jsdelivr.net/gh/StellarCN/scp_zh@master/fonts/SimHei.ttf'

async function loadFontBytes() {
  for (const p of FONT_CANDIDATES) {
    if (existsSync(p)) return readFileSync(p)
  }
  const cacheDir = join(tmpdir(), 'aihub-audit')
  const cache = join(cacheDir, 'SimHei.ttf')
  if (existsSync(cache)) return readFileSync(cache)
  mkdirSync(cacheDir, { recursive: true })
  const res = await fetch(FONT_URL)
  if (!res.ok) throw new Error(`字体下载失败 ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(cache, buf)
  return buf
}

function pdfSafe(s) {
  return String(s ?? '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{2190}-\u{21FF}\u{2500}-\u{257F}]/gu, '')
    .replace(/\t/g, '  ')
}

function wrapText(text, font, size, maxWidth) {
  const out = []
  for (const para of pdfSafe(text).split('\n')) {
    if (!para) {
      out.push('')
      continue
    }
    let line = ''
    for (const ch of para) {
      const next = line + ch
      if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
        out.push(line)
        line = ch
      } else line = next
    }
    if (line) out.push(line)
  }
  return out
}

export async function renderPdfDoc(m) {
  const { PDFDocument, rgb } = await import('pdf-lib')
  const fontkit = (await import('@pdf-lib/fontkit')).default
  const fontBytes = await loadFontBytes()
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(fontBytes, { subset: true })

  const PAGE_W = 595.28
  const PAGE_H = 841.89
  const MARGIN = 48
  const MAX_W = PAGE_W - MARGIN * 2
  let page = pdf.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN

  const write = (text, size, opts = {}) => {
    const color = opts.color || [0.07, 0.07, 0.07]
    const lines = wrapText(text, font, size, MAX_W - (opts.indent || 0))
    for (const ln of lines) {
      if (y - size < MARGIN) {
        page = pdf.addPage([PAGE_W, PAGE_H])
        y = PAGE_H - MARGIN
      }
      if (ln) {
        page.drawText(ln, {
          x: MARGIN + (opts.indent || 0),
          y: y - size,
          size,
          font,
          color: rgb(color[0], color[1], color[2]),
        })
      }
      y -= size * 1.45
    }
    y -= opts.gap ?? 4
  }

  write(m.title, 16, { gap: 10, color: [0.06, 0.09, 0.16] })
  for (const b of m.blocks) {
    switch (b.t) {
      case 'h1':
        write(b.text, 13, { gap: 6, color: [0.11, 0.3, 0.85] })
        break
      case 'h2':
        write(b.text, 11.5, { gap: 4, color: [0.12, 0.25, 0.69] })
        break
      case 'p':
        write(b.text, b.muted ? 9 : 10.5, { color: b.muted ? [0.4, 0.45, 0.5] : undefined })
        break
      case 'bullet':
        write(`· ${b.text}`, 10, { indent: 8 })
        break
      case 'code':
        write(b.text, 8.5, { indent: 10, color: [0.2, 0.22, 0.25] })
        break
      case 'table':
        write(b.head.join(' | '), 9.5, { gap: 2, color: [0.12, 0.23, 0.54] })
        for (const r of b.rows) write(r.map((c) => String(c).replace(/\n/g, ' / ')).join(' | '), 9, { indent: 4 })
        y -= 4
        break
      case 'bars':
        write('层占比', 10, { gap: 2 })
        for (const row of b.rows || []) write(`${row.label}  ${row.count}  ${row.pct}`, 9, { indent: 6 })
        y -= 4
        break
      case 'scorebox':
        for (const c of b.cards || []) write(`${c.label}：${c.value}`, 11, { gap: 2 })
        break
      case 'badge':
        write(b.text, 11, { color: [0.6, 0.1, 0.1] })
        break
      case 'spacer':
        y -= 8
        break
    }
  }
  return pdf.save()
}

export async function renderDoc(m, format) {
  switch (format) {
    case 'md':
      return { bytes: Buffer.from(renderMarkdownDoc(m), 'utf8'), ext: 'md', mime: 'text/markdown; charset=utf-8' }
    case 'html':
      return { bytes: Buffer.from(renderHtmlDoc(m), 'utf8'), ext: 'html', mime: 'text/html; charset=utf-8' }
    case 'doc':
      return { bytes: Buffer.from(renderWordHtmlDoc(m), 'utf8'), ext: 'doc', mime: 'application/msword; charset=utf-8' }
    case 'pdf':
      return { bytes: Buffer.from(await renderPdfDoc(m)), ext: 'pdf', mime: 'application/pdf' }
    default:
      throw new Error(`不支持格式：${format}`)
  }
}
