// BTC 四维研究框架：原生 SVG 关系图（桌面）+ 2×2 卡片（移动端）。
// 维度名称、研究问题、研究局限来自 config/factors.json 的 dimensions；
// 所属指标来自同一文件的 factors 列表，不在这里重新硬编码分类。
(function () {
  // 图上位置：流动性在上、链上在右、技术面在下、市场结构（CEX）在左
  const BOX = {
    top: { x: 250, y: 0 },
    right: { x: 500, y: 174 },
    bottom: { x: 250, y: 348 },
    left: { x: 0, y: 174 },
  };
  const POS = { liquidity: "top", onchain: "right", technical: "bottom", cex: "left" };
  const LINE = {
    top: [380, 112, 380, 168],
    bottom: [380, 292, 380, 348],
    left: [260, 230, 318, 230],
    right: [442, 230, 500, 230],
  };
  const NW = 260;
  const NH = 112;

  let config = null;
  let selected = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // 问题文字最多两行：短句不拆；长句在中点附近的标点处断开，找不到则在中点断开
  function wrap(text) {
    const s = String(text || "");
    if (s.length <= 14) return [s];
    const mid = Math.ceil(s.length / 2);
    let cut = -1;
    for (let k = 0; k <= 4 && cut < 0; k++) {
      [mid - k, mid + k].forEach(function (i) {
        if (cut < 0 && i > 0 && i < s.length && "，、；。？".indexOf(s.charAt(i - 1)) >= 0) cut = i;
      });
    }
    if (cut < 0) cut = mid;
    return [s.slice(0, cut), s.slice(cut)];
  }

  function title(d) { return d.framework_title_zh || d.name_zh; }

  function sortedDims() {
    return (config.dimensions || []).slice().sort(function (a, b) { return a.order - b.order; });
  }

  function svgNode(d) {
    const b = BOX[POS[d.id]];
    if (!b) return "";
    const x = b.x;
    const y = b.y;
    const q = wrap(d.question_zh);
    return '<g class="fw-node" role="button" tabindex="0" data-dim="' + esc(d.id) + '"'
      + ' aria-expanded="false" aria-label="' + esc(title(d) + "，" + d.name_en) + '"'
      + ' style="--accent: var(--c-' + esc(d.id) + ')">'
      + '<rect class="fw-box" x="' + x + '" y="' + y + '" width="' + NW + '" height="' + NH + '" rx="8"/>'
      + '<rect x="' + x + '" y="' + y + '" width="4" height="' + NH + '" rx="2" style="fill: var(--accent)"/>'
      + '<text class="fw-title" x="' + (x + 20) + '" y="' + (y + 30) + '">' + esc(title(d)) + "</text>"
      + '<text class="fw-en" x="' + (x + 20) + '" y="' + (y + 50) + '">' + esc(d.name_en) + "</text>"
      + q.map(function (t, i) {
        return '<text class="fw-q" x="' + (x + 20) + '" y="' + (y + 74 + i * 18) + '">' + esc(t) + "</text>";
      }).join("")
      + "</g>";
  }

  function svgHtml() {
    const dims = sortedDims();
    const lines = dims.map(function (d) {
      const p = POS[d.id];
      if (!p) return "";
      const l = LINE[p];
      return '<line class="fw-line" x1="' + l[0] + '" y1="' + l[1] + '" x2="' + l[2] + '" y2="' + l[3] + '"/>';
    }).join("");
    return '<svg class="fw-svg" viewBox="0 0 760 460" role="group" aria-label="BTC 四维研究关系图">'
      + lines
      + '<g class="fw-center"><circle class="fw-core" cx="380" cy="230" r="62"/>'
      + '<text class="fw-btc" x="380" y="226">BTC</text>'
      + '<text class="fw-state" x="380" y="250">市场状态</text></g>'
      + dims.map(svgNode).join("")
      + "</svg>";
  }

  function cardsHtml() {
    return sortedDims().map(function (d) {
      return '<button type="button" class="fw-card" data-dim="' + esc(d.id) + '"'
        + ' aria-expanded="false" style="--accent: var(--c-' + esc(d.id) + ')">'
        + '<span class="fw-card-title">' + esc(title(d)) + "</span>"
        + '<span class="fw-card-en">' + esc(d.name_en) + "</span>"
        + '<span class="fw-card-q">' + esc(d.question_zh) + "</span></button>";
    }).join("");
  }

  function archiveHtml(d) {
    const list = config.factors.filter(function (f) { return f.dimension === d.id; });
    return '<div class="fw-archive-head"><h3>' + esc(title(d)) + " · 研究档案</h3>"
      + '<button type="button" class="fw-close">收起</button></div>'
      + '<dl class="fw-archive-dl">'
      + "<div><dt>核心定位</dt><dd>" + esc(d.core_zh) + "</dd></div>"
      + "<div><dt>研究问题</dt><dd>" + esc(d.question_zh) + "</dd></div>"
      + "<div><dt>研究局限</dt><dd>" + esc(d.limitation_zh) + "</dd></div>"
      + "</dl>"
      + "<h4>所属指标（" + list.length + "）</h4>"
      + '<ul class="fw-factors">'
      + list.map(function (f) {
        return "<li><a href=\"#factor/" + encodeURIComponent(f.id) + '">' + esc(f.name_zh) + "</a>"
          + "<span>" + esc(f.definition_zh || "") + "</span></li>";
      }).join("")
      + "</ul>";
  }

  function setActive(dim) {
    document.querySelectorAll("#fw-root [data-dim]").forEach(function (el) {
      const on = el.getAttribute("data-dim") === dim;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-expanded", on ? "true" : "false");
    });
  }

  function open(dim) {
    const archive = document.getElementById("fw-archive");
    const d = config.dimensions.find(function (x) { return x.id === dim; });
    if (!archive || !d) return;
    selected = dim;
    setActive(dim);
    archive.innerHTML = archiveHtml(d);
    archive.hidden = false;
  }

  // 点击同一维度再次收起档案
  function select(dim) {
    if (selected === dim) return clear();
    open(dim);
  }

  function clear() {
    const archive = document.getElementById("fw-archive");
    selected = null;
    setActive(null);
    if (archive) { archive.hidden = true; archive.innerHTML = ""; }
  }

  function toggleInfo(force) {
    const btn = document.getElementById("fw-info-btn");
    const panel = document.getElementById("fw-info");
    if (!btn || !panel) return;
    const open = typeof force === "boolean" ? force : panel.hidden;
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function bindOnce() {
    const root = document.getElementById("fw-root");
    if (!root || root.dataset.bound) return;
    root.dataset.bound = "1";
    root.addEventListener("click", function (e) {
      if (e.target.closest("#fw-info-btn")) return toggleInfo();
      if (e.target.closest(".fw-close")) return clear();
      const n = e.target.closest("[data-dim]");
      if (n) select(n.getAttribute("data-dim"));
    });
    root.addEventListener("keydown", function (e) {
      if (e.key === "Escape") return toggleInfo(false);
      const n = e.target.closest && e.target.closest("[data-dim]");
      if (n && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        select(n.getAttribute("data-dim"));
      }
    });
  }

  // 由 app.js 在拿到 factors.json 后调用；cfg 即 factors.json 的整体内容
  function render(cfg) {
    const root = document.getElementById("fw-root");
    if (!root || !cfg || !Array.isArray(cfg.dimensions) || !Array.isArray(cfg.factors)) return;
    config = cfg;
    document.getElementById("fw-diagram").innerHTML = svgHtml();
    document.getElementById("fw-cards").innerHTML = cardsHtml();
    if (selected) open(selected); // 重新渲染后保留已展开的档案
    bindOnce();
  }

  window.Framework = { render: render };
})();
