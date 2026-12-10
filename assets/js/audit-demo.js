/* ============================================================
   AIHub · 四 Agent 在线体验（SSE 思考链 + 工具调用）
   H1 回归哨兵 / H2 AI鉴定官 / H3 安全官 / H4 评分官
   ============================================================ */
(function () {
  "use strict";

  var DEFAULTS = {
    localApi: "http://127.0.0.1:8791",
    prodApi: "https://ai-hub-landing.vercel.app",
  };

  var HARNESS_IDS = {
    regression: "harness-regression",
    smell: "harness-smell",
    security: "harness-security",
    score: "harness-score",
  };

  var lastZip = null;
  var currentFilename = "snippet.ts";
  var timelines = { regression: [], smell: [], security: [], score: [] };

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
            '<li><span class="pill pill--' +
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

  function timelineHtml(harness) {
    var items = timelines[harness] || [];
    if (!items.length) return "";
    return (
      '<div class="audit-trace"><div class="audit-trace__title">思考链 / 工具调用</div><ul class="audit-trace__list">' +
      items
        .slice(-40)
        .map(function (it) {
          return (
            '<li class="audit-trace__item audit-trace__item--' +
            esc(it.kind) +
            '"><span class="audit-trace__kind">' +
            esc(it.kindLabel) +
            "</span><span>" +
            esc(it.text) +
            "</span></li>"
          );
        })
        .join("") +
      "</ul></div>"
    );
  }

  function pushTrace(harness, kind, text) {
    if (!timelines[harness]) timelines[harness] = [];
    var kindLabel =
      kind === "thought" ? "思考" : kind === "tool_call" ? "工具" : kind === "tool_result" ? "结果" : kind === "start" ? "启动" : "事件";
    timelines[harness].push({ kind: kind, kindLabel: kindLabel, text: text });
    var card = el(HARNESS_IDS[harness]);
    if (!card) return;
    var body = card.querySelector("[data-harness-body]");
    var live = card.querySelector("[data-harness-live]");
    if (!live && body) {
      live = document.createElement("div");
      live.setAttribute("data-harness-live", "");
      body.insertBefore(live, body.firstChild);
    }
    if (live) live.innerHTML = timelineHtml(harness);
    var summary = card.querySelector("[data-harness-summary]");
    if (summary && kind === "thought") summary.textContent = "推理中…";
    if (summary && kind === "tool_call") summary.textContent = "调用工具…";
    card.setAttribute("data-state", "busy");
  }

  function setHarnessCard(id, state, bodyHtml, summaryText, keepOpen) {
    var card = el(id);
    if (!card) return;
    card.setAttribute("data-state", state || "idle");
    var body = card.querySelector("[data-harness-body]");
    var summary = card.querySelector("[data-harness-summary]");
    if (body && bodyHtml != null) body.innerHTML = bodyHtml;
    if (summary && summaryText != null) summary.textContent = summaryText;
    if (state === "busy") setHarnessOpen(card, !!keepOpen);
    else setHarnessOpen(card, false);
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
      scoreEl.textContent = String(sum.smellScore != null ? sum.smellScore : "—");
      scoreEl.dataset.tone = (sum.smellTier && sum.smellTier.tone) || "warn";
    }
    if (tierEl) {
      tierEl.textContent = (sum.smellTier && sum.smellTier.label) || "—";
      tierEl.dataset.tone = (sum.smellTier && sum.smellTier.tone) || "";
    }
    if (gradeEl) {
      gradeEl.hidden = false;
      gradeEl.textContent = "确定性评分 " + (sum.grade || "—") + " · " + (sum.quality != null ? sum.quality : "—");
    }
    if (metaEl) {
      metaEl.textContent =
        (meta.lines || "—") +
        " 行 · " +
        (meta.chars || "—") +
        " 字符 · 四 Agent + 工具调用 · 回归 " +
        (sum.regressionTotal != null ? sum.regressionTotal : "—") +
        " · 安全 " +
        (sum.securityTotal != null ? sum.securityTotal : "—");
    }

    if (H.regression) {
      setHarnessCard(
        "harness-regression",
        "done",
        timelineHtml("regression") +
          '<div class="audit-harness__meta">' +
          esc(H.regression.role.name) +
          " · 发现 " +
          H.regression.stats.total +
          (H.regression.llm && H.regression.llm.riskLevel ? " · 风险 " + esc(H.regression.llm.riskLevel) : "") +
          "</div>" +
          (H.regression.llm && H.regression.llm.reasoning
            ? '<p class="muted"><strong>思考链：</strong>' + esc(H.regression.llm.reasoning).slice(0, 400) + "</p>"
            : "") +
          (H.regression.llm && H.regression.llm.summary ? '<p class="muted">' + esc(H.regression.llm.summary) + "</p>" : "") +
          findingsHtml(H.regression.findings, "回归哨兵未发现高危项"),
        "发现 " + H.regression.stats.total + (H.regression.llm && H.regression.llm.riskLevel ? " · " + H.regression.llm.riskLevel : ""),
      );
    }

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
        timelineHtml("smell") +
          '<div class="audit-harness__meta">疑似度 ' +
          H.smell.score +
          " · R=" +
          H.smell.R +
          "</div>" +
          (H.smell.llm && H.smell.llm.reasoning
            ? '<p class="muted"><strong>思考链：</strong>' + esc(H.smell.llm.reasoning).slice(0, 400) + "</p>"
            : "") +
          '<div class="audit-dims">' +
          dimHtml +
          "</div>" +
          findingsHtml(H.smell.findings, "未命中 AI 参与度规则信号"),
        H.smell.score + " · " + ((H.smell.tier && H.smell.tier.label) || ""),
      );
    }

    if (H.security) {
      var cats = H.security.byCat || {};
      setHarnessCard(
        "harness-security",
        "done",
        timelineHtml("security") +
          '<div class="audit-harness__meta">发现 ' +
          H.security.stats.total +
          " · 安全 " +
          (cats.security || 0) +
          " / 越权 " +
          (cats.authz || 0) +
          "</div>" +
          (H.security.llm && H.security.llm.reasoning
            ? '<p class="muted"><strong>思考链：</strong>' + esc(H.security.llm.reasoning).slice(0, 400) + "</p>"
            : "") +
          (H.security.llm && H.security.llm.attackSurface
            ? '<p class="muted">攻击面：' + esc(H.security.llm.attackSurface) + "</p>"
            : "") +
          findingsHtml(H.security.findings, "安全官未发现可利用问题"),
        "发现 " + H.security.stats.total,
      );
    }

    if (H.score) {
      var d = H.score.dims || {};
      setHarnessCard(
        "harness-score",
        "done",
        timelineHtml("score") +
          '<div class="audit-harness__meta">' +
          H.score.quality +
          " 分（" +
          H.score.grade +
          "）</div>" +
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
          (H.score.llm && H.score.llm.narrative ? '<p class="muted">' + esc(H.score.llm.narrative) + "</p>" : ""),
        H.score.quality + " 分 · " + H.score.grade,
      );
    }

    var dl = el("audit-demo-download");
    if (dl) dl.disabled = !lastZip;
  }

  function resetTimelines() {
    timelines = { regression: [], smell: [], security: [], score: [] };
    var order = ["regression", "smell", "security", "score"];
    order.forEach(function (k, i) {
      setHarnessCard(
        HARNESS_IDS[k],
        "idle",
        '<div data-harness-live></div><p class="muted">排队中 · 第 ' + (i + 1) + " 位，前序 Agent 完成后启动</p>",
        "排队中…",
        false,
      );
      var card = el(HARNESS_IDS[k]);
      if (card) setHarnessOpen(card, false);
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

  function handleSseEvent(eventName, data) {
    if (eventName === "status") {
      var sm = data.message || "运行中…";
      setStatus(sm, /繁忙|确定性|额度/.test(sm) ? "warn" : "busy");
      return;
    }
    if (eventName === "orchestra_start") {
      setStatus("串行编排 · " + (data.lines || "?") + " 行 · 一个 Agent 完成后再开下一个", "busy");
      return;
    }
    if (eventName === "agent_start" && data.harness) {
      pushTrace(data.harness, "start", (data.role && data.role.name ? data.role.name : data.harness) + " Agent 启动");
      var startCard = el(HARNESS_IDS[data.harness]);
      if (startCard) {
        startCard.setAttribute("data-state", "busy");
        setHarnessOpen(startCard, true);
        var sum = startCard.querySelector("[data-harness-summary]");
        if (sum) sum.textContent = "推理中…";
      }
      return;
    }
    if (eventName === "thought" && data.harness) {
      pushTrace(data.harness, "thought", data.text || "");
      return;
    }
    if (eventName === "tool_call" && data.harness) {
      pushTrace(data.harness, "tool_call", "调用 " + (data.tool || "?") + (data.args ? " · " + JSON.stringify(data.args).slice(0, 80) : ""));
      return;
    }
    if (eventName === "tool_result" && data.harness) {
      pushTrace(data.harness, "tool_result", (data.tool || "tool") + " → " + String(data.resultPreview || "").slice(0, 120));
      return;
    }
    if (eventName === "agent_done" && data.harness) {
      pushTrace(data.harness, "thought", "完成 · " + (data.summary || ""));
      var card = el(HARNESS_IDS[data.harness]);
      if (card) {
        card.setAttribute("data-state", "done");
        var summary = card.querySelector("[data-harness-summary]");
        if (summary) summary.textContent = data.summary || "完成";
        setHarnessOpen(card, false);
      }
      return;
    }
    if (eventName === "result" && data.ok && data.result) {
      lastZip = data.zip || null;
      renderResult(data.result);
      var msg = "四 Agent 完成";
      if (data.desktop && data.desktop.dir) msg += " · 已写入桌面";
      else if (lastZip) msg += " · 可下载四类 PDF";
      setStatus(msg, "ok");
      if (lastZip) downloadZip();
      return;
    }
    if (eventName === "error") {
      setStatus("失败：" + (data.error || "unknown"), "err");
      return;
    }
  }

  function parseSseChunk(buffer, onEvent) {
    var parts = buffer.split("\n\n");
    var rest = parts.pop() || "";
    parts.forEach(function (block) {
      if (!block.trim()) return;
      var eventName = "message";
      var dataLines = [];
      block.split("\n").forEach(function (line) {
        if (line.indexOf("event:") === 0) eventName = line.slice(6).trim();
        else if (line.indexOf("data:") === 0) dataLines.push(line.slice(5).trim());
      });
      if (!dataLines.length) return;
      try {
        onEvent(eventName, JSON.parse(dataLines.join("\n")));
      } catch (e) {
        /* ignore partial json */
      }
    });
    return rest;
  }

  async function runOfficial() {
    var input = el("audit-demo-input");
    var btn = el("audit-demo-run-api");
    if (!input || !input.value.trim()) {
      setStatus("请先粘贴待审查代码", "err");
      return;
    }
    if (input.value.length > 200000) {
      setStatus("代码过长（>200KB），请缩小后再审", "err");
      return;
    }
    if (btn) btn.disabled = true;
    lastZip = null;
    resetTimelines();
    setStatus("连接 SSE · 四 Agent 深度研究启动…", "busy");

    try {
      var res = await fetch(apiBase() + "/api/audit-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: input.value,
          filename: currentFilename || "snippet.ts",
          writeDesktop: isLocalhost(),
        }),
      });
      if (!res.ok || !res.body) {
        // 回退同步 API
        var fallback = await fetch(apiBase() + "/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: input.value,
            filename: currentFilename || "snippet.ts",
            writeDesktop: isLocalhost(),
          }),
        });
        var fj = await fallback.json();
        if (!fallback.ok || !fj.ok) throw new Error((fj && fj.error) || "审查失败");
        lastZip = fj.zip || null;
        renderResult(fj.result);
        setStatus("分析完成（同步回退）", "ok");
        if (lastZip) downloadZip();
        return;
      }

      var reader = res.body.getReader();
      var decoder = new TextDecoder("utf-8");
      var buf = "";
      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buf += decoder.decode(chunk.value, { stream: true });
        buf = parseSseChunk(buf, handleSseEvent);
      }
      if (buf.trim()) parseSseChunk(buf + "\n\n", handleSseEvent);
    } catch (err) {
      var msg = String(err && err.message ? err.message : err);
      var tip =
        "API 失败：" +
        msg +
        "。请本机执行 npm run audit:serve 后打开 http://127.0.0.1:8791/audit.html（同端口页面+接口，避免 Failed to fetch）";
      setStatus(tip, "err");
      Object.keys(HARNESS_IDS).forEach(function (k) {
        setHarnessCard(HARNESS_IDS[k], "err", '<p class="muted">未完成</p>', "失败");
      });
    } finally {
      if (btn) btn.disabled = false;
    }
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
    Object.keys(HARNESS_IDS).forEach(function (k) {
      var card = el(HARNESS_IDS[k]);
      if (!card) return;
      var btn = card.querySelector("[data-harness-toggle]");
      if (!btn) return;
      btn.addEventListener("click", function () {
        setHarnessOpen(card, card.getAttribute("data-open") !== "true");
      });
    });
    setStatus("粘贴代码后点击正式分析：四 Agent · SSE 思考链 · 工具调用 · 四类 PDF", "idle");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
