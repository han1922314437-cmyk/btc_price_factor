// 入口：读取静态数据，渲染五维卡片、价格区与详情抽屉。
(function () {
  const $ = function (sel) { return document.querySelector(sel); };
  let state = { factors: null, latest: null, manifest: null };

  function renderNotice(message) {
    $("#dimensions").innerHTML = '<div class="card empty-state">' + message + "</div>";
  }

  // 侧栏每个维度旁显示"已接入 x/y"
  function renderNavCounts(factors) {
    document.querySelectorAll(".sidebar a[data-nav]").forEach(function (a) {
      const dim = a.getAttribute("data-nav");
      if (!Components.dimensions.some(d => d.id === dim)) return;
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
      return;
    }

    $("#price-stats").innerHTML = Components.priceStats(state.latest, state.manifest);

    $("#dimensions").innerHTML = Components.dimensions
      .map(function (dim) { return Components.dimensionBlock(dim, f.factors, state.latest); })
      .join("");

    $("#market-summary").innerHTML = Components.marketSummary(f.factors, state.latest);
    Framework.render(f);
    bindCards(f.factors);
    renderNavCounts(f.factors);
    bindNav();
    loadSparks(f.factors);
  }

  // 本机私有数据的序列走 local 目录，其余走公开的 series 目录
  function seriesFor(id) {
    const entry = state.latest && state.latest.factors ? state.latest.factors[id] : null;
    if (entry && entry.history) {
      const points = [];
      let prev;
      for (const r of entry.history) {
        if (prev && (r.end_ms - prev.end_ms > 86400000 || r.coverage !== prev.coverage)) {
          points.push([new Date(prev.end_ms + 1).toISOString(), null]);
        }
        points.push([r.observation_at.slice(0,10), r.value]);
        prev = r;
      }
      return Promise.resolve({points});
    }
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
        const badge = el.parentElement.querySelector(".factor-pct");
        if (badge) badge.textContent = Components.percentileCard(factor, s && s.points, entry);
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
    overlayCtx = null;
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
      if (currentView() !== "factor" || factorFromHash() !== factor) return;
      const s = res[0];
      // 历史分位：仅对配置中 percentile: true 的指标显示
      const pctSec = $("#section-percentile");
      if (pctSec && factor.percentile) {
        pctSec.innerHTML = Components.percentileHtml(factor, s && s.points, entry.value, entry.observation_at);
        pctSec.hidden = false;
      }
      const price = res[1];
      // 有价格对照时只显示对照图；没有对照数据时回退到单独的历史走势图
      const hasOverlay = !factor.leverage && !!(s && price && price.points && price.points.length);
      const histSec = $("#section-history");
      const ovSec = $("#section-overlay");
      if (histSec) histSec.hidden = hasOverlay;
      if (ovSec) ovSec.hidden = !hasOverlay;
      if (factor.id === "long_liquidation_intensity" && entry.history?.length) {
        const day = 86400000;
        const history = entry.history;
        const controls = document.createElement("div");
        controls.innerHTML = '<div class="overlay-mode" role="group" aria-label="强平强度历史范围"><button data-days="90">近 90 天</button><button data-days="365">近 1 年</button><button data-days="all">全部历史</button></div><p aria-live="polite"></p>';
        histSec.querySelector("h3").after(controls);
        const buttons = controls.querySelectorAll("button");
        function selectRange(mode) {
          const latest = history[history.length-1];
          const byEnd = new Map(history.map(r => [r.end_ms,r.value]));
          const earliest = history[0].end_ms;
          const span = mode === "all" ? Infinity : Number(mode);
          const first = Math.max(earliest, latest.end_ms - (span-1)*day);
          const points = [];
          for (let t=first; t<=latest.end_ms; t+=day) {
            points.push([new Date(t-day).toISOString().slice(0,10), byEnd.get(t) ?? null]);
          }
          const prior = history.filter(r => r.end_ms < latest.end_ms && r.end_ms >= latest.end_ms-span*day);
          const rank = prior.length === 1 && span === Infinity ? "仅有 1 个历史对照日" : prior.length && (span === Infinity || prior.length === span)
            ? "第 " + (100*prior.filter(r => r.value <= latest.value).length/prior.length).toFixed(1) + " 百分位"
            : "分位历史不足";
          controls.querySelector("p").textContent = "UTC 统计日 · "+points.filter(p=>p[1]!=null).length+
            " 个有效日 · "+rank+"（此前 "+prior.length+(Number.isFinite(span)?"/"+span:"")+" 个可比日）";
          buttons.forEach(b => {
            const active = b.dataset.days === mode;
            b.classList.toggle("active",active);
            b.setAttribute("aria-pressed",String(active));
          });
          Charts.renderFactor($("#drawer-chart"), points, factor, factor.dimension);
        }
        buttons.forEach(b => b.onclick = () => selectRange(b.dataset.days));
        selectRange("365");
        return;
      }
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
      Charts.setPriceRange("1y");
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
    Charts.disposeDetail();
    const v = currentView();
    const detail = $("#detail");
    $("#drawdown").hidden = v !== "drawdown";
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

  // 状态文字换行、字体加载或切换窄屏时，按实际高度为固定导航留出空间。
  const bar = document.querySelector(".topbar");
  const nav = document.querySelector(".sidebar");
  function syncNavigation() {
    const root = document.documentElement.style;
    root.setProperty("--topbar-h", bar.getBoundingClientRect().height + "px");
    if (window.matchMedia("(max-width: 760px)").matches) {
      root.setProperty("--mobile-nav-h", nav.getBoundingClientRect().height + "px");
    }
  }
  syncNavigation();
  const navObserver = new ResizeObserver(syncNavigation);
  navObserver.observe(bar);
  navObserver.observe(nav);
  window.addEventListener("resize", syncNavigation);

  window.DataStore.loadAll().then(function (data) {
    state = data;
    mergeLocal(data.local);
    const daily = (data.daily || []).filter(r => r.coverage === "OKX:BTC-USDT-SWAP" &&
      r.source === "Coinalyze daily" && Number.isFinite(r.value)).sort((a,b)=>a.end_ms-b.end_ms);
    if (daily.length) {
      const last = daily[daily.length-1];
      const prior = daily.filter(r => r.end_ms < last.end_ms && r.end_ms >= last.end_ms-365*86400000);
      last.samples = prior.length;
      last.percentile = prior.length === 365 ? 100*prior.filter(r=>r.value<=last.value).length/365 : null;
    }
    for (const [id, rows] of Object.entries({...data.leverage, long_liquidation_intensity:daily})) {
      if (!rows.length) continue;
      const latest = rows[rows.length - 1];
      const entry = latest.value == null ? rows.slice().reverse().find(r => r.value != null) || latest : latest;
      const delayed = entry !== latest || Date.now() - entry.end_ms >= 86400000;
      state.latest ||= {factors: {}};
      state.latest.factors[id] = {...entry, status: delayed ? "stale" : "local", history: rows};
    }
    render();
    loadPrice();
  });
})();
