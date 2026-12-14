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
  }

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
    window.DataStore.loadSeries(factor.id).then(function (s) {
      const el = $("#drawer-chart");
      if (!el) return;
      if (!s) {
        el.innerHTML = '<div class="empty-state">历史序列暂不可用</div>';
        return;
      }
      Charts.renderFactor(el, s.points, factor, factor.dimension);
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

  function bindNav() {
    const links = document.querySelectorAll(".sidebar a[data-nav]");
    links.forEach(function (a) {
      a.addEventListener("click", function () {
        links.forEach(function (x) { x.classList.remove("active"); });
        a.classList.add("active");
      });
    });
  }

  $("#drawer-close").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDrawer();
  });

  window.DataStore.loadAll().then(function (data) {
    state = data;
    render();
    loadPrice();
  });
})();
