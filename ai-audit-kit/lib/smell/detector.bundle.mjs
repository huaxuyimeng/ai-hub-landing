// ai-audit-kit/lib/smell/rules.ts
var SMELL_RULE_VERSION = "smell-2026-12-08.1";
var LAYER_MULT = {
  T0: 1,
  T1: 1,
  T2: 1,
  T3: 1.2,
  T4: 0.8,
  T5: 1
};
var SMELL_LINE_RULES = [
  // ── T1 视觉/样式层 ──
  {
    id: "ai-gradient-text",
    layer: "T1",
    title: "\u6E10\u53D8\u6587\u5B57\uFF08\u6BD4\u6E10\u53D8\u80CC\u666F\u66F4\u66B4\u9732\uFF09",
    weight: 8,
    kind: "signal",
    confidence: "high",
    langs: [".tsx", ".jsx", ".css", ".html"],
    pattern: /(?=.*(?:bg-clip-text|background-clip\s*:\s*text))(?=.*gradient)/,
    why: "background-clip: text \u4E0E\u6E10\u53D8\u540C\u73B0 \u2014\u2014 AI \u843D\u5730\u9875\u6700\u7231\u7684\u6807\u9898\u5904\u7406\uFF0C\u4EBA\u624B\u5199\u6781\u5C11\u8FD9\u4E48\u5E72\u3002"
  },
  {
    id: "ai-glassmorphism",
    layer: "T1",
    title: "\u6BDB\u73BB\u7483\u5F53\u88C5\u9970",
    weight: 4,
    kind: "signal",
    confidence: "medium",
    langs: [".tsx", ".jsx", ".css", ".html"],
    pattern: /backdrop-filter\s*:\s*blur|backdrop-blur(?!-)/,
    why: "backdrop-filter: blur \u51FA\u73B0\u5728\u975E\u5F39\u5C42\u573A\u666F\uFF08\u5F39\u5C42\u5C5E\u5408\u7406\u4F7F\u7528\uFF0Cv1 \u4E0D\u505A\u4E0A\u4E0B\u6587\u533A\u5206\uFF0C\u6309\u63D0\u793A\u7EA7\u522B\u8BA1\u5206\uFF09\u3002"
  },
  {
    id: "ai-gpt-thin-border-wide-shadow",
    layer: "T1",
    title: "\u7EC6\u8FB9\u6846\u53E0\u5927\u9634\u5F71\uFF08GPT \u7CFB\u6307\u7EB9\uFF09",
    weight: 8,
    kind: "signal",
    confidence: "high",
    langs: [".tsx", ".jsx", ".css", ".html"],
    pattern: /(?=.*(?:border[^;\n]*\b1px\b|shadow-(?:2xl|xl)))(?=.*(?:box-shadow[^;\n]*\b(?:2[4-9]|[3-9]\d)\d*px|shadow-2xl))/,
    why: "border \u22641px \u4E0E\u6A21\u7CCA\u534A\u5F84 \u226524px \u7684\u9634\u5F71\u540C\u73B0 \u2014\u2014 \u6A21\u578B\u5BB6\u65CF\u5BA1\u7F8E\u584C\u9677\u6307\u7EB9\u3002"
  },
  {
    id: "ai-codex-grid-background",
    layer: "T1",
    title: "\u94FA\u7F51\u683C\u80CC\u666F\uFF08Codex \u7CFB\u6307\u7EB9\uFF09",
    weight: 8,
    kind: "signal",
    confidence: "high",
    langs: [".tsx", ".jsx", ".css", ".html"],
    pattern: /(?=.*(?:repeating-)?linear-gradient)(?=.*\b1px\b)(?=.*(?:transparent|grid))/i,
    why: "\u80CC\u666F\u7531 1px \u900F\u660E\u7F51\u683C\u6E10\u53D8\u6784\u6210 \u2014\u2014 Codex \u751F\u6210\u9875\u9762\u7684\u6807\u5FD7\u6027\u80CC\u666F\u3002"
  },
  {
    id: "ai-overused-font",
    layer: "T1",
    title: "\u6EE5\u7528 AI \u65F6\u4EE3\u9ED8\u8BA4\u5B57\u4F53",
    weight: 4,
    kind: "signal",
    confidence: "medium",
    langs: [".tsx", ".jsx", ".css", ".html", ".md"],
    pattern: /(?:font-?family\s*[:"`]+\s*["'`]?(?:Inter|Roboto|Fraunces|Geist|Plus[ _]?Jakarta|Space[ _]?Grotesk))|(?:font-\[["'`]?(?:Inter|Roboto|Fraunces|Geist|Plus[ _]?Jakarta|Space[ _]?Grotesk)["'`]?\])|(?:font-(?:inter|geist|jakarta|grotesk)\b)/i,
    why: "Inter/Roboto/Fraunces/Geist/Plus Jakarta/Space Grotesk \u662F AI \u751F\u6210\u524D\u7AEF\u7684\u9ED8\u8BA4\u5B57\u4F53\u6C60\u3002"
  },
  {
    id: "ai-fake-metrics",
    layer: "T1",
    title: "\u7F16\u9020\u6570\u636E / \u5047\u793E\u4F1A\u8BC1\u660E",
    weight: 8,
    kind: "signal",
    confidence: "high",
    langs: [".tsx", ".jsx", ".html", ".md"],
    pattern: /(?:10K\+|50K\+|1M\+|\d{4,}\+|99\.9\d*%|trusted\s+by\s+\d|全球领先|零风险承诺)/i,
    why: '\u65E0\u51FA\u5904\u7684 "10K+ / 10000+ \u7528\u6237\u4FE1\u8D56 / 99.9%~99.99% \u53EF\u7528\u6027" \u662F AI \u843D\u5730\u9875\u7684\u7F16\u9020\u6307\u6807\u6307\u7EB9\u3002'
  },
  {
    id: "ai-nested-emoji-section",
    layer: "T1",
    title: "mono-cap \u7709\u6807\uFF0801 / EXAMPLES \u5F0F\uFF09",
    weight: 4,
    kind: "signal",
    confidence: "medium",
    langs: [".tsx", ".jsx", ".html", ".md"],
    pattern: /\b\d{2}\s*\/\s*[A-Z]{3,}\b/,
    why: '"01 / FEATURES" \u5F0F\u5927\u5199\u7709\u6807\u662F AI \u751F\u6210\u8425\u9500\u9875\u7684\u56FA\u5B9A\u4FEE\u8F9E\u3002'
  },
  // ── T2 注释与文案层 ──
  {
    id: "ai-narrating-comment",
    layer: "T2",
    title: "\u65C1\u767D\u5F0F\u6CE8\u91CA\uFF08First, we\u2026 / Finally, \u2026\uFF09",
    weight: 8,
    kind: "signal",
    confidence: "high",
    pattern: /\/\/\s*(?:First|Then|Next|Now|Finally|Lastly|Step\s*\d)[,.:! ]\s/i,
    why: "AI \u559C\u6B22\u7ED9\u4EE3\u7801\u5199\u8FC7\u7A0B\u65C1\u767D\uFF1B\u4EBA\u5199\u6CE8\u91CA\u8BB2\u4E3A\u4EC0\u4E48\uFF0C\u4E0D\u62A5\u6D41\u6C34\u8D26\u3002"
  },
  {
    id: "ai-marketing-copy",
    layer: "T2",
    title: "\u8425\u9500\u9ED1\u8BDD\u5165\u4EE3\u7801",
    weight: 6,
    kind: "signal",
    confidence: "medium",
    langs: [".tsx", ".jsx", ".ts", ".html", ".md"],
    pattern: /(?:革命性|颠覆性|赋能|一站式|无缝衔接|终极|极致体验|超级好用|blazingly\s*fast|seamless(?:ly)?|revolutionary|game-changing)/i,
    why: "\u5B57\u7B26\u4E32\u5E38\u91CF\u91CC\u7684\u8425\u9500\u8BDD\u672F\uFF08\u800C\u975E\u6587\u6863\u63AA\u8F9E\uFF09\u662F AI \u751F\u6210\u8425\u9500\u9762\u7684\u6307\u7EB9\u3002"
  },
  {
    id: "ai-section-banner-comment",
    layer: "T2",
    title: "\u6CE8\u91CA\u5206\u533A\u6A2A\u5E45\uFF08// ====\uFF09",
    weight: 8,
    kind: "signal",
    confidence: "high",
    pattern: /^\s*(?:\/\/|#|\*|;)\s*={4,}\s*$/,
    capPerFile: 3,
    why: "\u7528\u7B49\u53F7\u6A2A\u5E45\u628A\u6587\u4EF6\u5207\u6210\u6574\u9F50\u5206\u533A \u2014\u2014 \u4E00\u6B21\u6027\u751F\u6210\u7684\u4EE3\u7801\u6700\u5178\u578B\u7684\u6392\u7248\u4E60\u60EF\uFF0C\u4EBA\u5199\u6CE8\u91CA\u5F88\u5C11\u8FD9\u6837\u5206\u533A\u3002"
  },
  {
    id: "ai-emoji-output",
    layer: "T2",
    title: "emoji \u8FDB\u8F93\u51FA/\u5E38\u91CF\uFF08\u65E5\u5FD7\u524D\u7F00\u3001\u679A\u4E3E\u56FE\u6807\uFF09",
    weight: 6,
    kind: "signal",
    confidence: "medium",
    pattern: /["'`][^"'`\n]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}][^"'`\n]*["'`]/u,
    capPerFile: 3,
    /** 功能位豁免：空状态图标 / title / aria 提示属功能用法，不算装饰滥用（校准 2026-12-08） */
    excludePattern: /empty-icon|empty-state|aria-label|title="|data-action/,
    why: "\u62FF emoji \u5F53\u65E5\u5FD7\u524D\u7F00/\u679A\u4E3E\u56FE\u6807 \u2014\u2014 \u6F14\u793A\u578B\u751F\u6210\u4EE3\u7801\u7684\u88C5\u9970\u4E60\u60EF\uFF0C\u771F\u5B9E\u4E1A\u52A1\u65E5\u5FD7\u6781\u5C11\u8FD9\u4E48\u5199\u3002"
  },
  {
    id: "ai-console-decoration",
    layer: "T2",
    title: "\u63A7\u5236\u53F0\u88C5\u9970\u8F93\u51FA\uFF08ASCII \u6A2A\u5E45/\u5206\u9694\u7EBF/\u6761\u5F62\u56FE\uFF09",
    weight: 6,
    kind: "signal",
    confidence: "medium",
    pattern: /["'`][^"'`\n]*[=\-─━═║╔╗╚╝│┌┐└┘█▓▒░]{8,}[^"'`\n]*["'`]/,
    capPerFile: 2,
    why: "\u8F93\u51FA\u91CC\u753B ASCII \u6A2A\u5E45/\u5206\u9694\u7EBF/\u8FDB\u5EA6\u6761 \u2014\u2014 \u6F14\u793A\u578B\u4EE3\u7801\u7684\u5C55\u793A\u6B32\uFF0C\u771F\u5B9E\u4E1A\u52A1\u65E5\u5FD7\u4E0D\u4F1A\u8FD9\u4E48\u5199\u3002"
  },
  {
    id: "ai-demo-self-description",
    layer: "T2",
    title: '\u6587\u4EF6\u5934\u81EA\u8FF0"\u6F14\u793A/\u793A\u4F8B\u9879\u76EE"',
    weight: 6,
    kind: "signal",
    confidence: "high",
    capPerFile: 1,
    why: 'detector \u53EA\u5728\u6587\u4EF6\u5934 40 \u884C\u5185\u5224\u5B9A\uFF1A\u81EA\u8FF0"\u6F14\u793A\u9879\u76EE / \u5355\u6587\u4EF6 / \u96F6\u4F9D\u8D56 / \u65B9\u4FBF\u5B66\u4E60\u590D\u5236"\u662F\u751F\u6210\u578B\u793A\u4F8B\u4EE3\u7801\u7684\u7B2C\u4E00\u53E5\u81EA\u6211\u8BF4\u660E\u3002'
  },
  {
    id: "ai-emoji-density",
    layer: "T2",
    title: "emoji \u88C5\u9970\u6CDB\u6EE5",
    weight: 8,
    kind: "signal",
    confidence: "medium",
    capPerFile: 1,
    why: "detector \u7EDF\u8BA1\u5168\u6587\u4EF6\u542B emoji \u7684\u884C\u6570\uFF0C\u226525 \u884C\u624D\u8BA1\u5206 \u2014\u2014 \u5C11\u91CF emoji \u662F\u4E60\u60EF\uFF0C\u6EE1\u5C4F emoji \u662F\u6F14\u793A\u578B\u751F\u6210\u4EE3\u7801\u3002"
  },
  // ── T3 结构层（行级近似项）──
  {
    id: "ai-swallowed-catch-density",
    layer: "T3",
    title: "\u541E\u5F02\u5E38 catch \u5BC6\u5EA6\u5F02\u5E38",
    weight: 7,
    kind: "signal",
    confidence: "medium",
    pattern: /\.catch\(\s*(?:\(\s*\)\s*=>)?\s*\{\s*\}\s*\)|catch\s*(?:\([^)]*\))?\s*\{\s*\}/,
    capPerFile: 1,
    why: "detector \u590D\u5408\u8BA1\u6570 \u22652 \u5904\u624D\u8BA1\u5206\uFF08\u5355\u5904\u5C5E\u6B63\u5E38\u5BB9\u9519\uFF09\u2014\u2014\u4E07\u7269\u7686 try/catch \u4E14\u541E\u6389\u3002"
  },
  {
    id: "ai-over-defensive-try",
    layer: "T3",
    title: "\u9632\u5FA1\u6027 try \u5BC6\u5EA6\u5F02\u5E38",
    weight: 4,
    kind: "signal",
    confidence: "low",
    pattern: /\btry\s*\{/,
    capPerFile: 1,
    why: "detector \u590D\u5408\u8BA1\u6570 \u22656 \u5904/\u6587\u4EF6\u624D\u8BA1\u5206\u2014\u2014\u7ED9\u4E0D\u53EF\u80FD\u5931\u8D25\u7684\u5206\u652F\u4E5F\u5957\u5B8C\u6574\u9519\u8BEF\u5904\u7406\u3002"
  },
  {
    id: "ai-defensive-null-density",
    layer: "T3",
    title: "\u5BF9\u4E0D\u53EF\u80FD\u4E3A\u7A7A\u7684\u503C\u75AF\u72C2\u5224\u7A7A",
    weight: 3,
    kind: "signal",
    confidence: "low",
    pattern: /if\s*\(\s*!\w+(\.\w+)?\s*\)\s*return\b/,
    capPerFile: 1,
    why: "detector \u590D\u5408\u8BA1\u6570 \u22656 \u5904/\u6587\u4EF6\u624D\u8BA1\u5206\u3002"
  },
  // ── T4 统计/身份层 ──
  {
    id: "ai-generic-identifier",
    layer: "T4",
    title: "\u901A\u7528\u5316\u6807\u8BC6\u7B26\uFF08data/result/temp\u2026\uFF09",
    weight: 4,
    kind: "signal",
    confidence: "medium",
    pattern: /\b(?:const|let|var|function|class)\s+(?:data|result|temp|tmp|obj|item\d*|list\d*|handler\d*|foo|bar|baz)\d*\b/i,
    capPerFile: 1,
    why: "detector \u590D\u5408\u8BA1\u6570 \u22656 \u5904/\u6587\u4EF6\u624D\u8BA1\u5206\u2014\u2014\u547D\u540D\u6BEB\u65E0\u9886\u57DF\u8BED\u4E49\u3002"
  },
  // ── T3 结构层（语言无关的复合项，阈值在 detector）──
  {
    id: "ai-single-file-multi-type",
    layer: "T3",
    title: "\u5355\u6587\u4EF6\u585E\u8FDB\u591A\u4E2A\u7C7B\u578B\u58F0\u660E",
    weight: 10,
    kind: "signal",
    confidence: "medium",
    pattern: /^\s*(?:(?:public|private|protected|static|final|abstract|sealed|export)\s+)*(?:class|enum|interface|record)\s+\w+/,
    capPerFile: 1,
    why: "detector \u590D\u5408\u8BA1\u6570 \u22655 \u4E2A\u7C7B\u578B\u58F0\u660E\u624D\u8BA1\u5206\u2014\u2014\u771F\u5B9E\u5DE5\u7A0B\u6309\u6587\u4EF6/\u5305\u62C6\u5206\u804C\u8D23\uFF0C\u4E0D\u4F1A\u628A\u4E00\u6574\u5957\u6A21\u578B\u585E\u8FDB\u4E00\u4E2A\u6587\u4EF6\u3002"
  },
  {
    id: "ai-textbook-layer-kit",
    layer: "T3",
    title: "\u6559\u79D1\u4E66\u5206\u5C42\u5168\u5BB6\u6876\uFF08\u5B9E\u4F53/\u5DE5\u5382/\u5730\u56FE/\u6E32\u67D3/\u6218\u6597/\u5F15\u64CE/\u4ED3\u50A8/\u670D\u52A1\u2026\uFF09",
    weight: 12,
    kind: "signal",
    confidence: "high",
    capPerFile: 1,
    why: 'detector \u6309"\u96F6\u4EF6\u79CD\u7C7B"\u8BA1\u6570\uFF08\u5DE5\u5177/\u5DE5\u5382/\u5B9E\u4F53/\u5730\u56FE/\u6E32\u67D3/\u6218\u6597/\u5F15\u64CE/\u751F\u6210\u5668/\u65E5\u5FD7/\u6570\u636E\u5951\u7EA6/\u4ED3\u50A8\u670D\u52A1/\u7EDF\u8BA1/\u5F02\u5E38/\u6821\u9A8C\uFF09\uFF0C\u22655 \u79CD\u624D\u8BA1\u5206 \u2014\u2014 \u4E00\u6B21\u6027\u628A\u4E00\u6574\u5957\u67B6\u6784\u96F6\u4EF6\u6446\u9F50\u3002'
  },
  // ── T5 反信号（命中 → 减分）──
  {
    id: "anti-contextual-todo",
    layer: "T5",
    title: "\u5E26\u4E0A\u4E0B\u6587\u7684 TODO/FIXME",
    weight: 4,
    kind: "anti",
    confidence: "high",
    pattern: /\/\/\s*(?:TODO|FIXME)[:\s]\s*\S.{8,}/i,
    why: "\u6709\u5177\u4F53\u4E0A\u4E0B\u6587\u7684\u5F85\u529E\u662F\u4EBA\u5473\u7684\u5F3A\u4FE1\u53F7\uFF08AI \u751F\u6210\u6781\u5C11\u7559\u672A\u5B8C\u6210\u7684\u6D3B\u53E3\uFF09\u3002"
  },
  {
    id: "anti-console-residue",
    layer: "T5",
    title: "\u8C03\u8BD5 console \u6B8B\u7559",
    weight: 4,
    kind: "anti",
    confidence: "high",
    pattern: /\bconsole\.(?:log|debug)\s*\(/,
    capPerFile: 1,
    why: "\u5FD8\u5220\u7684\u8C03\u8BD5\u8F93\u51FA\u2014\u2014\u4EBA\u7C7B\u5F00\u53D1\u8282\u594F\u7684\u75D5\u8FF9\u3002"
  },
  {
    id: "anti-commented-code",
    layer: "T5",
    title: "\u6CE8\u91CA\u6389\u7684\u4EE3\u7801",
    weight: 3,
    kind: "anti",
    confidence: "medium",
    pattern: /\/\/\s*(?:const|let|var|function|return|if|for)\b[^*]/,
    capPerFile: 1,
    why: '\u6574\u884C\u6CE8\u91CA\u6389\u7684\u65E7\u5B9E\u73B0 \u2014\u2014 \u4EBA\u7C7B"\u5148\u7559\u7740"\u7684\u4E60\u60EF\u3002'
  },
  {
    id: "anti-oops",
    layer: "T5",
    title: "\u8BA4\u9519\u63AA\u8F9E\uFF08oops / my bad / forgot\uFF09",
    weight: 2,
    kind: "anti",
    confidence: "medium",
    pattern: /\b(?:oops|whoops|my\s+bad|forgot\s+(?:the\s+)?tests)\b/i,
    why: "\u627F\u8BA4\u5931\u8BEF\u7684\u63AA\u8F9E\u662F\u5F3A\u4EBA\u7C7B\u4FE1\u53F7\u3002"
  },
  // ══════════ AI 作者权检测：功能应用完整度（用户金标校准 2026-12-08）══════════
  // 以下规则专测「功能型代码的 AI 来源信号」——不是 slop（写得差），而是
  // 「完整度、组织度、边界覆盖」本身就是 AI 生成的指纹。
  {
    id: "ai-app-storage-versioned",
    layer: "T3",
    title: "\u7248\u672C\u5316 localStorage \u952E\u540D",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /(?:STORAGE|storage|STORE)[A-Z_]*\s*=\s*['"][^'"]*\.v\d+['"]/,
    why: "\u7248\u672C\u53F7\u540E\u7F00\u7684\u5B58\u50A8\u952E\u540D\uFF08.v1\uFF09\u662F AI \u751F\u6210\u5E94\u7528\u7684\u5E38\u89C1\u7EA6\u5B9A\u2014\u2014\u4EBA\u7C7B\u539F\u578B\u66F4\u5E38\u7528\u88F8\u952E\u540D\u3002"
  },
  {
    id: "ai-app-devicepixelratio",
    layer: "T3",
    title: "Canvas \u9AD8\u5206\u5C4F\u9002\u914D\uFF08devicePixelRatio\uFF09",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /devicePixelRatio/,
    why: "\u624B\u5199 devicePixelRatio \u9002\u914D\u662F AI \u751F\u6210 Canvas \u56FE\u8868\u7684\u6807\u914D\u2014\u2014\u4EBA\u7C7B\u539F\u578B\u66F4\u5E38\u7528\u56FA\u5B9A\u5C3A\u5BF8\u3002"
  },
  {
    id: "ai-app-csv-bom",
    layer: "T3",
    title: "CSV \u5BFC\u51FA\u52A0 BOM\uFF08Excel \u4E2D\u6587\u517C\u5BB9\uFF09",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /\\uFEFF|BOM|text\/csv.*charset/i,
    why: "CSV \u52A0 BOM \u8BA9 Excel \u6B63\u786E\u8BC6\u522B\u4E2D\u6587\u2014\u2014AI \u4F1A\u9884\u5224\u8FD9\u4E2A\u5751\uFF0C\u4EBA\u7C7B\u539F\u578B\u5E38\u5FD8\u3002"
  },
  {
    id: "ai-app-edit-lifecycle",
    layer: "T3",
    title: "\u5B8C\u6574\u7F16\u8F91\u751F\u547D\u5468\u671F\uFF08editId + exit + notice\uFF09",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /editingId|exitEditMode|editNotice|isEditing/,
    why: "\u5B8C\u6574\u7684\u7F16\u8F91\u751F\u547D\u5468\u671F\uFF08\u8FDB\u5165\u2192\u63D0\u793A\u2192\u53D6\u6D88\u2192\u9000\u51FA\uFF09\u662F AI \u8865\u5168 CRUD \u7684\u6807\u914D\u2014\u2014\u4EBA\u7C7B\u539F\u578B\u5E38\u53EA\u505A\u5220\u9664\u4E0D\u505A\u7F16\u8F91\u3002"
  },
  {
    id: "ai-app-toast-system",
    layer: "T3",
    title: "Toast \u63D0\u793A\u7CFB\u7EDF\uFF08show/hide/type\uFF09",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /function\s+show(?:Toast|Toast|Message|Notification)|toast\.className\s*=|toast\.classList/,
    why: "\u5B8C\u6574 Toast \u7CFB\u7EDF\uFF08show/hide/type \u5206\u7C7B/\u5B9A\u65F6\u5173\u95ED\uFF09\u662F AI \u8865\u5168 UX \u7684\u6807\u914D\u3002"
  },
  {
    id: "ai-app-render-all",
    layer: "T3",
    title: "renderAll() \u7EDF\u4E00\u91CD\u6E32\u67D3\u5165\u53E3",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /function\s+render(?:All|All2|Everything)\s*\(/,
    why: "renderAll() \u7EDF\u4E00\u5165\u53E3 + \u591A\u4E2A render \u5B50\u51FD\u6570\u662F AI \u751F\u6210\u5206\u5C42\u6E32\u67D3\u67B6\u6784\u7684\u6307\u7EB9\u2014\u2014\u4EBA\u7C7B\u539F\u578B\u66F4\u5E38\u6563\u843D\u66F4\u65B0\u3002"
  },
  {
    id: "ai-app-debounce",
    layer: "T3",
    title: "\u8F93\u5165\u9632\u6296\uFF08setTimeout + clearTimeout\uFF09",
    weight: 15,
    kind: "signal",
    confidence: "high",
    langs: [".html", ".js", ".ts"],
    pattern: /clearTimeout.*setTimeout|debounce|\.filter\(.*function/i,
    why: "\u641C\u7D22/\u7B5B\u9009\u8F93\u5165\u9632\u6296\u662F AI \u8865\u5168 UX \u7EC6\u8282\u7684\u6807\u914D\u2014\u2014\u4EBA\u7C7B\u539F\u578B\u66F4\u5E38\u7528 oninput \u76F4\u63A5\u89E6\u53D1\u3002"
  },
  {
    id: "anti-deliberate-stub",
    layer: "T5",
    title: "\u523B\u610F\u7559\u5751 + \u89E3\u91CA\u6027\u6CE8\u91CA",
    weight: 6,
    kind: "anti",
    confidence: "medium",
    pattern: /(?:仅(?:记录|打印)日志|不修改字段|为保持演示简洁|此处未实现|故意(?:留|不)|仅作演示|示意实现)/,
    capPerFile: 1,
    why: '\u4E3B\u52A8\u58F0\u660E"\u8FD9\u91CC\u6CA1\u771F\u505A"\u5E76\u89E3\u91CA\u539F\u56E0\u2014\u2014\u4EBA\u5DE5\u7EA6\u675F\u6216\u63D0\u793A\u8BCD\u8981\u6C42\u7684\u75D5\u8FF9\uFF0C\u4F1A\u628A\u7591\u4F3C\u5EA6\u4ECE\u6EE1\u5206\u5F80\u4E0B\u62C9\u3002'
  }
];
var SMELL_T0_RULES = {
  coAuthored: /Co-Authored-By:\s*(?:Claude|Copilot|Gemini|ChatGPT|OpenAI|Anthropic|AI[ -]?(?:Assistant|Generated)?)/i,
  promptFile: /\.(cursorrules|CLAUDE(\.local)?)\.md$|^\.cursorrules$|^CLAUDE\.md$/i,
  readmeHeadings: ["Overview", "Features", "Installation", "Usage", "Configuration", "API", "Environment", "Contributing", "Getting Started"],
  /** 文件头自报 AI 作者（"作者 : AI 代码生成器"）—— 最强信号，但可能是玩笑/占位署名，detector 只在文件头 40 行内判定 */
  selfDeclared: /(?:作者|署名|Author|Generated\s+by|由)\s*[:：]\s*[^\n]{0,24}?(?:AI|人工智能|ChatGPT|Claude|Copilot|Gemini|GPT|代码生成器|自动生成)/i
};
var FINGERPRINT_FAMILIES = {
  "GPT \u7CFB": ["ai-gpt-thin-border-wide-shadow"],
  "Codex \u7CFB": ["ai-codex-grid-background"]
};

// ai-audit-kit/lib/smell/oklch.ts
function srgbLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function cbrt(x) {
  return Math.cbrt(Math.max(0, x));
}
function linearRgbToOkLab(r, g, b) {
  const lr = srgbLinear(r);
  const lg = srgbLinear(g);
  const lb = srgbLinear(b);
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
  const l_ = cbrt(l);
  const m_ = cbrt(m);
  const s_ = cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  };
}
function okLabToOklch(L, a, b) {
  const c = Math.sqrt(a * a + b * b);
  let h = Math.atan2(b, a) * 180 / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}
function okLabToOklchFromObj(lab) {
  return okLabToOklch(lab.L, lab.a, lab.b);
}
function hexToOklch(hex) {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1];
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return okLabToOklchFromObj(linearRgbToOkLab(r, g, b));
}
function hslToOklch(hDeg, sPct, lPct) {
  const h = (hDeg % 360 + 360) % 360 / 360;
  const s = sPct / 100;
  const l = lPct / 100;
  if (![h, s, l].every((v) => Number.isFinite(v))) return null;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const r = channel(h + 1 / 3);
  const g = channel(h);
  const b = channel(h - 1 / 3);
  return okLabToOklchFromObj(linearRgbToOkLab(r, g, b));
}
function rgbToOklch(r, g, b) {
  if ([r, g, b].some((v) => !Number.isFinite(v))) return null;
  return okLabToOklchFromObj(linearRgbToOkLab(r / 255, g / 255, b / 255));
}
var HEX_RE = /#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/gi;
var RGB_RE = /\brgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi;
var HSL_RE = /\bhsla?\(\s*(-?\d{1,3})(?:deg)?\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%/gi;
var BLUE_PURPLE_RANGE = [240, 290];
function extractOklchStops(text) {
  const stops = [];
  for (const m of text.matchAll(HEX_RE)) {
    const v = hexToOklch(m[0]);
    if (v) stops.push(v);
  }
  for (const m of text.matchAll(RGB_RE)) {
    const v = rgbToOklch(Number(m[1]), Number(m[2]), Number(m[3]));
    if (v) stops.push(v);
  }
  for (const m of text.matchAll(HSL_RE)) {
    const v = hslToOklch(Number(m[1]), Number(m[2]), Number(m[3]));
    if (v) stops.push(v);
  }
  return stops;
}
function hasBluePurple(stops) {
  return stops.some((s) => s.c >= 0.03 && s.h >= BLUE_PURPLE_RANGE[0] && s.h <= BLUE_PURPLE_RANGE[1]);
}

// ai-audit-kit/lib/smell/detector.ts
var K = 40;
var COMPOSITE_IDS = /* @__PURE__ */ new Set(["ai-swallowed-catch-density", "ai-over-defensive-try", "ai-defensive-null-density", "ai-generic-identifier"]);
var EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
var DEMO_SELF_DESC_RE = /(?:演示(?:项目|程序|代码|引擎)?|示例(?:项目|程序|代码)|方便学习|复制与修改|单个?文件|零第三方依赖|无第三方依赖|纯\s*JDK|直接\s*javac)/;
var COMPOSITE_COUNTS = {
  "ai-swallowed-catch-density": { min: 2, countRe: /\.catch\(\s*(?:\(\s*\)\s*=>)?\s*\{\s*\}\s*\)|catch\s*(?:\([^)]*\))?\s*\{\s*\}/, title: "\u541E\u5F02\u5E38 catch \u5BC6\u5EA6\u5F02\u5E38", why: "\u540C\u6587\u4EF6 \u22652 \u5904\u7A7A catch / \u7A7A then-catch \u2014\u2014 \u9519\u8BEF\u88AB\u9759\u9ED8\u541E\u6389\u3002" },
  "ai-over-defensive-try": { min: 6, countRe: /\btry\s*\{/, title: "\u9632\u5FA1\u6027 try \u5BC6\u5EA6\u5F02\u5E38", why: "\u540C\u6587\u4EF6 \u22656 \u5904 try \u2014\u2014 \u7ED9\u4E0D\u53EF\u80FD\u5931\u8D25\u7684\u5206\u652F\u4E5F\u5957\u5B8C\u6574\u9519\u8BEF\u5904\u7406\u3002" },
  "ai-defensive-null-density": { min: 6, countRe: /if\s*\(\s*!\w+(?:\.\w+)?\s*\)\s*return\b/, title: "\u5BF9\u4E0D\u53EF\u80FD\u4E3A\u7A7A\u7684\u503C\u75AF\u72C2\u5224\u7A7A", why: "\u540C\u6587\u4EF6 \u22656 \u5904 !x \u2192 return \u9632\u5FA1\u5F0F\u7A7A\u5224\u3002" },
  "ai-generic-identifier": { min: 6, countRe: /\b(?:const|let|var|function|class)\s+(?:data|result|temp|tmp|obj|item\d*|list\d*|handler\d*|foo|bar|baz)\d*\b/i, title: "\u901A\u7528\u5316\u6807\u8BC6\u7B26\uFF08data/result/temp\u2026\uFF09", why: "\u540C\u6587\u4EF6 \u22656 \u5904\u65E0\u9886\u57DF\u8BED\u4E49\u547D\u540D\u3002" }
};
function extOf(filename) {
  const i = filename.lastIndexOf(".");
  return i === -1 ? "" : filename.slice(i).toLowerCase();
}
function ruleLangOk(rule, filename) {
  if (!rule.langs) return true;
  return rule.langs.includes(extOf(filename));
}
function lineSnippet(line) {
  return line.trim().slice(0, 120);
}
function isCommentLine(line) {
  const t = line.trim();
  return t.startsWith("//") || t.startsWith("/*") || t.startsWith("*");
}
function tierOf(score, t0Certain = false) {
  if (t0Certain) return { tier: "t0-certain", tierLabel: "\u9AD8\u5EA6\u7591\u4F3C AI \u751F\u6210\uFF08\u786E\u5B9A\u6027\u8BC1\u636E\uFF1AT0 \u5143\u6570\u636E\u547D\u4E2D\uFF09", tierEmoji: "\u{1F534}" };
  if (score < 25) return { tier: "human", tierLabel: "\u4EBA\u7C7B\u4E3B\u5BFC", tierEmoji: "\u{1F7E2}" };
  if (score < 55) return { tier: "assisted", tierLabel: "\u6709 AI \u8F85\u52A9\u75D5\u8FF9\uFF08\u5EFA\u8BAE\u4EBA\u5DE5\u770B\u4E00\u773C\uFF09", tierEmoji: "\u{1F7E1}" };
  if (score < 80) return { tier: "ai-led", tierLabel: "AI \u4E3B\u5BFC", tierEmoji: "\u{1F7E0}" };
  return { tier: "ai-gen", tierLabel: "\u9AD8\u5EA6\u7591\u4F3C AI \u751F\u6210", tierEmoji: "\u{1F534}" };
}
function computeScore(hits, t0Certain) {
  let r = 0;
  for (const h of hits) {
    const scaled = h.weight * LAYER_MULT[h.layer];
    r += h.kind === "signal" ? scaled : -scaled;
  }
  r = Math.round(r * 10) / 10;
  const rClamped = Math.max(0, r);
  const score = Math.round(100 * (1 - Math.exp(-rClamped / K)) * 10) / 10;
  const t = tierOf(score, t0Certain);
  return { R: r, score, tier: t.tier, tierLabel: t.tierLabel, tierEmoji: t.tierEmoji };
}
function fingerprintOf(hits) {
  const familyScore = /* @__PURE__ */ new Map();
  for (const h of hits) {
    for (const [family2, ids] of Object.entries(FINGERPRINT_FAMILIES)) {
      if (ids.includes(h.ruleId)) {
        const cur = familyScore.get(family2) || { score: 0, parts: [] };
        cur.score += h.weight;
        cur.parts.push(h.title + " @" + h.file + ":L" + h.line);
        familyScore.set(family2, cur);
      }
    }
  }
  const ranked = [...familyScore.entries()].sort((a, b) => b[1].score - a[1].score);
  if (!ranked.length || ranked[0][1].score < 8) {
    return { family: null, detail: "\u672A\u68C0\u51FA\u5355\u4E00\u5BB6\u65CF\u6307\u7EB9\uFF08\u6837\u672C\u91CF\u4E0D\u8DB3\u6216\u4E3A\u6DF7\u5408\u6765\u6E90\uFF09" };
  }
  const [family, info] = ranked[0];
  return { family, detail: "\u6307\u7EB9\u66F4\u50CF " + family + "\uFF1A" + info.parts.join("\u3001") };
}
var lineMap = /* @__PURE__ */ new Map();
function scanFile(input) {
  const { filename, code } = input;
  const lines = code.split("\n");
  const hits = [];
  let t0 = false;
  let fadeinCount = 0;
  const templateWindows = [];
  const ruleCount = /* @__PURE__ */ new Map();
  const emit = function(rule, line, lineText, note) {
    const used2 = ruleCount.get(rule.id) || 0;
    const cap = rule.capPerFile ?? 3;
    if (used2 >= cap) return;
    ruleCount.set(rule.id, used2 + 1);
    hits.push({
      ruleId: rule.id,
      layer: rule.layer,
      title: rule.title,
      kind: rule.kind,
      weight: rule.weight,
      file: filename,
      line,
      snippet: lineSnippet(lineText),
      note
    });
  };
  if (SMELL_T0_RULES.coAuthored.test(code)) {
    t0 = true;
    const ln = lines.findIndex(function(l) {
      return SMELL_T0_RULES.coAuthored.test(l);
    }) + 1;
    hits.push({ ruleId: "ai-t0-co-authored", layer: "T0", title: "AI \u534F\u4F5C\u7F72\u540D\uFF08Co-Authored-By\uFF09", kind: "signal", weight: 0, file: filename, line: ln, snippet: lineSnippet(lines[ln - 1] || ""), note: "\u4E00\u7968\u5B9A\u6863\uFF1A\u63D0\u4EA4\u5143\u6570\u636E\u76F4\u63A5\u7F72\u540D AI" });
  }
  if (SMELL_T0_RULES.promptFile.test(filename)) {
    t0 = true;
    hits.push({ ruleId: "ai-t0-prompt-file", layer: "T0", title: "AI \u63D0\u793A\u8BCD\u6587\u4EF6\uFF08.cursorrules / CLAUDE.md\uFF09", kind: "signal", weight: 0, file: filename, line: 1, snippet: filename, note: "\u4E00\u7968\u5B9A\u6863\uFF1A\u4ED3\u5E93\u5185\u5B58\u5728 AI \u7F16\u7801\u89C4\u5219\u6587\u4EF6" });
  }
  const headLine = lines.slice(0, 40).findIndex(function(l) {
    return SMELL_T0_RULES.selfDeclared.test(l);
  });
  if (headLine !== -1) {
    t0 = true;
    hits.push({ ruleId: "ai-t0-self-declared", layer: "T0", title: "\u6587\u4EF6\u5934\u81EA\u62A5 AI \u4F5C\u8005", kind: "signal", weight: 0, file: filename, line: headLine + 1, snippet: lineSnippet(lines[headLine] || ""), note: "\u4E00\u7968\u5B9A\u6863\uFF1A\u6587\u4EF6\u5934\u76F4\u63A5\u7F72\u540D AI" });
  }
  const demoDescRule = SMELL_LINE_RULES.find(function(r) {
    return r.id === "ai-demo-self-description";
  });
  if (demoDescRule) {
    const descLine = lines.slice(0, 40).findIndex(function(l) {
      return DEMO_SELF_DESC_RE.test(l);
    });
    if (descLine !== -1) {
      hits.push({ ruleId: demoDescRule.id, layer: demoDescRule.layer, title: demoDescRule.title, kind: "signal", weight: demoDescRule.weight, file: filename, line: descLine + 1, snippet: lineSnippet(lines[descLine] || ""), note: demoDescRule.why });
    }
  }
  const ext = extOf(filename);
  const isUiFile = [".tsx", ".jsx", ".css", ".html"].includes(ext);
  const lineRules = SMELL_LINE_RULES;
  let fadeMarkerLines = 0;
  let commentBlockRun = 0;
  let blockStart = 0;
  let quoteSingle = 0;
  let quoteDouble = 0;
  let nonEmpty = 0;
  const indentCounts = /* @__PURE__ */ new Map();
  const emojiDocLines = [];
  let emojiAnyLines = 0;
  lines.forEach(function(raw, idx) {
    const n = idx + 1;
    const line = raw;
    for (const rule of lineRules) {
      if (COMPOSITE_IDS.has(rule.id)) continue;
      if (!rule.pattern) continue;
      if (!ruleLangOk(rule, filename)) continue;
      if (isCommentLine(line) && rule.layer !== "T2" && rule.layer !== "T5") continue;
      if (rule.excludePattern && rule.excludePattern.test(line)) continue;
      if (rule.pattern.test(line)) emit(rule, n, line);
    }
    var paletteRule = { id: "ai-color-palette", layer: "T1", title: "\u84DD\u7D2B\u6E10\u53D8\uFF08hue \u2208 [240\xB0,290\xB0]\uFF09", weight: 8, kind: "signal", capPerFile: 3 };
    if (isUiFile && /(?:linear|radial|conic)-gradient|bg-gradient-to-/.test(line)) {
      var stops = extractOklchStops(line);
      if (hasBluePurple(stops)) {
        var hues = stops.filter(function(s) {
          return s.c >= 0.03;
        }).map(function(s) {
          return Math.round(s.h);
        });
        emit(paletteRule, n, line, "\u8272\u6807 hue = " + hues.join("\xB0, ") + "\xB0\uFF08\u84DD\u7D2B\u533A\u95F4 240\xB0~290\xB0\uFF09");
      } else if (/-(?:indigo|violet|purple|blue)-?\d{2,3}\b/.test(line)) {
        emit(paletteRule, n, line, "Tailwind \u547D\u540D\u8272 indigo/violet/purple \u65CF");
      }
    }
    var ctaRule = { id: "ai-gradient-cta", layer: "T1", title: "\u6E10\u53D8 CTA \u6309\u94AE\uFF08\u8272\u76F8\u8DE8\u5EA6 >40\xB0\uFF09", weight: 4, kind: "signal", capPerFile: 2 };
    if (isUiFile && /(?:<button|Button\b|\bCTA\b)/i.test(line) && /gradient/.test(line)) {
      var ctaStops = extractOklchStops(line).filter(function(s) {
        return s.c >= 0.03;
      });
      var ctaHues = ctaStops.map(function(s) {
        return s.h;
      });
      var span = ctaHues.length >= 2 ? Math.max.apply(null, ctaHues) - Math.min.apply(null, ctaHues) : 0;
      if (span > 40 || /from-(?:purple|violet|indigo|fuchsia)[^\n]*(?:to-(?:pink|purple)|via-pink)/.test(line)) {
        emit(ctaRule, n, line, span > 40 ? "\u8272\u76F8\u8DE8\u5EA6 " + Math.round(span) + "\xB0" : "\u547D\u540D\u5F0F\u7D2B\u2192\u7C89\u6E10\u53D8");
      }
    }
    var sideRule = { id: "ai-side-tab", layer: "T1", title: "\u5361\u7247\u5DE6\u4FA7\u7C97\u5F69\u6761\uFF08side-tab\uFF09", weight: 8, kind: "signal", capPerFile: 3 };
    if (isUiFile && /border-(?:l|r)-(?:[2-9]|1[0-9])(?:px)?\b|borderLeft(?:Width)?\s*:\s*['"`]?(?:[2-9]|1\d)px/.test(line)) {
      var colorHint = /(purple|indigo|violet|blue|rose|pink|warning|primary|accent|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}\b)/.test(line);
      if (colorHint) emit(sideRule, n, line, "\u5355\u4FA7 border \u22652px \u4E14\u5E26\u5F69\u8272\uFF08\u5176\u4F59\u8FB9\u7EC6\uFF09");
    }
    for (var cid in COMPOSITE_COUNTS) {
      if (COMPOSITE_COUNTS[cid].countRe.test(line)) {
        ruleCount.set(cid, (ruleCount.get(cid) || 0) + 1);
        if (!lineMap.has(cid)) lineMap.set(cid, n);
      }
    }
    if (isCommentLine(line) && line.trim().startsWith("//")) {
      var lastWord = (line.match(/([A-Za-z_]\w{2,})\s*$/) || [])[1];
      if (lastWord) {
        for (var j = idx + 1; j <= Math.min(idx + 3, lines.length - 1); j++) {
          var next = lines[j];
          if (!next.trim() || isCommentLine(next)) continue;
          if (new RegExp("(?:const|let|var|function|class)\\s+.*\\b" + lastWord + "\\b", "i").test(next)) {
            emit({ id: "ai-restating-comment", layer: "T2", title: "\u590D\u8FF0\u5F0F\u6CE8\u91CA\uFF08\u6CE8\u91CA\u590D\u8FF0\u4E0B\u4E00\u884C\u4EE3\u7801\uFF09", weight: 8, kind: "signal", capPerFile: 3 }, j, next, '\u6CE8\u91CA\u5173\u952E\u8BCD "' + lastWord + '" \u4E0E\u58F0\u660E\u91CD\u5408');
          }
          break;
        }
      }
    }
    if (/^\s*\/\*\*/.test(line)) {
      commentBlockRun = 1;
      blockStart = n;
    } else if (commentBlockRun > 0) {
      if (/^\s*\*/.test(line)) {
        commentBlockRun++;
        if (commentBlockRun === 10) {
          emit({ id: "ai-over-documentation", layer: "T2", title: "\u8FC7\u5EA6\u6587\u6863\u5316\uFF0810 \u884C\u6CE8\u91CA\u5757\uFF09", weight: 6, kind: "signal", capPerFile: 2 }, blockStart, lines[blockStart - 1] || "", "\u8FDE\u7EED " + commentBlockRun + "+ \u884C\u6CE8\u91CA\u5757");
        }
      } else {
        commentBlockRun = 0;
      }
    }
    if (/(?:animate-in\s+fade-in|initial=\{\{\s*opacity:\s*0|animation:\s*['"`]fadeIn|animate-\[fade)/.test(line)) {
      fadeinCount++;
      fadeMarkerLines = n;
    }
    if (isCommentLine(line) && EMOJI_RE.test(line)) emojiDocLines.push(n);
    if (EMOJI_RE.test(line)) emojiAnyLines++;
    if (/'[^'\n]{2,}'/.test(line)) quoteSingle++;
    if (/"[^"\n]{2,}"/.test(line)) quoteDouble++;
    if (line.trim()) {
      nonEmpty++;
      var ind = line.match(/^[ \t]*/)?.[0].length ?? 0;
      indentCounts.set(ind, (indentCounts.get(ind) || 0) + 1);
    }
    if (idx >= 5) {
      var winLines = lines.slice(idx - 5, idx + 1);
      var win = winLines.map(function(l) {
        return l.replace(/\s+/g, " ").replace(/\b\d+\b/g, "N").replace(/['"][^'"]*['"]/g, "S").trim();
      }).join("|");
      if (win.split("|").filter(function(s) {
        return s.length > 0;
      }).length >= 3) {
        templateWindows.push({ hash: win, line: n });
      }
    }
  });
  for (var cid2 in COMPOSITE_COUNTS) {
    var used = ruleCount.get(cid2) || 0;
    if (used >= COMPOSITE_COUNTS[cid2].min) {
      var meta = SMELL_LINE_RULES.find(function(r) {
        return r.id === cid2;
      });
      if (meta) {
        hits.push({ ruleId: cid2, layer: "T3", title: COMPOSITE_COUNTS[cid2].title, kind: "signal", weight: meta.weight, file: filename, line: lineMap.get(cid2) || 1, snippet: "\u672C\u6587\u4EF6\u547D\u4E2D " + used + " \u5904\uFF08\u9608\u503C " + COMPOSITE_COUNTS[cid2].min + "\uFF09", note: COMPOSITE_COUNTS[cid2].why });
      }
    }
  }
  if (emojiDocLines.length >= 2) {
    hits.push({ ruleId: "ai-emoji-doc", layer: "T2", title: "emoji \u5F53\u6CE8\u91CA/\u88C5\u9970\u56FE\u6807", kind: "signal", weight: 4, file: filename, line: emojiDocLines[0], snippet: lineSnippet(lines[emojiDocLines[0] - 1] || ""), note: "\u5171 " + emojiDocLines.length + " \u5904" });
  }
  if (quoteSingle >= 5 && quoteDouble >= 5) {
    var lnSty = lines.findIndex(function(l) {
      return /'[^'\n]{2,}'/.test(l);
    }) + 1;
    hits.push({ ruleId: "anti-style-inconsistency", layer: "T5", title: "\u540C\u6587\u4EF6\u5F15\u53F7\u98CE\u683C\u524D\u540E\u4E0D\u4E00\u81F4", kind: "anti", weight: 3, file: filename, line: lnSty, snippet: "\u5355\u5F15\u53F7 " + quoteSingle + " \u884C / \u53CC\u5F15\u53F7 " + quoteDouble + " \u884C", note: "\u98CE\u683C\u975E\u4E00\u81F4\u662F\u5F3A\u4EBA\u7C7B\u4FE1\u53F7\uFF08\u51CF\u5206\u9879\uFF09" });
  }
  var orgPatterns = [
    { id: "org-query-parse", w: 4, re: /function\s+parse(?:Query|Search|Filter)/ },
    { id: "org-facet-agg", w: 4, re: /function\s+aggregate|facet/i },
    { id: "org-histogram", w: 4, re: /function\s+render(?:Histogram|Bar|Chart)|histogram/i },
    { id: "org-live-stream", w: 5, re: /startLive|setInterval.*log|live.*tail/i },
    { id: "org-detail-panel", w: 4, re: /function\s+open(?:Detail|Panel|Modal)/ },
    { id: "org-trace-link", w: 5, re: /traceId|trace_id|correlation/i },
    { id: "org-json-highlight", w: 4, re: /jsonHighlight|JSON\.stringify.*null\s*,\s*\d/ },
    { id: "org-clipboard", w: 4, re: /clipboard\.writeText|execCommand.*copy/ },
    { id: "org-keyboard-shortcut", w: 4, re: /e\.key\s*===?\s*['"][\/a-zA-Z]['"]/ },
    { id: "org-env-switch", w: 4, re: /data-env|env.*switch/i },
    { id: "org-css-vars-15", w: 5, re: /--\w/ },
    { id: "org-responsive-3bp", w: 4, re: /@media.*max-width/i }
  ];
  var orgHit = 0;
  var orgIds = [];
  for (var oi = 0; oi < orgPatterns.length; oi++) {
    var op = orgPatterns[oi];
    var codeLower = code;
    if (op.re.test(codeLower)) {
      orgHit++;
      orgIds.push(op.id);
    }
  }
  if (orgHit >= 8) {
    hits.push({
      ruleId: "ai-org-density",
      layer: "T3",
      title: "\u529F\u80FD\u8986\u76D6\u5BC6\u5EA6\u5F02\u5E38\uFF08" + orgHit + "/" + orgPatterns.length + " \u79CD\u72EC\u7ACB\u529F\u80FD\u6A21\u5F0F\uFF09",
      kind: "signal",
      weight: 25,
      file: filename,
      line: 1,
      snippet: orgIds.join(" + "),
      note: "\u5355\u6587\u4EF6\u529F\u80FD\u8986\u76D6\u5BC6\u5EA6\u8FDC\u8D85\u4EBA\u7C7B\u5355\u6587\u4EF6\u539F\u578B\uFF08\u4EBA\u7C7B 5~7 \u79CD\uFF09\u2014\u2014AI \u751F\u6210\u7684\u6700\u5F3A\u7EC4\u7EC7\u5C42\u6307\u7EB9"
    });
  }
  var cssVarCount = (code.match(/--[\w-]+\s*:/g) || []).length;
  if (cssVarCount >= 15) {
    hits.push({
      ruleId: "ai-css-var-system",
      layer: "T3",
      title: "CSS \u53D8\u91CF\u4F53\u7CFB\u5B8C\u6574\u5EA6\u5F02\u5E38\uFF08" + cssVarCount + " \u4E2A\u81EA\u5B9A\u4E49\u5C5E\u6027\uFF09",
      kind: "signal",
      weight: 10,
      file: filename,
      line: 1,
      snippet: "\u5B8C\u6574\u7684 CSS \u53D8\u91CF\u4F53\u7CFB\uFF08\u542B\u6697\u8272/\u4EAE\u8272/\u8FB9\u6846/\u9634\u5F71/\u5B57\u4F53/\u8FC7\u6E21\u5168\u5957\uFF09",
      note: "AI \u751F\u6210\u524D\u7AEF\u4F1A\u4E00\u6B21\u6027\u914D\u9F50\u6574\u5957\u53D8\u91CF\u4F53\u7CFB\uFF0C\u4EBA\u7C7B\u539F\u578B\u5E38\u9010\u6B65\u79EF\u7D2F"
    });
  }
  var mqCount = (code.match(/@media/g) || []).length;
  if (mqCount >= 3) {
    hits.push({
      ruleId: "ai-responsive-coverage",
      layer: "T3",
      title: "\u54CD\u5E94\u5F0F\u65AD\u70B9\u8986\u76D6\u5B8C\u6574\uFF08" + mqCount + " \u4E2A\u5A92\u4F53\u67E5\u8BE2\uFF09",
      kind: "signal",
      weight: 5,
      file: filename,
      line: 1,
      snippet: "\u54CD\u5E94\u5F0F\u65AD\u70B9\u8986\u76D6 " + mqCount + " \u4E2A\u5C3A\u5BF8\u533A\u95F4",
      note: "AI \u751F\u6210\u524D\u7AEF\u5E38\u4E00\u6B21\u6027\u8986\u76D6\u6240\u6709\u65AD\u70B9\uFF0C\u4EBA\u7C7B\u539F\u578B\u9010\u6B65\u8865"
    });
  }
  return { file: filename, code, lineCount: lines.length, hits, t0, fadeinCount, templateWindows };
}
function scanSmellFiles(files) {
  lineMap.clear();
  const scans = files.map(scanFile);
  const totalFade = scans.reduce(function(n, s) {
    return n + s.fadeinCount;
  }, 0);
  if (totalFade >= 4) {
    var maxFile = scans.reduce(function(a, b) {
      return b.fadeinCount > a.fadeinCount ? b : a;
    });
    var hasFade = maxFile.hits.some(function(h) {
      return h.ruleId === "ai-uniform-fadein";
    });
    if (!hasFade) {
      maxFile.hits.push({ ruleId: "ai-uniform-fadein", layer: "T1", title: "\u540C\u6B3E\u6DE1\u5165\u52A8\u753B\u5806\u91CF\uFF08\u8DE8\u6587\u4EF6\uFF09", kind: "signal", weight: 6, file: maxFile.file, line: 1, snippet: "\u5168\u90E8\u6587\u4EF6 fadeIn \u540C\u6784\u5171 " + totalFade + " \u5904", note: "\u8DE8\u6587\u4EF6\u7EDF\u4E00\u52A8\u6548 \u2014\u2014 \u6A21\u677F\u5316\u751F\u6210\u75D5\u8FF9" });
    }
  }
  const windowMap = /* @__PURE__ */ new Map();
  for (const s of scans) {
    for (const w of s.templateWindows) {
      const arr = windowMap.get(w.hash) || [];
      arr.push({ file: s.file, line: w.line });
      windowMap.set(w.hash, arr);
    }
  }
  let dupFired = 0;
  for (const [, occ] of windowMap) {
    const filesInvolved = new Set(occ.map(function(o) {
      return o.file;
    }));
    const spread = filesInvolved.size >= 2 || occ.some(function(a, i) {
      return occ.slice(i + 1).some(function(b) {
        return b.file === a.file && Math.abs(b.line - a.line) >= 30;
      });
    });
    if (occ.length >= 2 && spread && dupFired < 2) {
      const first = occ[0];
      const host = scans.find(function(s) {
        return s.file === first.file;
      });
      if (host) {
        host.hits.push({
          ruleId: "ai-template-repetition",
          layer: "T3",
          title: "\u6A21\u677F\u590D\u5236\uFF08\u540C\u6784\u4EE3\u7801\u5757\uFF09",
          kind: "signal",
          weight: 7,
          file: first.file,
          line: first.line,
          snippet: "\u540C\u6784 6 \u884C\u5757 \xD7" + occ.length + "\uFF08" + occ.slice(0, 3).map(function(o) {
            return o.file + ":L" + o.line;
          }).join("\u3001") + (occ.length > 3 ? " \u2026" : "") + "\uFF09",
          note: "\u8DE8\u6587\u4EF6\u590D\u5236\u540C\u4E00\u9AA8\u67B6\u53EA\u6539\u540D\u5B57"
        });
        dupFired++;
      }
    }
  }
  const evidence = [];
  const perFile = [];
  const layers = { T0: 0, T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 };
  let R = 0;
  let totalLines = 0;
  let signalHits = 0;
  let antiHits = 0;
  let anyT0 = false;
  for (const s of scans) {
    const fileScore = computeScore(s.hits, s.t0);
    const suspectLines = new Set(s.hits.filter(function(h) {
      return h.kind === "signal";
    }).map(function(h) {
      return h.line;
    })).size;
    perFile.push({ file: s.file, score: fileScore.score, suspectLines, lines: s.lineCount });
    R += fileScore.R;
    totalLines += s.lineCount;
    if (s.t0) anyT0 = true;
    for (const h of s.hits) {
      layers[h.layer]++;
      if (h.kind === "signal") signalHits++;
      else antiHits++;
      evidence.push(h);
    }
  }
  const total = computeScore(
    evidence.map(function(h) {
      return { kind: h.kind, weight: h.weight, layer: h.layer };
    }),
    anyT0
  );
  const fp = fingerprintOf(evidence);
  evidence.sort(function(a, b) {
    return b.weight * LAYER_MULT[b.layer] - a.weight * LAYER_MULT[a.layer];
  });
  return {
    ruleVersion: SMELL_RULE_VERSION,
    score: total.score,
    tier: total.tier,
    tierLabel: total.tierLabel,
    tierEmoji: total.tierEmoji,
    R: Math.round(R * 10) / 10,
    fingerprint: fp,
    layers,
    evidence,
    perFile,
    stats: { files: scans.length, lines: totalLines, signalHits, antiHits }
  };
}
function compactEvidence(hits) {
  return hits.slice(0, 20).map(function(h) {
    return "- [" + h.layer + "] " + h.ruleId + " @L" + h.line + " w" + h.weight;
  }).join("\n");
}
export {
  SMELL_RULE_VERSION,
  compactEvidence,
  computeScore,
  scanSmellFiles,
  tierOf
};
