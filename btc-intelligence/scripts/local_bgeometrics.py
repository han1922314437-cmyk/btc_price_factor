#!/usr/bin/env python3
"""仅本机：用免费 Key 抓取 BGeometrics 指标，写入 public/data/local/（不公开）。

- Key 必须从环境变量 BGEOMETRICS_TOKEN 读取，只在本机使用。
- 输出目录已在 .gitignore 中，不会进入仓库、数据分支或 GitHub Pages。
- 在 GitHub Actions（GITHUB_ACTIONS 存在）中直接拒绝运行，防止同一 Key 跨系统使用。
- 每次运行约 10 次 BGeometrics 请求（免费层每天 15 次），每天只运行一次。
- 全网算力来自 mempool.space，单位换算为 EH/s（H/s ÷ 1e18）。
- mempool.space 数据条款待确认，因此本脚本只写入本机私有目录。

用法（本机）：
  export BGEOMETRICS_TOKEN=你的免费Key
  python3 scripts/local_bgeometrics.py
"""
import datetime as dt
import json
import os
import sys
import warnings

warnings.filterwarnings("ignore", message=".*NotOpenSSLWarning.*")
warnings.filterwarnings("ignore", category=UserWarning, module="urllib3")

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from providers.bgeometrics import fetch_series  # noqa: E402
from providers import mempool  # noqa: E402
from providers import cex  # noqa: E402
from factors import derived  # noqa: E402
from providers.errors import ProviderError  # noqa: E402

PUBLIC = os.path.join(os.path.dirname(HERE), "public")
OUT = os.path.join(PUBLIC, "data", "local")
NOTICE = "仅本机私有数据：第三方原始数值，未获授权，禁止发布或提交到仓库。"

# 页面上的因子 id -> (单位, 是否保存历史序列)
RAW_FACTORS = {
    "realized_price": "usd", "mvrv": "ratio", "sopr": "ratio", "puell": "ratio", "sth_mvrv": "ratio",
    "lth_supply": "btc", "supply_in_loss": "percent", "seller_exhaustion": "coefficient",
}


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def write_atomic(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, path)


def main():
    if os.environ.get("GITHUB_ACTIONS"):
        print("拒绝运行：本脚本只允许在本机使用，不得在 GitHub Actions 中运行。", file=sys.stderr)
        return 2
    if not os.environ.get("BGEOMETRICS_TOKEN", "").strip():
        print("未设置 BGEOMETRICS_TOKEN。请先在终端 export 免费 Key（不要写入文件或聊天）。", file=sys.stderr)
        return 2

    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    latest, series_out = {}, {}

    circulating = None
    rate_limited = False
    for fid, unit in RAW_FACTORS.items():
        if rate_limited:
            print(f"  ! {fid}: 已限流，本次不再请求（保留旧的本机值）")
            continue
        try:
            if fid in ("supply_in_loss", "seller_exhaustion") and circulating is None:
                circulating = fetch_series("circulating_btc")
            if fid == "supply_in_loss":
                pts = derived.supply_in_loss_percent(fetch_series("loss_btc"), circulating)
            elif fid == "seller_exhaustion":
                price = load_json(os.path.join(PUBLIC, "data", "series", "price.json")) or {}
                pts = derived.seller_exhaustion_series(fetch_series("profit_btc"), circulating, price.get("points", []))
            else:
                pts = fetch_series(fid)
        except ProviderError as e:
            print(f"  ! {fid}: {e}（保留旧的本机值）")
            rate_limited = rate_limited or "429" in str(e)
            continue
        if not pts:
            print(f"  ! {fid}: 无有效数据")
            continue
        d, v = pts[-1]
        latest[fid] = {"value": round(v, 6), "observation_at": d, "fetched_at": now}
        series_out[fid] = {"unit": unit, "points": pts}
        if fid == "mvrv":
            duration = derived.duration_below_rp_series(pts)
            latest["duration_below_rp"] = {"value": duration[-1][1], "observation_at": d, "fetched_at": now}
            series_out["duration_below_rp"] = {"unit": "days", "points": duration}
        print(f"  {fid:12} {v:.4f}  ({d}, {len(pts)} 条)")

    # 全网算力（mempool.space，本机私有，条款待确认）：当前值，单位 EH/s（H/s ÷ 1e18）
    try:
        hr = mempool.fetch_hashrate("3y")
        if hr:
            d, hs = hr[-1]
            ehs = hs / 1e18
            latest["hashrate"] = {"value": round(ehs, 2), "observation_at": d, "fetched_at": now}
            series_out["hashrate"] = {"unit": "eh_s", "points": [(day, round(v / 1e18, 2)) for day, v in hr]}
            ribbons = derived.hash_ribbons_series(series_out["hashrate"]["points"], now[:10])
            if ribbons:
                day, spread, _, _ = ribbons[-1]
                latest["hash_ribbons"] = {"value": spread, "observation_at": day, "fetched_at": now, "source_id": "mempool-local"}
                series_out["hash_ribbons"] = {"unit": "percent", "points": ribbons}
            print(f"  {'hashrate':12} {ehs:.1f} EH/s  ({d}, {len(hr)} 条)")
    except ProviderError as e:
        print(f"  ! mempool 算力: {e}（保留旧的本机值）")

    # 现货 BTC ETF 近 20 个美国交易日净流量：BGeometrics etf-flow-btc（BTC）× 本机价格序列（收盘价）
    if rate_limited:
        print("  ! etf_flow_20d: 已限流，本次不再请求（保留旧的本机值）")
    else:
        try:
            flows = fetch_series("etf_flow")
            price_doc = load_json(os.path.join(PUBLIC, "data", "series", "price.json")) or {}
            prices = {d: v for d, v in price_doc.get("points", [])}
            etf = derived.etf_flow_usd_20d(flows, prices, 20)
            if etf:
                d, v = etf[-1]
                latest["etf_flow_20d"] = {"value": v, "observation_at": d, "fetched_at": now, "source": "bgeometrics_btc_x_close"}
                series_out["etf_flow_20d"] = {"unit": "usd_millions", "points": etf, "source": "bgeometrics_btc_x_close"}
                print(f"  {'etf_flow_20d':12} {v:+.2f} 百万美元  ({d}, {len(etf)} 条，BTC×收盘价近似)")
            else:
                print("  ! etf_flow_20d: 有效交易日不足 20 天或缺少价格，未计算")
        except ProviderError as e:
            print(f"  ! etf_flow_20d: {e}（保留旧的本机值）")

    # CEX 公开数据（OKX 资金费率、OKX/Coinbase 日线）：本机私有，无需 Key
    try:
        funding = cex.fetch_okx_funding("BTC-USDT-SWAP", 1200)
        f7 = derived.funding_7d_series(funding, 21)
        if f7:
            d, v = f7[-1]
            latest["funding_7d"] = {"value": round(v, 6), "observation_at": d, "fetched_at": now, "source": "okx"}
            series_out["funding_7d"] = {"unit": "percent", "points": f7}
            print(f"  {'funding_7d':12} {v:+.4f} %  ({d}, OKX 结算 {len(funding)} 次)")
    except ProviderError as e:
        print(f"  ! funding_7d: {e}（保留旧的本机值）")
    try:
        okx_c = cex.fetch_okx_daily_close("BTC-USDT", 400)
        cb_c = cex.fetch_coinbase_daily_close("BTC-USD")
        prem = derived.coinbase_premium_series(cb_c, okx_c)
        if prem:
            d, v = prem[-1]
            latest["coinbase_premium"] = {"value": v, "observation_at": d, "fetched_at": now, "source": "coinbase_vs_okx_usdt"}
            series_out["coinbase_premium"] = {"unit": "percent", "points": prem}
            print(f"  {'coinbase_prem':12} {v:+.4f} %  ({d}, {len(prem)} 条)")
    except ProviderError as e:
        print(f"  ! coinbase_premium: {e}（保留旧的本机值）")

    # 未平仓合约（OKX 永续 BTC-USDT-SWAP，日线，BTC 计价）
    try:
        history_path = os.path.join(OUT, "series", "open_interest.json")
        saved = dict((load_json(history_path) or {}).get("points", []))
        saved.update(cex.fetch_okx_oi_history("BTC-USDT-SWAP", 1100))
        oi = sorted(saved.items())
        if oi:
            d, v = oi[-1]
            latest["open_interest"] = {"value": round(v, 2), "observation_at": d, "fetched_at": now, "source": "okx"}
            series_out["open_interest"] = {"unit": "btc", "points": [(day, round(x, 2)) for day, x in oi]}
            print(f"  {'open_interest':12} {v:,.2f} BTC  ({d}, {len(oi)} 条)")
    except ProviderError as e:
        print(f"  ! open_interest: {e}（保留旧的本机值）")

    # 现货累计成交量差（CVD）：OKX 现货主动买卖量（BTC，日线），CVD = 累计(买 - 卖)
    try:
        tv = cex.fetch_okx_taker_volume("BTC", 100)
        today_utc = dt.datetime.now(dt.timezone.utc).date().isoformat()
        cvd = derived.spot_cvd_series(tv, today_utc)
        if cvd:
            d, v = cvd[-1]
            latest["spot_cvd"] = {"value": v, "observation_at": d, "fetched_at": now, "source": "okx_taker_volume"}
            series_out["spot_cvd"] = {"unit": "btc", "points": cvd}
            print(f"  {'spot_cvd':12} {v:,.2f} BTC  ({d}, {len(cvd)} 条)")
    except ProviderError as e:
        print(f"  ! spot_cvd: {e}（保留旧的本机值）")

    # 多空强平量：OKX 近期强平窗口无历史，本机每次运行时按事件去重累积到 data/local/liquidations_events.json
    liq_path = os.path.join(HERE, "..", "data", "local", "liquidations_events.json")
    try:
        os.makedirs(os.path.dirname(liq_path), exist_ok=True)
        store = load_json(liq_path) or {"events": {}}
        events = store.get("events", {})
        today = dt.datetime.now(dt.timezone.utc).date().isoformat()
        seen_now = 0
        for ev in cex.fetch_okx_liquidations("BTC-USDT"):
            date = cex._utc_date(ev["ts"])
            usd = ev["sz"] * cex.BTC_USDT_SWAP_CT_VAL * ev["px"]
            key = f'{ev["ts"]}|{ev["side"]}|{ev["sz"]}|{ev["px"]}'
            if key not in events:
                events[key] = {"date": date, "usd": round(usd, 2), "side": ev["side"]}
                seen_now += 1
        cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=400)).date().isoformat()
        events = {k: v for k, v in events.items() if v["date"] >= cutoff}
        write_atomic(liq_path, {"events": events})
        liq = derived.liquidation_daily_usd_m(events, today)
        if liq:
            d, v = liq[-1]
            latest["liquidations"] = {"value": v, "observation_at": d, "fetched_at": now, "source": "okx_accumulated"}
            series_out["liquidations"] = {"unit": "usd_millions", "points": liq}
            print(f"  {'liquidations':12} {v:,.2f} 百万美元  ({d}, 累积 {len(liq)} 天，本次新增事件 {seen_now}；下限估计)")
        else:
            print("  ! liquidations: 尚无已完成日期的强平记录（需多次运行累积）")
    except ProviderError as e:
        print(f"  ! liquidations: {e}（保留旧的本机值）")

    try:
        import local_leverage
        local_leverage.main()
    except (OSError, ValueError, KeyError) as e:
        print(f"  ! 市场结构比例更新失败：{e}（保留上次文件）")

    # 合并（放在所有指标计算之后）：本次失败的指标保留上次成功的值
    prev = load_json(os.path.join(OUT, "bgeometrics.json")) or {}
    merged = dict(prev.get("factors", {}))
    merged.update(latest)

    for fid, s in series_out.items():
        write_atomic(os.path.join(OUT, "series", fid + ".json"),
                     {"id": fid, "unit": s["unit"], "private": True, "points": s["points"]})
    if merged:
        write_atomic(os.path.join(OUT, "bgeometrics.json"),
                     {"private": True, "notice": NOTICE, "fetched_at": now, "factors": merged})
    print(f"\n本次成功 {len(latest)} 项，本机共 {len(merged)} 项（失败项保留上次值）")
    print(f"写入目录：{OUT}")
    return 0 if latest else 1


if __name__ == "__main__":
    sys.exit(main())
