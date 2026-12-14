// 界面组件：因子卡片、详情抽屉内容。所有文案与阈值均来自 factors.json。
(function () {
  const DIM_COLOR = {
    liquidity: "var(--c-liquidity)",
    onchain: "var(--c-onchain)",
    cex: "var(--c-cex)",
    technical: "var(--c-technical)",
    fundamental: "var(--c-fundamental)",
  };

  const THRESHOLD_TYPE = {
    definition: "定义线",
    math_direction: "数学分界",
    economic_reference: "经济参考",
    empirical_reference: "经验参考",
    empirical_project: "项目经验参考",
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function factorStatus(factor, latest) {
    const entry = latest && latest.factors ? latest.factors[factor.id] : null;
    if (entry && entry.value != null) return { value: entry.value, entry: entry };
    const reason = factor.status_zh || (entry && entry.reason) || "等待首次真实数据抓取";
    return { value: null, reason: reason };
  }

  function thresholdText(factor) {
    if (!factor.thresholds || factor.thresholds.length === 0) return "无固定阈值";
    return factor.thresholds
      .map(function (t) {
        return (THRESHOLD_TYPE[t.type] || t.type) + " " + t.value + (t.unit === "percent" ? "%" : "");
      })
      .join("；");
  }

  // 显示格式：按单位决定小数位与单位文字，原始值保留在 JSON 中
  function formatValue(value, unit) {
    if (value == null) return "—";
    const v = Number(value);
    if (unit === "usd_millions") {
      // 百万美元 -> 万亿 / 亿 美元（手册 8.4 中文单位）
      const usd = v * 1e6;
      if (Math.abs(usd) >= 1e12) return (usd / 1e12).toFixed(2) + " 万亿美元";
      if (Math.abs(usd) >= 1e8) return (usd / 1e8).toFixed(2) + " 亿美元";
      return usd.toLocaleString("en-US", { maximumFractionDigits: 0 }) + " 美元";
    }
    if (unit === "percent") return v.toFixed(2) + "%";
    if (unit === "ratio") return v.toFixed(3);
    if (unit === "index" || unit === "index_points") return v.toFixed(2);
    if (unit === "usd") return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
    if (unit === "btc") return v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " BTC";
    return String(value);
  }

  function factorCard(factor, latest) {
    const st = factorStatus(factor, latest);
    const valueHtml = st.value == null
      ? '<div class="factor-value">—</div><div class="factor-meta">' + esc(st.reason) + "</div>"
      : '<div class="factor-value">' + esc(formatValue(st.value, factor.unit)) + "</div>"
        + '<div class="factor-meta">观测时间：' + esc(st.entry.observation_at || "—") + "</div>";
    return (
      '<button type="button" class="factor-card" data-factor="' + esc(factor.id) + '">'
      + '<div class="factor-name">' + esc(factor.name_zh) + '<span class="factor-en">' + esc(factor.name_en) + "</span></div>"
      + '<span class="badge ' + (factor.priority === "P1" ? "p1" : "") + '">' + esc(factor.priority) + "</span>"
      + valueHtml
      + '<div class="factor-threshold">参考阈值：' + esc(thresholdText(factor)) + "</div>"
      + "</button>"
    );
  }

  function dimensionBlock(dim, factors, latest) {
    const list = factors.filter(function (f) { return f.dimension === dim.id; });
    return (
      '<section id="' + esc(dim.id) + '" class="dimension">'
      + '<h2><span class="dim-dot" style="background:' + DIM_COLOR[dim.id] + '"></span>'
      + esc(dim.name_zh) + "</h2>"
      + '<div class="cards">' + list.map(function (f) { return factorCard(f, latest); }).join("") + "</div>"
      + "</section>"
    );
  }

  function priceStats(latest, manifest) {
    const p = latest && latest.btc_price ? latest.btc_price : null;
    const reason = (p && p.reason) || "等待首次真实数据抓取";
    const item = function (label, value, note) {
      return '<div class="card"><div class="stat-label">' + esc(label) + '</div>'
        + '<div class="stat-value">' + esc(value) + '</div>'
        + '<div class="stat-note">' + esc(note) + "</div></div>";
    };
    const hasPrice = p && p.value != null;
    const ath = latest && latest.factors && latest.factors.ath_drawdown;
    const hasAth = ath && ath.value != null;
    const pct = function (v) { return (v > 0 ? "+" : "") + Number(v).toFixed(2) + "%"; };
    return [
      item("BTC 价格（USD）",
        hasPrice ? "$" + Number(p.value).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—",
        hasPrice ? "来源：" + (p.source_id || "—") + "，观测日：" + (p.observation_at || "—") : reason),
      item("24 小时涨跌幅",
        hasPrice && p.change_24h_percent != null ? pct(p.change_24h_percent) : "—",
        hasPrice ? "按已完成日线计算" : reason),
      item("历史最高价回撤",
        hasAth ? pct(ath.value) : "—",
        hasAth ? "观测日：" + (ath.observation_at || "—") : "依赖价格历史，尚未接入"),
      item("行情来源 / 时间", "—", (manifest && manifest.status_reason_zh) || "暂无数据"),
    ].join("");
  }

  function drawerContent(factor, latest) {
    const st = factorStatus(factor, latest);
    const th = (factor.thresholds || []).map(function (t) {
      return '<li><div class="t-head">' + esc(t.value) + (t.unit === "percent" ? "%" : "")
        + " · " + esc(THRESHOLD_TYPE[t.type] || t.type) + "</div>"
        + "<div>" + esc(t.rationale_zh) + "</div>"
        + '<div class="t-note">依据：' + esc(t.reference) + "；" + esc(t.validation) + "</div></li>";
    }).join("");
    const related = (factor.related_factors || []).join("、") || "—";
    const sources = (factor.source_candidates || []).map(function (s) {
      return esc(s.source_id);
    }).join("、") || "尚未确定";

    return (
      '<div class="drawer-section"><h3>大图</h3>'
      + '<div id="drawer-chart" class="chart-box"><div class="empty-state">'
      + esc(st.value == null ? st.reason : "加载历史序列…") + "</div></div></div>"
      + '<div class="drawer-section"><h3>BTC 价格对照</h3><div class="empty-state">'
      + "对照图将在后续版本接入（需要同期价格与因子序列对齐）。</div></div>"
      + '<div class="drawer-section"><h3>研究档案</h3><dl class="kv">'
      + "<dt>定义</dt><dd>" + esc(factor.definition_zh) + "</dd>"
      + "<dt>公式</dt><dd>" + esc(factor.formula) + "</dd>"
      + "<dt>局限性</dt><dd>" + esc(factor.limitations_zh) + "</dd>"
      + "<dt>关联因子</dt><dd>" + esc(related) + "</dd>"
      + "</dl>"
      + (th ? '<ul class="threshold-list" style="margin-top:12px">' + th + "</ul>" : '<div class="factor-meta" style="margin-top:8px">无固定阈值，不强行设定。</div>')
      + "</div>"
      + '<div class="drawer-section"><h3>数据信息</h3><dl class="kv">'
      + "<dt>优先级</dt><dd>" + esc(factor.priority) + "</dd>"
      + "<dt>更新频率</dt><dd>" + esc(factor.frequency) + "</dd>"
      + "<dt>观测时间</dt><dd>" + esc(st.entry ? st.entry.observation_at : "—") + "</dd>"
      + "<dt>抓取时间</dt><dd>" + esc(st.entry ? st.entry.fetched_at : "—") + "</dd>"
      + "<dt>状态</dt><dd>" + esc(st.value == null ? st.reason : "已接入") + "</dd>"
      + "<dt>候选来源</dt><dd>" + sources + "</dd>"
      + "</dl></div>"
    );
  }

  window.Components = {
    dimensionBlock: dimensionBlock,
    priceStats: priceStats,
    drawerContent: drawerContent,
    dimensions: [
      { id: "liquidity", name_zh: "流动性" },
      { id: "onchain", name_zh: "链上" },
      { id: "cex", name_zh: "CEX" },
      { id: "technical", name_zh: "技术面" },
      { id: "fundamental", name_zh: "基本面" },
    ],
  };
})();
