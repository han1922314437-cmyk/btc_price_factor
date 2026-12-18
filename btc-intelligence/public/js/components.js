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
    if (factor.leverage) return {value: null, reason: entry?.reason || factor.status_zh, entry};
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
    if (unit === "percent") {
      // 小于 0.01% 的数值改用四位小数，避免显示为 -0.00%；零不带负号
      const digits = v !== 0 && Math.abs(v) < 0.01 ? 4 : 2;
      let s = v.toFixed(digits);
      if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
      return s + "%";
    }
    if (unit === "coefficient") return v.toFixed(5);
    if (unit === "ratio") return v.toFixed(3);
    if (unit === "index" || unit === "index_points") return v.toFixed(2);
    if (unit === "usd") return "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 });
    if (unit === "btc") return v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " BTC";
    if (unit === "days") return v.toLocaleString("zh-CN") + " 天";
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

  function observation(entry) {
    if (!entry) return "";
    const label = {local: "本机私有", stale: "沿用上次数据"}[entry.status];
    return [entry.observation_at, label].filter(Boolean).join(" · ");
  }

  function marketSummary(factors, latest) {
    const highlights = {
      onchain: ["mvrv", "supply_in_loss", "sopr"],
      cex: ["oi_market_cap_ratio", "long_liquidation_intensity"],
    };
    return Components.dimensions.map(dim => {
      const list = factors.filter(f => f.dimension === dim.id && !f.merged_into);
      const order = highlights[dim.id];
      const available = list.filter(f => factorStatus(f, latest).entry);
      const ordered = order.map(id => available.find(f => f.id === id)).filter(Boolean);
      const picks = ordered.concat(available.filter(f => !order.includes(f.id))).slice(0, 3);
      const rows = picks.map(f => {
        const {entry, value} = factorStatus(f, latest);
        return '<div class="snapshot-row"><span>' + esc(f.alias_zh || f.name_zh) +
          '</span><b>' + esc(formatValue(value, f.unit)) + '</b><small>' +
          esc(observation(entry)) + '</small></div>';
      }).join("");
      return '<a class="snapshot card" href="#' + dim.id + '" style="--accent:' + DIM_COLOR[dim.id] +
        '"><h3>' + esc(dim.name_zh) + '<span aria-hidden="true">→</span></h3>' +
        (rows || '<p>暂无可用数据，查看指标说明</p>') + '</a>';
    }).join("");
  }

  function leverageInfo(factor, st, detail) {
    const r = st.entry || {}, long = factor.id === "long_liquidation_intensity";
    const usd = n => n == null ? "—" : Number(n).toLocaleString("en-US", {maximumFractionDigits: 8}) + " USD";
    const fields = detail ? [["覆盖", "OKX · BTC-USDT 永续"], ["截止", r.observation_at || "—"],
      ["状态", st.value == null ? "缺数 · " + st.reason : r.status === "stale" ? "数据延迟" : "本机私有"]] : [];
    if (long && !detail) fields.push(["OKX", "BTC-USDT 永续"]);
    if (long || detail) fields.push([long ? "当日多头爆仓金额" : "合约持仓", (!detail && r.numerator != null ? (r.numerator / 10000).toLocaleString("zh-CN",{maximumFractionDigits:2})+" 万美元" : usd(r.numerator))]);
    if (detail) {
      fields.push([long ? "期初持仓" : "BTC 市值", usd(r.denominator)]);
      if (long && r.end_ms) fields.push(["窗口开始（不含）", new Date(r.end_ms - 86400000).toISOString()]);
    }
    if (long && !detail) fields.push(["日初总持仓金额", r.denominator == null ? "—" : (r.denominator / 1e8).toFixed(2) + " 亿美元"]);
    if (long) fields.push(["过去一年分位", r.percentile == null ? "历史不足" : "第 " + r.percentile.toFixed(1) + " 百分位"]);
    if (long && detail) fields.push(["可比历史", (r.samples || 0) + "/365 个前序 UTC 日；按小于或等于当前值的占比计算"]);
    return fields.map(([k,v]) => '<div class="factor-meta">' + esc(k) + '　' + esc(v) + '</div>').join("");
  }

  // Report links from research/paper, plus related reading for project extensions.
  const reports = {
  "galaxy": [
    "Galaxy",
    "Bitcoin May Not Have Bottomed Yet. Here’s Where the Data Says it Could.",
    "https://www.galaxy.com/insights/research/bitcoin-four-year-cycle-where-is-the-bottom"
  ],
  "ark": [
    "ARK Invest",
    "A Framework for Valuing Bitcoin",
    "https://www.ark-invest.com/articles/analyst-research/valuing-bitcoin"
  ],
  "cq": [
    "CryptoQuant",
    "Bitcoin's Realized Price: How Deep Past Bear Markets Bottomed",
    "https://cryptoquant.com/blog/6b22ac892c933f7607100f02-Bitcoins-Realized-Price-How-Deep-Past-Bear-Markets-Bottomed"
  ],
  "gn": [
    "Glassnode",
    "Mastering the MVRV Ratio",
    "https://research.glassnode.com/mastering-the-mvrv-ratio/"
  ],
  "oi": [
    "Glassnode",
    "Short Squeezes and Spot Demand",
    "https://research.glassnode.com/the-week-onchain-week-05-2023/"
  ],
  "liq": [
    "Glassnode",
    "BTC Market Pulse · 2026 W40",
    "https://research.glassnode.com/btc-market-pulse-week-40-2026/"
  ],
  "cvd": [
    "Glassnode",
    "BTC Market Pulse · 2026 W51",
    "https://research.glassnode.com/btc-market-pulse-week-51-2026/"
  ]
};
  const researchByFactor = {
  "supply_in_loss": [
    "研究采用",
    [
      "cq"
    ],
    "CryptoQuant 比较了不同熊市中有多少 BTC 处于浮亏状态。"
  ],
  "sopr": [
    "研究采用",
    [
      "galaxy"
    ],
    "Galaxy 用 SOPR 观察转账的 BTC 是否持续出现亏损。"
  ],
  "seller_exhaustion": [
    "研究采用",
    [
      "ark"
    ],
    "ARK Invest 将盈利供应占比与 30 日波动率结合。"
  ],
  "hash_ribbons": [
    "研究采用",
    [
      "galaxy"
    ],
    "Galaxy 观察算力带的恢复交叉。看板另加了 90 日与 180 日均线，卡片数值显示 30 日均线相对 60 日均线的差幅。"
  ],
  "mayer_multiple": [
    "研究采用",
    [
      "galaxy"
    ],
    "Galaxy 将 BTC 价格与 200 日均价比较，观察价格偏离长期趋势的程度。"
  ],
  "mvrv": [
    "研究采用",
    [
      "gn",
      "galaxy",
      "ark"
    ],
    "Glassnode 和 Galaxy 用 MVRV 比较市值与实现市值。ARK Invest 也讨论了波动率调整版本。看板用同日 BTC 收盘价除以实现价格计算 MVRV。"
  ],
  "realized_price": [
    "研究采用",
    [
      "cq",
      "galaxy",
      "gn"
    ],
    "CryptoQuant 和 Galaxy 将实现价格作为市场成本参照。Glassnode 用它解释 MVRV。"
  ],
  "duration_below_rp": [
    "研究采用",
    [
      "cq"
    ],
    "按 CryptoQuant 的分轮规则统计。"
  ],
  "oi_market_cap_ratio": [
    "项目扩展",
    [
      "oi"
    ],
    "Glassnode 也用期货未平仓金额占 BTC 市值的比例观察杠杆规模。"
  ],
  "long_liquidation_intensity": [
    "项目扩展",
    [
      "liq"
    ],
    "Glassnode 跟踪多头爆仓和未平仓金额。将当日多头爆仓金额除以日初总持仓金额，是本项目为跨日比较选用的算法。"
  ],
  "spot_cvd": [
    "项目扩展",
    [
      "cvd"
    ],
    "Glassnode 也用现货 CVD 观察主动买卖的强弱。"
  ]
};

  function researchSource(id, detail = false) {
    const info = researchByFactor[id];
    if (!info) return "";
    const [kind, keys, note] = info;
    const sources = keys.map(key => reports[key]);
    const extension = kind === "项目扩展";
    const label = kind + " · " + (extension ? "相关研究 " : "") + sources.map(r => r[0]).join("、");
    if (!detail) return '<span class="research-source">' + esc(label) + '</span>';
    const links = sources.map(([org, title, url]) =>
      '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(org + " · " + title) + ' ↗</a>').join("");
    return '<section class="drawer-section research-note"><h3>' + (extension ? "项目扩展与相关研究" : "研究出处与计算口径") +
      '</h3><p>' + esc(note) + '</p>' + links + '</section>';
  }

  function factorCard(factor, latest) {
    const st = factorStatus(factor, latest);
    let valueHtml;
    let sub = '<div class="factor-sub"></div>';
    let spark;
    if (st.value == null) {
      valueHtml = '<div class="factor-value">—</div>';
      spark = '<div class="spark-empty">暂无真实历史序列</div>';
    } else {
      valueHtml = '<div class="factor-value">' + esc(formatValue(st.value, factor.unit)) + "</div>";
      if (factor.id === "seller_exhaustion") sub = '<div class="factor-sub seller-vol">近 30 天的日波动率 —</div>';
      if (factor.id === "hash_ribbons") sub = '<div class="factor-sub">30 日均线相对 60 日均线的差幅</div>';
      const maP = maPriceFor(factor, latest);
      if (maP != null) {
        sub = '<div class="factor-sub">' + (factor.id === "mayer_multiple" ? "200日均线" : "200周均线")
          + "价格 " + esc(formatValue(maP, "usd")) + "</div>";
      }
      spark = '<div class="factor-spark" data-spark="' + esc(factor.id) + '"></div>';
    }
    return (
      '<button type="button" class="factor-card' + (st.value == null ? " is-empty" : "") + '" data-factor="' + esc(factor.id) + '">'
      + '<div class="factor-name" title="' + esc(factor.name_en) + '">' + esc(factor.name_zh) + "</div>"
      + researchSource(factor.id)
      + valueHtml
      + (factor.leverage ? leverageInfo(factor, st, false) : sub)
      + (factor.percentile && st.value != null ? '<span class="factor-pct"></span>' : "")
      + spark
      + (factor.leverage ? "" : '<span class="factor-meta">' + esc(observation(st.entry)) + "</span>")
      + "</button>"
    );
  }

  // 已接入的卡片在前；未接入的收进折叠区，避免大量空卡片占据版面
  function dimensionBlock(dim, factors, latest) {
    const list = factors.filter(function (f) { return f.dimension === dim.id && !f.merged_into; });
    const connected = list.filter(function (f) { return factorStatus(f, latest).value != null; });
    const missing = list.filter(f => !f.leverage && !factorStatus(f, latest).entry);
    const pendingHtml = dim.id !== "cex" && missing.length
      ? '<details class="pending-group card"' + (connected.length ? '' : ' open') +
        '><summary>暂无数据 · ' + missing.length + ' 项</summary>' +
        missing.map(f => '<p><strong>' + esc(f.name_zh) + '</strong>　' +
          esc(factorStatus(f, latest).reason) + '</p>').join('') + '</details>'
      : '';
    return (
      '<section id="' + esc(dim.id) + '" class="dimension">'
      + '<div class="page-head"><h1>' + esc(dim.name_zh) + '</h1></div>'
      + '<div class="cards">' + list.filter(f => f.leverage || connected.includes(f)).map(function (f) { return factorCard(f, latest); }).join("") + "</div>"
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
    const vol = latest?.factors?.rv_30d;
    const hasAth = ath && ath.value != null;
    const pct = function (v) { return (v > 0 ? "+" : "") + Number(v).toFixed(2) + "%"; };
    return [
      item("BTC 收盘价（USD）",
        hasPrice ? "$" + Number(p.value).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "—",
        hasPrice ? observation(p) : reason),
      item("日涨跌幅",
        hasPrice && p.change_24h_percent != null ? pct(p.change_24h_percent) : "—",
        hasPrice ? "相对前一日收盘" : reason),
      item("历史最高价回撤",
        hasAth ? pct(ath.value) : "—",
        hasAth ? observation(ath) : "等待历史价格"),
      item("30 日已实现波动率", formatValue(vol?.value, "percent"),
        vol?.value != null ? "年化 · " + observation(vol) : "等待历史价格"),
    ].join("");
  }

  function marketBrief(date, ratio, days, sopr) {
    const gap = 100 * (ratio - 1);
    const state = gap < 0 ? "BTC 收盘价低于市场平均成本" : gap > 0 ? "BTC 收盘价高于市场平均成本" : "BTC 收盘价与市场平均成本持平";
    const spread = gap === 0 ? "刚好持平" : (gap < 0 ? "低 " : "高 ") + Math.abs(gap).toFixed(2) + "%";
    const duration = days ? "本轮累计 " + days + " 个收盘日低于成本线。" : "截至当天，暂无仍在累计的成本线下轮次。";
    let transfer = "当天缺少转账盈亏数据。";
    if (Number.isFinite(sopr)) {
      const delta = 100 * (sopr - 1);
      transfer = delta === 0 ? "当天转账的币，合计与上次转账时一样值钱。" :
        "当天转账的币，合计比上次转账时" + (delta < 0 ? "少值 " : "多值 ") + Math.abs(delta).toFixed(2) + "%。";
    }
    const evidence = [
      ["realized_price", "离市场平均成本多远", gap === 0 ? "收盘价与估算的市场平均成本持平。" : "按上次转账价格估算成本，币价比成本" + spread + "。"],
      ["duration_below_rp", "在成本线下待了多久", duration],
      ["sopr", "当天转账的币值变了吗", transfer]
    ];
    return '<p class="brief-date">同日对照 · <time datetime="' + esc(date) + '">' + esc(date) + '</time>（UTC）</p>' +
      '<h2 id="market-brief-title">' + esc(state) + '</h2><div class="brief-evidence">' +
      evidence.map(([id, label, text]) => '<a href="#factor/' + id + '"><b>' + esc(label) + ' ›</b><span>' + esc(text) + '</span></a>').join("") +
      '</div>';
  }

  function keyMetrics(latest) {
    const factors = latest?.factors || {};
    function period(entry, liquidation = false) {
      const day = liquidation && Number.isFinite(entry?.end_ms)
        ? new Date(entry.end_ms - 86400000).toISOString().slice(0,10)
        : entry?.observation_at?.slice(0,10);
      return '<small class="metric-observation">'+esc(day ? "截至 "+day+"（UTC）" : "暂无观测日期")+'</small>';
    }
    function card(id, label) {
      const entry = factors[id];
      const hasValue = Number.isFinite(entry?.value);
      const liquidation = id === "long_liquidation_intensity";
      const value = hasValue ? (liquidation ? entry.value.toFixed(2) + "%" : entry.value.toFixed(3)) : "暂无数据";
      return '<a class="metric card" href="#factor/' + id + '" data-metric="' + id + '">'
        + '<div class="metric-label">' + esc(label) + '</div><div class="metric-value' + (hasValue ? '' : ' is-empty') + '">' + esc(value) + '</div>' + period(entry, liquidation) + '</a>';
    }
    const price = latest?.btc_price;
    const hasPrice = Number.isFinite(price?.value);
    return [
      '<div class="metric card" data-metric="btc_price"><div class="metric-label">BTC 价格</div>'
        + '<div class="metric-value' + (hasPrice ? '' : ' is-empty') + '">' + (hasPrice
          ? '$' + price.value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "暂无数据") + '</div>' + period(price) + '</div>',
      card("mayer_multiple", "Mayer 倍数"),
      card("mvrv", "MVRV — 成本倍数"),
      card("long_liquidation_intensity", "多头爆仓强度（%）"),
    ].join("");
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
      return "<tr><td><span class=\"var-sym\" data-latex=\"" + esc(v.symbol) + "\">" + esc(v.symbol) + "</span></td><td>" + esc(v.meaning) + "</td><td>"
        + esc(v.source) + "</td><td>" + esc(v.frequency) + "</td></tr>";
    }).join("");
    return '<div class="drawer-section formula-section"><h3>计算公式</h3>'
      + '<div class="formula-tex" data-latex="' + esc(fd.latex) + '"><span class="formula-fallback">' + esc(factor.formula) + "</span></div>"
      + '<p class="plain-zh"><strong>白话解释：</strong>' + esc(fd.plain_zh) + "</p>"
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

  // 以当前观测日为终点，取 (前 N 年同日, 当前日]。闰日回退到二月底。
  function percentileStats(factor, points, value, asOf) {
    const valid = (points || []).filter(p => p && Number.isFinite(p[1]) &&
      /^\d{4}-\d{2}-\d{2}$/.test(p[0]) && Number.isFinite(Date.parse(p[0])) &&
      (!asOf || p[0] <= asOf)).sort((a,b) => a[0].localeCompare(b[0]));
    if (!valid.length || !Number.isFinite(value)) return [];
    const end = asOf || valid[valid.length-1][0];
    if (valid[valid.length-1][0] !== end) return [];
    const [year,month,day] = end.split("-").map(Number);
    return [1,3,0].map(years => {
      const y = year - years;
      const last = new Date(Date.UTC(y,month,0)).getUTCDate();
      const start = Date.UTC(y,month-1,Math.min(day,last));
      const cutoff = new Date(start).toISOString().slice(0,10);
      const win = years ? valid.filter(p => p[0] > cutoff) : valid;
      const xs = win.map(p => p[1]).sort((a,b) => a-b);
      const n = xs.length, mid = Math.floor(n/2);
      const counts = new Map();
      let peakCount = 0;
      for (const x of xs) {
        const count = (counts.get(x) || 0) + 1;
        counts.set(x, count);
        peakCount = Math.max(peakCount, count);
      }
      const modes = peakCount > 1 ? [...counts.keys()].filter(x => counts.get(x) === peakCount) : [];
      const days = (Date.parse(end)-start)/86400000;
      // ETF 只在交易日观测，允许窗口起点遇休市，直接列出实际样本数。
      const monthly = factor.frequency === "monthly";
      const trading = factor.id === "etf_flow_20d";
      const expected = monthly ? years*12 : days;
      const short = years && (monthly
        ? new Set(win.map(p => p[0].slice(0,7))).size < expected
        : Date.parse(valid[0][0]) > start + (trading ? 7 : 1)*86400000);
      const status = short ? "历史不足" : years && !trading && n < expected ? "有缺测" : "";
      return {
        label: years ? years+" 年" : "全部", n, expected, status, modes, peakCount, start: win[0][0], end,
        min: xs[0], minDate: win.find(([, x]) => x === xs[0])?.[0], median: n%2 ? xs[mid] : (xs[mid-1]+xs[mid])/2, max: xs[n-1],
        pct: Math.round(100*xs.filter(x => x <= value).length/n),
      };
    });
  }

  function percentileCard(factor, points, entry) {
    const rows = percentileStats(factor, points, entry.value, entry.observation_at);
    if (!rows.length) return "分位暂无数据";
    const r = rows[0].status ? rows[2] : rows[0];
    return (r === rows[0] ? "近 1 年" : "全部 "+r.n+" 条") + " · 第 "+r.pct+" 百分位"
      + (r === rows[0] ? "" : rows[0].status === "历史不足" ? "（不足 1 年）" : "（有缺测）");
  }

  function percentileHtml(factor, points, value, asOf) {
    const rows = percentileStats(factor, points, value, asOf);
    if (!rows.length) return "<h3>历史分位</h3><p>缺少与当前观测日对应的历史数据。</p>";
    const body = rows.map(function (r) {
      const gap = factor.id === "open_interest" && r.status && r.expected > r.n
        ? "还差 " + (r.expected - r.n) + " 天" : r.status;
      const values = r.modes.map(x => esc(formatValue(x, factor.unit))).join("、");
      const mode = r.modes.length > 2
        ? '<details><summary>' + r.modes.length + ' 个并列（各 ' + r.peakCount + ' 次）</summary>' + values + '</details>'
        : values ? values + '（' + (r.modes.length === 2 ? '各 ' : '') + r.peakCount + ' 次）' : '无重复值';
      return "<tr><td>" + r.label + "</td>"
        + "<td>" + esc(r.start) + " 至 " + esc(r.end) + "</td>"
        + "<td>" + r.n + " 条" + (r.status ? ' <span class="pct-gap">'+gap+'</span>' : '') + "</td>"
        + "<td>" + esc(formatValue(r.min,factor.unit))
        + (factor.id === "mvrv" && r.minDate ? '<br><small class="metric-observation">' + esc(r.minDate) + '</small>' : "") + "</td>"
        + "<td>" + esc(formatValue(r.median,factor.unit)) + "</td>"
        + "<td>" + mode + "</td>"
        + [r.max,value].map(x => "<td>"+esc(formatValue(x,factor.unit))+"</td>").join("")
        + "<td>" + (r.status === "历史不足" ? "—" : "第 " + r.pct + " 百分位") + "</td></tr>";
    }).join("");
    return "<h3>历史分位</h3>"
      + '<div class="pct-scroll"><table class="pct-table"><thead><tr><th>窗口</th><th>起止</th><th>样本</th><th>最小</th><th>中位数</th><th title="窗口内出现次数最多的原始读数">众数</th><th>最大</th><th>当前</th><th>百分位</th></tr></thead>'
      + "<tbody>" + body + "</tbody></table></div>";
  }

  function drawerContent(factor, latest) {
    const st = factorStatus(factor, latest);
    const related = (factor.related_factors || []).join("、") || "—";
    const sources = (factor.source_candidates || []).map(function (s) {
      return esc(s.source_id) + (s.series ? "（" + esc(Array.isArray(s.series) ? s.series.join("、") : s.series) + "）" : "");
    }).join("；") || "尚未确定";
    const stale = st.entry && st.entry.status === "stale";

    const frequency = { monthly: "月度", weekly: "周度", daily: "日度", "8h": "每 8 小时" }[factor.frequency];
    const guideText = text => esc(text).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>');
    const subtitle = [factor.alias_zh, factor.name_en].filter(Boolean).join(" · ");
    return (
      '<header class="detail-summary card"><div class="detail-intro">'
      + '<div class="detail-heading"><h2 id="detail-title">' + esc(factor.reader_guide?.title || factor.name_zh) + '</h2>'
      + (frequency ? '<span>' + frequency + '</span>' : '') + '</div>'
      + '<div class="detail-alias">' + esc(subtitle) + '</div>'
      + (factor.id === "sopr" ? '<p>「给同一批币估两次价」。只看当天转账的那批 BTC，比较它们这次转账时值多少钱，以及各自上次转账时值多少钱。</p>' : '')
      + (factor.id === "spot_cvd" ? '<p class="metric-observation">页首读数来自 OKX 的 BTC 现货汇总。切换「全部历史」可查看 BTC-USDT 交易对的逐笔成交汇总。</p>' : '')
      + (["long_liquidation_intensity","oi_market_cap_ratio"].includes(factor.id) ? '<p class="metric-observation">覆盖范围 · OKX BTC-USDT 永续合约</p>' : '')
      + (factor.id === "seller_exhaustion" ? '<p class="seller-vol">近 30 天的日波动率 —</p>' : '')
      + (factor.reader_guide ? '' : '<p>'  + esc(factor.definition_zh) + '</p>') + '</div>'
      + '<div class="detail-quote"><strong>' + esc(formatValue(st.value, factor.unit)) + '</strong>'
      + '<span>' + esc(factor.id === "long_liquidation_intensity" && st.entry?.end_ms ? new Date(st.entry.end_ms-86400000).toISOString().slice(0,10)+" · UTC 全天" : observation(st.entry) || "暂无观测日期") + '</span></div></header>'
      + '<div class="drawer-section" id="section-history"><h3>历史走势</h3>'
      + '<div id="drawer-chart" class="chart-box"><div class="empty-state">'
      + esc(st.value == null ? st.reason : "加载历史序列…") + "</div></div></div>"
      + '<div class="drawer-section" id="section-overlay" hidden><h3>BTC 价格对照</h3>'
      + '<div id="drawer-overlay" class="chart-box"><div class="empty-state">'
      + esc(st.value == null ? st.reason : "加载对照序列…") + "</div></div>"
      + '</div>'
      + ((factor.percentile || factor.id === "long_liquidation_intensity")
        ? '<details class="drawer-section" id="percentile-details" hidden><summary>查看历史分位</summary><div class="pct-section" id="section-percentile"></div></details>' : "")
      + researchSource(factor.id, true)
      + '<details class="drawer-section"><summary>查看计算口径与变量</summary>'
      + (factor.reader_guide ? '<h3>这个数怎么算？</h3><p>' + guideText(factor.reader_guide.calculation)
        + '</p><h3>它能帮我看什么？</h3><p>' + guideText(factor.reader_guide.use) + '</p>' : '')
      + formulaSection(factor) + '</details>'
      + analysisSection(factor)
      + '<div class="drawer-section"><h3>' + (st.value != null && factor.leverage ? '数据来源' : '候选来源') + '</h3><p>' + sources + '</p>'
      + (factor.connection_tests?.length ? '<details><summary>接口测试记录</summary>' + testsHtml(factor.connection_tests) + '</details>' : '') + '</div>'
      + '<div class="drawer-section"><h3>局限性</h3><p style="margin:0;font-size:13px">' + esc(factor.limitations_zh) + "</p>"
      + '<dl class="kv" style="margin-top:8px"><dt>关联因子</dt><dd>' + esc(related) + "</dd></dl></div>"
      + '<div class="drawer-section"><h3>数据信息</h3><dl class="kv">'
      + "<dt>更新频率</dt><dd>" + esc(factor.frequency) + "</dd>"
      + "<dt>观测时间</dt><dd>" + esc(st.entry ? st.entry.observation_at : "—") + "</dd>"
      + "<dt>抓取时间</dt><dd>" + esc(st.entry ? st.entry.fetched_at : "—") + "</dd>"
      + "<dt>状态</dt><dd>" + esc(st.value == null ? st.reason
        : (stale ? "沿用上次成功值" : st.entry.status === "local" ? "本机私有" : "已接入")) + "</dd>"
      + "</dl></div>"
      + (factor.leverage ? '<section class="drawer-section"><h3>原始读数</h3>' + leverageInfo(factor, st, true) + "</section>" : "")
    );
  }

  window.Components = {
    formatValue,
    dimensionBlock: dimensionBlock,
    priceStats: priceStats,
    marketSummary: marketSummary,
    drawerContent: drawerContent,
    percentileStats, percentileCard, percentileHtml,
    keyMetrics: keyMetrics,
    marketBrief,
    dimensions: [
      { id: "onchain", name_zh: "链上与估值" },
      { id: "cex", name_zh: "市场结构" },
    ],
  };
})();
