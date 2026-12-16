(() => {
  "use strict";
  const el = id => document.getElementById("lab-" + id);
  const buttons = [...document.querySelectorAll("[data-lab]")];
  const names = {B1:"一次买入", B2:"36 月定投", B3:"12 月定投", R1:"回撤减仓", R2:"条件定投", R3:"均线过滤", R4:"退出再入"};
  const money = x => Math.round(x).toLocaleString("en-US");
  const pct = x => (100*x).toFixed(1) + "%";
  let view = "goals", report, pending = false, strict = false;
  function open(key) {
    if (!buttons.some(button => button.dataset.lab === key)) return;
    view = key;
    const legacy = document.getElementById("legacy");
    legacy.hidden = key !== "risk";
    window.strategyView(key);
    for (const b of buttons) {
      const on = b.dataset.lab === key;
      b.setAttribute("aria-pressed", String(on));
      el(b.dataset.lab).hidden = !on;
    }
    el("context").hidden = key !== "risk";
    el("compare").hidden = key !== "risk";
    el("controls").hidden = key !== "goals";
    el("edit").setAttribute("aria-expanded","false");
    el("edit").textContent = "修改参数";
    if (key === "risk") window.Drawdown.show();
    if (!legacy.hidden) load();
  }
  buttons.forEach(b => b.onclick = () => open(b.dataset.lab));
  el("edit").onclick = () => {
    const show = el("controls").hidden;
    el("controls").hidden = !show;
    el("edit").setAttribute("aria-expanded",String(show));
    el("edit").textContent = show ? "收起参数" : "修改参数";
  };
  async function load() {
    if (report) return render();
    if (pending) return;
    pending = true;
    try {
      const res = await fetch("research/e012.json");
      if (!res.ok) throw Error(res.status);
      report = await res.json();
      initControls(report.config);
      render();
    } catch (err) {
      report = null;
      if (view === "risk") el("controls").hidden = false;
      el("controls").innerHTML = '历史结果读取失败 <button>重试</button>';
      el("controls").querySelector("button").onclick = load;
      console.error(err);
    } finally { pending = false; }
  }
  const state = {capital:0, years:3, targets:1, budgets:1, mode:0, cash:0, rule:"", weight:""};
  let selected = "", expanded = false;
  const keyOf = r => r.rule+"-"+r.weight;
  const label = r => names[r.rule]+" · "+r.weight+"%";
  const choice = (key,title,items) => `<div role="group" aria-label="${title}">${title}
    <div class="lab-options">${items.map((v,i)=>`<button type="button" data-key="${key}" data-i="${i}">${v}</button>`).join("")}</div></div>`;
  const slider = (key,title,values) => `<label>${title}<strong id="lab-${key}"></strong>
    <input type="range" data-range="${key}" min="0" max="${values.length-1}" aria-label="${title}">
    <span class="lab-ticks">${values.map(v=>`<span>${v}%</span>`).join("")}</span></label>`;
  function initControls(c) {
    const box = el("controls");
    box.innerHTML = choice("capital","初始本金",c.capital.map(v=>money(v)))+
      choice("years","持有期限",c.years.map(v=>v+" 年"))+
      slider("targets","目标年化",c.targets)+slider("budgets","风险上限",c.budgets)+
      choice("mode","风险口径",["峰值回撤","本金亏损"])+choice("cash","闲置资金",["零息","短债近似"])+
      choice("budgets","风险预设 · 仅调整上限",["保守 10%","稳健 20%","平衡 30%","进取 40%","高风险 50%"])+
      `<div class="lab-filters"><label>策略<select id="lab-rule"><option value="">全部策略</option>
      ${Object.entries(names).map(([id,name])=>`<option value="${id}">${name}</option>`).join("")}</select></label>
      <label>初始划拨<select id="lab-weight"><option value="">全部比例</option>
      ${c.weights.map(w=>`<option value="${w}">${w}%</option>`).join("")}</select></label>
      <label id="lab-strict-label"><input type="checkbox" id="lab-strict"> 仅看回撤从未超限的方案</label></div>`;
    box.onclick = e => {
      const btn = e.target.closest("button[data-key]");
      if (!btn) return;
      state[btn.dataset.key] = +btn.dataset.i;
      if (state.mode) strict = false;
      render();
    };
    box.oninput = e => {
      const key = e.target.id.slice(4);
      if (e.target.dataset.range) state[e.target.dataset.range] = +e.target.value;
      else if (key === "strict") strict = e.target.checked;
      else if (e.target.matches("select")) state[key] = e.target.value;
      else return;
      render();
    };
  }
  function sync(c) {
    el("controls").querySelectorAll("[data-key]").forEach(btn =>
      btn.setAttribute("aria-pressed",state[btn.dataset.key] === +btn.dataset.i));
    el("strict-label").hidden = !!state.mode;
    el("strict").checked = strict;
    const filters = [names[state.rule], state.weight && "划拨 "+state.weight+"%", strict && "回撤未超限"].filter(Boolean);
    el("scenario").textContent = [money(c.capital[state.capital]), c.years[state.years]+" 年",
      "年化 "+c.targets[state.targets]+"%", (state.mode?"本金亏损 ":"峰值回撤 ")+c.budgets[state.budgets]+"%",
      state.cash?"短债近似":"零息",...filters].join(" · ");
    el("controls").querySelectorAll("[data-range]").forEach(input=>{
      const k = input.dataset.range;
      const grade = ["保守","稳健","平衡","进取","高风险","高风险","高风险"];
      const value = c[k][state[k]]+"%" + (k==="budgets" ? " · "+grade[state[k]] : "");
      input.value = state[k];
      input.setAttribute("aria-valuetext",value);
      el(k).textContent = value;
    });
  }
  function allocation(r,cap,years) {
    const amount = cap*r.weight/100;
    const months = {B2:36,B3:12,R2:36}[r.rule];
    const plan = months ? `每月计划 ${(amount/months).toLocaleString("zh-CN",{maximumFractionDigits:2})} U，分 ${months} 期${years*12<months?"，本窗口最多 "+years*12+" 期":""}${r.rule==="R2"?"，回撤超过 50% 时跳过当期":""}` :
      {B1:"首日一次投入策略资金",R1:"按 BTC 回撤线性减仓，反弹时加仓",R3:"高于 200 日均线且回撤低于 50% 时持仓",R4:"回撤达到 50% 退出，恢复至 25% 以内重新进入"}[r.rule];
    return `<div class="lab-funding"><div class="lab-ring" style="--share:${r.weight}%"><b>${r.weight}%</b></div>
      <div><b>策略资金　${money(amount)}</b><br>现金储备　${money(cap-amount)}</div></div>
      <p>${plan}。</p><small>划拨比例不等于实际 BTC 仓位。策略账户与储备现金不再平衡。</small>`;
  }
  function distribution(r) {
    const [lo,mid,hi] = r.end;
    const at = hi>lo ? (mid-lo)/(hi-lo)*100 : 50;
    return `<div class="lab-dist"><div class="lab-line" style="--at:${at}%"></div>
      <div class="lab-values">${["P5","P50 · 中位数","P95"].map((p,i)=>`<span>${p}<b>${money(r.end[i])}</b></span>`).join("")}</div>
      <p class="dd-muted">横线表示历史期末资产的第 5 至第 95 百分位，圆点为中位数。两端并非最差和最好结果。</p></div>`;
  }
  function render() {
    if (view==="archive") return;
    const c = report.config;
    sync(c);
    const {targets:t,budgets:b,mode:m} = state;
    const cap = c.capital[state.capital], years = c.years[state.years];
    const rows = report.rows.filter(r=>r.capital===cap && r.years===years &&
      r.cash===(state.cash?"DGS3MO":"zero") && (!state.rule || r.rule===state.rule) &&
      (!state.weight || r.weight===+state.weight));
    const n = rows[0].n;
    const hits = (r,u=t,v=b) => (m?r.principal:r.joint)[u][v];
    const rank = (a,z) => hits(z)-hits(a) || a.worst-z.worst;
    const safe = rows.filter(r=>!r.breach[b]);
    const list = (strict ? safe : rows).sort(rank);
    const best = list[0];
    const current = list.find(r=>keyOf(r)===selected) || best;
    const note = `<p class="dd-muted">E-012 · 截至 2026-12-13 · ${n} 个重叠月度窗口，含已见测试期。${n<36?"窗口较少，请谨慎解读。":""}</p>`;
    const card = (title,value,detail) => `<div class="dd-card">${title}<strong>${value}</strong><small>${detail}</small></div>`;
    const summary = `<div class="lab-stats">${card("期末目标",money(cap*(1+c.targets[t]/100)**years),years+" 年 · 年化 "+c.targets[t]+"%")}
      ${card(m?"本金亏损上限":"允许从峰值回落",money(cap*c.budgets[b]/100),m?"相对初始本金":"以本金为峰值举例，随峰值变化")}
      ${card("最高同时达标率",best?pct(hits(best)/n):"—",best?hits(best)+" / "+n+" 个窗口 · "+list.length+" 档":"无符合方案")}
      ${card(m?"本金模式":"回撤从未超限",m?"双条件":safe.length+" / "+rows.length,m?"年化达标且本金亏损未超限":"筛选范围内 · 全部历史窗口")}</div>`;
    if (view==="risk") {
      const cells = c.targets.map((target,u)=>`<b>${target}%</b>`+c.budgets.map((budget,v)=>{
        const pool = strict ? rows.filter(r=>!r.breach[v]) : rows;
        if (!pool.length) return '<button disabled title="没有通过回撤筛选的方案">—</button>';
        const count = Math.max(...pool.map(r=>hits(r,u,v)));
        const text = `年化 ${target}%，风险上限 ${budget}%，同时达标 ${count}/${n}`;
        return `<button data-cell="${u},${v}" aria-label="${text}" title="${text}" aria-pressed="${u===t&&v===b}" style="--heat:${count/n}">${pct(count/n)}</button>`;
      }).join("")).join("");
      el("risk").innerHTML = `<section class="dd-card"><h3 class="dd-h3">收益目标 × ${m?"本金亏损":"峰值回撤"}上限</h3>
        <p class="dd-muted">${rows.length===1?"当前固定方案的同时达标率":"每格取当前 "+rows.length+" 档中的最高同时达标率，各格可能对应不同方案"}。点击格子查看方案。${strict?"横线表示该列没有通过回撤筛选的方案。":""}</p>
        <div class="lab-scroll"><div class="lab-map"><b>年化 ↓</b>${c.budgets.map(x=>'<b>'+x+'%</b>').join("")}${cells}</div></div>${note}</section>
        ${current ? `<section class="dd-card"><h3 class="dd-h3">期末资产 · ${label(current)}</h3>
        <p class="dd-muted">${current===best?"当前目标下同时达标率最高的方案":"资产配置中选中的方案"} · 同时达标 ${hits(current)}/${n}</p>${distribution(current)}</section>` :
          '<p class="lab-warning">当前上限没有符合筛选的配置，请修改参数。</p>'}`;
      el("risk").querySelectorAll("[data-cell]").forEach(btn=>btn.onclick=()=>{
        [state.targets,state.budgets]=btn.dataset.cell.split(",").map(Number);
        selected="";
        render();
        el("risk").querySelector('[data-cell][aria-pressed="true"]')?.focus();
      });
      return;
    }
    const candidates = best ? [
      ["风险优先", "最深峰谷回撤最小", [...list].sort((a,z)=>a.worst-z.worst || rank(a,z))[0]],
      ["综合达标优先","收益与风险同时达标最多",best],
      ["收益优先","期末资产中位数最高",[...list].sort((a,z)=>z.end[1]-a.end[1] || rank(a,z))[0]]
    ] : [];
    const unique = new Map();
    for (const [title,why,r] of candidates) {
      const key = keyOf(r);
      if (!unique.has(key)) unique.set(key,{r,titles:[],criteria:[]});
      unique.get(key).titles.push(title);
      unique.get(key).criteria.push(why);
    }
    const picks = [...unique.values()].map(({titles,criteria,r})=>`<button class="dd-card lab-pick" data-pick="${keyOf(r)}" aria-pressed="${current===r}">
      <span>${titles.join(" · ")}</span><small>${criteria.join("、")}</small><strong>${label(r)}</strong>
      <span>同时达标 <b>${hits(r)}/${n} · ${pct(hits(r)/n)}</b></span>
      <span>期末中位数 <b>${money(r.end[1])}</b></span>
      <span>最深回撤 <b>${pct(r.worst)}</b></span>
      <span>回撤超限 <b>${r.breach[b]}/${n}</b></span></button>`).join("");
    const table = list.map(r=>`<tr><th><button data-pick="${keyOf(r)}">${r.rule} ${label(r)}</button></th>
      <td>${money(cap*r.weight/100)}</td><td>${r.hits[t]}/${n}</td><td><b>${pct(hits(r)/n)}</b>　${hits(r)}/${n}</td>
      <td>${r.breach[b]}/${n}</td><td>${pct(r.worst)}</td>${r.end.map(x=>"<td>"+money(x)+"</td>").join("")}
      <td>${r.recovery==null?"—":r.recovery+" 天"}</td><td>${r.unresolved}/${n}</td></tr>`).join("");
    const box = el("goals");
    box.innerHTML = summary+`<div class="dd-cardhead"><h3 class="dd-h3">历史配置 · ${list.length} 档</h3>
      </div>
      ${m?'<p class="lab-warning">原结果未单列本金亏损超限次数。最深回撤、超限次数和风险优先仍按账户峰值计算。</p>':
        ""}
      ${!best?"<p>请放宽筛选条件或取消回撤筛选。</p>":`
      <div class="lab-picks">${picks}</div>
      <section class="dd-card" id="lab-detail" tabindex="-1"><h3 class="dd-h3">${current.rule}　${label(current)} · 初始资金分配</h3>
      <div class="lab-plan">${allocation(current,cap,years)}</div><button id="lab-more">查看期末资产与风险 →</button></section>
      <details class="dd-card" ${expanded?"open":""}><summary>全部 ${list.length} 档配置 · 按同时达标率排序</summary>
      <div class="lab-scroll"><table><thead><tr>${["策略 · 划拨比例","划拨金额","年化达标","同时达标 ↓","回撤超限","最深回撤","期末 P5","期末 P50","期末 P95","恢复中位数","未恢复"].map(x=>"<th>"+x+"</th>").join("")}</tr></thead>
      <tbody>${table}</tbody></table></div><p class="dd-muted">点击策略名查看分配。恢复天数仅统计最大回撤后已回到前高的窗口。</p></details>`}${note}`;
    const details = box.querySelector("details");
    if (details) details.ontoggle = () => { if(details.isConnected) expanded=details.open; };
    box.querySelectorAll("[data-pick]").forEach(btn=>btn.onclick=()=>{
      selected=btn.dataset.pick;
      render();
      el("detail").focus();
    });
    if (el("more")) el("more").onclick = () => {
      open("risk");
      buttons[1].focus();
      buttons[1].scrollIntoView({block:"start"});
    };
  }
  function route() { if (location.hash === "#drawdown") open(view); }
  window.addEventListener("hashchange",route);
  route();
})();
