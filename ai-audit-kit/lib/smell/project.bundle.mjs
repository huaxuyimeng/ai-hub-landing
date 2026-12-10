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

// ai-audit-kit/lib/smell/project.ts
var PROJECT_RULE_VERSION = `project-2026-12-08.1 (${SMELL_RULE_VERSION})`;
var OWN_WEIGHT = 0.6;
var CONTEXT_WEIGHT = 0.4;
var LANG_OF = {
  ".html": "HTML/CSS",
  ".htm": "HTML/CSS",
  ".css": "HTML/CSS",
  ".scss": "HTML/CSS",
  ".less": "HTML/CSS",
  ".js": "JavaScript",
  ".jsx": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".java": "Java",
  ".kt": "Kotlin",
  ".py": "Python",
  ".go": "Go",
  ".rs": "Rust",
  ".rb": "Ruby",
  ".php": "PHP",
  ".cs": "C#",
  ".c": "C/C++",
  ".h": "C/C++",
  ".cpp": "C/C++",
  ".hpp": "C/C++",
  ".swift": "Swift",
  ".vue": "Vue",
  ".svelte": "Svelte"
};
var ENTRY_RE = /(?:public\s+static\s+void\s+main\s*\(|static\s+void\s+Main\s*\(|if\s*\(\s*__name__\s*==\s*["']__main__["']|func\s+main\s*\(\s*\))/;
function extOf2(rel) {
  const i = rel.lastIndexOf(".");
  return i === -1 ? "" : rel.slice(i).toLowerCase();
}
function dirOf(rel) {
  const i = rel.lastIndexOf("/");
  return i === -1 ? "" : rel.slice(0, i);
}
function langOf(rel) {
  return LANG_OF[extOf2(rel)] ?? null;
}
function countOf(text, re) {
  return (text.match(re) || []).length;
}
function firstLineOf(code, re) {
  const idx = code.split("\n").findIndex((l) => re.test(l));
  return idx === -1 ? 1 : idx + 1;
}
function hit(ruleId, layer, title, weight, file, line, snippet, note) {
  return { ruleId, layer, title, kind: "signal", weight, file, line, snippet: snippet.slice(0, 160), note };
}
function groupParts(files) {
  const rootIndex = files.find((f) => !f.rel.includes("/") && /^index\.html?$/i.test(f.rel));
  const rootReadme = files.find((f) => !f.rel.includes("/") && /^readme(\.md|\.txt)?$/i.test(f.rel));
  const parts = [];
  if (rootIndex) parts.push({ kind: "index", name: `\u7D22\u5F15\u5BFC\u822A\u9875 \xB7 ${rootIndex.rel}`, files: [rootIndex] });
  if (rootReadme) parts.push({ kind: "readme", name: `README \xB7 ${rootReadme.rel}`, files: [rootReadme] });
  const rest = files.filter((f) => f !== rootIndex && f !== rootReadme);
  const anchors = /* @__PURE__ */ new Set();
  for (const f of rest) {
    const d = dirOf(f.rel);
    if (/\.html?$/i.test(f.rel) || ENTRY_RE.test(f.code)) anchors.add(d);
  }
  const unitOf = (rel) => {
    let d = dirOf(rel);
    while (d) {
      if (anchors.has(d)) return d;
      d = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : "";
    }
    return dirOf(rel).split("/")[0] || "(\u6839\u76EE\u5F55)";
  };
  const byUnit = /* @__PURE__ */ new Map();
  for (const f of rest) {
    const unit = unitOf(f.rel);
    const list = byUnit.get(unit);
    if (list) list.push(f);
    else byUnit.set(unit, [f]);
  }
  for (const [unit, group] of [...byUnit.entries()].sort((a, b) => a[0].localeCompare(b[0], "zh-CN"))) {
    const hasHtml = group.some((f) => /\.html?$/i.test(f.rel));
    if (hasHtml || group.length === 1) {
      parts.push({ kind: "code", name: `\u9879\u76EE \xB7 ${unit === "(\u6839\u76EE\u5F55)" ? "\u6839\u76EE\u5F55\u6587\u4EF6" : unit}`, files: group });
      continue;
    }
    const entries = group.filter((f) => ENTRY_RE.test(f.code));
    const others = group.filter((f) => !entries.includes(f));
    for (const e of entries) parts.push({ kind: "code", name: `\u9879\u76EE \xB7 ${e.rel}`, files: [e] });
    if (others.length) parts.push({ kind: "code", name: `\u9879\u76EE \xB7 ${unit}`, files: others });
  }
  return parts;
}
function indexHits(part) {
  const f = part.files[0];
  const code = f.code;
  const hits = [];
  const add = (id, layer, title, weight, re, note) => {
    hits.push(hit(id, layer, title, weight, f.rel, firstLineOf(code, re), (code.split("\n")[firstLineOf(code, re) - 1] || "").trim(), note));
  };
  if (/class=["'][^"']*hero/i.test(code) && /<h1[\s>]/.test(code)) {
    add("idx-hero", "T3", "Hero \u533A\uFF08\u6807\u7B7E + \u5927\u6807\u9898 + \u8BF4\u660E\uFF09", 10, /class=["'][^"']*hero/i, "\u4F5C\u54C1\u96C6\u843D\u5730\u9875\u7684\u5F00\u573A\u4E09\u4EF6\u5957\uFF1A\u7709\u6807\u6807\u7B7E + \u5927\u6807\u9898 + \u4E00\u53E5\u8BDD\u8BF4\u660E\u3002");
  }
  const statBlocks = countOf(code, /<strong>\s*[\d.]+%?\s*<\/strong>/g);
  if (statBlocks >= 3) {
    add("idx-stats", "T1", `\u7EDF\u8BA1\u6570\u5B57\u5757\uFF08${statBlocks} \u7EC4\uFF09`, 10, /<strong>\s*[\d.]+%?\s*<\/strong>/, "\u300C5 \u9879\u76EE / 3 \u8BED\u8A00 / 100% \u53EF\u72EC\u7ACB\u8FD0\u884C\u300D\u5F0F\u81EA\u8BC4\u6570\u5B57 \u2014\u2014 \u6A21\u677F\u5316\u4F5C\u54C1\u96C6\u7684\u56FA\u5B9A\u4FEE\u8F9E\u3002");
  }
  const cards = countOf(code, /class=["'][^"']*\bcard\b/gi);
  if (cards >= 3 && /grid-template-columns|display\s*:\s*grid/.test(code)) {
    add("idx-card-grid", "T3", `\u5361\u7247\u7F51\u683C\uFF08${cards} \u5F20\u5361\u7247\uFF09`, 12, /class=["'][^"']*\bcard\b/i, "\u7EDF\u4E00\u5361\u7247\u7F51\u683C\u662F AI \u843D\u5730\u9875\u7684\u9ED8\u8BA4\u9AA8\u67B6\u3002");
  }
  const uniformParts = ["card-icon", "card-type", "card-tags", "card-link"].filter((c) => countOf(code, new RegExp(c, "g")) >= 3);
  if (uniformParts.length >= 3) {
    add("idx-card-uniform", "T3", `\u5361\u7247\u7ED3\u6784\u5B8C\u5168\u540C\u6784\uFF08${uniformParts.join(" / ")}\uFF09`, 12, /card-icon/, "\u6BCF\u5F20\u5361\u7247\u90FD\u662F\u56FE\u6807 + \u7C7B\u578B\u6807\u7B7E + \u6807\u9898 + \u63CF\u8FF0 + \u6807\u7B7E + \u94FE\u63A5\uFF0C\u5B57\u6BB5\u4E00\u4E2A\u4E0D\u5DEE\u3002");
  }
  if (countOf(code, /class=["'][^"']*(?:card-type|tag|badge)\b/gi) >= 3) {
    add("idx-lang-tags", "T2", "\u8BED\u8A00/\u7C7B\u578B\u6807\u7B7E\u6210\u7EC4\u51FA\u73B0", 7, /card-type/, "\u6BCF\u5F20\u5361\u7247\u90FD\u6302\u8BED\u8A00\u6807\u7B7E \u2014\u2014 \u5C55\u793A\u578B\u4F5C\u54C1\u96C6\u7684\u5206\u7C7B\u4FEE\u8F9E\u3002");
  }
  const accents = new Set((code.match(/data-accent=["']([a-z]+)["']/gi) || []).map((s) => s.toLowerCase()));
  if (accents.size >= 3) {
    add("idx-accent-per-item", "T1", `\u6BCF\u9879\u4E00\u4E2A accent \u8272\uFF08${accents.size} \u79CD\uFF09`, 10, /data-accent=/, "\u6309\u8BED\u8A00\u5206\u914D\u4E3B\u9898\u8272 \u2014\u2014 \u6A21\u677F\u5316\u89C6\u89C9\u7CFB\u7EDF\u7684\u5178\u578B\u505A\u6CD5\u3002");
  }
  const media = countOf(code, /@media[^{]*\(/g);
  if (media >= 2) {
    add("idx-responsive", "T1", `\u54CD\u5E94\u5F0F\u65AD\u70B9\uFF08${media} \u5904\uFF09`, 7, /@media/, "\u4E00\u6B21\u6027\u628A\u684C\u9762/\u5E73\u677F/\u624B\u673A\u4E09\u6863\u65AD\u70B9\u914D\u9F50\u3002");
  }
  if (/background-clip\s*:\s*text|-webkit-background-clip\s*:\s*text/.test(code) && /gradient/.test(code)) {
    add("idx-gradient-text", "T1", "\u6E10\u53D8\u6587\u5B57\u6807\u9898", 10, /background-clip\s*:\s*text/, "background-clip: text + \u6E10\u53D8 \u2014\u2014 AI \u524D\u7AEF\u6700\u7231\u7684\u6807\u9898\u5904\u7406\u3002");
  }
  if (countOf(code, /:hover[^{]*\{[^}]*(?:box-shadow|transform)/g) >= 2) {
    add("idx-hover-elevate", "T1", "\u60AC\u6D6E\u9634\u5F71/\u4F4D\u79FB\u52A8\u6548", 9, /:hover[^{]*\{[^}]*(?:box-shadow|transform)/, "\u6BCF\u5F20\u5361\u7247\u90FD\u914D\u540C\u6B3E\u60AC\u6D6E\u53CD\u9988\u3002");
  }
  if (/\.card::before|\.card:before|border-top\s*:\s*\d+px\s+solid\s+var\(--accent/.test(code)) {
    add("idx-card-topbar", "T1", "\u5361\u7247\u9876\u90E8\u5F69\u6761", 9, /\.card::before|\.card:before/, "\u7528\u4F2A\u5143\u7D20\u7ED9\u6BCF\u5F20\u5361\u7247\u52A0\u9876\u90E8\u5F69\u6761 \u2014\u2014 \u6A21\u677F\u5316\u5361\u7247\u7684\u6807\u51C6\u88C5\u9970\u3002");
  }
  const relLinks = code.match(/href=["'](?!https?:|#|mailto:)([^"']+)["']/g) || [];
  if (relLinks.length >= 3) {
    add("idx-links-projects", "T3", `\u5361\u7247\u76F4\u94FE\u5404\u9879\u76EE\uFF08${relLinks.length} \u4E2A\u76F8\u5BF9\u94FE\u63A5\uFF09`, 10, /href=["'](?!https?:|#|mailto:)/, "\u7D22\u5F15\u9875\u628A\u6BCF\u4E2A\u9879\u76EE\u90FD\u6302\u6210\u5361\u7247\u94FE\u63A5 \u2014\u2014 \u6253\u5305\u4EA4\u4ED8\u5305\u7684\u5BFC\u822A\u5F62\u6001\u3002");
  }
  if (countOf(code, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) >= 3) {
    add("idx-emoji-icons", "T2", "emoji \u5F53\u5361\u7247\u56FE\u6807", 7, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, "\u7528 emoji \u5145\u5F53\u56FE\u6807\u4F4D \u2014\u2014 \u751F\u6210\u578B\u9875\u9762\u7684\u7701\u4E8B\u505A\u6CD5\u3002");
  }
  return hits;
}
function readmeHits(part, ctx) {
  const f = part.files[0];
  const code = f.code;
  const hits = [];
  const add = (id, layer, title, weight, re, note) => {
    hits.push(hit(id, layer, title, weight, f.rel, firstLineOf(code, re), (code.split("\n")[firstLineOf(code, re) - 1] || "").trim(), note));
  };
  const tree = countOf(code, /[├└│]──/g);
  if (tree >= 3) {
    add("rm-tree", "T3", `\u76EE\u5F55\u7ED3\u6784\u6811\uFF08${tree} \u4E2A\u8282\u70B9\uFF09`, 22, /[├└│]──/, "README \u5148\u753B\u4E00\u68F5\u5B8C\u6574\u7684\u76EE\u5F55\u6811 \u2014\u2014 \u751F\u6210\u578B\u8BF4\u660E\u6587\u6863\u7684\u5F00\u573A\u4E60\u60EF\u3002");
  }
  if (/\|[^\n]*(?:运行|打开|命令|方式)[^\n]*\|/.test(code) && /\|[\s-]*\|/.test(code)) {
    add("rm-run-table", "T3", "\u8FD0\u884C\u65B9\u5F0F\u8868\u683C", 22, /\|[^\n]*(?:运行|打开|命令|方式)[^\n]*\|/, "\u628A\u6BCF\u4E2A\u9879\u76EE\u7684\u6253\u5F00\u65B9\u5F0F\u6392\u6210\u8868\u683C \u2014\u2014 \u6A21\u677F\u5316\u4EA4\u4ED8\u8BF4\u660E\u3002");
  }
  const listItems = countOf(code, /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—–-]/gm);
  if (listItems >= 3) {
    add("rm-project-list", "T3", `\u9879\u76EE\u7B80\u4ECB\u5217\u8868\uFF08${listItems} \u6761\uFF09`, 19, /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—–-]/m, "\u6BCF\u4E2A\u9879\u76EE\u4E00\u53E5\u8BDD\u8BF4\u660E\uFF0C\u683C\u5F0F\u5B8C\u5168\u4E00\u81F4\u3002");
    add("rm-one-line-desc", "T2", "\u4E00\u53E5\u8BDD\u7B80\u4ECB\u53E5\u5F0F\u7EDF\u4E00", 14, /^\s*[-*]\s+\*\*[^*]+\*\*\s*[—–-]/m, "\u300C**\u540D\u79F0** \u2014 \u4E00\u53E5\u8BDD\u8BF4\u660E\u300D\u7684\u7EDF\u4E00\u53E5\u5F0F\u3002");
  }
  const h2 = countOf(code, /^##\s+.+/gm);
  if (/^#\s+.+/m.test(code) && h2 >= 3) {
    add("rm-template-headings", "T2", `\u6A21\u677F\u5316\u6807\u9898\u5E8F\u5217\uFF081 \u4E2A H1 + ${h2} \u4E2A H2\uFF09`, 14, /^##\s+.+/m, "\u76EE\u5F55\u7ED3\u6784 / \u8FD0\u884C\u65B9\u5F0F / \u9879\u76EE\u7B80\u4ECB \u2014\u2014 \u6559\u79D1\u4E66\u5F0F\u8BF4\u660E\u6587\u6863\u9AA8\u67B6\u3002");
  }
  if (!ctx.meta.hasChangelog && !ctx.meta.hasContributing && !ctx.meta.hasLicense && !/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/.test(code)) {
    add("rm-no-repo-trace", "T3", "\u65E0\u7248\u672C\u8BB0\u5F55/\u8D21\u732E\u8BF4\u660E/\u5FBD\u7AE0", 16, /^#\s+/m, "\u771F\u5B9E\u4ED3\u5E93\u4F1A\u7559 CHANGELOG\u3001CONTRIBUTING\u3001CI \u5FBD\u7AE0\uFF1B\u8FD9\u4EFD\u53EA\u6709\u5C55\u793A\u8BF4\u660E\u3002");
  }
  if (/(?:互不依赖|可单独运行|独立运行|直接运行|双击打开|零依赖|无第三方依赖)/.test(code)) {
    add("rm-zero-dep-claim", "T2", "\u300C\u4E92\u4E0D\u4F9D\u8D56 / \u53EF\u5355\u72EC\u8FD0\u884C / \u53CC\u51FB\u6253\u5F00\u300D\u63AA\u8F9E", 14, /(?:互不依赖|可单独运行|独立运行|直接运行|双击打开|零依赖|无第三方依赖)/, "\u5F3A\u8C03\u96F6\u4F9D\u8D56\u53EF\u76F4\u63A5\u8FD0\u884C \u2014\u2014 \u6F14\u793A\u578B\u4EA4\u4ED8\u5305\u7684\u81EA\u6211\u8BF4\u660E\u3002");
  }
  if (!/(?:安装|依赖|环境要求|npm\s+i|pip\s+install|mvn|gradle|测试|Test)/.test(code)) {
    add("rm-no-usage-detail", "T3", "\u65E0\u5B89\u88C5/\u73AF\u5883/\u6D4B\u8BD5\u8BF4\u660E", 14, /^#\s+/m, "\u6CA1\u6709\u5B89\u88C5\u6B65\u9AA4\u3001\u73AF\u5883\u8981\u6C42\u4E0E\u6D4B\u8BD5\u8BF4\u660E \u2014\u2014 \u53EA\u8BB2\u600E\u4E48\u6253\u5F00\uFF0C\u4E0D\u8BB2\u600E\u4E48\u7EF4\u62A4\u3002");
  }
  if (!/img\.shields\.io|badge|build.*passing/i.test(code)) {
    add("rm-no-badges", "T2", "\u65E0\u6784\u5EFA/\u72B6\u6001\u5FBD\u7AE0", 14, /^#\s+/m, "\u6CA1\u6709 CI/\u8986\u76D6\u7387\u5FBD\u7AE0 \u2014\u2014 \u771F\u5B9E\u5DE5\u7A0B\u4ED3\u5E93\u7684\u5E38\u89C1\u95E8\u9762\u3002");
  }
  return hits;
}
function codePartHits(part, ctx) {
  const hits = [];
  const joined = part.files.map((f) => f.code).join("\n");
  const first = part.files[0];
  const entryFile = part.files.find((f) => ENTRY_RE.test(f.code));
  if (entryFile && part.files.length === 1) {
    hits.push(hit("code-standalone-entry", "T3", "\u5355\u6587\u4EF6\u53EF\u72EC\u7ACB\u8FD0\u884C\u5165\u53E3", 3, entryFile.rel, firstLineOf(entryFile.code, ENTRY_RE), "\u4E00\u4E2A\u6587\u4EF6\u5373\u4E00\u4E2A\u5B8C\u6574\u7A0B\u5E8F\uFF08\u5165\u53E3 + \u5168\u90E8\u5206\u5C42\uFF09\uFF0C\u771F\u5B9E\u5DE5\u7A0B\u6309\u5305/\u6A21\u5757\u62C6\u5206\u3002"));
  }
  const kit = ["Builder", "DTO", "Filter", "PageResult", "Statistics|\u7EDF\u8BA1", "banner|\u6A2A\u5E45", "\u6F14\u793A|demo"].filter((k) => new RegExp(k, "i").test(joined));
  if (kit.length >= 4) {
    hits.push(hit("code-trimmed-integration", "T3", `\u7CBE\u7B80\u6574\u5408\u7248\uFF08\u4FDD\u7559 ${kit.length} \u7C7B\u9AA8\u67B6\uFF09`, 2, first.rel, 1, "", `\u628A\u5B8C\u6574\u7248\u538B\u7F29\u6210\u5355\u6587\u4EF6\u65F6\uFF0C${kit.join(" / ")} \u8FD9\u4E9B"\u5C55\u793A\u7528"\u9AA8\u67B6\u88AB\u6574\u4F53\u4FDD\u7559\u4E0B\u6765\u3002`));
  }
  const isWeb = part.files.some((f) => /\.(html?|jsx?|tsx?|vue|svelte)$/i.test(f.rel));
  if (isWeb) {
    const hasStorage = /localStorage|sessionStorage/.test(joined);
    const crud = ["add|create|insert|\u65B0\u589E", "delete|remove|\u5220\u9664", "toggle|update|edit|\u4FEE\u6539"].filter((k) => new RegExp(`(?:function\\s+\\w*)?(?:${k})`, "i").test(joined)).length;
    if (hasStorage && crud >= 2) {
      hits.push(hit("web-localstorage-crud", "T3", "localStorage \u6301\u4E45\u5316 + \u5B8C\u6574\u589E\u5220\u6539\u67E5", 18, first.rel, firstLineOf(joined, /localStorage|sessionStorage/), "", "\u5355\u9875\u5E94\u7528\u628A\u72B6\u6001\u6574\u4E2A\u585E\u8FDB localStorage\uFF0C\u5E76\u914D\u9F50\u589E\u5220\u6539\u67E5 \u2014\u2014 \u6F14\u793A\u578B Web \u9879\u76EE\u7684\u6807\u51C6\u5F62\u6001\u3002"));
    }
    if (/(?:无任何第三方依赖|无第三方依赖|纯原生|零依赖)/.test(joined) || !/^\s*import\s/m.test(joined) && !/<script[^>]+src=["']https?:/i.test(joined)) {
      hits.push(hit("web-zero-dep-single-page", "T3", "\u5355\u9875\u96F6\u4F9D\u8D56\uFF08\u65E0\u6784\u5EFA/\u65E0\u6846\u67B6/\u65E0 CDN\uFF09", 14, first.rel, 1, "", "\u4E0D\u5F15\u4EFB\u4F55\u7B2C\u4E09\u65B9\u5E93\u3001\u4E0D\u8D70\u6784\u5EFA\u5DE5\u5177 \u2014\u2014 \u4E00\u6B21\u751F\u6210\u5373\u53EF\u53CC\u51FB\u8FD0\u884C\u7684\u5F62\u6001\u3002"));
    }
    const features = ["\u7B5B\u9009|filter", "\u641C\u7D22|search", "\u7EDF\u8BA1|stat", "\u6E32\u67D3|render", "\u6392\u5E8F|sort"].filter((k) => new RegExp(k, "i").test(joined)).length;
    if (features >= 4) {
      hits.push(hit("web-full-feature-coverage", "T3", `\u529F\u80FD\u8986\u76D6"\u521A\u521A\u597D"\uFF08${features} \u7C7B\u529F\u80FD\u9F50\u5907\uFF09`, 15, first.rel, 1, "", "\u7B5B\u9009 + \u641C\u7D22 + \u7EDF\u8BA1 + \u6E32\u67D3 + \u6392\u5E8F\u4E00\u6B21\u6027\u914D\u9F50 \u2014\u2014 \u6F14\u793A\u9879\u76EE\u7684\u529F\u80FD\u6E05\u5355\u5F0F\u8986\u76D6\u3002"));
    }
    if (/(?:示例任务|示例数据|演示数据|放几条|默认数据|seed)/i.test(joined)) {
      hits.push(hit("web-demo-seed", "T3", "\u5185\u7F6E\u793A\u4F8B\u6570\u636E", 13, first.rel, firstLineOf(joined, /(?:示例任务|示例数据|演示数据|放几条|默认数据|seed)/i), "", "\u9996\u6B21\u6253\u5F00\u81EA\u52A8\u585E\u5165\u793A\u4F8B\u6570\u636E \u2014\u2014 \u6F14\u793A\u578B\u5E94\u7528\u7684\u542F\u52A8\u65B9\u5F0F\u3002"));
    }
    const sections = countOf(joined, /^\s*\/\/\s*-{3,}/gm);
    if (sections >= 5) {
      hits.push(hit("web-section-comments", "T2", `\u6CE8\u91CA\u5206\u533A\u89C4\u6574\uFF08${sections} \u4E2A\u5206\u533A\uFF09`, 11, first.rel, firstLineOf(joined, /^\s*\/\/\s*-{3,}/m), "", "\u7528\u7EDF\u4E00\u5206\u9694\u7EBF\u628A\u6587\u4EF6\u5207\u6210\u5E38\u91CF/\u72B6\u6001/DOM/\u5DE5\u5177/\u5B58\u50A8/\u6E32\u67D3/\u64CD\u4F5C/\u4E8B\u4EF6/\u521D\u59CB\u5316 \u2014\u2014 \u4E00\u6B21\u6027\u751F\u6210\u7684\u6392\u7248\u4E60\u60EF\u3002"));
    }
    const tpl = ["stat", "card", "tag", "filter", "btn"].filter((k) => countOf(joined, new RegExp(`class=["'][^"']*\\b${k}\\b`, "gi")) >= 2).length;
    if (tpl >= 3) {
      hits.push(hit("web-uniform-template", "T3", `\u4E0E\u7D22\u5F15\u9875\u540C\u4E00\u5957\u89C6\u89C9\u6A21\u677F\uFF08${tpl} \u7C7B\u540C\u6784\u6837\u5F0F\uFF09`, 14, first.rel, 1, "", "\u7EDF\u8BA1\u5757/\u5361\u7247/\u6807\u7B7E/\u7B5B\u9009\u6309\u94AE\u4E0E\u7D22\u5F15\u9875\u540C\u6784 \u2014\u2014 \u5168\u7AD9\u51FA\u81EA\u540C\u4E00\u5957\u6A21\u677F\u3002"));
    }
    if (!ctx.meta.hasBuildConfig && !ctx.meta.hasTests) {
      hits.push(hit("web-no-build-test", "T3", "\u65E0\u6784\u5EFA\u914D\u7F6E\u4E0E\u6D4B\u8BD5", 10, first.rel, 1, "", "\u6CA1\u6709\u6784\u5EFA\u811A\u672C\u3001lint \u4E0E\u6D4B\u8BD5 \u2014\u2014 \u4EA4\u4ED8\u5373\u6210\u54C1\uFF0C\u4F46\u6CA1\u6709\u5DE5\u7A0B\u5316\u7EF4\u62A4\u8DEF\u5F84\u3002"));
    }
  }
  return hits;
}
function orgHits(ctx) {
  const hits = [];
  const file = "(\u9879\u76EE\u7ED3\u6784)";
  const add = (id, title, weight, note) => {
    hits.push(hit(id, "T3", title, weight, file, 1, note, note));
  };
  if (ctx.indexPart) add("org-index-page", "\u6839\u7EA7\u7D22\u5F15\u5BFC\u822A\u9875", 14, "\u9879\u76EE\u6839\u76EE\u5F55\u653E\u4E00\u4E2A\u628A\u6240\u6709\u9879\u76EE\u6302\u6210\u5361\u7247\u7684\u7D22\u5F15\u9875 \u2014\u2014 \u6253\u5305\u4EA4\u4ED8\u5305\u7684\u5165\u53E3\u3002");
  if (ctx.readmePart) add("org-readme", "\u6839\u7EA7 README \u8BF4\u660E\u6587\u6863", 8, "\u6839\u76EE\u5F55\u914D\u4E00\u4EFD\u8BF4\u660E\u6587\u6863\u3002");
  if (ctx.languages.length >= 3) add("org-multi-language", `\u591A\u8BED\u8A00\u8986\u76D6\uFF08${ctx.languages.length} \u79CD\uFF09`, 14, `\u4E00\u4E2A\u5305\u91CC\u540C\u65F6\u88C5 ${ctx.languages.join(" / ")} \u2014\u2014 \u5C55\u793A\u578B\u4F5C\u54C1\u96C6\u7684\u5178\u578B\u7EC4\u5408\u3002`);
  if (ctx.codeParts.length >= 3) add("org-multi-project", `\u591A\u4E2A\u72EC\u7ACB\u9879\u76EE\uFF08${ctx.codeParts.length} \u4E2A\uFF09`, 12, "\u4E92\u4E0D\u4F9D\u8D56\u7684\u591A\u4E2A\u5C0F\u9879\u76EE\u5E76\u5217\u6446\u653E\u3002");
  if (!ctx.meta.hasDepManifest && !ctx.meta.hasBuildConfig) add("org-zero-dep", "\u65E0\u4F9D\u8D56\u6E05\u5355\u4E0E\u6784\u5EFA\u914D\u7F6E", 14, '\u6CA1\u6709 package.json / pom.xml / \u6784\u5EFA\u811A\u672C \u2014\u2014 \u5168\u90E8\u9760"\u76F4\u63A5\u6253\u5F00/\u76F4\u63A5\u7F16\u8BD1"\u3002');
  if (!ctx.meta.hasTests) add("org-no-tests", "\u65E0\u6D4B\u8BD5", 12, "\u6CA1\u6709\u4EFB\u4F55\u6D4B\u8BD5\u6587\u4EF6\u6216\u6D4B\u8BD5\u76EE\u5F55\u3002");
  if (!ctx.meta.hasCi) add("org-no-ci", "\u65E0 CI \u914D\u7F6E", 8, "\u6CA1\u6709\u6301\u7EED\u96C6\u6210\u6D41\u6C34\u7EBF\u3002");
  if (!ctx.meta.hasChangelog && !ctx.meta.hasContributing && !ctx.meta.hasGit) {
    add("org-no-history", "\u65E0\u7248\u672C\u5386\u53F2\u4E0E\u534F\u4F5C\u75D5\u8FF9", 12, "\u6CA1\u6709 CHANGELOG / CONTRIBUTING / git \u5386\u53F2 \u2014\u2014 \u4E00\u6B21\u6027\u4EA4\u4ED8\uFF0C\u6CA1\u6709\u6F14\u8FDB\u8FC7\u7A0B\u3002");
  }
  const runHints = ctx.files.some((f) => /(?:双击|javac|java\s+\w+|直接运行|打开方式|运行方式)/.test(f.code));
  if (runHints) add("org-run-instructions", "\u6BCF\u4E2A\u9879\u76EE\u90FD\u7ED9\u4E86\u8FD0\u884C\u65B9\u5F0F", 10, "\u7D22\u5F15\u9875\u4E0E README \u90FD\u4EA4\u4EE3\u4E86\u600E\u4E48\u6253\u5F00/\u600E\u4E48\u7F16\u8BD1\u8FD0\u884C\u3002");
  if (ctx.codeParts.length > 0 && ctx.codeParts.every((p) => p.files.length <= 2)) {
    add("org-small-projects", "\u5168\u90E8\u9879\u76EE\u90FD\u662F\u5355\u6587\u4EF6\u6216\u4E24\u6587\u4EF6", 12, "\u6BCF\u4E2A\u9879\u76EE\u90FD\u538B\u5230\u4E00\u4E24\u4E2A\u6587\u4EF6 \u2014\u2014 \u4FBF\u4E8E\u5C55\u793A\uFF0C\u4E0D\u662F\u5DE5\u7A0B\u62C6\u5206\u3002");
  }
  if (ctx.indexPart && countOf(ctx.indexPart.files[0].code, /class=["'][^"']*\bcard\b/gi) >= 3) {
    add("org-uniform-cards", "\u7EDF\u4E00\u7684\u9879\u76EE\u5361\u7247/\u6807\u7B7E/\u94FE\u63A5", 14, "\u6240\u6709\u9879\u76EE\u7528\u540C\u4E00\u5F20\u5361\u7247\u6A21\u677F\u5448\u73B0\uFF08\u56FE\u6807 + \u6807\u7B7E + \u6807\u9898 + \u63CF\u8FF0 + \u94FE\u63A5\uFF09\u3002");
  }
  return hits;
}
function strengthOf(n) {
  return n >= 6 ? "\u5F3A" : n >= 3 ? "\u4E2D" : "\u5F31";
}
function evidenceOf(hits, limit = 5) {
  return hits.slice(0, limit).map((h) => `${h.title} @${h.file}${h.line > 1 ? `:L${h.line}` : ""}`);
}
function buildPipeline(ctx, parts, humanTraces) {
  const index = parts.find((p) => p.kind === "index");
  const readme = parts.find((p) => p.kind === "readme");
  const org = parts.find((p) => p.kind === "organization");
  const codeParts = parts.filter((p) => p.kind === "code");
  const types = /* @__PURE__ */ new Set();
  const codeOf = (rel) => ctx.files.find((f) => f.rel === rel)?.code ?? "";
  for (const p of codeParts) {
    const joined = p.files.map(codeOf).join("\n");
    if (/localStorage|sessionStorage|addEventListener/.test(joined)) types.add("\u4EA4\u4E92\u5E94\u7528");
    else if (/game|roguelike|游戏|战斗|地图/i.test(joined)) types.add("\u63A7\u5236\u53F0\u6E38\u620F");
    else if (ENTRY_RE.test(joined)) types.add("\u63A7\u5236\u53F0\u7A0B\u5E8F");
    else if (/\.html?$/i.test(joined)) types.add("\u9759\u6001\u5C55\u793A\u9875");
  }
  const styleHits = parts.flatMap(
    (p) => p.hits.filter(
      (h) => ["ai-section-banner-comment", "ai-emoji-output", "ai-emoji-density", "ai-console-decoration", "ai-demo-runner", "web-section-comments", "idx-emoji-icons", "code-trimmed-integration"].includes(h.ruleId)
    )
  );
  const orgSignals = org?.hits.length ?? 0;
  const steps = [
    {
      step: 1,
      name: "\u6574\u4F53\u7EC4\u7EC7\u5F62\u6001",
      question: '\u8FD9\u662F\u4E0D\u662F\u4E00\u4E2A"\u6253\u5305\u597D\u7684\u4F5C\u54C1\u96C6\u6A21\u677F"\uFF0C\u800C\u4E0D\u662F\u81EA\u7136\u957F\u51FA\u6765\u7684\u771F\u5B9E\u4ED3\u5E93\uFF1F',
      strength: strengthOf(orgSignals),
      verdict: orgSignals >= 6 ? `\u662F\uFF1A\u7D22\u5F15\u9875 + README + ${ctx.languages.length} \u79CD\u8BED\u8A00 + ${codeParts.length} \u4E2A\u72EC\u7ACB\u9879\u76EE + \u96F6\u4F9D\u8D56\u5355\u6587\u4EF6 + \u65E0\u6784\u5EFA/\u6D4B\u8BD5/\u7248\u672C\u5386\u53F2 \u2014\u2014 \u6574\u4F53\u662F\u4E00\u4E2A\u6253\u5305\u597D\u7684\u4F5C\u54C1\u96C6\u4EA4\u4ED8\u5305\u3002` : orgSignals >= 3 ? "\u90E8\u5206\u5177\u5907\u6253\u5305\u5F62\u6001\uFF0C\u4F46\u7D22\u5F15/\u8BF4\u660E/\u591A\u8BED\u8A00\u7EC4\u5408\u4E0D\u5B8C\u6574\u3002" : "\u4E0D\u50CF\u4F5C\u54C1\u96C6\u6253\u5305\u5F62\u6001\uFF0C\u66F4\u50CF\u666E\u901A\u5DE5\u7A0B\u4ED3\u5E93\u3002",
      evidence: evidenceOf(org?.hits ?? [])
    },
    {
      step: 2,
      name: "\u7D22\u5F15\u9875",
      question: "\u7D22\u5F15\u9875\u662F\u4E0D\u662F AI \u843D\u5730\u9875\u6A21\u677F\uFF1F",
      strength: strengthOf(index?.hits.length ?? 0),
      verdict: index ? index.hits.length >= 6 ? "\u662F\uFF1AHero + \u7EDF\u8BA1\u6570\u5B57 + \u5361\u7247\u7F51\u683C + \u8BED\u8A00\u6807\u7B7E + \u6BCF\u9879 accent \u8272 + \u54CD\u5E94\u5F0F\u65AD\u70B9 + \u6E10\u53D8\u6587\u5B57 + \u60AC\u6D6E\u9634\u5F71\uFF0C\u7ED3\u6784\u5B8C\u6574\u5BF9\u79F0\uFF0C\u662F\u5178\u578B AI \u843D\u5730\u9875\u6A21\u677F\u3002" : "\u7D22\u5F15\u9875\u5177\u5907\u90E8\u5206\u6A21\u677F\u7279\u5F81\uFF0C\u4F46\u7ED3\u6784\u4E0D\u7B97\u5B8C\u6574\u3002" : "\u6CA1\u6709\u7D22\u5F15\u9875\uFF0C\u65E0\u6CD5\u5224\u65AD\u3002",
      evidence: evidenceOf(index?.hits ?? [])
    },
    {
      step: 3,
      name: "README",
      question: "README \u662F\u4E0D\u662F\u6A21\u677F\u5316\u8BF4\u660E\u6587\u6863\uFF1F",
      strength: strengthOf(readme?.hits.length ?? 0),
      verdict: readme ? readme.hits.length >= 6 ? "\u662F\uFF1A\u76EE\u5F55\u7ED3\u6784\u6811 + \u8FD0\u884C\u65B9\u5F0F\u8868\u683C + \u4E00\u53E5\u8BDD\u9879\u76EE\u7B80\u4ECB\uFF0C\u5B8C\u6574\u6E05\u695A\uFF0C\u4F46\u7F3A\u5C11\u771F\u5B9E\u4ED3\u5E93\u7684\u5386\u53F2\u3001issue\u3001\u8D21\u732E\u4E0E\u7248\u672C\u8BB0\u5F55\u3002" : "README \u6709\u6A21\u677F\u5316\u75D5\u8FF9\uFF0C\u4F46\u5185\u5BB9\u8F83\u8584\u3002" : "\u6CA1\u6709 README\uFF0C\u65E0\u6CD5\u5224\u65AD\u3002",
      evidence: evidenceOf(readme?.hits ?? [])
    },
    {
      step: 4,
      name: "\u9879\u76EE\u7EC4\u5408",
      question: '\u9879\u76EE\u7EC4\u5408\u662F\u4E0D\u662F\u6309"\u5C55\u793A\u80FD\u529B"\u6279\u91CF\u6311\u9009\u7684\uFF1F',
      strength: strengthOf(types.size + (ctx.languages.length >= 3 ? 2 : 0)),
      verdict: types.size >= 3 && ctx.languages.length >= 3 ? `\u662F\uFF1A${ctx.languages.join(" / ")} \u8986\u76D6${[...types].join("\u3001")}\uFF0C\u5168\u90E8\u5355\u6587\u4EF6\u6216\u5C0F\u9879\u76EE\u3001\u96F6\u4F9D\u8D56\u3001\u53EF\u76F4\u63A5\u8FD0\u884C \u2014\u2014 \u660E\u663E\u6309"\u5C55\u793A\u591A\u8BED\u8A00\u80FD\u529B"\u6279\u91CF\u6311\u9009\u3002` : "\u9879\u76EE\u7EC4\u5408\u6709\u4E00\u5B9A\u8986\u76D6\u9762\uFF0C\u4F46\u4E0D\u50CF\u523B\u610F\u51D1\u9F50\u80FD\u529B\u77E9\u9635\u3002",
      evidence: [`\u8BED\u8A00\uFF1A${ctx.languages.join(" / ") || "\u2014"}`, `\u9879\u76EE\u7C7B\u578B\uFF1A${[...types].join("\u3001") || "\u2014"}`, `\u72EC\u7ACB\u9879\u76EE ${codeParts.length} \u4E2A`]
    },
    {
      step: 5,
      name: "\u4EE3\u7801\u98CE\u683C",
      question: "\u4EE3\u7801\u662F\u4E0D\u662F\u540C\u4E00\u5957 AI \u6A21\u677F\u98CE\u683C\u6279\u91CF\u4EA7\u51FA\uFF1F",
      strength: strengthOf(styleHits.length),
      verdict: styleHits.length >= 6 ? "\u662F\uFF1A\u6CE8\u91CA\u5206\u533A\u6A2A\u5E45\u3001emoji \u65E5\u5FD7/\u56FE\u6807\u3001ASCII \u5206\u9694\u7EBF\u3001\u6F14\u793A\u4E3B\u6D41\u7A0B\u5728\u5404\u9879\u76EE\u91CC\u540C\u6784\u51FA\u73B0 \u2014\u2014 \u540C\u4E00\u5957 AI \u6A21\u677F\u98CE\u683C\u6279\u91CF\u4EA7\u51FA\u3002" : styleHits.length >= 3 ? "\u90E8\u5206\u9879\u76EE\u5448\u73B0\u540C\u4E00\u5957\u6A21\u677F\u98CE\u683C\u3002" : "\u672A\u89C1\u660E\u663E\u7684\u8DE8\u9879\u76EE\u7EDF\u4E00\u6A21\u677F\u98CE\u683C\u3002",
      evidence: evidenceOf(styleHits, 6)
    },
    {
      step: 6,
      name: "\u771F\u5B9E\u5DE5\u7A0B\u75D5\u8FF9",
      question: "\u8FD9\u662F\u6F14\u793A\u4F5C\u54C1\u96C6\uFF0C\u8FD8\u662F\u771F\u5B9E\u5DE5\u7A0B\u9879\u76EE\uFF1F",
      strength: strengthOf((org?.hits ?? []).filter((h) => ["org-zero-dep", "org-no-tests", "org-no-ci", "org-no-history", "org-small-projects"].includes(h.ruleId)).length * 2),
      verdict: !ctx.meta.hasDepManifest && !ctx.meta.hasTests ? "\u66F4\u50CF\u6F14\u793A\u578B\u4F5C\u54C1\u96C6\uFF1A\u6CA1\u6709\u5305\u540D\u4E0E\u591A\u6587\u4EF6\u5206\u5C42\u3001\u6CA1\u6709\u6784\u5EFA\u5DE5\u5177/\u6D4B\u8BD5/\u914D\u7F6E/\u7248\u672C\u5386\u53F2\uFF0C\u9879\u76EE\u91CC\u662F\u793A\u4F8B\u6570\u636E\u4E0E\u6F14\u793A\u6D41\u7A0B\u3002" : "\u5177\u5907\u4E00\u5B9A\u5DE5\u7A0B\u5316\u75D5\u8FF9\uFF08\u4F9D\u8D56\u6E05\u5355/\u6D4B\u8BD5/\u6784\u5EFA\u914D\u7F6E\uFF09\uFF0C\u66F4\u50CF\u771F\u5B9E\u5DE5\u7A0B\u9879\u76EE\u3002",
      evidence: evidenceOf((org?.hits ?? []).filter((h) => ["org-zero-dep", "org-no-tests", "org-no-ci", "org-no-history", "org-small-projects"].includes(h.ruleId)))
    },
    {
      step: 7,
      name: "\u4EBA\u5DE5\u75D5\u8FF9",
      question: "\u4EBA\u5DE5\u53C2\u4E0E\u5230\u4E86\u4EC0\u4E48\u7A0B\u5EA6\uFF1F",
      strength: humanTraces.length >= 3 ? "\u4E2D" : "\u5F31",
      verdict: humanTraces.length > 0 ? `\u53EF\u80FD\u7684\u4EBA\u5DE5\u53C2\u4E0E\uFF1A${humanTraces.slice(0, 4).join("\u3001")} \u2014\u2014 \u5C5E\u4E8E\u5728 AI \u4EA7\u51FA\u57FA\u7840\u4E0A\u7684\u6574\u5408\u4E0E\u88C1\u526A\uFF0C\u800C\u4E0D\u662F\u4ECE\u96F6\u624B\u5199\u3002` : "\u672A\u68C0\u51FA\u660E\u663E\u4EBA\u5DE5\u75D5\u8FF9\u3002",
      evidence: humanTraces.slice(0, 5)
    }
  ];
  return steps;
}
function analyzeProject(name, files, meta = {}) {
  const resolvedMeta = {
    ...meta,
    // 调用方没探测时，从文件列表兜底判断有没有测试
    hasTests: meta.hasTests ?? files.some((f) => /(?:^|\/)(?:tests?|__tests__|spec)\//i.test(f.rel) || /\.(?:test|spec)\.[jt]sx?$|Test\.java$/i.test(f.rel))
  };
  const rawParts = groupParts(files);
  const languages = [...new Set(files.map((f) => langOf(f.rel)).filter((l) => !!l))].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const ctx = {
    files,
    meta: resolvedMeta,
    languages,
    codeParts: rawParts.filter((p) => p.kind === "code"),
    indexPart: rawParts.find((p) => p.kind === "index"),
    readmePart: rawParts.find((p) => p.kind === "readme"),
    allRels: new Set(files.map((f) => f.rel))
  };
  const orgRuleHits = orgHits(ctx);
  const orgScore = computeScore(orgRuleHits, false);
  const parts = rawParts.map((rp, i) => {
    const base = scanSmellFiles(rp.files.map((f) => ({ filename: f.rel, code: f.code })));
    const own = rp.kind === "index" ? indexHits(rp) : rp.kind === "readme" ? readmeHits(rp, ctx) : codePartHits(rp, ctx);
    const hits = [...base.evidence, ...own];
    const t0 = hits.some((h) => h.layer === "T0");
    const own_ = computeScore(hits, t0);
    const score2 = Math.round((OWN_WEIGHT * own_.score + CONTEXT_WEIGHT * orgScore.score) * 10) / 10;
    const tier2 = tierOf(score2, t0);
    return {
      id: `part-${i}`,
      name: rp.name,
      kind: rp.kind,
      files: rp.files.map((f) => f.rel),
      lines: rp.files.reduce((n, f) => n + f.code.split("\n").length, 0),
      ownScore: own_.score,
      score: score2,
      R: own_.R,
      tier: tier2.tier,
      tierLabel: tier2.tierLabel,
      tierEmoji: tier2.tierEmoji,
      basis: hits.slice(0, 4).map((h) => h.title),
      hits
    };
  });
  parts.push({
    id: "part-organization",
    name: "\u6574\u4F53\u7EC4\u7EC7\u4E0E\u6253\u5305\u65B9\u5F0F",
    kind: "organization",
    files: [],
    lines: 0,
    ownScore: orgScore.score,
    score: orgScore.score,
    R: orgScore.R,
    tier: orgScore.tier,
    tierLabel: orgScore.tierLabel,
    tierEmoji: orgScore.tierEmoji,
    basis: orgRuleHits.slice(0, 4).map((h) => h.title),
    hits: orgRuleHits
  });
  const score = Math.round(parts.reduce((n, p) => n + p.score, 0) / parts.length);
  const tier = tierOf(score, parts.some((p) => p.tier === "t0-certain"));
  const humanTraces = [];
  if (ctx.indexPart) {
    const hrefs = [...ctx.indexPart.files[0].code.matchAll(/href=["'](?!https?:|#|mailto:)([^"']+)["']/g)].map((m) => m[1]);
    const dead = hrefs.filter((h) => !ctx.allRels.has(h) && ![...ctx.allRels].some((r) => r.startsWith(h.replace(/\/$/, "") + "/")));
    if (dead.length > 0) humanTraces.push(`\u7D22\u5F15\u9875\u6709 ${dead.length} \u4E2A\u94FE\u63A5\u6307\u5411\u4E0D\u5B58\u5728\u7684\u6587\u4EF6\uFF08${dead.slice(0, 2).join("\u3001")}\uFF09\u2014\u2014 \u76EE\u5F55\u88C1\u526A/\u9879\u76EE\u6311\u9009\u7684\u75D5\u8FF9`);
  }
  if (/[\u4e00-\u9fa5]/.test(files.map((f) => f.code).join(""))) humanTraces.push("\u4E2D\u6587\u547D\u540D\u4E0E\u6587\u6848\uFF08\u7D22\u5F15\u9875/README/\u9879\u76EE\u6807\u9898\uFF09");
  if (ctx.codeParts.length >= 3) humanTraces.push(`\u76EE\u5F55\u4E0E\u8DEF\u5F84\u6574\u7406\uFF08${ctx.codeParts.length} \u4E2A\u9879\u76EE\u5206\u76EE\u5F55\u6446\u653E\uFF09`);
  if (parts.some((p) => p.hits.some((h) => h.ruleId === "code-trimmed-integration"))) humanTraces.push("\u628A\u957F\u4EE3\u7801\u538B\u7F29\u6210\u7CBE\u7B80\u6574\u5408\u7248");
  for (const h of parts.flatMap((p) => p.hits).filter((h2) => h2.kind === "anti").slice(0, 3)) {
    humanTraces.push(`${h.title} @${h.file}:L${h.line}`);
  }
  const pipeline = buildPipeline(ctx, parts, humanTraces);
  const evidence = parts.flatMap((p) => p.hits).sort((a, b) => b.weight - a.weight).slice(0, 30);
  const aiInvolvement = Math.max(0, Math.min(99, score - 2));
  const conclusion = score >= 95 ? "\u9AD8\u5EA6\u7591\u4F3C AI \u4E3B\u5BFC\u751F\u6210\uFF0C\u4EBA\u5DE5\u53EF\u80FD\u53EA\u505A\u4E86\u9879\u76EE\u6311\u9009\u3001\u8DEF\u5F84\u6574\u7406\u3001\u5C11\u91CF\u547D\u540D\u548C\u5185\u5BB9\u88C1\u526A\u3002" : score >= 90 ? "\u9AD8\u5EA6\u7591\u4F3C AI \u4E3B\u5BFC\u751F\u6210\uFF0C\u4EBA\u5DE5\u505A\u4E86\u90E8\u5206\u6574\u5408\u4E0E\u6DA6\u8272\u3002" : score >= 80 ? "AI \u4E3B\u5BFC\uFF0C\u5939\u6742\u660E\u663E\u7684\u4EBA\u5DE5\u6539\u52A8\u3002" : score >= 55 ? "AI \u8F85\u52A9\u75D5\u8FF9\u660E\u663E\uFF0C\u4EBA\u5DE5\u6539\u52A8\u8F83\u591A\u3002" : "\u66F4\u50CF\u4EBA\u5DE5\u4E3B\u5BFC\uFF0CAI \u53C2\u4E0E\u6709\u9650\u3002";
  const high = parts.filter((p) => p.score >= 90);
  const oneLiner = high.length >= 4 ? `\u8FD9\u4E0D\u662F"\u67D0\u4E00\u6BB5\u4EE3\u7801\u50CF AI"\uFF0C\u800C\u662F\u4ECE${high.slice(0, 4).map((p) => p.name).join("\u3001")}\u5230\u591A\u8BED\u8A00\u9879\u76EE\u4EE3\u7801\uFF0C\u6574\u4F53\u90FD\u5448\u73B0\u540C\u4E00\u5957 AI \u4F5C\u54C1\u96C6\u6A21\u677F\u98CE\u683C\uFF0C\u6240\u4EE5\u6574\u4F53\u5206\u6570\u6BD4\u5355\u4E2A\u9879\u76EE\u66F4\u9AD8\u3002` : `\u7EFC\u5408\u7591\u4F3C\u5EA6 ${score}/100\uFF1A${high.length} \u4E2A\u90E8\u4EF6\u8FDB\u5165\u9AD8\u7591\u4F3C\u533A\u95F4\uFF0C${parts.length - high.length} \u4E2A\u90E8\u4EF6\u76F8\u5BF9\u8F83\u5F31\u3002`;
  return {
    name,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    ruleVersion: PROJECT_RULE_VERSION,
    stats: {
      files: files.length,
      lines: files.reduce((n, f) => n + f.code.split("\n").length, 0),
      languages,
      projects: ctx.codeParts.length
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
    oneLiner
  };
}
export {
  PROJECT_RULE_VERSION,
  analyzeProject
};
