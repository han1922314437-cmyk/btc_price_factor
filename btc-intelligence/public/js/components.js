// 界面组件：因子卡片、详情抽屉内容。所有文案与阈值均来自 config/factors.json（经 public/data/factors.json）。
// 注意：priority（P0/P1）只用于后台开发排期，前端不展示。
(function () {
  const DIM_COLOR = {
    liquidity: "var(--c-liquidity)",
    onchain: "var(--c-onchain)",
    cex: "var(--c-cex)",
    technical: "var(--c-technical)",
  };

  // 阈值类型：中文名 + 含义说明（手册要求区分数学定义、方向分界与经验参考）
  const THRESHOLD_TYPE = {
    definition: { short: "定义线", long: "由公式直接定义的基准，例如 MVRV=1 表示市场市值等于实现市值。" },
    math_direction: { short: "数学分界", long: "公式的数学零点或方向分界，只描述正负或高低，不带投资判断。" },
    economic_reference: { short: "经济参考", long: "经济含义上的常用分界，用于解释背景，不是预测阈值。" },
    empirical_reference: { short: "经验参考", long: "历史经验观察值，未经独立样本外验证，不代表研究共识。" },
    empirical_project: { short: "项目经验参考", long: "原项目沿用的经验线，未独立验证，不代表研究共识。" },
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function typeShort(t) {
    return THRESHOLD_TYPE[t] ? THRESHOLD_TYPE[t].short : t;
  }

  function factorStatus(factor, latest) {
    const entry = latest && latest.factors ? latest.factors[factor.id] : null;
    if (entry && entry.value != null) return { value: entry.value, entry: entry };
    const reason = factor.status_zh || (entry && entry.reason) || "等待首次真实数据抓取";
    return { value: null, reason: reason };
  }

  // 显示格式：按单位决定小数位与单位文字，原始值保留在 JSON 中
  function formatValue(value, unit) {
    if (value == null) return "—";
    const v = Number(value);
    if (unit === "usd_millions") {
      // 统一规则：≥1 万亿美元用"万亿"，其余统一用"亿美元"，均保留两位小数
      const usd = v * 1e6;
      if (Math.abs(usd) >= 1e12) return (usd / 1e12).toFixed(2) + " 万亿美元";
      return (usd / 1e8).toFixed(2) + " 亿美元";
    }
    if (unit === "percent") return v.toFixed(2) + "%";
    if (unit === "ratio") return v.toFixed(3);
    if (unit === "index" || unit === "index_points") return v.toFixed(2);
    if (unit === "usd") return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 });
    if (unit === "btc") return v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " BTC";
    if (unit === "count") return v.toLocaleString("en-US") + " 个";
    if (unit === "eh_s") return v.toLocaleString("en-US", { maximumFractionDigits: 0 }) + " EH/s";
    return String(value);
  }

  function thresholdValue(t) {
    return formatValue(t.value, t.unit);
  }

  function thresholdCardText(factor) {
    if (!factor.thresholds || factor.thresholds.length === 0) return "无固定阈值";
    return "参考阈值：" + factor.thresholds
      .map(function (t) { return thresholdValue(t) + "（" + typeShort(t.type) + "）"; })
      .join("；");
  }

  // 卡片内的均线价格（ma_200w 自身；Mayer 卡片取 200 日均线价格）
  function maPriceFor(factor, latest) {
    if (!latest || !latest.factors) return null;
    if (factor.id === "ma_200w") return latest.factors.ma_200w ? latest.factors.ma_200w.ma_price : null;
    if (factor.id === "mayer_multiple") return latest.factors.ma_200d ? latest.factors.ma_200d.ma_price : null;
    return null;
  }

  // 卡片固定五层：指标名 / 数值 / 副信息 / 走势图 / 底部信息（阈值与状态，同一行样式）
  function factorCard(factor, latest) {
    const st = factorStatus(factor, latest);
    let valueHtml;
    let sub = '<div class="factor-sub"></div>';
    let foot;
    let spark;
    if (st.value == null) {
      valueHtml = '<div class="factor-value">—</div>';
      foot = '<div class="factor-foot" title="' + esc(st.reason) + '">' + esc(st.reason) + "</div>";
      spark = '<div class="spark-empty">暂无真实历史序列</div>';
    } else {
      valueHtml = '<div class="factor-value">' + esc(formatValue(st.value, factor.unit)) + "</div>";
      const maP = maPriceFor(factor, latest);
      if (maP != null) {
        sub = '<div class="factor-sub">' + (factor.id === "mayer_multiple" ? "200日均线" : "200周均线")
          + "价格 " + esc(formatValue(maP, "usd")) + "</div>";
      }
      const stale = st.entry.status === "stale";
      const local = st.entry.status === "local";
      // 底部信息：阈值（如有）+ 状态提示（沿用旧值 / 本机私有），统一一行样式
      const parts = [];
      if (factor.thresholds && factor.thresholds.length) parts.push(thresholdCardText(factor));
      if (stale) parts.push("沿用上次值");
      if (local) parts.push("本机私有，未公开");
      foot = '<div class="factor-foot">' + esc(parts.join(" · ")) + "</div>";
      spark = '<div class="factor-spark" data-spark="' + esc(factor.id) + '"></div>';
    }
    return (
      '<button type="button" class="factor-card' + (st.value == null ? " is-empty" : "") + '" data-factor="' + esc(factor.id) + '">'
      + '<div class="factor-name" title="' + esc(factor.name_en) + '">' + esc(factor.name_zh) + "</div>"
      + valueHtml
      + sub
      + spark
      + foot
      + "</button>"
    );
  }

  // 已接入的卡片在前；未接入的收进折叠区，避免大量空卡片占据版面
  function dimensionBlock(dim, factors, latest) {
    const list = factors.filter(function (f) { return f.dimension === dim.id && !f.merged_into; });
    const connected = list.filter(function (f) { return factorStatus(f, latest).value != null; });
    // 未接入指标暂不在页面展示（配置保留，待接入后自动显示）
    const pendingHtml = "";
    return (
      '<section id="' + esc(dim.id) + '" class="dimension">'
      + '<h2><span class="dim-dot" style="background:' + DIM_COLOR[dim.id] + '"></span>'
      + esc(dim.name_zh) + "</h2>"
      + '<div class="cards">' + connected.map(function (f) { return factorCard(f, latest); }).join("") + "</div>"
      + pendingHtml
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
    ].join("");
  }

  function legendHtml() {
    return Object.keys(THRESHOLD_TYPE).map(function (k) {
      return "<div><b>" + esc(THRESHOLD_TYPE[k].short) + "</b>：" + esc(THRESHOLD_TYPE[k].long) + "</div>";
    }).join("");
  }

  function testsHtml(tests) {
    if (!tests || tests.length === 0) return '<div class="factor-meta">未测试：当前无已记录的接口测试。</div>';
    return '<table class="test-table"><thead><tr><th>来源</th><th>端点</th><th>HTTP</th><th>结果</th><th>测试日</th></tr></thead><tbody>'
      + tests.map(function (t) {
        return "<tr><td>" + esc(t.source) + "</td><td>" + esc(t.endpoint) + "</td><td>" + esc(t.http)
          + "</td><td>" + esc(t.result) + "</td><td>" + esc(t.date) + "</td></tr>";
      }).join("")
      + "</tbody></table>";
  }

  // 计算公式：有结构化字段时显示数学排版 + 变量表 + 白话解释；否则退回原来的文字公式
  function formulaSection(factor) {
    const fd = factor.formula_display;
    if (!fd) {
      return '<div class="drawer-section"><h3>计算公式</h3><p class="formula-fallback">' + esc(factor.formula) + "</p></div>";
    }
    const rows = (fd.variables || []).map(function (v) {
      return "<tr><td><code>" + esc(v.symbol) + "</code></td><td>" + esc(v.meaning) + "</td><td>"
        + esc(v.source) + "</td><td>" + esc(v.frequency) + "</td></tr>";
    }).join("");
    return '<div class="drawer-section formula-section"><h3>计算公式</h3>'
      + '<div class="formula-tex" data-latex="' + esc(fd.latex) + '"><span class="formula-fallback">' + esc(factor.formula) + "</span></div>"
      + '<p class="plain-zh"><strong>白话解释：</strong>' + esc(fd.plain_zh) + "</p>"
      + '<h4 class="var-title">变量说明</h4>'
      + '<div class="var-scroll"><table class="var-table"><thead><tr><th>符号</th><th>含义</th><th>来源</th><th>频率</th></tr></thead>'
      + "<tbody>" + rows + "</tbody></table></div></div>";
  }

  // 历史背景文案：只有状态为 approved（已审核）时才显示
  function analysisSection(factor) {
    if (factor.analysis_status !== "approved" || !factor.analysis_zh || !factor.analysis_zh.length) return "";
    return '<div class="drawer-section"><h3>历史背景</h3>'
      + factor.analysis_zh.map(function (t) { return '<p class="analysis-p">' + esc(t) + "</p>"; }).join("")
      + "</div>";
  }

  function drawerContent(factor, latest) {
    const st = factorStatus(factor, latest);
    const thresholds = (factor.thresholds || []).map(function (t) {
      return '<li><div class="t-head">' + esc(thresholdValue(t)) + " · " + esc(typeShort(t.type)) + "</div>"
        + "<div>" + esc(t.rationale_zh) + "</div>"
        + '<div class="t-note">依据：' + esc(t.reference) + "；" + esc(t.validation) + "</div></li>";
    }).join("");
    const related = (factor.related_factors || []).join("、") || "—";
    const sources = (factor.source_candidates || []).map(function (s) {
      return esc(s.source_id) + (s.series ? "（" + esc(Array.isArray(s.series) ? s.series.join("、") : s.series) + "）" : "");
    }).join("；") || "尚未确定";
    const stale = st.entry && st.entry.status === "stale";

    return (
      '<div class="drawer-section"><h3>指标定义</h3><p style="margin:0;font-size:13px">' + esc(factor.definition_zh) + "</p></div>"
      + formulaSection(factor)
      + '<div class="drawer-section" id="section-history"><h3>历史走势</h3>'
      + '<div id="drawer-chart" class="chart-box"><div class="empty-state">'
      + esc(st.value == null ? st.reason : "加载历史序列…") + "</div></div></div>"
      + '<div class="drawer-section" id="section-overlay"><h3>BTC 价格对照</h3>'
      + '<div class="overlay-mode" id="overlay-mode" role="group" aria-label="对照图显示方式">'
      + '<button type="button" data-mode="both" class="active">两者都看</button>'
      + '<button type="button" data-mode="btc">仅 BTC</button>'
      + '<button type="button" data-mode="factor">仅指标</button></div>'
      + '<div id="drawer-overlay" class="chart-box"><div class="empty-state">'
      + esc(st.value == null ? st.reason : "加载对照序列…") + "</div></div>"
      + '<div class="chart-info" id="drawer-overlay-info"></div></div>'
      + analysisSection(factor)
      + '<div class="drawer-section"><h3>参考阈值</h3>'
      + '<div class="legend">' + legendHtml() + "</div>"
      + (thresholds
        ? '<ul class="threshold-list">' + thresholds + "</ul>"
        : '<div class="factor-meta">无固定阈值，不强行设定。</div>')
      + "</div>"
      + '<div class="drawer-section"><h3>参考来源与接口测试</h3>'
      + '<dl class="kv"><dt>候选来源</dt><dd>' + sources + "</dd></dl>"
      + '<div style="margin-top:8px">' + testsHtml(factor.connection_tests) + "</div></div>"
      + '<div class="drawer-section"><h3>局限性</h3><p style="margin:0;font-size:13px">' + esc(factor.limitations_zh) + "</p>"
      + '<dl class="kv" style="margin-top:8px"><dt>关联因子</dt><dd>' + esc(related) + "</dd></dl></div>"
      + '<div class="drawer-section"><h3>数据信息</h3><dl class="kv">'
      + "<dt>更新频率</dt><dd>" + esc(factor.frequency) + "</dd>"
      + "<dt>观测时间</dt><dd>" + esc(st.entry ? st.entry.observation_at : "—") + "</dd>"
      + "<dt>抓取时间</dt><dd>" + esc(st.entry ? st.entry.fetched_at : "—") + "</dd>"
      + "<dt>状态</dt><dd>" + esc(st.value == null ? st.reason
        : (stale ? "沿用上次成功值（本次抓取失败）" : "已接入")) + "</dd>"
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
    ],
  };
})();
