// 入口：读取静态数据，渲染五维卡片、价格区与详情抽屉。
(function () {
  const $ = function (sel) { return document.querySelector(sel); };
  let state = { factors: null, latest: null, manifest: null };

  function renderNotice(message) {
    $("#dimensions").innerHTML = '<div class="card empty-state">' + message + "</div>";
  }

  function render() {
    const f = state.factors;
    if (!f || !Array.isArray(f.factors)) {
      renderNotice("无法读取因子档案。请通过 HTTP 服务访问本页面（不要直接打开文件）。");
      $("#update-status").textContent = "数据更新状态：读取失败";
      return;
    }

    $("#price-stats").innerHTML = Components.priceStats(state.latest, state.manifest);
    $("#update-status").textContent = "数据更新状态：" +
      ((state.manifest && state.manifest.status_reason_zh) || "暂无数据");

    $("#dimensions").innerHTML = Components.dimensions
      .map(function (dim) { return Components.dimensionBlock(dim, f.factors, state.latest); })
      .join("");

    bindCards(f.factors);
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
        const factor = factors.find(function (x) { return x.id === id; });
        if (factor) openDrawer(factor);
      });
    });
  }

  function openDrawer(factor) {
    $("#drawer-title").textContent = factor.name_zh + "（" + factor.name_en + "）";
    $("#drawer-body").innerHTML = Components.drawerContent(factor, state.latest);
    $("#drawer").classList.add("open");
    $("#drawer").setAttribute("aria-hidden", "false");
    $("#drawer-close").focus();

    const box = $("#drawer-chart");
    const entry = state.latest && state.latest.factors ? state.latest.factors[factor.id] : null;
    if (!box || !entry || entry.value == null) return;
    Promise.all([
      seriesFor(factor.id),
      window.DataStore.loadSeries("price"),
    ]).then(function (res) {
      const s = res[0];
      const price = res[1];
      const el = $("#drawer-chart");
      if (el) {
        if (!s) el.innerHTML = '<div class="empty-state">历史序列暂不可用</div>';
        else Charts.renderFactor(el, s.points, factor, factor.dimension);
      }
      const ov = $("#drawer-overlay");
      if (ov) {
        if (!s || !price) ov.innerHTML = '<div class="empty-state">价格或因子序列暂不可用</div>';
        else Charts.renderOverlay(ov, price.points, s.points, factor, factor.dimension);
      }
    });
  }

  function bindPriceControls() {
    document.querySelectorAll(".range-buttons button[data-range]").forEach(function (b) {
      b.disabled = false;
      b.addEventListener("click", function () {
        Charts.setPriceRange(b.getAttribute("data-range"));
      });
    });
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

  function closeDrawer() {
    $("#drawer").classList.remove("open");
    $("#drawer").setAttribute("aria-hidden", "true");
  }

  // 标签页式视图：地址栏 # 决定当前只显示一个视图（总览或某个维度）
  const VIEWS = ["overview", "liquidity", "onchain", "cex", "technical", "fundamental"];

  function currentView() {
    const h = window.location.hash.replace("#", "");
    return VIEWS.indexOf(h) >= 0 ? h : "overview";
  }

  function showView() {
    const v = currentView();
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
    showView();
  }

  $("#drawer-close").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDrawer();
  });

  window.DataStore.loadAll().then(function (data) {
    state = data;
    mergeLocal(data.local);
    render();
    loadPrice();
  });
})();
