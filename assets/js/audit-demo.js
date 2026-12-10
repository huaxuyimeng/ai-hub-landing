/* ============================================================
   AIHub 落地站 · 代码审查在线体验
   - 本地先跑精简规则即时预览
   - 「正式分析 / 导出报告」→ POST /api/audit（确定性 + 可选 LLM）
   - 下载四类 PDF 报告 ZIP（建议保存到桌面）
   ============================================================ */
(function () {
  "use strict";

  var DEFAULTS = {
    localApi: "http://127.0.0.1:8791",
    prodApi: "https://ai-hub-landing.vercel.app",
    storeKeyKey: "aihub.audit.apikey",
    storeKeyModel: "aihub.audit.model",
    defaultModel: "deepseek-chat",
  };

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
    { id: "AUB-SEC-001", cat: "security", sev: "P0", re: /\$queryRawUnsafe\s*\(|query\s*\(\s*[`'"].*\$\{|SELECT\s+.*'\s*\+/i, title: "疑似字符串拼 SQL", why: "注入面：用户输入进入查询字符串。", fix: "参数化查询 / ORM。" },
    { id: "AUB-SEC-002", cat: "security", sev: "P0", re: /\beval\s*\(|new\s+Function\s*\(/, title: "动态代码执行", why: "任意代码执行入口。", fix: "删除 eval。" },
    { id: "AUB-SEC-008", cat: "security", sev: "P0", re: /(sk-[a-zA-Z0-9]{10,}|API_SECRET\s*=\s*["'][^"']+["'])/, title: "硬编码密钥", why: "密钥进入仓库即泄露。", fix: "移入环境变量。" },
    { id: "AUB-SEC-010", cat: "security", sev: "P1", re: /process\.env\.[A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD)/, title: "敏感 env 直读", why: "密钥应经统一解析入口。", fix: "走 key-resolver。" },
    { id: "AUB-AUTHZ-101", cat: "authz", sev: "P1", re: /findUnique\(\s*\{\s*where:\s*\{\s*id:\s*(req\.|params\.|input\.)/i, title: "按 ID 直取缺归属校验", why: "越权风险。", fix: "where 强制注入 userId。" },
    { id: "AUB-BOUND-ANY", cat: "boundary", sev: "P2", re: /:\s*any\b|as any\b/, title: "any 逃逸类型边界", why: "破坏类型契约。", fix: "补齐 zod。" },
    { id: "AUB-ARCH-PRISMA", cat: "architecture", sev: "P1", re: /new\s+PrismaClient\s*\(/, title: "直接 new PrismaClient", why: "绕过用户隔离封装。", fix: "createUserPrisma(ctx)。" },
    { id: "AUB-TXN-101", cat: "txn", sev: "P2", re: /findFirst[\s\S]{0,120}update\(|\.create\([\s\S]{0,160}\.create\(/, title: "读后写 / 双写无事务", why: "并发不一致风险。", fix: "transaction。" }
  ];

  var SAMPLES = {
    vulnApi: {
      label: "多维缺陷示例（安全/越权）",
      filename: "sample-inject.ts",
      code: "import { PrismaClient } from '@prisma/client';\nconst prisma = new PrismaClient();\n\nexport async function GET(req: any) {\n  const key = process.env.OPENAI_API_KEY;\n  const id = req.query.id;\n  const user = await prisma.user.findUnique({ where: { id } });\n  const rows = await prisma.$queryRawUnsafe(`SELECT * FROM orders WHERE user_id = '${id}'`);\n  return Response.json({ user, rows, key });\n}\n"
    },
    aiLanding: {
      label: "AI 味落地页（高浓度）",
      filename: "SlopLanding.html",
      code: "<!DOCTYPE html>\n<html>\n<head>\n<style>\n.hero-title {\n  background: linear-gradient(to right, #7c3aed, #ec4899);\n  -webkit-background-clip: text;\n  color: transparent;\n  backdrop-filter: blur(12px);\n}\n</style>\n</head>\n<body>\n<section class=\"hero\">\n  <h1 class=\"hero-title\">🚀 革命性的一站式 AI 平台</h1>\n  <p>赋能数字化转型，打造极致体验</p>\n</section>\n<section class=\"features\">...</section>\n<a class=\"cta\">立即开始</a>\n<script>\nfunction handleClick() { /* TODO: implement */ doSomething(); }\n</script>\n</body>\n</html>\n"
    },
    injectBucket: {
      label: "注入 + 泄露全家桶",
      filename: "sample-inject-full.ts",
      code: "const API_SECRET = \"sk-demo-1234567890abcdef\";\nconst key = process.env.OPENAI_API_KEY;\n\nexport async function search(q: string) {\n  return prisma.$queryRawUnsafe(`SELECT * FROM \"User\" WHERE name = '${q}'`);\n}\n\nexport function plugin(code: string) {\n  return eval(code);\n}\n\nexport function audit(req: { headers: Record<string, string> }) {\n  console.log(\"token =\", req.headers[\"authorization\"]);\n}\n"
    },
    humanish: {
      label: "偏人类工程代码（含反信号）",
      filename: "listRankings.ts",
      code: "import { createUserPrisma } from '@/server/context';\n\n/** 别动这段：上游 WBI 签名对时钟敏感 */\nexport async function listRankings(ctx: SessionCtx) {\n  const db = createUserPrisma(ctx);\n  // FIXME: Pareto 前沿缓存失效策略下周再收\n  return db.modelScore.findMany({\n    where: { userId: ctx.userId, deletedAt: null },\n    orderBy: { score: 'desc' },\n  });\n}\n"
    }
  };

  var lastZip = null;
  var currentFilename = "sample-inject.ts";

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
      hits.push({ id: rule.id, layer: rule.layer, dim: rule.dim, title: rule.title, why: rule.why, weight: rule.w });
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
        { label: "视觉样式", score: 0, hits: 0 },
        { label: "文案注释", score: 0, hits: 0 },
        { label: "命名结构", score: 0, hits: 0 }
      ];
    }
    return { score: score, R: R, tier: tierOf(score), hits: hits, dimensions: dimList };
  }

  function scanAudit(code) {
    var findings = [];
    AUDIT_RULES.forEach(function (rule) {
      if (!rule.re.test(code)) return;
      findings.push({ id: rule.id, cat: rule.cat, sev: rule.sev, title: rule.title, why: rule.why, fix: rule.fix, source: "规则" });
    });
    var byCat = { security: 0, authz: 0, txn: 0, boundary: 0, architecture: 0 };
    findings.forEach(function (f) { byCat[f.cat] = (byCat[f.cat] || 0) + 1; });
    return { findings: findings, byCat: byCat, total: findings.length };
  }

  function localAnalyze(code) {
    return {
      smell: scanSmell(code || ""),
      audit: scanAudit(code || ""),
      lines: (code || "").split(/\r?\n/).length,
      chars: (code || "").length,
      score: null,
      llm: null,
      meta: { mode: "local-preview" }
    };
  }

  function el(id) { return document.getElementById(id); }

  function isLocalhost() {
    var h = location.hostname;
    return !h || h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0";
  }

  function apiBase() {
    try {
      var q = new URLSearchParams(location.search).get("api");
      if (q) return String(q).replace(/\/+$/, "");
    } catch (e) {}
    if (window.AIHUB_AUDIT_API) return String(window.AIHUB_AUDIT_API).replace(/\/+$/, "");
    return isLocalhost() ? DEFAULTS.localApi : DEFAULTS.prodApi;
  }

  function getKey() {
    try { return localStorage.getItem(DEFAULTS.storeKeyKey) || ""; } catch (e) { return ""; }
  }
  function setKey(v) {
    try { localStorage.setItem(DEFAULTS.storeKeyKey, v || ""); } catch (e) {}
  }
  function getModel() {
    try { return localStorage.getItem(DEFAULTS.storeKeyModel) || DEFAULTS.defaultModel; } catch (e) { return DEFAULTS.defaultModel; }
  }
  function setModel(v) {
    try { localStorage.setItem(DEFAULTS.storeKeyModel, v || DEFAULTS.defaultModel); } catch (e) {}
  }

  function setStatus(text, state) {
    var s = el("audit-demo-status");
    if (!s) return;
    s.textContent = text || "";
    if (state) s.setAttribute("data-state", state);
    else s.removeAttribute("data-state");
  }

  function render(result) {
    var scoreEl = el("audit-demo-score");
    var tierEl = el("audit-demo-tier");
    var dimsEl = el("audit-demo-dims");
    var smellEl = el("audit-demo-smell-hits");
    var auditEl = el("audit-demo-audit-hits");
    var metaEl = el("audit-demo-meta");
    var gradeEl = el("audit-demo-grade");
    if (!scoreEl) return;

    var smell = result.smell;
    var audit = result.audit;
    scoreEl.textContent = String(smell.score);
    scoreEl.dataset.tone = smell.tier.tone;
    tierEl.textContent = smell.tier.label;
    tierEl.dataset.tone = smell.tier.tone;

    var modeLabel = result.meta && result.meta.mode === "deterministic+llm"
      ? "确定性 + LLM 辅助"
      : result.meta && result.meta.mode === "deterministic"
        ? "确定性规则"
        : "本地即时预览";
    var scoreLine = result.score
      ? " · 质量分 " + result.score.quality + "（" + result.score.grade + "）"
      : "";
    metaEl.textContent =
      (result.lines || result.meta && result.meta.lines || "—") + " 行 · " +
      (result.chars || result.meta && result.meta.chars || "—") + " 字符 · R=" + smell.R +
      " · 多维发现 " + audit.total + " 条 · " + modeLabel + scoreLine;

    if (gradeEl) {
      if (result.score) {
        gradeEl.hidden = false;
        gradeEl.textContent = "确定性评分 " + result.score.grade + " · " + result.score.quality;
      } else {
        gradeEl.hidden = true;
      }
    }

    dimsEl.innerHTML = smell.dimensions.map(function (d) {
      return '<div class="audit-dim">' +
        '<div class="audit-dim__head"><span>' + d.label + '</span><strong>' + d.score + '</strong></div>' +
        '<div class="audit-dim__bar"><i style="width:' + d.score + '%"></i></div></div>';
    }).join("");

    smellEl.innerHTML = smell.hits.length
      ? smell.hits.map(function (h) {
          return '<li><span class="pill">' + h.layer + '</span> <strong>' + h.title +
            '</strong><span class="muted"> · ' + h.why + '</span></li>';
        }).join("")
      : '<li class="muted">未命中 AI 参与度信号。</li>';

    auditEl.innerHTML = audit.findings.length
      ? audit.findings.map(function (f) {
          return '<li><span class="pill pill--' + String(f.sev || "p2").toLowerCase() + '">' + (f.sev || "") + '</span> ' +
            '<span class="pill">' + (f.cat || "") + '</span> <strong>' + f.title + '</strong>' +
            '<div class="muted">' + (f.why || "") + (f.fix ? " → " + f.fix : "") + "</div></li>";
        }).join("")
      : '<li class="muted">未命中缺陷规则。可切换「多维缺陷示例」或「注入全家桶」。</li>';

    var catEl = el("audit-demo-cats");
    if (catEl) {
      var cats = audit.byCat || {};
      catEl.innerHTML = ["security", "authz", "txn", "boundary", "architecture"].map(function (k) {
        var label = { security: "安全", authz: "越权", txn: "事务", boundary: "边界", architecture: "架构" }[k];
        return '<span class="audit-cat"><em>' + label + "</em><strong>" + (cats[k] || 0) + "</strong></span>";
      }).join("");
    }

    var llmEl = el("audit-demo-llm");
    if (llmEl) {
      if (result.llm && result.llm.reasoning) {
        llmEl.hidden = false;
        llmEl.textContent = (result.llm.mock ? "【未启用 LLM】" : "【LLM 复核】") + " " + result.llm.reasoning;
      } else {
        llmEl.hidden = true;
        llmEl.textContent = "";
      }
    }

    var dl = el("audit-demo-download");
    if (dl) dl.disabled = !lastZip;
  }

  function runLocal() {
    var input = el("audit-demo-input");
    if (!input) return;
    lastZip = null;
    render(localAnalyze(input.value));
    setStatus("本地即时预览（未请求 API）", "idle");
  }

  function downloadZip() {
    if (!lastZip || !lastZip.base64) return;
    var bin = atob(lastZip.base64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var blob = new Blob([bytes], { type: "application/zip" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = lastZip.name || "AIHub代码审查报告.zip";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1200);
    setStatus("报告包已开始下载，请保存到桌面文件夹", "ok");
  }

  function showKeyModal(onSave) {
    var old = document.getElementById("audit-key-modal");
    if (old) old.remove();
    var wrap = document.createElement("div");
    wrap.id = "audit-key-modal";
    wrap.className = "audit-modal";
    wrap.innerHTML =
      '<div class="audit-modal__card" role="dialog" aria-modal="true">' +
      "<h3>配置 DeepSeek API Key（LLM 辅助）</h3>" +
      '<p class="muted">Key 仅存本机 localStorage，经 HTTPS 发往审查 API。也可跳过，仅跑确定性规则。</p>' +
      '<label>API Key<input id="audit-key-input" type="password" placeholder="sk-..." autocomplete="off" /></label>' +
      '<label>模型<select id="audit-model-input">' +
      '<option value="deepseek-chat">DeepSeek V3</option>' +
      '<option value="deepseek-reasoner">DeepSeek R1</option>' +
      "</select></label>" +
      '<div class="audit-demo__actions">' +
      '<button type="button" class="btn btn--primary" id="audit-key-save">保存并继续</button>' +
      '<button type="button" class="btn btn--secondary" id="audit-key-skip">跳过 LLM</button>' +
      "</div></div>";
    document.body.appendChild(wrap);
    var keyInput = document.getElementById("audit-key-input");
    var modelInput = document.getElementById("audit-model-input");
    keyInput.value = getKey();
    modelInput.value = getModel();
    document.getElementById("audit-key-save").onclick = function () {
      setKey(keyInput.value.trim());
      setModel(modelInput.value);
      wrap.remove();
      onSave(true);
    };
    document.getElementById("audit-key-skip").onclick = function () {
      wrap.remove();
      onSave(false);
    };
  }

  function runApi(useLlm) {
    var input = el("audit-demo-input");
    var runBtn = el("audit-demo-run-api");
    if (!input || !input.value.trim()) {
      setStatus("请先粘贴代码或选择官方样本", "err");
      return;
    }
    if (runBtn) runBtn.disabled = true;
    setStatus(useLlm ? "正在请求 API（确定性 + LLM）…" : "正在请求 API（仅确定性规则）…", "busy");

    var payload = {
      code: input.value,
      filename: currentFilename || "snippet.ts",
      model: getModel(),
      llm: !!useLlm,
      writeDesktop: isLocalhost()
    };
    if (useLlm) payload.apiKey = getKey();

    fetch(apiBase() + "/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": getKey() || "" },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json().then(function (j) { return { ok: res.ok, j: j }; }); })
      .then(function (pack) {
        if (!pack.ok || !pack.j.ok) throw new Error((pack.j && pack.j.error) || "审查失败");
        var r = pack.j.result;
        lastZip = pack.j.zip || null;
        render({
          smell: r.smell,
          audit: r.audit,
          score: r.score,
          llm: r.llm,
          meta: r.meta,
          lines: r.meta && r.meta.lines,
          chars: r.meta && r.meta.chars
        });
        var desk = pack.j.desktop;
        var msg = "分析完成 · 四类报告已就绪";
        if (desk && desk.dir) msg += " · 已写入桌面：" + desk.dir;
        else if (lastZip) msg += " · 可下载 ZIP 到桌面";
        if (lastZip && lastZip.pdfError) msg += "（PDF 字体受限，包内含 Markdown）";
        setStatus(msg, "ok");
        if (lastZip && !desk) downloadZip();
      })
      .catch(function (err) {
        setStatus("API 不可用：" + (err.message || err) + "。已回退本地预览。", "err");
        runLocal();
      })
      .finally(function () {
        if (runBtn) runBtn.disabled = false;
      });
  }

  function startOfficial() {
    var wantLlm = el("audit-demo-llm-toggle");
    var useLlm = !wantLlm || wantLlm.checked;
    if (useLlm && !getKey()) {
      showKeyModal(function (withKey) {
        runApi(!!withKey && !!getKey());
      });
      return;
    }
    runApi(useLlm);
  }

  function bind() {
    var root = el("audit-demo");
    if (!root) return;
    var input = el("audit-demo-input");
    var runLocalBtn = el("audit-demo-run");
    var runApiBtn = el("audit-demo-run-api");
    var dlBtn = el("audit-demo-download");
    var sampleWrap = el("audit-demo-samples");
    var sampleButtons = [];

    function setActiveSample(activeKey) {
      sampleButtons.forEach(function (item) {
        item.btn.classList.toggle("is-active", item.key === activeKey);
      });
    }

    if (runLocalBtn) runLocalBtn.addEventListener("click", runLocal);
    if (runApiBtn) runApiBtn.addEventListener("click", startOfficial);
    if (dlBtn) dlBtn.addEventListener("click", downloadZip);
    if (input) {
      input.addEventListener("keydown", function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") startOfficial();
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
          currentFilename = SAMPLES[key].filename;
          setActiveSample(key);
          runLocal();
        });
        sampleWrap.appendChild(btn);
        sampleButtons.push({ key: key, btn: btn });
      });
    }
    if (input && !input.value.trim()) {
      input.value = SAMPLES.vulnApi.code;
      currentFilename = SAMPLES.vulnApi.filename;
      setActiveSample("vulnApi");
    }
    runLocal();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();

  window.AIHubAuditDemo = { analyze: localAnalyze, samples: SAMPLES, runLocal: runLocal, runApi: startOfficial };
})();
