/* ============================================================
   AIHub · 四套 Harness 在线体验
   H1 回归哨兵 / H2 AI鉴定官 / H3 安全官 / H4 评分官
   正式分析走 API（服务端内置 DeepSeek），导出四类 PDF
   ============================================================ */
(function () {
  "use strict";

  var DEFAULTS = {
    localApi: "http://127.0.0.1:8791",
    prodApi: "https://ai-hub-landing.vercel.app",
  };

  var lastZip = null;
  var currentFilename = "snippet.ts";

  function el(id) {
    return document.getElementById(id);
  }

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

  function setStatus(text, state) {
    var s = el("audit-demo-status");
    if (!s) return;
    s.textContent = text || "";
    if (state) s.setAttribute("data-state", state);
    else s.removeAttribute("data-state");
  }

  function setHarnessOpen(card, open) {
    if (!card) return;
    card.setAttribute("data-open", open ? "true" : "false");
    var btn = card.querySelector("[data-harness-toggle]");
    var body = card.querySelector("[data-harness-body]");
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (body) {
      if (open) body.removeAttribute("hidden");
      else body.setAttribute("hidden", "");
    }
  }

  function setHarnessCard(id, state, bodyHtml, summaryText) {
    var card = el(id);
    if (!card) return;
    card.setAttribute("data-state", state || "idle");
    var body = card.querySelector("[data-harness-body]");
    var summary = card.querySelector("[data-harness-summary]");
    if (body && bodyHtml != null) body.innerHTML = bodyHtml;
    if (summary && summaryText != null) summary.textContent = summaryText;
    // 分析完成后默认折叠，避免四块报告把页面拉很长
    if (state === "done" || state === "err" || state === "idle") setHarnessOpen(card, false);
    if (state === "busy") setHarnessOpen(card, false);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function findingsHtml(list, emptyText) {
    if (!list || !list.length) return '<p class="muted">' + esc(emptyText || "无命中") + "</p>";
    return (
      '<ul class="audit-hits">' +
      list
        .slice(0, 8)
        .map(function (f) {
          return (
            "<li><span class=\"pill pill--" +
            String(f.sev || f.layer || "p2").toLowerCase() +
            '">' +
            esc(f.sev || f.layer || "") +
            "</span> " +
            (f.verdict === "doubted" ? '<span class="pill">存疑</span> ' : "") +
            (f.source ? '<span class="pill">' + esc(f.source) + "</span> " : "") +
            "<strong>" +
            esc(f.title) +
            '</strong><div class="muted">' +
            esc(f.why || "") +
            "</div></li>"
          );
        })
        .join("") +
      (list.length > 8 ? '<li class="muted">…另有 ' + (list.length - 8) + " 条见 PDF</li>" : "") +
      "</ul>"
    );
  }

  function renderResult(result) {
    var H = result.harnesses || {};
    var sum = result.summary || {};
    var meta = result.meta || {};

    var scoreEl = el("audit-demo-score");
    var tierEl = el("audit-demo-tier");
    var gradeEl = el("audit-demo-grade");
    var metaEl = el("audit-demo-meta");
    if (scoreEl) {
      scoreEl.textContent = String(sum.smellScore != null ? sum.smellScore : H.smell && H.smell.score != null ? H.smell.score : "—");
      var tone = (sum.smellTier && sum.smellTier.tone) || (H.smell && H.smell.tier && H.smell.tier.tone) || "warn";
      scoreEl.dataset.tone = tone;
    }
    if (tierEl) {
      var label = (sum.smellTier && sum.smellTier.label) || (H.smell && H.smell.tier && H.smell.tier.label) || "—";
      tierEl.textContent = label;
      tierEl.dataset.tone = (sum.smellTier && sum.smellTier.tone) || (H.smell && H.smell.tier && H.smell.tier.tone) || "";
    }
    if (gradeEl) {
      gradeEl.hidden = false;
      gradeEl.textContent = "确定性评分 " + (sum.grade || H.score && H.score.grade || "—") + " · " + (sum.quality != null ? sum.quality : H.score && H.score.quality);
    }
    if (metaEl) {
      metaEl.textContent =
        (meta.lines || "—") +
        " 行 · " +
        (meta.chars || "—") +
        " 字符 · 四套 Harness + DeepSeek · 回归 " +
        (sum.regressionTotal != null ? sum.regressionTotal : "—") +
        " · 安全 " +
        (sum.securityTotal != null ? sum.securityTotal : "—");
    }

    // H1
    if (H.regression) {
      setHarnessCard(
        "harness-regression",
        "done",
        '<div class="audit-harness__meta">' +
          esc(H.regression.role.name) +
          " · 发现 " +
          H.regression.stats.total +
          " · " +
          (H.regression.llm.enabled ? "LLM 已审" : "LLM 失败") +
          (H.regression.llm.riskLevel ? " · 风险 " + esc(H.regression.llm.riskLevel) : "") +
          "</div>" +
          (H.regression.llm.summary ? '<p class="muted">' + esc(H.regression.llm.summary) + "</p>" : "") +
          findingsHtml(H.regression.findings, "回归哨兵未发现高危项"),
        "发现 " + H.regression.stats.total + (H.regression.llm.riskLevel ? " · " + H.regression.llm.riskLevel : ""),
      );
    }

    // H2
    if (H.smell) {
      var dimHtml = (H.smell.dimensions || [])
        .map(function (d) {
          return (
            '<div class="audit-dim"><div class="audit-dim__head"><span>' +
            esc(d.label) +
            "</span><strong>" +
            d.score +
            '</strong></div><div class="audit-dim__bar"><i style="width:' +
            d.score +
            '%"></i></div></div>'
          );
        })
        .join("");
      setHarnessCard(
        "harness-smell",
        "done",
        '<div class="audit-harness__meta">' +
          esc(H.smell.role.name) +
          " · 疑似度 " +
          H.smell.score +
          " · R=" +
          H.smell.R +
          " · " +
          (H.smell.llm.enabled ? "LLM 已审" : "LLM 失败") +
          "</div>" +
          (H.smell.llm.structureVerdict ? '<p class="muted">结构：' + esc(H.smell.llm.structureVerdict) + "</p>" : "") +
          (H.smell.llm.reasoning ? '<p class="muted">' + esc(H.smell.llm.reasoning).slice(0, 280) + "</p>" : "") +
          '<div class="audit-dims">' +
          dimHtml +
          "</div>" +
          findingsHtml(H.smell.findings, "未命中 AI 参与度规则信号"),
        H.smell.score + " · " + ((H.smell.tier && H.smell.tier.label) || ""),
      );
    }

    // H3
    if (H.security) {
      var cats = H.security.byCat || {};
      setHarnessCard(
        "harness-security",
        "done",
        '<div class="audit-harness__meta">' +
          esc(H.security.role.name) +
          " · 发现 " +
          H.security.stats.total +
          " · 安全 " +
          (cats.security || 0) +
          " / 越权 " +
          (cats.authz || 0) +
          " · " +
          (H.security.llm.enabled ? "LLM 已审" : "LLM 失败") +
          "</div>" +
          (H.security.llm.attackSurface ? '<p class="muted">攻击面：' + esc(H.security.llm.attackSurface) + "</p>" : "") +
          (H.security.llm.summary ? '<p class="muted">' + esc(H.security.llm.summary) + "</p>" : "") +
          findingsHtml(H.security.findings, "安全官未发现可利用问题"),
        "发现 " + H.security.stats.total,
      );
    }

    // H4
    if (H.score) {
      var d = H.score.dims || {};
      setHarnessCard(
        "harness-score",
        "done",
        '<div class="audit-harness__meta">' +
          esc(H.score.role.name) +
          " · " +
          H.score.quality +
          " 分（" +
          H.score.grade +
          "）· " +
          (H.score.llm.enabled ? "LLM 评语已出" : "LLM 失败") +
          "</div>" +
          '<div class="audit-cats">' +
          '<span class="audit-cat"><em>安全</em><strong>' +
          (d.security || 0) +
          "</strong></span>" +
          '<span class="audit-cat"><em>越权</em><strong>' +
          (d.authz || 0) +
          "</strong></span>" +
          '<span class="audit-cat"><em>架构</em><strong>' +
          (d.architecture || 0) +
          "</strong></span>" +
          '<span class="audit-cat"><em>边界</em><strong>' +
          (d.boundary || 0) +
          "</strong></span>" +
          '<span class="audit-cat"><em>人类痕迹</em><strong>' +
          (d.aiHuman || 0) +
          "</strong></span></div>" +
          (H.score.llm.narrative ? '<p class="muted">' + esc(H.score.llm.narrative) + "</p>" : ""),
        H.score.quality + " 分 · " + H.score.grade,
      );
    }

    var dl = el("audit-demo-download");
    if (dl) dl.disabled = !lastZip;
  }

  function markBusy() {
    ;["harness-regression", "harness-smell", "harness-security", "harness-score"].forEach(function (id) {
      setHarnessCard(id, "busy", '<p class="muted">Harness 执行中（规则 + DeepSeek）…</p>', "执行中…");
    });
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
    }, 1000);
    setStatus("四类 PDF 报告包已开始下载，请保存到桌面", "ok");
  }

  function runOfficial() {
    var input = el("audit-demo-input");
    var btn = el("audit-demo-run-api");
    if (!input || !input.value.trim()) {
      setStatus("请先粘贴待审查代码", "err");
      return;
    }
    // 防止误把整页脚本当样本
    if (input.value.length > 120000) {
      setStatus("代码过长（>120KB），请缩小后再审", "err");
      return;
    }
    if (btn) btn.disabled = true;
    lastZip = null;
    markBusy();
    setStatus("四套 Harness 并行执行中（回归哨兵 / AI鉴定官 / 安全官 / 评分官）…", "busy");

    fetch(apiBase() + "/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: input.value,
        filename: currentFilename || "snippet.ts",
        writeDesktop: isLocalhost(),
      }),
    })
      .then(function (res) {
        return res.json().then(function (j) {
          return { ok: res.ok, j: j };
        });
      })
      .then(function (pack) {
        if (!pack.ok || !pack.j.ok) throw new Error((pack.j && pack.j.error) || "审查失败");
        lastZip = pack.j.zip || null;
        renderResult(pack.j.result);
        var desk = pack.j.desktop;
        var msg = "四套 Harness 完成";
        if (desk && desk.dir) msg += " · 已写入桌面：" + desk.dir;
        else if (lastZip) msg += " · 可下载四类 PDF 报告包";
        if (lastZip && lastZip.pdfError) msg += "（PDF 受限，包内含 Markdown）";
        setStatus(msg, "ok");
        if (lastZip) downloadZip();
      })
      .catch(function (err) {
        setStatus("API 失败：" + (err.message || err) + "。本机可先跑 npm run audit:serve 或 npm run audit:desktop", "err");
        ;["harness-regression", "harness-smell", "harness-security", "harness-score"].forEach(function (id) {
          setHarnessCard(id, "err", '<p class="muted">未完成。请确认审查 API 已部署 / 本地 serve 已启动。</p>', "失败");
        });
      })
      .finally(function () {
        if (btn) btn.disabled = false;
      });
  }

  function bind() {
    var root = el("audit-demo");
    if (!root) return;
    var input = el("audit-demo-input");
    var runBtn = el("audit-demo-run-api");
    var dlBtn = el("audit-demo-download");
    if (runBtn) runBtn.addEventListener("click", runOfficial);
    if (dlBtn) dlBtn.addEventListener("click", downloadZip);
    if (input) {
      input.addEventListener("keydown", function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") runOfficial();
      });
      input.value = "";
      currentFilename = "snippet.ts";
    }
    // 手风琴：点击行展开/收起具体报告
    ;["harness-regression", "harness-smell", "harness-security", "harness-score"].forEach(function (id) {
      var card = el(id);
      if (!card) return;
      var btn = card.querySelector("[data-harness-toggle]");
      if (!btn) return;
      btn.addEventListener("click", function () {
        var open = card.getAttribute("data-open") === "true";
        setHarnessOpen(card, !open);
      });
    });
    setStatus("粘贴代码后点击正式分析：四角色 Harness + DeepSeek → 四类 PDF", "idle");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
