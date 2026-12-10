/* ============================================================
   AIHub 落地站 · 代码审查 / AI 参与度 在线体验（纯前端，零依赖）
   口径对齐 AIHub 主仓 smell/audit 的「可解释分层」，公开体验为精简规则集：
   - AI 参与度：T1~T5 信号加权 → 0~100 疑似度 + 四档
   - 多维检测：安全 / 越权 / 边界 / 架构 四类规则命中示意
   正式引擎在主应用 /audit（确定性六轮 + 可选 LLM 复核）。
   ============================================================ */
(function () {
  "use strict";

  var SMELL_RULES = [
    { id: "ai-gradient-text", layer: "T1", dim: "视觉样式", w: 8, re: /(bg-clip-text|background-clip\s*:\s*text).*gradient|gradient.*(bg-clip-text|background-clip)/i, title: "渐变文字标题", why: "落地页 AI 生成常见标题处理。" },
    { id: "ai-glass", layer: "T1", dim: "视觉样式", w: 4, re: /backdrop-filter\s*:\s*blur|backdrop-blur/i, title: "毛玻璃装饰", why: "非弹层场景滥用 blur 是模型审美塌陷信号。" },
    { id: "ai-purple-gradient", layer: "T1", dim: "视觉样式", w: 6, re: /from-(?:purple|violet|indigo).*to-(?:pink|fuchsia|purple)|#7[cC]3[aA][eE][dD]|#8[bB]5[cC][fF]6/i, title: "紫粉渐变主题", why: "生成式 UI 高频配色簇。" },
    { id: "ai-emoji-decor", layer: "T2", dim: "文案注释", w: 5, re: /[🚀✨🎯💡🔥⭐️🌟]/u, title: "Emoji 装饰", why: "工程界面里用 emoji 当图标，常见于生成文案。" },
    { id: "ai-lorem", layer: "T2", dim: "文案注释", w: 7, re: /lorem ipsum|革命性的一站式|赋能数字化转型|打造极致体验/i, title: "空洞营销文案", why: "模板化 slogan，缺少业务约束。" },
    { id: "ai-comment-noise", layer: "T2", dim: "文案注释", w: 4, re: /\/\/\s*(TODO: implement|This function|Here we|We need to)/i, title: "模板注释", why: "解释性空注释密度偏高。" },
    { id: "ai-generic-name", layer: "T4", dim: "命名结构", w: 3, re: /\b(handleClick|doSomething|processData|myFunction|Component1)\b/, title: "泛化命名", why: "缺少领域语义的占位命名。" },
    { id: "ai-hero-cta-stack", layer: "T3", dim: "结构复合", w: 6, re: /hero[\s\S]{0,200}(features|pricing)[\s\S]{0,200}(cta|get started|立即开始)/i, title: "Hero→Features→CTA 节奏", why: "落地页同构节奏是项目级 AI 打包指纹。" },
    { id: "anti-domain-term", layer: "T5", dim: "人工痕迹", w: -5, re: /\b(tenantId|deletedAt|createUserPrisma|WBI|Pareto|tRPC)\b/, title: "领域术语（反信号）", why: "真实工程痕迹会压低 AI 疑似度。" },
    { id: "anti-fixme", layer: "T5", dim: "人工痕迹", w: -4, re: /FIXME|hack|别动这段|我也不知道为啥/, title: "人工留坑（反信号）", why: "玩笑/临时补丁更像人手。" }
  ];

  var AUDIT_RULES = [
    { id: "sec-env-key", cat: "security", sev: "P1", re: /process\.env\.[A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)/, title: "敏感 env 直读", why: "密钥应经统一解析入口，禁止组件内直接读 env。", fix: "走 key-resolver / 服务端封装。" },
    { id: "sec-sql", cat: "security", sev: "P0", re: /query\s*\(\s*[`'"].*\$\{|\+\s*req\.(body|query|params)/, title: "疑似字符串拼 SQL", why: "注入面：用户输入进入查询字符串。", fix: "参数化查询 / ORM。" },
    { id: "authz-id", cat: "authz", sev: "P1", re: /findUnique\(\s*\{\s*where:\s*\{\s*id:\s*(req\.|params\.|input\.)/i, title: "按 ID 直取缺归属校验", why: "越权风险：未绑定当前用户。", fix: "where 强制注入 userId。" },
    { id: "bound-any", cat: "boundary", sev: "P2", re: /:\s*any\b|as any\b/, title: "any 逃逸类型边界", why: "破坏端到端类型契约。", fix: "补齐 zod / 明确类型。" },
    { id: "arch-new-prisma", cat: "architecture", sev: "P1", re: /new\s+PrismaClient\s*\(/, title: "直接 new PrismaClient", why: "绕过用户隔离封装。", fix: "createUserPrisma(ctx)。" },
    { id: "txn-race", cat: "txn", sev: "P2", re: /findFirst[\s\S]{0,120}update\(|read[\s\S]{0,80}write/, title: "读后写无事务提示", why: "并发下可能丢更新。", fix: "transaction / 原子更新。" }
  ];

  var SAMPLES = {
    aiLanding: {
      label: "AI 味落地页（高浓度）",
      code:
        '<!DOCTYPE html>\n<html>\n<head>\n<style>\n.hero-title {\n  background: linear-gradient(to right, #7c3aed, #ec4899);\n  -webkit-background-clip: text;\n  color: transparent;\n  backdrop-filter: blur(12px);\n}\n</style>\n</head>\n<body>\n<section class="hero">\n  <h1 class="hero-title">🚀 革命性的一站式 AI 平台</h1>\n  <p>赋能数字化转型，打造极致体验</p>\n</section>\n<section class="features">...</section>\n<a class="cta">立即开始</a>\n<script>\nfunction handleClick() { /* TODO: implement */ doSomething(); }\n</script>\n</body>\n</html>\n'
    },
    vulnApi: {
      label: "多维缺陷示例（安全/越权）",
      code:
        "import { PrismaClient } from '@prisma/client';\nconst prisma = new PrismaClient();\n\nexport async function GET(req: any) {\n  const key = process.env.OPENAI_API_KEY;\n  const id = req.query.id;\n  const user = await prisma.user.findUnique({ where: { id } });\n  const rows = await prisma.$queryRawUnsafe(`SELECT * FROM orders WHERE user_id = '${id}'`);\n  return Response.json({ user, rows, key });\n}\n"
    },
    humanish: {
      label: "偏人类工程代码（含反信号）",
      code:
        "import { createUserPrisma } from '@/server/context';\n\n/** 别动这段：上游 WBI 签名对时钟敏感 */\nexport async function listRankings(ctx: SessionCtx) {\n  const db = createUserPrisma(ctx);\n  // FIXME: Pareto 前沿缓存失效策略下周再收\n  return db.modelScore.findMany({\n    where: { userId: ctx.userId, deletedAt: null },\n    orderBy: { score: 'desc' },\n  });\n}\n"
    }
  };

  function tierOf(score) {
    if (score < 25) return { id: "human", label: "人类主导", tone: "ok" };
    if (score < 55) return { id: "assisted", label: "有 AI 辅助痕迹", tone: "warn" };
    if (score < 80) return { id: "ai-led", label: "AI 主导", tone: "hot" };
    return { id: "ai-gen", label: "高浓度疑似 AI 生成", tone: "danger" };
  }

  function scanSmell(code) {
    var hits = [];
    var R = 0;
    SMELL_RULES.forEach(function (rule) {
      if (!rule.re.test(code)) return;
      hits.push({
        id: rule.id,
        layer: rule.layer,
        dim: rule.dim,
        title: rule.title,
        why: rule.why,
        weight: rule.w
      });
      R += rule.w;
    });
    if (R < 0) R = 0;
    var score = Math.round(100 * (1 - Math.exp(-R / 18)) * 10) / 10;
    var dims = {};
    hits.forEach(function (h) {
      if (!dims[h.dim]) dims[h.dim] = { label: h.dim, score: 0, n: 0 };
      dims[h.dim].score += Math.max(0, h.weight);
      dims[h.dim].n += 1;
    });
    var dimList = Object.keys(dims).map(function (k) {
      var d = dims[k];
      return { label: d.label, score: Math.min(100, Math.round(d.score * 8)), hits: d.n };
    });
    if (!dimList.length) {
      dimList = [
        { label: "视觉样式", score: 8, hits: 0 },
        { label: "文案注释", score: 10, hits: 0 },
        { label: "命名结构", score: 12, hits: 0 }
      ];
    }
    return { score: score, R: R, tier: tierOf(score), hits: hits, dimensions: dimList };
  }

  function scanAudit(code) {
    var findings = [];
    AUDIT_RULES.forEach(function (rule) {
      if (!rule.re.test(code)) return;
      findings.push({
        id: rule.id,
        cat: rule.cat,
        sev: rule.sev,
        title: rule.title,
        why: rule.why,
        fix: rule.fix
      });
    });
    var byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0 };
    findings.forEach(function (f) {
      byCat[f.cat] = (byCat[f.cat] || 0) + 1;
    });
    return { findings: findings, byCat: byCat, total: findings.length };
  }

  function analyze(code) {
    return {
      smell: scanSmell(code || ""),
      audit: scanAudit(code || ""),
      lines: (code || "").split(/\r?\n/).length,
      chars: (code || "").length
    };
  }

  function el(id) {
    return document.getElementById(id);
  }

  function render(result) {
    var scoreEl = el("audit-demo-score");
    var tierEl = el("audit-demo-tier");
    var dimsEl = el("audit-demo-dims");
    var smellEl = el("audit-demo-smell-hits");
    var auditEl = el("audit-demo-audit-hits");
    var metaEl = el("audit-demo-meta");
    if (!scoreEl) return;

    var smell = result.smell;
    var audit = result.audit;
    scoreEl.textContent = String(smell.score);
    scoreEl.dataset.tone = smell.tier.tone;
    tierEl.textContent = smell.tier.label;
    tierEl.dataset.tone = smell.tier.tone;
    metaEl.textContent =
      result.lines + " 行 · " + result.chars + " 字符 · 证据强度 R=" + smell.R +
      " · 多维发现 " + audit.total + " 条（公开体验规则集）";

    dimsEl.innerHTML = smell.dimensions
      .map(function (d) {
        return (
          '<div class="audit-dim">' +
          '<div class="audit-dim__head"><span>' + d.label + '</span><strong>' + d.score + '</strong></div>' +
          '<div class="audit-dim__bar"><i style="width:' + d.score + '%"></i></div>' +
          '</div>'
        );
      })
      .join("");

    smellEl.innerHTML = smell.hits.length
      ? smell.hits
          .map(function (h) {
            return (
              '<li><span class="pill">' + h.layer + '</span> <strong>' + h.title +
              '</strong><span class="muted"> · ' + h.why + '</span></li>'
            );
          })
          .join("")
      : '<li class="muted">未命中公开体验规则集中的 AI 参与度信号（正式结论以主应用引擎为准）。</li>';

    auditEl.innerHTML = audit.findings.length
      ? audit.findings
          .map(function (f) {
            return (
              '<li><span class="pill pill--' + f.sev.toLowerCase() + '">' + f.sev + '</span> ' +
              '<span class="pill">' + f.cat + '</span> <strong>' + f.title +
              '</strong><div class="muted">' + f.why + ' → ' + f.fix + '</div></li>'
            );
          })
          .join("")
      : '<li class="muted">未命中公开体验规则集中的缺陷规则。可切换「多维缺陷示例」样本再分析。</li>';

    var cats = audit.byCat;
    var catEl = el("audit-demo-cats");
    if (catEl) {
      catEl.innerHTML = ["security", "authz", "txn", "boundary", "architecture"]
        .map(function (k) {
          var label = { security: "安全", authz: "越权", txn: "事务", boundary: "边界", architecture: "架构" }[k];
          return '<span class="audit-cat"><em>' + label + "</em><strong>" + (cats[k] || 0) + "</strong></span>";
        })
        .join("");
    }
  }

  function run() {
    var input = el("audit-demo-input");
    if (!input) return;
    render(analyze(input.value));
  }

  function bind() {
    var root = el("audit-demo");
    if (!root) return;
    var input = el("audit-demo-input");
    var runBtn = el("audit-demo-run");
    var sampleWrap = el("audit-demo-samples");
    if (runBtn) runBtn.addEventListener("click", run);
    if (input) {
      input.addEventListener("keydown", function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
      });
    }
    var sampleButtons = [];
    function setActiveSample(activeKey) {
      sampleButtons.forEach(function (item) {
        item.btn.classList.toggle("is-active", item.key === activeKey);
      });
    }
    if (sampleWrap) {
      Object.keys(SAMPLES).forEach(function (key) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn--secondary btn--sm";
        btn.textContent = SAMPLES[key].label;
        btn.addEventListener("click", function () {
          input.value = SAMPLES[key].code;
          setActiveSample(key);
          run();
        });
        sampleWrap.appendChild(btn);
        sampleButtons.push({ key: key, btn: btn });
      });
    }
    if (input && !input.value.trim()) {
      input.value = SAMPLES.aiLanding.code;
      setActiveSample("aiLanding");
    }
    run();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }

  window.AIHubAuditDemo = { analyze: analyze, samples: SAMPLES, run: run };
})();
