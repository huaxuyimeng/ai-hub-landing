/**
 * AI 味浓度检测器（确定性 · 零 token 主链路）
 *
 * 评分模型：R = Σ(w_i × hit_i × layerMult_i) − Σ(a_j × anti_j)
 *           A = 100 × (1 − e^(−R / 40))    （K=40 饱和曲线，0~100）
 * 分档：A<25 🟢 人类主导 ｜ 25~55 🟡 AI 辅助痕迹 ｜ 55~80 🟠 AI 主导 ｜ >80 🔴 高度疑似
 *      T0 元数据命中 → 直接 🔴 确定性证据
 */

import { SMELL_LINE_RULES, SMELL_T0_RULES, FINGERPRINT_FAMILIES, SMELL_RULE_VERSION, LAYER_MULT, type SmellLayer, type SmellTier, type SmellRule } from './rules.ts';
import { extractOklchStops, hasBluePurple } from './oklch.ts';

export interface SmellFileInput {
  filename: string;
  code: string;
}

export interface SmellHit {
  ruleId: string;
  layer: SmellLayer;
  title: string;
  kind: 'signal' | 'anti';
  weight: number;
  file: string;
  line: number;
  snippet: string;
  note?: string;
}

export interface SmellReport {
  ruleVersion: string;
  score: number;
  tier: SmellTier;
  tierLabel: string;
  tierEmoji: string;
  R: number;
  fingerprint: { family: string | null; detail: string };
  layers: Record<SmellLayer, number>;
  evidence: SmellHit[];
  perFile: { file: string; score: number; suspectLines: number; lines: number }[];
  stats: { files: number; lines: number; signalHits: number; antiHits: number };
}

const SEV_ORDER: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };
const K = 40;
const COMPOSITE_IDS = new Set(['ai-swallowed-catch-density', 'ai-over-defensive-try', 'ai-defensive-null-density', 'ai-generic-identifier']);
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const DEMO_SELF_DESC_RE = /(?:演示(?:项目|程序|代码|引擎)?|示例(?:项目|程序|代码)|方便学习|复制与修改|单个?文件|零第三方依赖|无第三方依赖|纯\s*JDK|直接\s*javac)/;

// COMPOSITE_COUNTS 会在下方赋值（避免循环引用）
const COMPOSITE_COUNTS: Record<string, { min: number; countRe: RegExp; title: string; why: string }> = {
  'ai-swallowed-catch-density': { min: 2, countRe: /\.catch\(\s*(?:\(\s*\)\s*=>)?\s*\{\s*\}\s*\)|catch\s*(?:\([^)]*\))?\s*\{\s*\}/, title: '吞异常 catch 密度异常', why: '同文件 ≥2 处空 catch / 空 then-catch —— 错误被静默吞掉。' },  'ai-over-defensive-try': { min: 6, countRe: /\btry\s*\{/, title: '防御性 try 密度异常', why: '同文件 ≥6 处 try —— 给不可能失败的分支也套完整错误处理。' },
  'ai-defensive-null-density': { min: 6, countRe: /if\s*\(\s*!\w+(?:\.\w+)?\s*\)\s*return\b/, title: '对不可能为空的值疯狂判空', why: '同文件 ≥6 处 !x → return 防御式空判。' },
  'ai-generic-identifier': { min: 6, countRe: /\b(?:const|let|var|function|class)\s+(?:data|result|temp|tmp|obj|item\d*|list\d*|handler\d*|foo|bar|baz)\d*\b/i, title: '通用化标识符（data/result/temp…）', why: '同文件 ≥6 处无领域语义命名。' },
};

const ARCH_ROLES: [string, RegExp][] = [
  ['工厂/构建器', /(?:Factory|Builder)$/],
  ['生成器', /Generator$/],
];

function extOf(filename: string): string {
  const i = filename.lastIndexOf('.');
  return i === -1 ? '' : filename.slice(i).toLowerCase();
}

function ruleLangOk(rule: { langs?: string[] }, filename: string): boolean {
  if (!rule.langs) return true;
  return rule.langs.includes(extOf(filename));
}

function lineSnippet(line: string): string {
  return line.trim().slice(0, 120);
}

function isCommentLine(line: string): boolean {
  const t = line.trim();
  return t.startsWith('//') || t.startsWith('/*') || t.startsWith('*');
}

export function tierOf(score: number, t0Certain = false): { tier: SmellTier; tierLabel: string; tierEmoji: string } {
  if (t0Certain) return { tier: 't0-certain' as SmellTier, tierLabel: '高度疑似 AI 生成（确定性证据：T0 元数据命中）', tierEmoji: '🔴' };
  if (score < 25) return { tier: 'human' as SmellTier, tierLabel: '人类主导', tierEmoji: '🟢' };
  if (score < 55) return { tier: 'assisted' as SmellTier, tierLabel: '有 AI 辅助痕迹（建议人工看一眼）', tierEmoji: '🟡' };
  if (score < 80) return { tier: 'ai-led' as SmellTier, tierLabel: 'AI 主导', tierEmoji: '🟠' };
  return { tier: 'ai-gen' as SmellTier, tierLabel: '高度疑似 AI 生成', tierEmoji: '🔴' };
}

export function computeScore(hits: { kind: 'signal' | 'anti'; weight: number; layer: SmellLayer }[], t0Certain: boolean): { R: number; score: number; tier: SmellTier; tierLabel: string; tierEmoji: string } {
  let r = 0;
  for (const h of hits) {
    const scaled = h.weight * LAYER_MULT[h.layer];
    r += h.kind === 'signal' ? scaled : -scaled;
  }
  r = Math.round(r * 10) / 10;
  const rClamped = Math.max(0, r);
  const score = Math.round(100 * (1 - Math.exp(-rClamped / K)) * 10) / 10;
  const t = tierOf(score, t0Certain);
  return { R: r, score, tier: t.tier, tierLabel: t.tierLabel, tierEmoji: t.tierEmoji };
}

function fingerprintOf(hits: SmellHit[]): { family: string | null; detail: string } {
  const familyScore = new Map<string, { score: number; parts: string[] }>();
  for (const h of hits) {
    for (const [family, ids] of Object.entries(FINGERPRINT_FAMILIES)) {
      if (ids.includes(h.ruleId)) {
        const cur = familyScore.get(family) || { score: 0, parts: [] };
        cur.score += h.weight;
        cur.parts.push(h.title + ' @' + h.file + ':L' + h.line);
        familyScore.set(family, cur);
      }
    }
  }
  const ranked = [...familyScore.entries()].sort((a, b) => b[1].score - a[1].score);
  if (!ranked.length || ranked[0][1].score < 8) {
    return { family: null, detail: '未检出单一家族指纹（样本量不足或为混合来源）' };
  }
  const [family, info] = ranked[0];
  return { family, detail: '指纹更像 ' + family + '：' + info.parts.join('、') };
}

interface FileScan {
  file: string;
  code: string;
  lineCount: number;
  hits: SmellHit[];
  t0: boolean;
  fadeinCount: number;
  templateWindows: { hash: string; line: number }[];
}

const lineMap = new Map<string, number>();

function scanFile(input: SmellFileInput): FileScan {
  const { filename, code } = input;
  const lines = code.split('\n');
  const hits: SmellHit[] = [];
  let t0 = false;
  let fadeinCount = 0;
  const templateWindows: { hash: string; line: number }[] = [];
  const ruleCount = new Map<string, number>();

  const emit = function (rule: { id: string; layer: SmellLayer; title: string; weight: number; kind: 'signal' | 'anti'; capPerFile?: number; excludePattern?: RegExp }, line: number, lineText: string, note?: string) {
    const used = ruleCount.get(rule.id) || 0;
    const cap = rule.capPerFile ?? 3;
    if (used >= cap) return;
    ruleCount.set(rule.id, used + 1);
    hits.push({
      ruleId: rule.id, layer: rule.layer, title: rule.title, kind: rule.kind,
      weight: rule.weight, file: filename, line, snippet: lineSnippet(lineText), note,
    });
  };

  // T0 元数据
  if (SMELL_T0_RULES.coAuthored.test(code)) {
    t0 = true;
    const ln = lines.findIndex(function (l) { return SMELL_T0_RULES.coAuthored.test(l); }) + 1;
    hits.push({ ruleId: 'ai-t0-co-authored', layer: 'T0', title: 'AI 协作署名（Co-Authored-By）', kind: 'signal', weight: 0, file: filename, line: ln, snippet: lineSnippet(lines[ln - 1] || ''), note: '一票定档：提交元数据直接署名 AI' });
  }
  if (SMELL_T0_RULES.promptFile.test(filename)) {
    t0 = true;
    hits.push({ ruleId: 'ai-t0-prompt-file', layer: 'T0', title: 'AI 提示词文件（.cursorrules / CLAUDE.md）', kind: 'signal', weight: 0, file: filename, line: 1, snippet: filename, note: '一票定档：仓库内存在 AI 编码规则文件' });
  }
  const headLine = lines.slice(0, 40).findIndex(function (l) { return SMELL_T0_RULES.selfDeclared.test(l); });
  if (headLine !== -1) {
    t0 = true;
    hits.push({ ruleId: 'ai-t0-self-declared', layer: 'T0', title: '文件头自报 AI 作者', kind: 'signal', weight: 0, file: filename, line: headLine + 1, snippet: lineSnippet(lines[headLine] || ''), note: '一票定档：文件头直接署名 AI' });
  }
  const demoDescRule = SMELL_LINE_RULES.find(function (r) { return r.id === 'ai-demo-self-description'; });
  if (demoDescRule) {
    const descLine = lines.slice(0, 40).findIndex(function (l) { return DEMO_SELF_DESC_RE.test(l); });
    if (descLine !== -1) {
      hits.push({ ruleId: demoDescRule.id, layer: demoDescRule.layer, title: demoDescRule.title, kind: 'signal', weight: demoDescRule.weight, file: filename, line: descLine + 1, snippet: lineSnippet(lines[descLine] || ''), note: demoDescRule.why });
    }
  }

  const ext = extOf(filename);
  const isUiFile = ['.tsx', '.jsx', '.css', '.html'].includes(ext);
  const lineRules = SMELL_LINE_RULES;

  let fadeMarkerLines = 0;
  let commentBlockRun = 0;
  let blockStart = 0;
  let quoteSingle = 0;
  let quoteDouble = 0;
  let nonEmpty = 0;
  const indentCounts = new Map<number, number>();
  const emojiDocLines: number[] = [];
  let emojiAnyLines = 0;

  lines.forEach(function (raw, idx) {
    const n = idx + 1;
    const line = raw;

    for (const rule of lineRules) {
      if (COMPOSITE_IDS.has(rule.id)) continue;
      if (!rule.pattern) continue;
      if (!ruleLangOk(rule, filename)) continue;
      if (isCommentLine(line) && rule.layer !== 'T2' && rule.layer !== 'T5') continue;
      if (rule.excludePattern && rule.excludePattern.test(line)) continue;
      if (rule.pattern.test(line)) emit(rule, n, line);
    }

    // 自定义 T1：蓝紫渐变（OKLCH）
    var paletteRule = { id: 'ai-color-palette', layer: 'T1' as SmellLayer, title: '蓝紫渐变（hue ∈ [240°,290°]）', weight: 8, kind: 'signal' as const, capPerFile: 3 };
    if (isUiFile && /(?:linear|radial|conic)-gradient|bg-gradient-to-/.test(line)) {
      var stops = extractOklchStops(line);
      if (hasBluePurple(stops)) {
        var hues = stops.filter(function (s) { return s.c >= 0.03; }).map(function (s) { return Math.round(s.h); });
        emit(paletteRule, n, line, '色标 hue = ' + hues.join('°, ') + '°（蓝紫区间 240°~290°）');
      } else if (/-(?:indigo|violet|purple|blue)-?\d{2,3}\b/.test(line)) {
        emit(paletteRule, n, line, 'Tailwind 命名色 indigo/violet/purple 族');
      }
    }

    // 自定义 T1：渐变 CTA
    var ctaRule = { id: 'ai-gradient-cta', layer: 'T1' as SmellLayer, title: '渐变 CTA 按钮（色相跨度 >40°）', weight: 4, kind: 'signal' as const, capPerFile: 2 };
    if (isUiFile && /(?:<button|Button\b|\bCTA\b)/i.test(line) && /gradient/.test(line)) {
      var ctaStops = extractOklchStops(line).filter(function (s) { return s.c >= 0.03; });
      var ctaHues = ctaStops.map(function (s) { return s.h; });
      var span = ctaHues.length >= 2 ? Math.max.apply(null, ctaHues) - Math.min.apply(null, ctaHues) : 0;
      if (span > 40 || /from-(?:purple|violet|indigo|fuchsia)[^\n]*(?:to-(?:pink|purple)|via-pink)/.test(line)) {
        emit(ctaRule, n, line, span > 40 ? '色相跨度 ' + Math.round(span) + '°' : '命名式紫→粉渐变');
      }
    }

    // 自定义 T1：side-tab
    var sideRule = { id: 'ai-side-tab', layer: 'T1' as SmellLayer, title: '卡片左侧粗彩条（side-tab）', weight: 8, kind: 'signal' as const, capPerFile: 3 };
    if (isUiFile && /border-(?:l|r)-(?:[2-9]|1[0-9])(?:px)?\b|borderLeft(?:Width)?\s*:\s*['"`]?(?:[2-9]|1\d)px/.test(line)) {
      var colorHint = /(purple|indigo|violet|blue|rose|pink|warning|primary|accent|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}\b)/.test(line);
      if (colorHint) emit(sideRule, n, line, '单侧 border ≥2px 且带彩色（其余边细）');
    }

    // 复合计数
    for (var cid in COMPOSITE_COUNTS) {
      if (COMPOSITE_COUNTS[cid].countRe.test(line)) {
        ruleCount.set(cid, (ruleCount.get(cid) || 0) + 1);
        if (!lineMap.has(cid)) lineMap.set(cid, n);
      }
    }

    // restating-comment
    if (isCommentLine(line) && line.trim().startsWith('//')) {
      var lastWord = (line.match(/([A-Za-z_]\w{2,})\s*$/) || [])[1];
      if (lastWord) {
        for (var j = idx + 1; j <= Math.min(idx + 3, lines.length - 1); j++) {
          var next = lines[j];
          if (!next.trim() || isCommentLine(next)) continue;
          if (new RegExp('(?:const|let|var|function|class)\\s+.*\\b' + lastWord + '\\b', 'i').test(next)) {
            emit({ id: 'ai-restating-comment', layer: 'T2', title: '复述式注释（注释复述下一行代码）', weight: 8, kind: 'signal', capPerFile: 3 }, j, next, '注释关键词 "' + lastWord + '" 与声明重合');
          }
          break;
        }
      }
    }

    // JSDoc 长块
    if (/^\s*\/\*\*/.test(line)) {
      commentBlockRun = 1;
      blockStart = n;
    } else if (commentBlockRun > 0) {
      if (/^\s*\*/.test(line)) {
        commentBlockRun++;
        if (commentBlockRun === 10) {
          emit({ id: 'ai-over-documentation', layer: 'T2', title: '过度文档化（10 行注释块）', weight: 6, kind: 'signal', capPerFile: 2 }, blockStart, lines[blockStart - 1] || '', '连续 ' + commentBlockRun + '+ 行注释块');
        }
      } else {
        commentBlockRun = 0;
      }
    }

    // fade-in
    if (/(?:animate-in\s+fade-in|initial=\{\{\s*opacity:\s*0|animation:\s*['"`]fadeIn|animate-\[fade)/.test(line)) {
      fadeinCount++;
      fadeMarkerLines = n;
    }

    // emoji 统计
    if (isCommentLine(line) && EMOJI_RE.test(line)) emojiDocLines.push(n);
    if (EMOJI_RE.test(line)) emojiAnyLines++;

    // 引号混用
    if (/'[^'\n]{2,}'/.test(line)) quoteSingle++;
    if (/"[^"\n]{2,}"/.test(line)) quoteDouble++;

    // 缩进统计
    if (line.trim()) {
      nonEmpty++;
      var ind = line.match(/^[ \t]*/)?.[0].length ?? 0;
      indentCounts.set(ind, (indentCounts.get(ind) || 0) + 1);
    }

    // 模板复制窗口（散布度由发证时判定）
    if (idx >= 5) {
      var winLines = lines.slice(idx - 5, idx + 1);
      var win = winLines.map(function (l) { return l.replace(/\s+/g, ' ').replace(/\b\d+\b/g, 'N').replace(/['"][^'"]*['"]/g, 'S').trim(); }).join('|');
      if (win.split('|').filter(function (s) { return s.length > 0; }).length >= 3) {
        templateWindows.push({ hash: win, line: n });
      }
    }
  });

  // 复合规则发证
  for (var cid2 in COMPOSITE_COUNTS) {
    var used = ruleCount.get(cid2) || 0;
    if (used >= COMPOSITE_COUNTS[cid2].min) {
      var meta = SMELL_LINE_RULES.find(function (r) { return r.id === cid2; });
      if (meta) {
        hits.push({ ruleId: cid2, layer: 'T3', title: COMPOSITE_COUNTS[cid2].title, kind: 'signal', weight: meta.weight, file: filename, line: lineMap.get(cid2) || 1, snippet: '本文件命中 ' + used + ' 处（阈值 ' + COMPOSITE_COUNTS[cid2].min + '）', note: COMPOSITE_COUNTS[cid2].why });
      }
    }
  }
  if (emojiDocLines.length >= 2) {
    hits.push({ ruleId: 'ai-emoji-doc', layer: 'T2', title: 'emoji 当注释/装饰图标', kind: 'signal', weight: 4, file: filename, line: emojiDocLines[0], snippet: lineSnippet(lines[emojiDocLines[0] - 1] || ''), note: '共 ' + emojiDocLines.length + ' 处' });
  }
  if (quoteSingle >= 5 && quoteDouble >= 5) {
    var lnSty = lines.findIndex(function (l) { return /'[^'\n]{2,}'/.test(l); }) + 1;
    hits.push({ ruleId: 'anti-style-inconsistency', layer: 'T5', title: '同文件引号风格前后不一致', kind: 'anti', weight: 3, file: filename, line: lnSty, snippet: '单引号 ' + quoteSingle + ' 行 / 双引号 ' + quoteDouble + ' 行', note: '风格非一致是强人类信号（减分项）' });
  }

  // ── 功能覆盖密度（AI 作者权最强指纹：写得太全、太齐、太像一次生成）──
  // 统计文件中出现的独立功能模式数，≥8 种即发高权重复合信号。
  var orgPatterns = [
    { id: 'org-query-parse', w: 4, re: /function\s+parse(?:Query|Search|Filter)/ },
    { id: 'org-facet-agg', w: 4, re: /function\s+aggregate|facet/i },
    { id: 'org-histogram', w: 4, re: /function\s+render(?:Histogram|Bar|Chart)|histogram/i },
    { id: 'org-live-stream', w: 5, re: /startLive|setInterval.*log|live.*tail/i },
    { id: 'org-detail-panel', w: 4, re: /function\s+open(?:Detail|Panel|Modal)/ },
    { id: 'org-trace-link', w: 5, re: /traceId|trace_id|correlation/i },
    { id: 'org-json-highlight', w: 4, re: /jsonHighlight|JSON\.stringify.*null\s*,\s*\d/ },
    { id: 'org-clipboard', w: 4, re: /clipboard\.writeText|execCommand.*copy/ },
    { id: 'org-keyboard-shortcut', w: 4, re: /e\.key\s*===?\s*['"][\/a-zA-Z]['"]/ },
    { id: 'org-env-switch', w: 4, re: /data-env|env.*switch/i },
    { id: 'org-css-vars-15', w: 5, re: /--\w/ },
    { id: 'org-responsive-3bp', w: 4, re: /@media.*max-width/i },
  ];
  var orgHit = 0;
  var orgIds = [];
  for (var oi = 0; oi < orgPatterns.length; oi++) {
    var op = orgPatterns[oi];
    var codeLower = code;
    if (op.re.test(codeLower)) { orgHit++; orgIds.push(op.id); }
  }
  if (orgHit >= 8) {
    hits.push({
      ruleId: 'ai-org-density', layer: 'T3',
      title: '功能覆盖密度异常（' + orgHit + '/' + orgPatterns.length + ' 种独立功能模式）',
      kind: 'signal', weight: 25,
      file: filename, line: 1,
      snippet: orgIds.join(' + '),
      note: '单文件功能覆盖密度远超人类单文件原型（人类 5~7 种）——AI 生成的最强组织层指纹',
    });
  }
  // CSS 变量体系完整度（≥15 个自定义属性 → 教科书式主题系统）
  var cssVarCount = (code.match(/--[\w-]+\s*:/g) || []).length;
  if (cssVarCount >= 15) {
    hits.push({
      ruleId: 'ai-css-var-system', layer: 'T3',
      title: 'CSS 变量体系完整度异常（' + cssVarCount + ' 个自定义属性）',
      kind: 'signal', weight: 10,
      file: filename, line: 1,
      snippet: '完整的 CSS 变量体系（含暗色/亮色/边框/阴影/字体/过渡全套）',
      note: 'AI 生成前端会一次性配齐整套变量体系，人类原型常逐步积累',
    });
  }
  // 响应式断点覆盖（≥3 个媒体查询 → 教科书式响应式）
  var mqCount = (code.match(/@media/g) || []).length;
  if (mqCount >= 3) {
    hits.push({
      ruleId: 'ai-responsive-coverage', layer: 'T3',
      title: '响应式断点覆盖完整（' + mqCount + ' 个媒体查询）',
      kind: 'signal', weight: 5,
      file: filename, line: 1,
      snippet: '响应式断点覆盖 ' + mqCount + ' 个尺寸区间',
      note: 'AI 生成前端常一次性覆盖所有断点，人类原型逐步补',
    });
  }

  return { file: filename, code: code, lineCount: lines.length, hits: hits, t0: t0, fadeinCount: fadeinCount, templateWindows: templateWindows };
}

export function scanSmellFiles(files: SmellFileInput[]): SmellReport {
  lineMap.clear();
  const scans = files.map(scanFile);

  // 跨文件复合：淡入堆量
  const totalFade = scans.reduce(function (n, s) { return n + s.fadeinCount; }, 0);
  if (totalFade >= 4) {
    var maxFile = scans.reduce(function (a, b) { return b.fadeinCount > a.fadeinCount ? b : a; });
    var hasFade = maxFile.hits.some(function (h) { return h.ruleId === 'ai-uniform-fadein'; });
    if (!hasFade) {
      maxFile.hits.push({ ruleId: 'ai-uniform-fadein', layer: 'T1', title: '同款淡入动画堆量（跨文件）', kind: 'signal', weight: 6, file: maxFile.file, line: 1, snippet: '全部文件 fadeIn 同构共 ' + totalFade + ' 处', note: '跨文件统一动效 —— 模板化生成痕迹' });
    }
  }

  // 跨文件复合：模板复制（散布度 ≥30 行或跨文件）
  const windowMap = new Map<string, { file: string; line: number }[]>();
  for (const s of scans) {
    for (const w of s.templateWindows) {
      const arr = windowMap.get(w.hash) || [];
      arr.push({ file: s.file, line: w.line });
      windowMap.set(w.hash, arr);
    }
  }
  let dupFired = 0;
  for (const [, occ] of windowMap) {
    const filesInvolved = new Set(occ.map(function (o) { return o.file; }));
    const spread = filesInvolved.size >= 2 ||
      occ.some(function (a, i) { return occ.slice(i + 1).some(function (b) { return b.file === a.file && Math.abs(b.line - a.line) >= 30; }); });
    if (occ.length >= 2 && spread && dupFired < 2) {
      const first = occ[0];
      const host = scans.find(function (s) { return s.file === first.file; });
      if (host) {
        host.hits.push({
          ruleId: 'ai-template-repetition', layer: 'T3', title: '模板复制（同构代码块）', kind: 'signal', weight: 7,
          file: first.file, line: first.line,
          snippet: '同构 6 行块 ×' + occ.length + '（' + occ.slice(0, 3).map(function (o) { return o.file + ':L' + o.line; }).join('、') + (occ.length > 3 ? ' …' : '') + '）',
          note: '跨文件复制同一骨架只改名字',
        });
        dupFired++;
      }
    }
  }

  // 汇总
  const evidence: SmellHit[] = [];
  const perFile: SmellReport['perFile'] = [];
  const layers: Record<SmellLayer, number> = { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 };
  let R = 0;
  let totalLines = 0;
  let signalHits = 0;
  let antiHits = 0;
  let anyT0 = false;

  for (const s of scans) {
    const fileScore = computeScore(s.hits, s.t0);
    const suspectLines = new Set(s.hits.filter(function (h) { return h.kind === 'signal'; }).map(function (h) { return h.line; })).size;
    perFile.push({ file: s.file, score: fileScore.score, suspectLines: suspectLines, lines: s.lineCount });
    R += fileScore.R;
    totalLines += s.lineCount;
    if (s.t0) anyT0 = true;
    for (const h of s.hits) {
      layers[h.layer]++;
      if (h.kind === 'signal') signalHits++; else antiHits++;
      evidence.push(h);
    }
  }

  const total = computeScore(
    evidence.map(function (h) { return { kind: h.kind, weight: h.weight, layer: h.layer }; }),
    anyT0,
  );
  const fp = fingerprintOf(evidence);
  evidence.sort(function (a, b) { return b.weight * LAYER_MULT[b.layer] - a.weight * LAYER_MULT[a.layer]; });

  return {
    ruleVersion: SMELL_RULE_VERSION,
    score: total.score,
    tier: total.tier,
    tierLabel: total.tierLabel,
    tierEmoji: total.tierEmoji,
    R: Math.round(R * 10) / 10,
    fingerprint: fp,
    layers: layers,
    evidence: evidence,
    perFile: perFile,
    stats: { files: scans.length, lines: totalLines, signalHits: signalHits, antiHits: antiHits },
  };
}

/** 把确定性报告的 evidence 摘要给提示词用的辅助 */
export function compactEvidence(hits: SmellHit[]): string {
  return hits.slice(0, 20).map(function (h) { return '- [' + h.layer + '] ' + h.ruleId + ' @L' + h.line + ' w' + h.weight; }).join('\n');
}

export { SMELL_RULE_VERSION };
