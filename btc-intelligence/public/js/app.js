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

  async function renderMarketBrief() {
    const [mvrv, duration, sopr] = await Promise.all([
      seriesFor("mvrv"), seriesFor("duration_below_rp"), seriesFor("sopr")
    ]);
    const durationByDate = new Map(duration?.points);
    const soprByDate = new Map(sopr?.points);
    const candidates = (mvrv?.points || []).filter(([date, ratio]) =>
      Number.isFinite(ratio) && Number.isFinite(durationByDate.get(date)));
    const point = candidates.findLast(([date]) => Number.isFinite(soprByDate.get(date))) || candidates.at(-1);
    const host = $("#market-brief");
    if (!point) {
      host.querySelector("p").textContent = "价格和市场成本暂无可确认的同日统计。下方可查看各指标最近一次读数。";
      return;
    }
    const [date, ratio] = point;
    host.innerHTML = Components.marketBrief(date, ratio, durationByDate.get(date), soprByDate.get(date));
  }

  function render() {
    const f = state.factors;
    if (!f || !Array.isArray(f.factors)) {
      renderNotice("无法读取因子档案。请通过 HTTP 服务访问本页面（不要直接打开文件）。");
      return;
    }

    $("#price-stats").innerHTML = Components.keyMetrics(state.latest);
    renderMarketBrief();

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
    return state.costSeries?.[id] ? Promise.resolve(state.costSeries[id]) : sourceSeries(id);
  }

  function sourceSeries(id) {
    const entry = state.latest && state.latest.factors ? state.latest.factors[id] : null;
    if (entry && entry.history) {
      const points = [];
      let prev;
      for (const r of entry.history) {
        if (prev && (r.end_ms - prev.end_ms > 86400000 || r.coverage !== prev.coverage)) {
          points.push([new Date(prev.end_ms + 1).toISOString(), null]);
        }
        points.push(id === "oi_market_cap_ratio"
          ? [r.observation_at.slice(0,10), r.value, r.numerator, r.btc_price_usd, r.source]
          : [r.observation_at.slice(0,10), r.value]);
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
        source_id: x.source_id || "bgeometrics-local",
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

  function renderCostEpisodes(section, counts, multiples, prices) {
    const episodes = [];
    let active = null;
    for (const [day, days] of counts) {
      if (days > 0) {
        if (!active) {
          active = {start: day};
          episodes.push(active);
        }
        active.end = day;
        active.days = days;
      } else if (active) {
        if (days === 0) active.recovered = day;
        active = null;
      }
    }
    section.querySelector("h3").textContent = "历轮低于实现价格的累计天数";
    const benchmark = document.createElement("p");
    benchmark.textContent = "CryptoQuant 历史统计（2014–2015 年 296 天，2018–2019 年 134 天，2022–2023 年 179 天）。";
    section.querySelector("h3").after(benchmark);
    const chart = section.querySelector("#drawer-chart");
    const controls = document.createElement("div");
    controls.className = "overlay-mode";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "选择跌破时段");
    const summary = document.createElement("p");
    summary.setAttribute("aria-live", "polite");
    chart.before(controls, summary);
    const lastDay = counts.at(-1)?.[0];
    const latestEpisode = episodes.at(-1);
    const historyButton = document.createElement("button");
    const discount = multiples.filter(([day, value]) => day <= lastDay && Number.isFinite(value) && value > 0)
      .map(([day, value]) => [day, (value - 1) * 100]);
    const metric = {id:"cost_distance", name_zh:"BTC 价格相对实现价格", unit:"percent", thresholds:[{value:0, axisLabel:"0% · 成本线"}]};
    function select(episode) {
      historyButton.setAttribute("aria-pressed", String(!episode));
      historyButton.classList.toggle("active", !episode);
      episodes.forEach(e => {
        e.button.setAttribute("aria-pressed", String(e === episode));
        e.button.classList.toggle("active", e === episode);
      });
      let points = discount;
      if (episode) {
        const status = episode.recovered ? "连续 30 天站上实现价格，本轮结束"
          : episode.end === lastDay ? "本轮尚未结束" : "后续观测中断";
        summary.textContent = episode.start + " 至 " + (episode.recovered || episode.end) + "，累计 " + episode.days + " 天低于实现价格。" + status + "。";
        points = discount.filter(([day]) => Date.parse(day) >= Date.parse(episode.start) - 7 * 86400000 &&
          Date.parse(day) <= Date.parse(episode.recovered || episode.end) + 7 * 86400000);
      } else {
        summary.textContent = "可确认起点的下跌共 " + episodes.length + " 轮。零线以下表示 BTC 价格低于实现价格。";
      }
      if (prices.length) Charts.renderOverlay(chart, prices, points, metric, "onchain", "both");
      else Charts.renderFactor(chart, points, metric, "onchain");
    }
    if (latestEpisode) {
      historyButton.type = "button";
      historyButton.textContent = "全部历史";
      historyButton.onclick = () => select(null);
      controls.appendChild(historyButton);
      for (const episode of episodes.slice().reverse()) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = episode.start + " 起 · " + episode.days + " 天";
        btn.onclick = () => select(episode);
        episode.button = btn;
        controls.appendChild(btn);
      }
    }
    select(latestEpisode);
  }

  // 独立详情页：#factor/<id>，可分享、可用浏览器前进后退
  function renderDetail(factor) {
    $("#detail-body").innerHTML = Components.drawerContent(factor, state.latest);
    renderMath();
    $("#detail-back").onclick = function () {
      window.location.hash = "#" + factor.dimension;
    };

    const entry = state.latest && state.latest.factors ? state.latest.factors[factor.id] : null;
    if (!entry || (entry.value == null && factor.id !== "duration_below_rp")) return;
    Promise.all([
      seriesFor(factor.id),
      window.DataStore.loadSeries("price"),
      factor.id === "duration_below_rp" ? seriesFor("mvrv") : factor.id === "mvrv" ? seriesFor("realized_price") : null,
    ]).then(function (res) {
      if (currentView() !== "factor" || factorFromHash() !== factor) return;
      const s = res[0];
      if (factor.id === "seller_exhaustion") showSellerVol(res[1]?.points);
      // 历史分位：仅对配置中 percentile: true 的指标显示
      const pctSec = $("#section-percentile");
      if (pctSec) {
        const liquidation = factor.id === "long_liquidation_intensity";
        // 每条强平日线的截止时刻是统计日的次日零点。
        const utcDay = end => new Date(end - 86400000).toISOString().slice(0, 10);
        const points = liquidation ? (entry.history || []).map(r => [utcDay(r.end_ms), r.value]) : s?.points;
        const asOf = liquidation && Number.isFinite(entry.end_ms) ? utcDay(entry.end_ms) : entry.observation_at;
        pctSec.innerHTML = Components.percentileHtml(factor, points, entry.value, asOf);
        $("#percentile-details").hidden = false;
      }
      if (factor.id === "duration_below_rp") {
        renderCostEpisodes($("#section-history"), s?.points || [], res[2]?.points || [], res[1]?.points || []);
        return;
      }
      const price = res[1];
      // 有价格对照时只显示对照图；没有对照数据时回退到单独的历史走势图
      const hasOverlay = (!factor.leverage || factor.id === "oi_market_cap_ratio") && !!(s && price?.points?.length);
      const histSec = $("#section-history");
      const ovSec = $("#section-overlay");
      if (histSec) histSec.hidden = hasOverlay;
      if (ovSec) ovSec.hidden = !hasOverlay;
      if (factor.id === "oi_market_cap_ratio" && entry.history?.some(row=>row.source === "Coinalyze / Coin Metrics")) {
        const target = hasOverlay ? ovSec : histSec;
        const note = document.createElement("p");
        note.className = "metric-observation";
        note.textContent = "OKX BTC-USDT 永续合约 · UTC 零点快照。早期数据来自 Coinalyze / Coin Metrics，重叠日期优先显示 OKX / CoinGecko。缺数处留空。";
        target.querySelector("h3").after(note);
      }
      if (factor.id === "long_liquidation_intensity" && entry.history?.length) {
        if (price?.points?.length && window.echarts && window.Structure) {
          histSec.classList.remove("drawer-section");
          Structure.mount(histSec, { price: price.points, liq: entry.history });
          return;
        }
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
      if (factor.id === "spot_cvd" && s?.points?.length) {
        const host = hasOverlay ? $("#drawer-overlay") : $("#drawer-chart");
        const controls=document.createElement("div");
        controls.className="overlay-mode";
        controls.setAttribute("role","group");
        controls.setAttribute("aria-label","现货 CVD 时间范围");
        controls.innerHTML='<button type="button">近 180 天</button><button type="button">全部历史</button><button type="button">月度</button><small aria-live="polite"></small>';
        host.before(controls);
        const [recent, all, monthly]=controls.querySelectorAll("button");
        const note=controls.querySelector("small");
        let request=0;
        function plot(series, mode) {
          const historical=mode!=="recent";
          const monthlyView=mode==="monthly";
          const valid=series.points.filter(([,value])=>Number.isFinite(value));
          const gaps=series.points.length-valid.length;
          for (const [button,key] of [[recent,"recent"],[all,"all"],[monthly,"monthly"]]) {
            button.setAttribute("aria-pressed",String(mode===key));
          }
          note.textContent=(historical?"OKX BTC-USDT 现货逐笔档案":"OKX BTC 现货汇总")+" · "+valid[0][0]+" 至 "+valid.at(-1)[0]+"（UTC）"+
            (monthlyView?" · 只统计日线齐全的月份。上图为月末收盘价，下图为月末 CVD。":"")+
            (historical && gaps?" · "+gaps+(monthlyView?" 个月缺数。":" 天缺档，断线后从零重新累计。"):"");
          const chartFactor={...factor,externalCvdRange:true,archiveCvd:historical,monthlyCvd:monthlyView};
          if(hasOverlay) Charts.renderOverlay(host,price.points,series.points,chartFactor,factor.dimension,"both");
          else Charts.renderFactor(host,series.points,chartFactor,factor.dimension);
        }
        function toMonthlyCvd(points) {
          const daily=new Map(points);
          const months=[...new Set(points.map(([day])=>day.slice(0,7)))].sort();
          return months.flatMap(month=>{
            const [year,number]=month.split("-").map(Number);
            const close=new Date(Date.UTC(year,number,0)).toISOString().slice(0,10);
            if (close > points.at(-1)[0]) return [];
            const days=Number(close.slice(-2));
            const values=Array.from({length:days},(_,i)=>daily.get(month+"-"+String(i+1).padStart(2,"0")));
            const closeValue=values.at(-1);
            if(!values.every(Number.isFinite))return [[close,null,null]];
            const start=month+"-01";
            const priorDay=new Date(Date.UTC(year,number-1,0)).toISOString().slice(0,10);
            const prior=start===points[0][0] || daily.get(priorDay)===null ? 0 : daily.get(priorDay);
            return [[close,closeValue,Number.isFinite(prior)?closeValue-prior:null]];
          });
        }
        let archivePromise;
        recent.onclick=()=>{request++;plot({points:s.points.slice(-180)},"recent");};
        async function showArchive(mode) {
          const selected=++request;
          note.textContent="正在读取 OKX 历史成交档案汇总…";
          archivePromise ||= DataStore.loadLocalSeries("spot_cvd_history");
          const archive=await archivePromise;
          if(selected!==request || !controls.isConnected || currentView()!=="factor" || factorFromHash()!==factor)return;
          if(!archive?.points?.some(([,value])=>Number.isFinite(value))){
            archivePromise=null;
            note.textContent="历史档案汇总暂不可用，请重试。";
            return;
          }
          const series=mode==="monthly"?{points:toMonthlyCvd(archive.points)}:archive;
          if(!series.points.some(([,value])=>Number.isFinite(value))){
            note.textContent="暂无完整月份的数据。";
            return;
          }
          plot(series,mode);
        }
        all.onclick=()=>showArchive("all");
        monthly.onclick=()=>showArchive("monthly");
        recent.click();
        return;
      }
      if (hasOverlay) {
        const overlayPrice = factor.id === "oi_market_cap_ratio"
          ? price.points.map(([day,value])=>[new Date(Date.parse(day)+86400000).toISOString().slice(0,10),value])
          : price.points;
        Charts.renderOverlay($("#drawer-overlay"), overlayPrice, s.points, factor.id === "mvrv" ? {...factor, costPoints:res[2]?.points || []} : factor, factor.dimension, "both");
      } else {
        const el = $("#drawer-chart");
        if (el) {
          if (!s) el.innerHTML = '<div class="empty-state">历史序列暂不可用</div>';
          else Charts.renderFactor(el, s.points, factor, factor.dimension);
        }
      }
      Charts.resize();
    });
  }

  function showSellerVol(points) {
    const day = state.latest?.factors?.seller_exhaustion?.observation_at;
    if (!day || !points?.length) return;
    const end = Date.parse(day);
    if (!Number.isFinite(end)) return;
    const prices = new Map(points);
    const closes = Array.from({length:31}, (_, i) =>
      prices.get(new Date(end - (30-i)*86400000).toISOString().slice(0,10)));
    if (!closes.every(x => Number.isFinite(x) && x > 0)) return;
    // Match seller_exhaustion_series: sample deviation of 30 daily log returns.
    const returns = closes.slice(1).map((x,i) => Math.log(x / closes[i]));
    const mean = returns.reduce((a,b) => a+b, 0) / 30;
    const vol = Math.sqrt(returns.reduce((sum,x) => sum + (x-mean)**2, 0) / 29);
    document.querySelectorAll(".seller-vol").forEach(el => {
      el.textContent = "近 30 天的日波动率 ";
      const value = document.createElement("strong");
      value.textContent = (vol*100).toFixed(2) + "%";
      el.appendChild(value);
    });
  }

  function loadPrice() {
    window.DataStore.loadSeries("price").then(function (s) {
      if (!s) {
        $("#price-chart").innerHTML = '<div class="empty-state">等待价格数据</div>';
        return;
      }
      showSellerVol(s.points);
      Charts.initPrice(s.points);
    });
  }

  // 标签页式视图：地址栏 # 决定当前只显示一个视图（总览或某个维度）
  const VIEWS = ["overview","studies", "onchain", "cex", "drawdown", "bottom-research"];

  function currentView() {
    const h = window.location.hash.replace("#", "");
    if (/^studies\/(cryptoquant|galaxy|ark|glassnode)$/.test(h)) return "institution-report";
    if (h === "technical") return "onchain";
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
    window.Structure?.dispose();
    const v = currentView();
    const detail = $("#detail");
    $("#cryptoquant-report").hidden=v!=="institution-report";
    if(v==="institution-report") window.showInstitutionReport($("#cryptoquant-report"),seriesFor,location.hash.split("/")[1]);
    $("#studies").hidden=v!=="studies";
    if(v==="studies") window.showStudies($("#study-list"),seriesFor);
    $("#bottom-research").hidden = v !== "bottom-research";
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

    if (v === "institution-report" || v === "studies" || v === "drawdown" || v === "bottom-research") {
      $("#dimensions").hidden = true;
      const ovd = $("#overview");
      if (ovd) ovd.hidden = true;
      document.querySelectorAll(".sidebar a[data-nav]").forEach(function (a) {
        a.classList.toggle("active", a.getAttribute("data-nav") === (v==="institution-report"?"studies":v));
      });
      if (v === "drawdown" && window.Drawdown) Drawdown.show();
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
      a.classList.toggle("active", a.getAttribute("data-nav") === (v==="institution-report"?"studies":v));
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

  async function loadCostSeries() {
    const [price, cost] = await Promise.all([DataStore.loadSeries("price"), sourceSeries("realized_price")]);
    const observations = CostHistory.build(price?.points || [], cost?.points || []);
    const latest = observations.findLast(row => row.ratio !== null);
    const mvrv = {points: observations.map(row => [row.date, row.ratio])};
    const duration = {points: observations.map(row => [row.date, row.days])};
    state.costSeries = {mvrv, duration_below_rp: duration};
    state.latest ||= {factors:{}};
    state.latest.factors ||= {};
    const reference = state.latest.factors.realized_price;
    for (const [id, value] of [["mvrv", latest?.ratio], ["duration_below_rp", latest?.days]]) {
      state.latest.factors[id] = {
        value: value ?? null, observation_at: latest?.date, fetched_at: reference?.fetched_at,
        status: reference?.status, source_id: "coinbase-price-plus-realized-price",
        reason: latest ? "本轮起点无法确认" : "缺少同日收盘价或实现价格"
      };
    }
  }

  window.DataStore.loadAll().then(async function (data) {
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
    const oiRatio = new Map((data.oiRatioHistory || [])
      .filter(row => row.coverage === "OKX:BTC-USDT-SWAP" && Number.isFinite(row.value))
      .map(row => [row.end_ms,row]));
    for (const row of data.leverage?.oi_market_cap_ratio || []) {
      if (Number.isFinite(row.value) || !oiRatio.has(row.end_ms)) oiRatio.set(row.end_ms,row);
    }
    const leverage = {...data.leverage, long_liquidation_intensity:daily,
      oi_market_cap_ratio:[...oiRatio.values()].sort((a,b)=>a.end_ms-b.end_ms)};
    for (const [id, rows] of Object.entries(leverage)) {
      if (!rows.length) continue;
      const latest = rows[rows.length - 1];
      const entry = latest.value == null ? rows.slice().reverse().find(r => r.value != null) || latest : latest;
      const delayed = entry !== latest || Date.now() - entry.end_ms >= 86400000;
      state.latest ||= {factors: {}};
      state.latest.factors[id] = {...entry, status: delayed ? "stale" : "local", history: rows};
    }
    await loadCostSeries();
    render();
    loadPrice();
  });
})();
