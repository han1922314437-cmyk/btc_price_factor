// 入口：读取静态数据，渲染五维卡片、价格区与详情抽屉。
(function () {
  const $ = function (sel) { return document.querySelector(sel); };
  let state = { factors: null, latest: null, manifest: null };

  function renderNotice(message) {
    $("#dimensions").innerHTML = '<div class="card empty-state">' + message + "</div>";
  }

  // 已接入数量：有真实数值（含本机私有）即计为已接入
  function countConnected(factors) {
    const list = factors.filter(function (x) { return !x.merged_into; });
    const done = list.filter(function (x) {
      const e = state.latest && state.latest.factors ? state.latest.factors[x.id] : null;
      return e && e.value != null;
    }).length;
    return { done: done, total: list.length };
  }

  // 侧栏每个维度旁显示"已接入 x/y"
  function renderNavCounts(factors) {
    document.querySelectorAll(".sidebar a[data-nav]").forEach(function (a) {
      const dim = a.getAttribute("data-nav");
      if (dim === "overview") return;
      const list = factors.filter(function (x) { return x.dimension === dim && !x.merged_into; });
      const done = list.filter(function (x) {
        const e = state.latest && state.latest.factors ? state.latest.factors[x.id] : null;
        return e && e.value != null;
      }).length;
      let badge = a.querySelector(".nav-count");
      if (!badge) { badge = document.createElement("span"); badge.className = "nav-count"; a.appendChild(badge); }
      badge.textContent = done + "/" + list.length;
    });
  }

  function render() {
    const f = state.factors;
    if (!f || !Array.isArray(f.factors)) {
      renderNotice("无法读取因子档案。请通过 HTTP 服务访问本页面（不要直接打开文件）。");
      $("#update-status").textContent = "数据更新状态：读取失败";
      return;
    }

    $("#price-stats").innerHTML = Components.priceStats(state.latest, state.manifest);
    $("#update-status").textContent = "已接入 " + countConnected(f.factors).done + " / " + countConnected(f.factors).total + " 项";

    $("#dimensions").innerHTML = Components.dimensions
      .map(function (dim) { return Components.dimensionBlock(dim, f.factors, state.latest); })
      .join("");

    Framework.render(f);
    bindCards(f.factors);
    renderNavCounts(f.factors);
    bindNav();
    loadSparks(f.factors);
  }

  // 本机私有数据的序列走 local 目录，其余走公开的 series 目录
  function seriesFor(id) {
    const entry = state.latest && state.latest.factors ? state.latest.factors[id] : null;
    return entry && entry.status === "local"
      ? window.DataStore.loadLocalSeries(id)
      : window.DataStore.loadSeries(id);
  }

  // 把本机私有数据合并进卡片（只补充公开数据中为空的指标，并带上 local 标记）
  function mergeLocal(local) {
    if (!local || !local.factors) return;
    if (!state.latest) state.latest = { factors: {} };
    if (!state.latest.factors) state.latest.factors = {};
    Object.keys(local.factors).forEach(function (fid) {
      const cur = state.latest.factors[fid];
      if (cur && cur.value != null) return;
      const x = local.factors[fid];
      state.latest.factors[fid] = {
        value: x.value,
        observation_at: x.observation_at,
        fetched_at: x.fetched_at,
        status: "local",
        source_id: "bgeometrics-local",
      };
    });
  }

  // 每张已接入卡片的迷你图：读取真实序列，缺失则保留“暂无”提示
  function loadSparks(factors) {
    factors.forEach(function (factor) {
      if (factor.merged_into) return;
      const entry = state.latest && state.latest.factors ? state.latest.factors[factor.id] : null;
      if (!entry || entry.value == null) return;
      seriesFor(factor.id).then(function (s) {
        const el = document.querySelector('.factor-spark[data-spark="' + factor.id + '"]');
        if (!el) return;
        if (!s) { el.innerHTML = '<div class="spark-empty">历史序列暂不可用</div>'; return; }
        Charts.spark(el, s.points, factor.dimension);
      });
    });
  }

  let resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      Charts.resize();
      if (state.factors) loadSparks(state.factors.factors);
    }, 150);
  });

  function bindCards(factors) {
    document.querySelectorAll(".factor-card").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-factor");
        window.location.hash = "#factor/" + encodeURIComponent(id);
      });
    });
  }

  // 公式排版：KaTeX 加载失败时保留原始文字公式
  function renderMath() {
    if (!window.katex) return;
    document.querySelectorAll("#detail-body .formula-tex").forEach(function (el) {
      try {
        window.katex.render(el.getAttribute("data-latex"), el, { throwOnError: false, displayMode: true });
      } catch (e) { /* 保留文字公式 */ }
    });
    document.querySelectorAll("#detail-body .var-sym").forEach(function (el) {
      try {
        window.katex.render(el.getAttribute("data-latex"), el, { throwOnError: false, displayMode: false });
      } catch (e) { /* 保留原始符号 */ }
    });
  }

  // 价格对照图：两者都看（默认）/ 仅 BTC / 仅指标
  let overlayCtx = null;

  function drawOverlay() {
    const ov = $("#drawer-overlay");
    if (!ov || !overlayCtx) return;
    Charts.renderOverlay(ov, overlayCtx.price, overlayCtx.points, overlayCtx.factor,
      overlayCtx.factor.dimension, overlayCtx.mode);
  }

  function bindOverlayModes() {
    document.querySelectorAll("#overlay-mode button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-mode") === overlayCtx.mode);
      b.onclick = function () {
        overlayCtx.mode = b.getAttribute("data-mode");
        document.querySelectorAll("#overlay-mode button").forEach(function (x) {
          x.classList.toggle("active", x === b);
        });
        drawOverlay();
      };
    });
  }

  // 独立详情页：#factor/<id>，可分享、可用浏览器前进后退
  function renderDetail(factor) {
    $("#detail-title").textContent = factor.name_zh + "（" + (factor.alias_zh ? factor.alias_zh + " · " : "") + factor.name_en + "）";
    $("#detail-body").innerHTML = Components.drawerContent(factor, state.latest);
    renderMath();
    $("#detail-back").onclick = function () {
      window.location.hash = "#" + factor.dimension;
    };

    const entry = state.latest && state.latest.factors ? state.latest.factors[factor.id] : null;
    if (!entry || entry.value == null) return;
    Promise.all([
      seriesFor(factor.id),
      window.DataStore.loadSeries("price"),
    ]).then(function (res) {
      const s = res[0];
      // 历史分位：仅对配置中 percentile: true 的指标显示
      const pctSec = $("#section-percentile");
      if (pctSec && factor.percentile && s && s.points && s.points.length) {
        pctSec.innerHTML = Components.percentileHtml(factor, s.points, entry.value);
        pctSec.hidden = false;
      }
      const price = res[1];
      // 有价格对照时只显示对照图；没有对照数据时回退到单独的历史走势图
      const hasOverlay = !!(s && price && price.points && price.points.length);
      const histSec = $("#section-history");
      const ovSec = $("#section-overlay");
      if (histSec) histSec.hidden = hasOverlay;
      if (ovSec) ovSec.hidden = !hasOverlay;
      if (hasOverlay) {
        overlayCtx = { factor: factor, price: price.points, points: s.points, mode: "both" };
        bindOverlayModes();
        drawOverlay();
      } else {
        overlayCtx = null;
        const el = $("#drawer-chart");
        if (el) {
          if (!s) el.innerHTML = '<div class="empty-state">历史序列暂不可用</div>';
          else Charts.renderFactor(el, s.points, factor, factor.dimension);
        }
      }
      Charts.resize();
    });
  }

  function bindPriceControls() {
    const sel = $("#range-select");
    if (sel) {
      sel.disabled = false;
      sel.addEventListener("change", function () { Charts.setPriceRange(sel.value); });
    }
    const log = $("#log-toggle");
    if (log) {
      log.disabled = false;
      log.addEventListener("click", function () {
        const on = log.getAttribute("aria-pressed") !== "true";
        log.setAttribute("aria-pressed", on ? "true" : "false");
        log.textContent = "对数轴：" + (on ? "开" : "关");
        Charts.setPriceLog(on);
      });
    }
  }

  function loadPrice() {
    window.DataStore.loadSeries("price").then(function (s) {
      if (!s) {
        $("#price-chart").innerHTML = '<div class="empty-state">等待价格数据</div>';
        return;
      }
      Charts.initPrice(s.points);
      Charts.setPriceRange("all");
      bindPriceControls();
    });
  }

  // 标签页式视图：地址栏 # 决定当前只显示一个视图（总览或某个维度）
  const VIEWS = ["overview", "liquidity", "onchain", "cex", "technical", "drawdown"];

  function currentView() {
    const h = window.location.hash.replace("#", "");
    if (h.indexOf("factor/") === 0) return "factor";
    return VIEWS.indexOf(h) >= 0 ? h : "overview";
  }

  function factorFromHash() {
    const id = decodeURIComponent(window.location.hash.replace("#factor/", ""));
    const list = state.factors && state.factors.factors ? state.factors.factors : [];
    return list.find(function (x) { return x.id === id && !x.merged_into; }) || null;
  }

  function showView() {
    const v = currentView();
    const detail = $("#detail");
    if (v === "factor") {
      const factor = factorFromHash();
      if (!factor) { window.location.hash = "#overview"; return; }
      $("#overview").hidden = true;
      $("#dimensions").hidden = true;
      detail.hidden = false;
      renderDetail(factor);
      document.querySelectorAll(".sidebar a[data-nav]").forEach(function (a) {
        a.classList.toggle("active", a.getAttribute("data-nav") === factor.dimension);
      });
      window.scrollTo(0, 0);
      return;
    }
    detail.hidden = true;
    const ddView = $("#drawdown");
    if (ddView) ddView.hidden = v !== "drawdown";
    if (v === "drawdown") {
      $("#dimensions").hidden = true;
      const ovd = $("#overview");
      if (ovd) ovd.hidden = true;
      document.querySelectorAll(".sidebar a[data-nav]").forEach(function (a) {
        a.classList.toggle("active", a.getAttribute("data-nav") === v);
      });
      if (window.Drawdown) Drawdown.show();
      window.scrollTo(0, 0);
      return;
    }
    $("#dimensions").hidden = false;
    const ov = $("#overview");
    if (ov) ov.hidden = v !== "overview";
    document.querySelectorAll("#dimensions .dimension").forEach(function (s) {
      s.hidden = s.id !== v;
    });
    document.querySelectorAll(".sidebar a[data-nav]").forEach(function (a) {
      a.classList.toggle("active", a.getAttribute("data-nav") === v);
    });
    // 隐藏时图表宽度为 0，显示后需要重新计算尺寸
    if (v === "overview") Charts.resize();
    window.scrollTo(0, 0);
  }

  function bindNav() {
    window.addEventListener("hashchange", showView);
    // 价格图所在容器尺寸变化（例如从隐藏切回可见）时重新计算图表尺寸
    const pc = document.getElementById("price-chart");
    if (pc && window.ResizeObserver) {
      new ResizeObserver(function () { Charts.resize(); }).observe(pc);
    }
    showView();
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && currentView() === "factor") $("#detail-back").click();
  });

  // 固定侧栏需要知道顶部栏高度，让侧栏紧贴顶部栏下方
  // 用 getBoundingClientRect 取顶部栏的实际底边（比 offsetHeight 更准），字体加载后再校准一次
  function syncTopbarHeight() {
    const bar = document.querySelector(".topbar");
    if (!bar) return;
    const bottom = Math.round(bar.getBoundingClientRect().bottom);
    document.documentElement.style.setProperty("--topbar-h", bottom + "px");
  }
  syncTopbarHeight();
  window.addEventListener("resize", syncTopbarHeight);
  window.addEventListener("load", syncTopbarHeight);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncTopbarHeight);

  window.DataStore.loadAll().then(function (data) {
    state = data;
    mergeLocal(data.local);
    render();
    loadPrice();
  });
})();
