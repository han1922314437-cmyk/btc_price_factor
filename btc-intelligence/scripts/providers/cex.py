"""CEX 公开数据：OKX（资金费率、日线收盘价）与 Coinbase（日线收盘价）。

仅本机私有展示（OKX / Coinbase 的公开数据条款待核，未确认可公开发布）。
不需要 API Key。解析失败抛出 ProviderError，由调用方保留旧值。
"""

import datetime as dt
from typing import Dict, List, Tuple

import requests

from .errors import ProviderError

TIMEOUT = 30
HEADERS = {"User-Agent": "btc-intelligence-local/1.0 (personal research)"}
OKX = "https://www.okx.com"
CB = "https://api.exchange.coinbase.com"


def _get(url: str, params: dict):
    try:
        r = requests.get(url, params=params, headers=HEADERS, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise ProviderError(f"请求失败 {url}：{e}")
    if r.status_code != 200:
        raise ProviderError(f"HTTP {r.status_code} {url}")
    try:
        return r.json()
    except ValueError:
        raise ProviderError(f"非 JSON 响应 {url}")


def _utc_date(ms: int) -> str:
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).date().isoformat()


# ---------- OKX 永续资金费率 ----------

def parse_okx_funding(payload: dict) -> List[Tuple[str, float]]:
    """返回 [(结算日期 UTC, 单次结算费率 %)]，按时间升序，去重。"""
    if str(payload.get("code")) != "0":
        raise ProviderError(f"OKX 资金费率返回错误：{payload.get('msg')}")
    rows = payload.get("data")
    if not isinstance(rows, list):
        raise ProviderError("OKX 资金费率结构异常")
    seen, out = set(), []
    for r in rows:
        try:
            ts = int(r["fundingTime"])
            rate = float(r["realizedRate"] or r["fundingRate"]) * 100
        except (KeyError, TypeError, ValueError):
            raise ProviderError("OKX 资金费率字段异常")
        if ts in seen:
            continue
        seen.add(ts)
        out.append((ts, _utc_date(ts), rate))
    out.sort()
    return [(d, v) for _, d, v in out]


def fetch_okx_funding(instId: str = "BTC-USDT-SWAP", settlements: int = 1200) -> List[Tuple[str, float]]:
    """分页拉取约 settlements 次结算（8 小时一次，1200 ≈ 400 天）。"""
    collected = []
    after = None
    while len(collected) < settlements:
        params = {"instId": instId, "limit": 100}
        if after:
            params["after"] = after
        payload = _get(f"{OKX}/api/v5/public/funding-rate-history", params)
        page = parse_okx_funding(payload)
        if not page:
            break
        collected.extend(page)
        after = min(int(r["fundingTime"]) for r in payload["data"])
    return sorted(set(collected))


# ---------- OKX / Coinbase 日线收盘 ----------

def parse_okx_daily_close(payload: dict) -> Dict[str, float]:
    """OKX history-candles：row[0]=开盘时间(ms)，row[4]=收盘，row[8]=是否已确认（'1'）。只取已完成的日线。"""
    if str(payload.get("code")) != "0":
        raise ProviderError(f"OKX K 线返回错误：{payload.get('msg')}")
    out = {}
    for r in payload.get("data", []):
        if len(r) < 9:
            raise ProviderError("OKX K 线字段数不足")
        if r[8] != "1":
            continue  # 当日未完成
        out[_utc_date(int(r[0]))] = float(r[4])
    if not out:
        raise ProviderError("OKX 未解析到已完成日线")
    return out


def fetch_okx_daily_close(instId: str = "BTC-USDT", days: int = 400) -> Dict[str, float]:
    out, after = {}, None
    while len(out) < days:
        params = {"instId": instId, "bar": "1D", "limit": 100}
        if after:
            params["after"] = after
        payload = _get(f"{OKX}/api/v5/market/history-candles", params)
        page = parse_okx_daily_close(payload)
        if not page:
            break
        out.update(page)
        after = min(int(r[0]) for r in payload["data"])
    return out


def parse_coinbase_daily_close(rows: list) -> Dict[str, float]:
    """Coinbase candles：[time(秒), low, high, open, close, volume]，最新在前。"""
    if not isinstance(rows, list):
        raise ProviderError("Coinbase K 线结构异常")
    out = {}
    now = dt.datetime.now(dt.timezone.utc).date().isoformat()
    for r in rows:
        if not isinstance(r, list) or len(r) < 5:
            raise ProviderError("Coinbase K 线字段数不足")
        d = _utc_date(int(r[0]) * 1000)
        if d == now:
            continue  # 当日未完成
        out[d] = float(r[4])
    if not out:
        raise ProviderError("Coinbase 未解析到已完成日线")
    return out


def fetch_coinbase_daily_close(product: str = "BTC-USD") -> Dict[str, float]:
    rows = _get(f"{CB}/products/{product}/candles", {"granularity": 86400})
    return parse_coinbase_daily_close(rows)


# ---------- OKX 未平仓合约（日线，BTC 计价） ----------

def parse_okx_oi_history(payload: dict) -> List[Tuple[str, float]]:
    """OKX rubik open-interest-history：row = [ts(ms), oi(张), oi(BTC), oi(USD)]。
    取第 3 列（BTC 计价），返回 [(UTC 日期, BTC)]，按日期升序。"""
    if str(payload.get("code")) != "0":
        raise ProviderError(f"OKX 未平仓返回错误：{payload.get('msg')}")
    rows = payload.get("data")
    if not isinstance(rows, list) or not rows:
        raise ProviderError("OKX 未平仓结构异常或为空")
    seen, out = set(), {}
    for r in rows:
        if not isinstance(r, list) or len(r) < 3:
            raise ProviderError("OKX 未平仓字段数不足")
        d = _utc_date(int(r[0]))
        if d in seen:
            raise ProviderError(f"OKX 未平仓日期重复：{d}")
        seen.add(d)
        out[d] = float(r[2])
    return sorted(out.items())


def fetch_okx_oi_history(instId: str = "BTC-USDT-SWAP", limit: int = 100) -> List[Tuple[str, float]]:
    out = {}
    params = {"instId": instId, "period": "1D", "limit": min(limit, 100)}
    now_ms = dt.datetime.now(dt.timezone.utc).timestamp() * 1000
    while len(out) < limit:
        payload = _get(f"{OKX}/api/v5/rubik/stat/contracts/open-interest-history", params)
        if str(payload.get("code")) == "0" and payload.get("data") == [] and out:
            break
        page = parse_okx_oi_history(payload)
        timestamps = [int(row[0]) for row in payload["data"]]
        earliest = min(timestamps)
        if "end" in params and earliest > params["end"]:
            break
        completed = {_utc_date(ts) for ts in timestamps if ts + 86400000 <= now_ms}
        out.update((day, value) for day, value in page if day in completed)
        params["end"] = earliest - 1
    return sorted(out.items())[-limit:]


# ---------- OKX 强平订单（近期窗口，BTC-USDT 永续） ----------
BTC_USDT_SWAP_CT_VAL = 0.01  # 1 张 = 0.01 BTC（由未平仓合约的张数与 BTC 数换算验证）


def parse_okx_liquidations(payload: dict) -> List[dict]:
    """返回扁平事件列表：{ts(ms), side(long/short), sz(张), px(USDT)}。
    OKX 的 posSide 为被强平的仓位方向（long=多单被强平）。"""
    if str(payload.get("code")) != "0":
        raise ProviderError(f"OKX 强平返回错误：{payload.get('msg')}")
    out = []
    for group in payload.get("data", []):
        for d in group.get("details", []):
            try:
                out.append({
                    "ts": int(d["ts"]),
                    "side": d["posSide"],
                    "sz": float(d["sz"]),
                    "px": float(d["bkPx"]),
                })
            except (KeyError, TypeError, ValueError):
                raise ProviderError("OKX 强平字段异常")
    return out


def fetch_okx_liquidations(instFamily: str = "BTC-USDT") -> List[dict]:
    payload = _get(f"{OKX}/api/v5/public/liquidation-orders",
                   {"instType": "SWAP", "uly": instFamily, "state": "filled", "limit": 100})
    return parse_okx_liquidations(payload)


# ---------- OKX 现货主动买卖量（日线，BTC） ----------

def parse_okx_taker_volume(payload: dict) -> List[Tuple[str, float, float]]:
    """OKX rubik taker-volume（SPOT）：row = [ts(ms), 第一列, 第二列]。
    列顺序按 OKX 文档约定为 [ts, sellVol, buyVol]；部署前需在本机用一次实际输出核对。
    返回 [(UTC 日期, sell, buy)]，按日期升序，去重。"""
    if str(payload.get("code")) != "0":
        raise ProviderError(f"OKX 主动买卖量返回错误：{payload.get('msg')}")
    rows = payload.get("data")
    if not isinstance(rows, list) or not rows:
        raise ProviderError("OKX 主动买卖量结构异常或为空")
    out = {}
    for r in rows:
        if not isinstance(r, list) or len(r) < 3:
            raise ProviderError("OKX 主动买卖量字段数不足")
        d = _utc_date(int(r[0]))
        if d in out:
            raise ProviderError(f"OKX 主动买卖量日期重复：{d}")
        out[d] = (float(r[1]), float(r[2]))
    return sorted((d, v[0], v[1]) for d, v in out.items())


def fetch_okx_taker_volume(ccy: str = "BTC", limit: int = 100) -> List[Tuple[str, float, float]]:
    payload = _get(f"{OKX}/api/v5/rubik/stat/taker-volume",
                   {"ccy": ccy, "instType": "SPOT", "period": "1D", "limit": limit})
    return parse_okx_taker_volume(payload)
