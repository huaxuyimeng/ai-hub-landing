/**
 * AI 味检测规则库（T0~T5 六层，规格来源：docs/架构设计 同期调研与用户规格书）
 *
 * 设计原则（与审查引擎同一血脉）：
 *   - 主链路零 token：行级正则 + 复合计数 + OKLCH 色域判定（oklch.ts），同输入同输出
 *   - 分层置信：T0 元数据一票定档；T5 反信号往下压分（"干净代码 ≠ AI 代码"是误报第一防线）
 *   - 规则版本化：SMELL_RULE_VERSION 进报告，规则可解释"上周为什么没报"
 *
 * v1 边界（诚实标注）：词法/行级近似。DOM 结构同构（hero→features→CTA 节奏）、
 * tree-sitter AST、git 历史扫描（commit_uniformity）、registry 校验（hallucinated_import）
 * 在二期清单（见 docs/架构设计/模块边界与依赖规则）。
 */

export type SmellLayer = 'T0' | 'T1' | 'T2' | 'T3' | 'T4' | 'T5';

export type SmellTier = 'human' | 'assisted' | 'ai-led' | 'ai-gen' | 't0-certain';

export const SMELL_RULE_VERSION = 'smell-2026-12-08.1';

export interface SmellRule {
  id: string;
  layer: SmellLayer;
  title: string;
  /** 权重（R = Σ w×hit − Σ a×anti；复合层 T3 ×1.2、统计层 T4 ×0.8 在算分时乘） */
  weight: number;
  kind: 'signal' | 'anti';
  confidence: 'high' | 'medium' | 'low';
  /** 行级正则判定（复合规则不放这里，detector 单独处理） */
  pattern?: RegExp;
  /** 限定文件扩展名（'.' 前缀） */
  langs?: string[];
  /** 单文件内本规则计分上限（防同层堆量） */
  capPerFile?: number;
  /** 功能位豁免：命中该正则的行不计入（如空状态图标、aria 提示） */
  excludePattern?: RegExp;
  why: string;
  /** 安全替代写法示例（可选） */
  fixExample?: string;
}

/** 层系数：结构层复合增强、统计层压权（规格：跨层复合 > 同层堆量） */
export const LAYER_MULT: Record<SmellLayer, number> = {
  T0: 1,
  T1: 1,
  T2: 1,
  T3: 1.2,
  T4: 0.8,
  T5: 1,
};

// ══════════ 行级正则规则 ══════════

export const SMELL_LINE_RULES: SmellRule[] = [
  // ── T1 视觉/样式层 ──
  {
    id: 'ai-gradient-text',
    layer: 'T1',
    title: '渐变文字（比渐变背景更暴露）',
    weight: 8,
    kind: 'signal',
    confidence: 'high',
    langs: ['.tsx', '.jsx', '.css', '.html'],
    pattern: /(?=.*(?:bg-clip-text|background-clip\s*:\s*text))(?=.*gradient)/,
    why: 'background-clip: text 与渐变同现 —— AI 落地页最爱的标题处理，人手写极少这么干。',
  },
  {
    id: 'ai-glassmorphism',
    layer: 'T1',
    title: '毛玻璃当装饰',
    weight: 4,
    kind: 'signal',
    confidence: 'medium',
    langs: ['.tsx', '.jsx', '.css', '.html'],
    pattern: /backdrop-filter\s*:\s*blur|backdrop-blur(?!-)/,
    why: 'backdrop-filter: blur 出现在非弹层场景（弹层属合理使用，v1 不做上下文区分，按提示级别计分）。',
  },
  {
    id: 'ai-gpt-thin-border-wide-shadow',
    layer: 'T1',
    title: '细边框叠大阴影（GPT 系指纹）',
    weight: 8,
    kind: 'signal',
    confidence: 'high',
    langs: ['.tsx', '.jsx', '.css', '.html'],
    pattern: /(?=.*(?:border[^;\n]*\b1px\b|shadow-(?:2xl|xl)))(?=.*(?:box-shadow[^;\n]*\b(?:2[4-9]|[3-9]\d)\d*px|shadow-2xl))/,
    why: 'border ≤1px 与模糊半径 ≥24px 的阴影同现 —— 模型家族审美塌陷指纹。',
  },
  {
    id: 'ai-codex-grid-background',
    layer: 'T1',
    title: '铺网格背景（Codex 系指纹）',
    weight: 8,
    kind: 'signal',
    confidence: 'high',
    langs: ['.tsx', '.jsx', '.css', '.html'],
    pattern: /(?=.*(?:repeating-)?linear-gradient)(?=.*\b1px\b)(?=.*(?:transparent|grid))/i,
    why: '背景由 1px 透明网格渐变构成 —— Codex 生成页面的标志性背景。',
  },
  {
    id: 'ai-overused-font',
    layer: 'T1',
    title: '滥用 AI 时代默认字体',
    weight: 4,
    kind: 'signal',
    confidence: 'medium',
    langs: ['.tsx', '.jsx', '.css', '.html', '.md'],
    pattern: /(?:font-?family\s*[:"`]+\s*["'`]?(?:Inter|Roboto|Fraunces|Geist|Plus[ _]?Jakarta|Space[ _]?Grotesk))|(?:font-\[["'`]?(?:Inter|Roboto|Fraunces|Geist|Plus[ _]?Jakarta|Space[ _]?Grotesk)["'`]?\])|(?:font-(?:inter|geist|jakarta|grotesk)\b)/i,
    why: 'Inter/Roboto/Fraunces/Geist/Plus Jakarta/Space Grotesk 是 AI 生成前端的默认字体池。',
  },
  {
    id: 'ai-fake-metrics',
    layer: 'T1',
    title: '编造数据 / 假社会证明',
    weight: 8,
    kind: 'signal',
    confidence: 'high',
    langs: ['.tsx', '.jsx', '.html', '.md'],
    pattern: /(?:10K\+|50K\+|1M\+|\d{4,}\+|99\.9\d*%|trusted\s+by\s+\d|全球领先|零风险承诺)/i,
    why: '无出处的 "10K+ / 10000+ 用户信赖 / 99.9%~99.99% 可用性" 是 AI 落地页的编造指标指纹。',
  },
  {
    id: 'ai-nested-emoji-section',
    layer: 'T1',
    title: 'mono-cap 眉标（01 / EXAMPLES 式）',
    weight: 4,
    kind: 'signal',
    confidence: 'medium',
    langs: ['.tsx', '.jsx', '.html', '.md'],
    pattern: /\b\d{2}\s*\/\s*[A-Z]{3,}\b/,
    why: '"01 / FEATURES" 式大写眉标是 AI 生成营销页的固定修辞。',
  },

  // ── T2 注释与文案层 ──
  {
    id: 'ai-narrating-comment',
    layer: 'T2',
    title: '旁白式注释（First, we… / Finally, …）',
    weight: 8,
    kind: 'signal',
    confidence: 'high',
    pattern: /\/\/\s*(?:First|Then|Next|Now|Finally|Lastly|Step\s*\d)[,.:! ]\s/i,
    why: 'AI 喜欢给代码写过程旁白；人写注释讲为什么，不报流水账。',
  },
  {
    id: 'ai-marketing-copy',
    layer: 'T2',
    title: '营销黑话入代码',
    weight: 6,
    kind: 'signal',
    confidence: 'medium',
    langs: ['.tsx', '.jsx', '.ts', '.html', '.md'],
    pattern: /(?:革命性|颠覆性|赋能|一站式|无缝衔接|终极|极致体验|超级好用|blazingly\s*fast|seamless(?:ly)?|revolutionary|game-changing)/i,
    why: '字符串常量里的营销话术（而非文档措辞）是 AI 生成营销面的指纹。',
  },
  {
    id: 'ai-section-banner-comment',
    layer: 'T2',
    title: '注释分区横幅（// ====）',
    weight: 8,
    kind: 'signal',
    confidence: 'high',
    pattern: /^\s*(?:\/\/|#|\*|;)\s*={4,}\s*$/,
    capPerFile: 3,
    why: '用等号横幅把文件切成整齐分区 —— 一次性生成的代码最典型的排版习惯，人写注释很少这样分区。',
  },
  {
    id: 'ai-emoji-output',
    layer: 'T2',
    title: 'emoji 进输出/常量（日志前缀、枚举图标）',
    weight: 6,
    kind: 'signal',
    confidence: 'medium',
    pattern: /["'`][^"'`\n]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}][^"'`\n]*["'`]/u,
    capPerFile: 3,
    /** 功能位豁免：空状态图标 / title / aria 提示属功能用法，不算装饰滥用（校准 2026-12-08） */
    excludePattern: /empty-icon|empty-state|aria-label|title="|data-action/,
    why: '拿 emoji 当日志前缀/枚举图标 —— 演示型生成代码的装饰习惯，真实业务日志极少这么写。',
  },
  {
    id: 'ai-console-decoration',
    layer: 'T2',
    title: '控制台装饰输出（ASCII 横幅/分隔线/条形图）',
    weight: 6,
    kind: 'signal',
    confidence: 'medium',
    pattern: /["'`][^"'`\n]*[=\-─━═║╔╗╚╝│┌┐└┘█▓▒░]{8,}[^"'`\n]*["'`]/,
    capPerFile: 2,
    why: '输出里画 ASCII 横幅/分隔线/进度条 —— 演示型代码的展示欲，真实业务日志不会这么写。',
  },
  {
    id: 'ai-demo-self-description',
    layer: 'T2',
    title: '文件头自述"演示/示例项目"',
    weight: 6,
    kind: 'signal',
    confidence: 'high',
    capPerFile: 1,
    why: 'detector 只在文件头 40 行内判定：自述"演示项目 / 单文件 / 零依赖 / 方便学习复制"是生成型示例代码的第一句自我说明。',
  },
  {
    id: 'ai-emoji-density',
    layer: 'T2',
    title: 'emoji 装饰泛滥',
    weight: 8,
    kind: 'signal',
    confidence: 'medium',
    capPerFile: 1,
    why: 'detector 统计全文件含 emoji 的行数，≥25 行才计分 —— 少量 emoji 是习惯，满屏 emoji 是演示型生成代码。',
  },

  // ── T3 结构层（行级近似项）──
  {
    id: 'ai-swallowed-catch-density',
    layer: 'T3',
    title: '吞异常 catch 密度异常',
    weight: 7,
    kind: 'signal',
    confidence: 'medium',
    pattern: /\.catch\(\s*(?:\(\s*\)\s*=>)?\s*\{\s*\}\s*\)|catch\s*(?:\([^)]*\))?\s*\{\s*\}/,
    capPerFile: 1,
    why: 'detector 复合计数 ≥2 处才计分（单处属正常容错）——万物皆 try/catch 且吞掉。',
  },
  {
    id: 'ai-over-defensive-try',
    layer: 'T3',
    title: '防御性 try 密度异常',
    weight: 4,
    kind: 'signal',
    confidence: 'low',
    pattern: /\btry\s*\{/,
    capPerFile: 1,
    why: 'detector 复合计数 ≥6 处/文件才计分——给不可能失败的分支也套完整错误处理。',
  },
  {
    id: 'ai-defensive-null-density',
    layer: 'T3',
    title: '对不可能为空的值疯狂判空',
    weight: 3,
    kind: 'signal',
    confidence: 'low',
    pattern: /if\s*\(\s*!\w+(\.\w+)?\s*\)\s*return\b/,
    capPerFile: 1,
    why: 'detector 复合计数 ≥6 处/文件才计分。',
  },

  // ── T4 统计/身份层 ──
  {
    id: 'ai-generic-identifier',
    layer: 'T4',
    title: '通用化标识符（data/result/temp…）',
    weight: 4,
    kind: 'signal',
    confidence: 'medium',
    pattern: /\b(?:const|let|var|function|class)\s+(?:data|result|temp|tmp|obj|item\d*|list\d*|handler\d*|foo|bar|baz)\d*\b/i,
    capPerFile: 1,
    why: 'detector 复合计数 ≥6 处/文件才计分——命名毫无领域语义。',
  },

  // ── T3 结构层（语言无关的复合项，阈值在 detector）──
  {
    id: 'ai-single-file-multi-type',
    layer: 'T3',
    title: '单文件塞进多个类型声明',
    weight: 10,
    kind: 'signal',
    confidence: 'medium',
    pattern: /^\s*(?:(?:public|private|protected|static|final|abstract|sealed|export)\s+)*(?:class|enum|interface|record)\s+\w+/,
    capPerFile: 1,
    why: 'detector 复合计数 ≥5 个类型声明才计分——真实工程按文件/包拆分职责，不会把一整套模型塞进一个文件。',
  },
  {
    id: 'ai-textbook-layer-kit',
    layer: 'T3',
    title: '教科书分层全家桶（实体/工厂/地图/渲染/战斗/引擎/仓储/服务…）',
    weight: 12,
    kind: 'signal',
    confidence: 'high',
    capPerFile: 1,
    why: 'detector 按"零件种类"计数（工具/工厂/实体/地图/渲染/战斗/引擎/生成器/日志/数据契约/仓储服务/统计/异常/校验），≥5 种才计分 —— 一次性把一整套架构零件摆齐。',
  },

  // ── T5 反信号（命中 → 减分）──
  {
    id: 'anti-contextual-todo',
    layer: 'T5',
    title: '带上下文的 TODO/FIXME',
    weight: 4,
    kind: 'anti',
    confidence: 'high',
    pattern: /\/\/\s*(?:TODO|FIXME)[:\s]\s*\S.{8,}/i,
    why: '有具体上下文的待办是人味的强信号（AI 生成极少留未完成的活口）。',
  },
  {
    id: 'anti-console-residue',
    layer: 'T5',
    title: '调试 console 残留',
    weight: 4,
    kind: 'anti',
    confidence: 'high',
    pattern: /\bconsole\.(?:log|debug)\s*\(/,
    capPerFile: 1,
    why: '忘删的调试输出——人类开发节奏的痕迹。',
  },
  {
    id: 'anti-commented-code',
    layer: 'T5',
    title: '注释掉的代码',
    weight: 3,
    kind: 'anti',
    confidence: 'medium',
    pattern: /\/\/\s*(?:const|let|var|function|return|if|for)\b[^*]/,
    capPerFile: 1,
    why: '整行注释掉的旧实现 —— 人类"先留着"的习惯。',
  },
  {
    id: 'anti-oops',
    layer: 'T5',
    title: '认错措辞（oops / my bad / forgot）',
    weight: 2,
    kind: 'anti',
    confidence: 'medium',
    pattern: /\b(?:oops|whoops|my\s+bad|forgot\s+(?:the\s+)?tests)\b/i,
    why: '承认失误的措辞是强人类信号。',
  },

  // ══════════ AI 作者权检测：功能应用完整度（用户金标校准 2026-12-08）══════════
  // 以下规则专测「功能型代码的 AI 来源信号」——不是 slop（写得差），而是
  // 「完整度、组织度、边界覆盖」本身就是 AI 生成的指纹。
  {
    id: 'ai-app-storage-versioned',
    layer: 'T3',
    title: '版本化 localStorage 键名',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /(?:STORAGE|storage|STORE)[A-Z_]*\s*=\s*['"][^'"]*\.v\d+['"]/,
    why: '版本号后缀的存储键名（.v1）是 AI 生成应用的常见约定——人类原型更常用裸键名。',
  },
  {
    id: 'ai-app-devicepixelratio',
    layer: 'T3',
    title: 'Canvas 高分屏适配（devicePixelRatio）',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /devicePixelRatio/,
    why: '手写 devicePixelRatio 适配是 AI 生成 Canvas 图表的标配——人类原型更常用固定尺寸。',
  },
  {
    id: 'ai-app-csv-bom',
    layer: 'T3',
    title: 'CSV 导出加 BOM（Excel 中文兼容）',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /\\uFEFF|BOM|text\/csv.*charset/i,
    why: 'CSV 加 BOM 让 Excel 正确识别中文——AI 会预判这个坑，人类原型常忘。',
  },
  {
    id: 'ai-app-edit-lifecycle',
    layer: 'T3',
    title: '完整编辑生命周期（editId + exit + notice）',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /editingId|exitEditMode|editNotice|isEditing/,
    why: '完整的编辑生命周期（进入→提示→取消→退出）是 AI 补全 CRUD 的标配——人类原型常只做删除不做编辑。',
  },
  {
    id: 'ai-app-toast-system',
    layer: 'T3',
    title: 'Toast 提示系统（show/hide/type）',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /function\s+show(?:Toast|Toast|Message|Notification)|toast\.className\s*=|toast\.classList/,
    why: '完整 Toast 系统（show/hide/type 分类/定时关闭）是 AI 补全 UX 的标配。',
  },
  {
    id: 'ai-app-render-all',
    layer: 'T3',
    title: 'renderAll() 统一重渲染入口',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /function\s+render(?:All|All2|Everything)\s*\(/,
    why: 'renderAll() 统一入口 + 多个 render 子函数是 AI 生成分层渲染架构的指纹——人类原型更常散落更新。',
  },
  {
    id: 'ai-app-debounce',
    layer: 'T3',
    title: '输入防抖（setTimeout + clearTimeout）',
    weight: 15,
    kind: 'signal',
    confidence: 'high',
    langs: ['.html', '.js', '.ts'],
    pattern: /clearTimeout.*setTimeout|debounce|\.filter\(.*function/i,
    why: '搜索/筛选输入防抖是 AI 补全 UX 细节的标配——人类原型更常用 oninput 直接触发。',
  },
  {
    id: 'anti-deliberate-stub',
    layer: 'T5',
    title: '刻意留坑 + 解释性注释',
    weight: 6,
    kind: 'anti',
    confidence: 'medium',
    pattern: /(?:仅(?:记录|打印)日志|不修改字段|为保持演示简洁|此处未实现|故意(?:留|不)|仅作演示|示意实现)/,
    capPerFile: 1,
    why: '主动声明"这里没真做"并解释原因——人工约束或提示词要求的痕迹，会把疑似度从满分往下拉。',
  },
];

/** T0 元数据规则（detector 特殊处理：filename/内容级，一票定档） */
export const SMELL_T0_RULES = {
  coAuthored: /Co-Authored-By:\s*(?:Claude|Copilot|Gemini|ChatGPT|OpenAI|Anthropic|AI[ -]?(?:Assistant|Generated)?)/i,
  promptFile: /\.(cursorrules|CLAUDE(\.local)?)\.md$|^\.cursorrules$|^CLAUDE\.md$/i,
  readmeHeadings: ['Overview', 'Features', 'Installation', 'Usage', 'Configuration', 'API', 'Environment', 'Contributing', 'Getting Started'],
  /** 文件头自报 AI 作者（"作者 : AI 代码生成器"）—— 最强信号，但可能是玩笑/占位署名，detector 只在文件头 40 行内判定 */
  selfDeclared: /(?:作者|署名|Author|Generated\s+by|由)\s*[:：]\s*[^\n]{0,24}?(?:AI|人工智能|ChatGPT|Claude|Copilot|Gemini|GPT|代码生成器|自动生成)/i,
};

/** 模型归属指纹族（命中的规则 id → 家族） */
export const FINGERPRINT_FAMILIES: Record<string, string[]> = {
  'GPT 系': ['ai-gpt-thin-border-wide-shadow'],
  'Codex 系': ['ai-codex-grid-background'],
};
