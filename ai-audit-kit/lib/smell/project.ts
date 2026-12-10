/**
 * 项目级 AI 味分析（确定性 · 零 token）
 *
 * 单文件检测回答"这段代码像不像 AI 写的"；项目级分析回答"这个交付包像不像 AI 打包生成的"。
 * 判断顺序固定七步（组织形态 → 索引页 → README → 项目组合 → 代码风格 → 真实工程痕迹 → 人工痕迹），
 * 分项打分 + 综合分，输出结构对齐"论文查重报告"。
 *
 * 评分口径：
 *   自身分 ownScore = 饱和曲线( 该部件自身证据 R )          —— 单文件/单部件证据
 *   分项分 score   = 0.6 × ownScore + 0.4 × 项目上下文分      —— 同一套模板风格会把每个部件往上拉，但拉不到满分
 *   综合分         = 各分项分的算术平均
 *
 * 项目上下文分 = 「整体组织与打包方式」这一项的自身分。
 */

import { computeScore, scanSmellFiles, tierOf, type SmellHit } from './detector.ts';
import { SMELL_RULE_VERSION, type SmellLayer, type SmellTier } from './rules.ts';

export const PROJECT_RULE_VERSION = `project-2026-12-08.1 (${SMELL_RULE_VERSION})`;

const OWN_WEIGHT = 0.6;
const CONTEXT_WEIGHT = 0.4;

export interface ProjectFileInput {
  /** 相对项目根的 POSIX 路径 */
  rel: string;
  code: string;
}

/** 由调用方探测的仓库级事实（文件列表看不到被跳过的点目录/依赖目录） */
export interface ProjectMeta {
  hasGit?: boolean;
  hasCi?: boolean;
  hasDepManifest?: boolean;
  hasBuildConfig?: boolean;
  hasTests?: boolean;
  hasChangelog?: boolean;
  hasContributing?: boolean;
  hasLicense?: boolean;
}

export type PartKind = 'index' | 'readme' | 'code' | 'organization';
export type Strength = '强' | '中' | '弱';

export interface ProjectPart {
  id: string;
  name: string;
  kind: PartKind;
  files: string[];
  lines: number;
  /** 自身证据分（0~100） */
  ownScore: number;
  /** 分项分（0~100，已计入项目上下文） */
  score: number;
  R: number;
  tier: SmellTier;
  tierLabel: string;
  tierEmoji: string;
  /** 主要依据（分项评分表的"依据"列） */
  basis: string[];
  hits: SmellHit[];
}

export interface ProjectStep {
  step: number;
  name: string;
  question: string;
  strength: Strength;
  verdict: string;
  evidence: string[];
}

export interface ProjectReport {
  name: string;
  generatedAt: string;
  ruleVersion: string;
  stats: { files: number; lines: number; languages: string[]; projects: number };
  /** 综合疑似度 0~100 */
  score: number;
  tier: SmellTier;
  tierLabel: string;
  tierEmoji: string;
  /** AI 参与度估计（百分比） */
  aiInvolvement: number;
  contextScore: number;
  parts: ProjectPart[];
  pipeline: ProjectStep[];
  evidence: SmellHit[];
  humanTraces: string[];
  conclusion: string;
  oneLiner: string;
}

// ══════════ 语言与入口 ══════════

const LANG_OF: Record<string, string> = {
  '.html': 'HTML/CSS', '.htm': 'HTML/CSS', '.css': 'HTML/CSS', '.scss': 'HTML/CSS', '.less': 'HTML/CSS',
  '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript',
  '.ts': 'TypeScript', '.tsx': 'TypeScript',
  '.java': 'Java', '.kt': 'Kotlin', '.py': 'Python', '.go': 'Go', '.rs': 'Rust', '.rb': 'Ruby',
  '.php': 'PHP', '.cs': 'C#', '.c': 'C/C++', '.h': 'C/C++', '.cpp': 'C/C++', '.hpp': 'C/C++',
  '.swift': 'Swift', '.vue': 'Vue', '.svelte': 'Svelte',
};

const ENTRY_RE = /(?:public\s+static\s+void\s+main\s*\(|static\s+void\s+Main\s*\(|if\s*\(\s*__name__\s*==\s*["']__main__["']|func\s+main\s*\(\s*\))/;

function extOf(rel: string): string {
  const i = rel.lastIndexOf('.');
  return i === -1 ? '' : rel.slice(i).toLowerCase();
}

function dirOf(rel: string): string {
  const i = rel.lastIndexOf('/');
  return i === -1 ? '' : rel.slice(0, i);
}

function langOf(rel: string): string | null {
  return LANG_OF[extOf(rel)] ?? null;
}

function countOf(text: string, re: RegExp): number {
  return (text.match(re) || []).length;
}

function firstLineOf(code: string, re: RegExp): number {
  const idx = code.split('\n').findIndex((l) => re.test(l));
  return idx === -1 ? 1 : idx + 1;
}

function hit(
  ruleId: string,
  layer: SmellLayer,
  title: string,
  weight: number,
  file: string,
  line: number,
  snippet: string,
  note?: string,
): SmellHit {
  return { ruleId, layer, title, kind: 'signal', weight, file, line, snippet: snippet.slice(0, 160), note };
}

// ══════════ 部件划分 ══════════

interface RawPart {
  kind: PartKind;
  name: string;
  files: ProjectFileInput[];
}

/** 项目单元 = 含锚点（HTML 或可执行入口）的最近目录；找不到锚点则退到顶层目录 */
function groupParts(files: ProjectFileInput[]): RawPart[] {
  const rootIndex = files.find((f) => !f.rel.includes('/') && /^index\.html?$/i.test(f.rel));
  const rootReadme = files.find((f) => !f.rel.includes('/') && /^readme(\.md|\.txt)?$/i.test(f.rel));

  const parts: RawPart[] = [];
  if (rootIndex) parts.push({ kind: 'index', name: `索引导航页 · ${rootIndex.rel}`, files: [rootIndex] });
  if (rootReadme) parts.push({ kind: 'readme', name: `README · ${rootReadme.rel}`, files: [rootReadme] });

  const rest = files.filter((f) => f !== rootIndex && f !== rootReadme);
  const anchors = new Set<string>();
  for (const f of rest) {
    const d = dirOf(f.rel);
    if (/\.html?$/i.test(f.rel) || ENTRY_RE.test(f.code)) anchors.add(d);
  }

  const unitOf = (rel: string): string => {
    let d = dirOf(rel);
    while (d) {
      if (anchors.has(d)) return d;
      d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '';
    }
    return dirOf(rel).split('/')[0] || '(根目录)';
  };

  const byUnit = new Map<string, ProjectFileInput[]>();
  for (const f of rest) {
    const unit = unitOf(f.rel);
    const list = byUnit.get(unit);
    if (list) list.push(f);
    else byUnit.set(unit, [f]);
  }

  for (const [unit, group] of [...byUnit.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-CN'))) {
    const hasHtml = group.some((f) => /\.html?$/i.test(f.rel));
    if (hasHtml || group.length === 1) {
      parts.push({ kind: 'code', name: `项目 · ${unit === '(根目录)' ? '根目录文件' : unit}`, files: group });
      continue;
    }
    const entries = group.filter((f) => ENTRY_RE.test(f.code));
    const others = group.filter((f) => !entries.includes(f));
    for (const e of entries) parts.push({ kind: 'code', name: `项目 · ${e.rel}`, files: [e] });
    if (others.length) parts.push({ kind: 'code', name: `项目 · ${unit}`, files: others });
  }
  return parts;
}

// ══════════ 各部件规则 ══════════

interface RuleCtx {
  files: ProjectFileInput[];
  meta: ProjectMeta;
  languages: string[];
  codeParts: RawPart[];
  indexPart: RawPart | undefined;
  readmePart: RawPart | undefined;
  allRels: Set<string>;
}

/** 索引页：AI 作品集落地页的结构指纹 */
function indexHits(part: RawPart): SmellHit[] {
  const f = part.files[0];
  const code = f.code;
  const hits: SmellHit[] = [];
  const add = (id: string, layer: SmellLayer, title: string, weight: number, re: RegExp, note: string) => {
    hits.push(hit(id, layer, title, weight, f.rel, firstLineOf(code, re), (code.split('\n')[firstLineOf(code, re) - 1] || '').trim(), note));
  };

  if (/class=["'][^"']*hero/i.test(code) && /<h1[\s>]/.test(code)) {
    add('idx-hero', 'T3', 'Hero 区（标签 + 大标题 + 说明）', 10, /class=["'][^"']*hero/i, '作品集落地页的开场三件套：眉标标签 + 大标题 + 一句话说明。');
  }
  const statBlocks = countOf(code, /<strong>\s*[\d.]+%?\s*<\/strong>/g);
  if (statBlocks >= 3) {
    add('idx-stats', 'T1', `统计数字块（${statBlocks} 组）`, 10, /<strong>\s*[\d.]+%?\s*<\/strong>/, '「5 项目 / 3 语言 / 100% 可独立运行」式自评数字 —— 模板化作品集的固定修辞。');
  }
  const cards = countOf(code, /class=["'][^"']*\bcard\b/gi);
  if (cards >= 3 && /grid-template-columns|display\s*:\s*grid/.test(code)) {
    add('idx-card-grid', 'T3', `卡片网格（${cards} 张卡片）`, 12, /class=["'][^"']*\bcard\b/i, '统一卡片网格是 AI 落地页的默认骨架。');
  }
  const uniformParts = ['card-icon', 'card-type', 'card-tags', 'card-link'].filter((c) => countOf(code, new RegExp(c, 'g')) >= 3);
  if (uniformParts.length >= 3) {
    add('idx-card-uniform', 'T3', `卡片结构完全同构（${uniformParts.join(' / ')}）`, 12, /card-icon/, '每张卡片都是图标 + 类型标签 + 标题 + 描述 + 标签 + 链接，字段一个不差。');
  }
  if (countOf(code, /class=["'][^"']*(?:card-type|tag|badge)\b/gi) >= 3) {
    add('idx-lang-tags', 'T2', '语言/类型标签成组出现', 7, /card-type/, '每张卡片都挂语言标签 —— 展示型作品集的分类修辞。');
  }
  const accents = new Set((code.match(/data-accent=["']([a-z]+)["']/gi) || []).map((s) => s.toLowerCase()));
  if (accents.size >= 3) {
    add('idx-accent-per-item', 'T1', `每项一个 accent 色（${accents.size} 种）`, 10, /data-accent=/, '按语言分配主题色 —— 模板化视觉系统的典型做法。');
  }
  const media = countOf(code, /@media[^{]*\(/g);
  if (media >= 2) {
    add('idx-responsive', 'T1', `响应式断点（${media} 处）`, 7, /@media/, '一次性把桌面/平板/手机三档断点配齐。');
  }
  if (/background-clip\s*:\s*text|-webkit-background-clip\s*:\s*text/.test(code) && /gradient/.test(code)) {
    add('idx-gradient-text', 'T1', '渐变文字标题', 10, /background-clip\s*:\s*text/, 'background-clip: text + 渐变 —— AI 前端最爱的标题处理。');
  }
  if (countOf(code, /:hover[^{]*\{[^}]*(?:box-shadow|transform)/g) >= 2) {
    add('idx-hover-elevate', 'T1', '悬浮阴影/位移动效', 9, /:hover[^{]*\{[^}]*(?:box-shadow|transform)/, '每张卡片都配同款悬浮反馈。');
  }
  if (/\.card::before|\.card:before|border-top\s*:\s*\d+px\s+solid\s+var\(--accent/.test(code)) {
    add('idx-card-topbar', 'T1', '卡片顶部彩条', 9, /\.card::before|\.card:before/, '用伪元素给每张卡片加顶部彩条 —— 模板化卡片的标准装饰。');
  }
  const relLinks = (code.match(/href=["'](?!https?:|#|mailto:)([^"']+)["']/g) || []);
  if (relLinks.length >= 3) {
    add('idx-links-projects', 'T3', `卡片直链各项目（${relLinks.length} 个相对链接）`, 10, /href=["'](?!https?:|#|mailto:)/, '索引页把每个项目都挂成卡片链接 —— 打包交付包的导航形态。');
  }
  if (countOf(code, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) >= 3) {
    add('idx-emoji-icons', 'T2', 'emoji 当卡片图标', 7, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, '用 emoji 充当图标位 —— 生成型页面的省事做法。');
  }
  return hits;
}

/** README：模板化说明文档指纹 */
function readmeHits(part: RawPart, ctx: RuleCtx): SmellHit[] {
  const f = part.files[0];
  const code = f.code;
  const hits: SmellHit[] = [];
  const add = (id: string, layer: SmellLayer, title: string, weight: number, re: RegExp, note: string) => {
    hits.push(hit(id, layer, title, weight, f.rel, firstLineOf(code, re), (code.split('\n')[firstLineOf(code, re) - 1] || '').trim(), note));
  };

  const tree = countOf(code, /[├└│]──/g);
  if (tree >= 3) {
    add('rm-tree', 'T3', `目录结构树（${tree} 个节点）`, 22, /[├└│]──/, 'README 先画一棵完整的目录树 —— 生成型说明文档的开场习惯。');
  }
  if (/\|[^\n]*(?:运行|打开|命令|方式)[^\n]*\|/.test(code) && /\|[\s-]*\|/.test(code)) {
    add('rm-run-table', 'T3', '运行方式表格', 22, /\|[^\n]*(?:运行|打开|命令|方式)[^\n]*\|/, '把每个项目的打开方式排成表格 —— 模板化交付说明。');
  }
  const listItems = countOf(code, /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—–-]/gm);
  if (listItems >= 3) {
    add('rm-project-list', 'T3', `项目简介列表（${listItems} 条）`, 19, /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—–-]/m, '每个项目一句话说明，格式完全一致。');
    add('rm-one-line-desc', 'T2', '一句话简介句式统一', 14, /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—–-]/m, '「**名称** — 一句话说明」的统一句式。');
  }
  const h2 = countOf(code, /^##\s+.+/gm);
  if (/^#\s+.+/m.test(code) && h2 >= 3) {
    add('rm-template-headings', 'T2', `模板化标题序列（1 个 H1 + ${h2} 个 H2）`, 14, /^##\s+.+/m, '目录结构 / 运行方式 / 项目简介 —— 教科书式说明文档骨架。');
  }
  if (!ctx.meta.hasChangelog && !ctx.meta.hasContributing && !ctx.meta.hasLicense && !/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/.test(code)) {
    add('rm-no-repo-trace', 'T3', '无版本记录/贡献说明/徽章', 16, /^#\s+/m, '真实仓库会留 CHANGELOG、CONTRIBUTING、CI 徽章；这份只有展示说明。');
  }
  if (/(?:互不依赖|可单独运行|独立运行|直接运行|双击打开|零依赖|无第三方依赖)/.test(code)) {
    add('rm-zero-dep-claim', 'T2', '「互不依赖 / 可单独运行 / 双击打开」措辞', 14, /(?:互不依赖|可单独运行|独立运行|直接运行|双击打开|零依赖|无第三方依赖)/, '强调零依赖可直接运行 —— 演示型交付包的自我说明。');
  }
  if (!/(?:安装|依赖|环境要求|npm\s+i|pip\s+install|mvn|gradle|测试|Test)/.test(code)) {
    add('rm-no-usage-detail', 'T3', '无安装/环境/测试说明', 14, /^#\s+/m, '没有安装步骤、环境要求与测试说明 —— 只讲怎么打开，不讲怎么维护。');
  }
  if (!/img\.shields\.io|badge|build.*passing/i.test(code)) {
    add('rm-no-badges', 'T2', '无构建/状态徽章', 14, /^#\s+/m, '没有 CI/覆盖率徽章 —— 真实工程仓库的常见门面。');
  }
  return hits;
}

/** 代码部件：形态级规则（单文件可执行程序 / 精简整合版 / 单页零依赖应用） */
function codePartHits(part: RawPart, ctx: RuleCtx): SmellHit[] {
  const hits: SmellHit[] = [];
  const joined = part.files.map((f) => f.code).join('\n');
  const first = part.files[0];

  const entryFile = part.files.find((f) => ENTRY_RE.test(f.code));
  if (entryFile && part.files.length === 1) {
    hits.push(hit('code-standalone-entry', 'T3', '单文件可独立运行入口', 3, entryFile.rel, firstLineOf(entryFile.code, ENTRY_RE), '一个文件即一个完整程序（入口 + 全部分层），真实工程按包/模块拆分。'));
  }

  const kit = ['Builder', 'DTO', 'Filter', 'PageResult', 'Statistics|统计', 'banner|横幅', '演示|demo'].filter((k) => new RegExp(k, 'i').test(joined));
  if (kit.length >= 4) {
    hits.push(hit('code-trimmed-integration', 'T3', `精简整合版（保留 ${kit.length} 类骨架）`, 2, first.rel, 1, '', `把完整版压缩成单文件时，${kit.join(' / ')} 这些"展示用"骨架被整体保留下来。`));
  }

  const isWeb = part.files.some((f) => /\.(html?|jsx?|tsx?|vue|svelte)$/i.test(f.rel));
  if (isWeb) {
    const hasStorage = /localStorage|sessionStorage/.test(joined);
    const crud = ['add|create|insert|新增', 'delete|remove|删除', 'toggle|update|edit|修改'].filter((k) => new RegExp(`(?:function\\s+\\w*)?(?:${k})`, 'i').test(joined)).length;
    if (hasStorage && crud >= 2) {
      hits.push(hit('web-localstorage-crud', 'T3', 'localStorage 持久化 + 完整增删改查', 18, first.rel, firstLineOf(joined, /localStorage|sessionStorage/), '', '单页应用把状态整个塞进 localStorage，并配齐增删改查 —— 演示型 Web 项目的标准形态。'));
    }
    if (/(?:无任何第三方依赖|无第三方依赖|纯原生|零依赖)/.test(joined) || (!/^\s*import\s/m.test(joined) && !/<script[^>]+src=["']https?:/i.test(joined))) {
      hits.push(hit('web-zero-dep-single-page', 'T3', '单页零依赖（无构建/无框架/无 CDN）', 14, first.rel, 1, '', '不引任何第三方库、不走构建工具 —— 一次生成即可双击运行的形态。'));
    }
    const features = ['筛选|filter', '搜索|search', '统计|stat', '渲染|render', '排序|sort'].filter((k) => new RegExp(k, 'i').test(joined)).length;
    if (features >= 4) {
      hits.push(hit('web-full-feature-coverage', 'T3', `功能覆盖"刚刚好"（${features} 类功能齐备）`, 15, first.rel, 1, '', '筛选 + 搜索 + 统计 + 渲染 + 排序一次性配齐 —— 演示项目的功能清单式覆盖。'));
    }
    if (/(?:示例任务|示例数据|演示数据|放几条|默认数据|seed)/i.test(joined)) {
      hits.push(hit('web-demo-seed', 'T3', '内置示例数据', 13, first.rel, firstLineOf(joined, /(?:示例任务|示例数据|演示数据|放几条|默认数据|seed)/i), '', '首次打开自动塞入示例数据 —— 演示型应用的启动方式。'));
    }
    const sections = countOf(joined, /^\s*\/\/\s*-{3,}/gm);
    if (sections >= 5) {
      hits.push(hit('web-section-comments', 'T2', `注释分区规整（${sections} 个分区）`, 11, first.rel, firstLineOf(joined, /^\s*\/\/\s*-{3,}/m), '', '用统一分隔线把文件切成常量/状态/DOM/工具/存储/渲染/操作/事件/初始化 —— 一次性生成的排版习惯。'));
    }
    const tpl = ['stat', 'card', 'tag', 'filter', 'btn'].filter((k) => countOf(joined, new RegExp(`class=["'][^"']*\\b${k}\\b`, 'gi')) >= 2).length;
    if (tpl >= 3) {
      hits.push(hit('web-uniform-template', 'T3', `与索引页同一套视觉模板（${tpl} 类同构样式）`, 14, first.rel, 1, '', '统计块/卡片/标签/筛选按钮与索引页同构 —— 全站出自同一套模板。'));
    }
    if (!ctx.meta.hasBuildConfig && !ctx.meta.hasTests) {
      hits.push(hit('web-no-build-test', 'T3', '无构建配置与测试', 10, first.rel, 1, '', '没有构建脚本、lint 与测试 —— 交付即成品，但没有工程化维护路径。'));
    }
  }
  return hits;
}

/** 整体组织与打包方式（同时作为项目上下文分） */
function orgHits(ctx: RuleCtx): SmellHit[] {
  const hits: SmellHit[] = [];
  const file = '(项目结构)';
  const add = (id: string, title: string, weight: number, note: string) => {
    hits.push(hit(id, 'T3', title, weight, file, 1, note, note));
  };

  if (ctx.indexPart) add('org-index-page', '根级索引导航页', 14, '项目根目录放一个把所有项目挂成卡片的索引页 —— 打包交付包的入口。');
  if (ctx.readmePart) add('org-readme', '根级 README 说明文档', 8, '根目录配一份说明文档。');
  if (ctx.languages.length >= 3) add('org-multi-language', `多语言覆盖（${ctx.languages.length} 种）`, 14, `一个包里同时装 ${ctx.languages.join(' / ')} —— 展示型作品集的典型组合。`);
  if (ctx.codeParts.length >= 3) add('org-multi-project', `多个独立项目（${ctx.codeParts.length} 个）`, 12, '互不依赖的多个小项目并列摆放。');
  if (!ctx.meta.hasDepManifest && !ctx.meta.hasBuildConfig) add('org-zero-dep', '无依赖清单与构建配置', 14, '没有 package.json / pom.xml / 构建脚本 —— 全部靠"直接打开/直接编译"。');
  if (!ctx.meta.hasTests) add('org-no-tests', '无测试', 12, '没有任何测试文件或测试目录。');
  if (!ctx.meta.hasCi) add('org-no-ci', '无 CI 配置', 8, '没有持续集成流水线。');
  if (!ctx.meta.hasChangelog && !ctx.meta.hasContributing && !ctx.meta.hasGit) {
    add('org-no-history', '无版本历史与协作痕迹', 12, '没有 CHANGELOG / CONTRIBUTING / git 历史 —— 一次性交付，没有演进过程。');
  }
  const runHints = ctx.files.some((f) => /(?:双击|javac|java\s+\w+|直接运行|打开方式|运行方式)/.test(f.code));
  if (runHints) add('org-run-instructions', '每个项目都给了运行方式', 10, '索引页与 README 都交代了怎么打开/怎么编译运行。');
  if (ctx.codeParts.length > 0 && ctx.codeParts.every((p) => p.files.length <= 2)) {
    add('org-small-projects', '全部项目都是单文件或两文件', 12, '每个项目都压到一两个文件 —— 便于展示，不是工程拆分。');
  }
  if (ctx.indexPart && countOf(ctx.indexPart.files[0].code, /class=["'][^"']*\bcard\b/gi) >= 3) {
    add('org-uniform-cards', '统一的项目卡片/标签/链接', 14, '所有项目用同一张卡片模板呈现（图标 + 标签 + 标题 + 描述 + 链接）。');
  }
  return hits;
}

// ══════════ 判断流水线 ══════════

function strengthOf(n: number): Strength {
  return n >= 6 ? '强' : n >= 3 ? '中' : '弱';
}

function evidenceOf(hits: SmellHit[], limit = 5): string[] {
  return hits.slice(0, limit).map((h) => `${h.title} @${h.file}${h.line > 1 ? `:L${h.line}` : ''}`);
}

function buildPipeline(ctx: RuleCtx, parts: ProjectPart[], humanTraces: string[]): ProjectStep[] {
  const index = parts.find((p) => p.kind === 'index');
  const readme = parts.find((p) => p.kind === 'readme');
  const org = parts.find((p) => p.kind === 'organization');
  const codeParts = parts.filter((p) => p.kind === 'code');

  const types = new Set<string>();
  const codeOf = (rel: string) => ctx.files.find((f) => f.rel === rel)?.code ?? '';
  for (const p of codeParts) {
    const joined = p.files.map(codeOf).join('\n');
    if (/localStorage|sessionStorage|addEventListener/.test(joined)) types.add('交互应用');
    else if (/game|roguelike|游戏|战斗|地图/i.test(joined)) types.add('控制台游戏');
    else if (ENTRY_RE.test(joined)) types.add('控制台程序');
    else if (/\.html?$/i.test(joined)) types.add('静态展示页');
  }

  const styleHits = parts.flatMap((p) =>
    p.hits.filter((h) =>
      ['ai-section-banner-comment', 'ai-emoji-output', 'ai-emoji-density', 'ai-console-decoration', 'ai-demo-runner', 'web-section-comments', 'idx-emoji-icons', 'code-trimmed-integration'].includes(h.ruleId),
    ),
  );

  const orgSignals = org?.hits.length ?? 0;
  const steps: ProjectStep[] = [
    {
      step: 1,
      name: '整体组织形态',
      question: '这是不是一个"打包好的作品集模板"，而不是自然长出来的真实仓库？',
      strength: strengthOf(orgSignals),
      verdict:
        orgSignals >= 6
          ? `是：索引页 + README + ${ctx.languages.length} 种语言 + ${codeParts.length} 个独立项目 + 零依赖单文件 + 无构建/测试/版本历史 —— 整体是一个打包好的作品集交付包。`
          : orgSignals >= 3
            ? '部分具备打包形态，但索引/说明/多语言组合不完整。'
            : '不像作品集打包形态，更像普通工程仓库。',
      evidence: evidenceOf(org?.hits ?? []),
    },
    {
      step: 2,
      name: '索引页',
      question: '索引页是不是 AI 落地页模板？',
      strength: strengthOf(index?.hits.length ?? 0),
      verdict: index
        ? (index.hits.length >= 6
          ? '是：Hero + 统计数字 + 卡片网格 + 语言标签 + 每项 accent 色 + 响应式断点 + 渐变文字 + 悬浮阴影，结构完整对称，是典型 AI 落地页模板。'
          : '索引页具备部分模板特征，但结构不算完整。')
        : '没有索引页，无法判断。',
      evidence: evidenceOf(index?.hits ?? []),
    },
    {
      step: 3,
      name: 'README',
      question: 'README 是不是模板化说明文档？',
      strength: strengthOf(readme?.hits.length ?? 0),
      verdict: readme
        ? (readme.hits.length >= 6
          ? '是：目录结构树 + 运行方式表格 + 一句话项目简介，完整清楚，但缺少真实仓库的历史、issue、贡献与版本记录。'
          : 'README 有模板化痕迹，但内容较薄。')
        : '没有 README，无法判断。',
      evidence: evidenceOf(readme?.hits ?? []),
    },
    {
      step: 4,
      name: '项目组合',
      question: '项目组合是不是按"展示能力"批量挑选的？',
      strength: strengthOf(types.size + (ctx.languages.length >= 3 ? 2 : 0)),
      verdict:
        types.size >= 3 && ctx.languages.length >= 3
          ? `是：${ctx.languages.join(' / ')} 覆盖${[...types].join('、')}，全部单文件或小项目、零依赖、可直接运行 —— 明显按"展示多语言能力"批量挑选。`
          : '项目组合有一定覆盖面，但不像刻意凑齐能力矩阵。',
      evidence: [`语言：${ctx.languages.join(' / ') || '—'}`, `项目类型：${[...types].join('、') || '—'}`, `独立项目 ${codeParts.length} 个`],
    },
    {
      step: 5,
      name: '代码风格',
      question: '代码是不是同一套 AI 模板风格批量产出？',
      strength: strengthOf(styleHits.length),
      verdict:
        styleHits.length >= 6
          ? '是：注释分区横幅、emoji 日志/图标、ASCII 分隔线、演示主流程在各项目里同构出现 —— 同一套 AI 模板风格批量产出。'
          : styleHits.length >= 3
            ? '部分项目呈现同一套模板风格。'
            : '未见明显的跨项目统一模板风格。',
      evidence: evidenceOf(styleHits, 6),
    },
    {
      step: 6,
      name: '真实工程痕迹',
      question: '这是演示作品集，还是真实工程项目？',
      strength: strengthOf((org?.hits ?? []).filter((h) => ['org-zero-dep', 'org-no-tests', 'org-no-ci', 'org-no-history', 'org-small-projects'].includes(h.ruleId)).length * 2),
      verdict:
        !ctx.meta.hasDepManifest && !ctx.meta.hasTests
          ? '更像演示型作品集：没有包名与多文件分层、没有构建工具/测试/配置/版本历史，项目里是示例数据与演示流程。'
          : '具备一定工程化痕迹（依赖清单/测试/构建配置），更像真实工程项目。',
      evidence: evidenceOf((org?.hits ?? []).filter((h) => ['org-zero-dep', 'org-no-tests', 'org-no-ci', 'org-no-history', 'org-small-projects'].includes(h.ruleId))),
    },
    {
      step: 7,
      name: '人工痕迹',
      question: '人工参与到了什么程度？',
      strength: humanTraces.length >= 3 ? '中' : '弱',
      verdict:
        humanTraces.length > 0
          ? `可能的人工参与：${humanTraces.slice(0, 4).join('、')} —— 属于在 AI 产出基础上的整合与裁剪，而不是从零手写。`
          : '未检出明显人工痕迹。',
      evidence: humanTraces.slice(0, 5),
    },
  ];
  return steps;
}

// ══════════ 主流程 ══════════

export function analyzeProject(name: string, files: ProjectFileInput[], meta: ProjectMeta = {}): ProjectReport {
  const resolvedMeta: ProjectMeta = {
    ...meta,
    // 调用方没探测时，从文件列表兜底判断有没有测试
    hasTests:
      meta.hasTests ??
      files.some((f) => /(?:^|\/)(?:tests?|__tests__|spec)\//i.test(f.rel) || /\.(?:test|spec)\.[jt]sx?$|Test\.java$/i.test(f.rel)),
  };
  const rawParts = groupParts(files);
  const languages = [...new Set(files.map((f) => langOf(f.rel)).filter((l): l is string => !!l))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const ctx: RuleCtx = {
    files,
    meta: resolvedMeta,
    languages,
    codeParts: rawParts.filter((p) => p.kind === 'code'),
    indexPart: rawParts.find((p) => p.kind === 'index'),
    readmePart: rawParts.find((p) => p.kind === 'readme'),
    allRels: new Set(files.map((f) => f.rel)),
  };

  // 项目上下文分（整体组织与打包方式）
  const orgRuleHits = orgHits(ctx);
  const orgScore = computeScore(orgRuleHits, false);

  const parts: ProjectPart[] = rawParts.map((rp, i) => {
    const base = scanSmellFiles(rp.files.map((f) => ({ filename: f.rel, code: f.code })));
    const own = rp.kind === 'index' ? indexHits(rp) : rp.kind === 'readme' ? readmeHits(rp, ctx) : codePartHits(rp, ctx);
    const hits = [...base.evidence, ...own];
    const t0 = hits.some((h) => h.layer === 'T0');
    const own_ = computeScore(hits, t0);
    const score = Math.round((OWN_WEIGHT * own_.score + CONTEXT_WEIGHT * orgScore.score) * 10) / 10;
    const tier = tierOf(score, t0);
    return {
      id: `part-${i}`,
      name: rp.name,
      kind: rp.kind,
      files: rp.files.map((f) => f.rel),
      lines: rp.files.reduce((n, f) => n + f.code.split('\n').length, 0),
      ownScore: own_.score,
      score,
      R: own_.R,
      tier: tier.tier,
      tierLabel: tier.tierLabel,
      tierEmoji: tier.tierEmoji,
      basis: hits.slice(0, 4).map((h) => h.title),
      hits,
    };
  });

  parts.push({
    id: 'part-organization',
    name: '整体组织与打包方式',
    kind: 'organization',
    files: [],
    lines: 0,
    ownScore: orgScore.score,
    score: orgScore.score,
    R: orgScore.R,
    tier: orgScore.tier,
    tierLabel: orgScore.tierLabel,
    tierEmoji: orgScore.tierEmoji,
    basis: orgRuleHits.slice(0, 4).map((h) => h.title),
    hits: orgRuleHits,
  });

  const score = Math.round(parts.reduce((n, p) => n + p.score, 0) / parts.length);
  const tier = tierOf(score, parts.some((p) => p.tier === 't0-certain'));

  // 人工痕迹：结构性裁剪/整理痕迹 + 引擎反信号
  const humanTraces: string[] = [];
  if (ctx.indexPart) {
    const hrefs = [...ctx.indexPart.files[0].code.matchAll(/href=["'](?!https?:|#|mailto:)([^"']+)["']/g)].map((m) => m[1]);
    const dead = hrefs.filter((h) => !ctx.allRels.has(h) && ![...ctx.allRels].some((r) => r.startsWith(h.replace(/\/$/, '') + '/')));
    if (dead.length > 0) humanTraces.push(`索引页有 ${dead.length} 个链接指向不存在的文件（${dead.slice(0, 2).join('、')}）—— 目录裁剪/项目挑选的痕迹`);
  }
  if (/[\u4e00-\u9fa5]/.test(files.map((f) => f.code).join(''))) humanTraces.push('中文命名与文案（索引页/README/项目标题）');
  if (ctx.codeParts.length >= 3) humanTraces.push(`目录与路径整理（${ctx.codeParts.length} 个项目分目录摆放）`);
  if (parts.some((p) => p.hits.some((h) => h.ruleId === 'code-trimmed-integration'))) humanTraces.push('把长代码压缩成精简整合版');
  for (const h of parts.flatMap((p) => p.hits).filter((h) => h.kind === 'anti').slice(0, 3)) {
    humanTraces.push(`${h.title} @${h.file}:L${h.line}`);
  }

  const pipeline = buildPipeline(ctx, parts, humanTraces);
  const evidence = parts
    .flatMap((p) => p.hits)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 30);

  const aiInvolvement = Math.max(0, Math.min(99, score - 2));
  const conclusion =
    score >= 95
      ? '高度疑似 AI 主导生成，人工可能只做了项目挑选、路径整理、少量命名和内容裁剪。'
      : score >= 90
        ? '高度疑似 AI 主导生成，人工做了部分整合与润色。'
        : score >= 80
          ? 'AI 主导，夹杂明显的人工改动。'
          : score >= 55
            ? 'AI 辅助痕迹明显，人工改动较多。'
            : '更像人工主导，AI 参与有限。';
  const high = parts.filter((p) => p.score >= 90);
  const oneLiner =
    high.length >= 4
      ? `这不是"某一段代码像 AI"，而是从${high.slice(0, 4).map((p) => p.name).join('、')}到多语言项目代码，整体都呈现同一套 AI 作品集模板风格，所以整体分数比单个项目更高。`
      : `综合疑似度 ${score}/100：${high.length} 个部件进入高疑似区间，${parts.length - high.length} 个部件相对较弱。`;

  return {
    name,
    generatedAt: new Date().toISOString(),
    ruleVersion: PROJECT_RULE_VERSION,
    stats: {
      files: files.length,
      lines: files.reduce((n, f) => n + f.code.split('\n').length, 0),
      languages,
      projects: ctx.codeParts.length,
    },
    score,
    tier: tier.tier,
    tierLabel: tier.tierLabel,
    tierEmoji: tier.tierEmoji,
    aiInvolvement,
    contextScore: orgScore.score,
    parts,
    pipeline,
    evidence,
    humanTraces,
    conclusion,
    oneLiner,
  };
}
