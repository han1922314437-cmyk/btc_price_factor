"""BGeometrics（bitcoin-data.com）链上端点的抓取与解析。

决定（D2 与再分发）：
- 不购买付费 Token，只用匿名接口（每小时 10 次，本项目每天约 4 次请求）。
- 只发布由我们计算出的派生指标，不发布其原始序列。
  原始数据只在内存中使用，本模块不写任何文件。

当前状态：未启用（见 registry.py）。仅在条款确认后由 update_data.py 调用。
"""
import os
from typing import List, Tuple

import requests

from .errors import ProviderError

BASE = "https://bitcoin-data.com/v1/"
TIMEOUT = 30
UA = {"User-Agent": "btc-intelligence/1.0 (research dashboard)"}

# 端点 -> 字段名（已于 2026-12-14 本机探测确认：HTTP 200，1455 条）
ENDPOINTS = {
    "mvrv": ("mvrv", "mvrv"),
    "realized_price": ("realized-price", "realizedPrice"),
    "profit_btc": ("supply-profit", "supplyProfitBtc"),
    "loss_btc": ("supply-loss", "supplyLossBtc"),
    "circulating_btc": ("supply-current", "supplyCurrent"),
    "sopr": ("sopr", "sopr"),
    "puell": ("puell-multiple", "puellMultiple"),
    "sth_mvrv": ("sth-mvrv", "sthMvrv"),
    # 2026-12-14 本机探测（免费 Key）确认：HTTP 200，字段名如下
    "lth_supply": ("long-term-hodler-supply-btc", "longTermHodlerSupplyBtc"),
    "lth_net_30d": ("lth-net-position-change-30d-btc", "lthNetPositionChange30dBtc"),
    "hashrate": ("hashrate", "hashrate"),  # 单位为 TH/s（与 Coin Metrics 量级一致）
    # 现货 BTC ETF 每日净流量（BTC 计价）；字段名未知，按返回结构自动识别并打印
    "etf_flow": ("etf-flow-btc", None),
}


def parse_bgeometrics(rows: list, field: str) -> List[Tuple[str, float]]:
    """把 [{"d": "YYYY-MM-DD", field: value}, ...] 解析为 [(date, value)]，按日期升序。

    拒绝：非列表、字段缺失或非数值、日期重复。缺失值（null）会被跳过，不补 0。
    """
    if not isinstance(rows, list):
        raise ProviderError("BGeometrics 返回格式不是列表")
    if rows and not any(isinstance(r, dict) and field in r for r in rows):
        # 字段在所有记录中都不存在：接口结构已变，不能当作"全部为空"
        raise ProviderError(f"BGeometrics 缺少字段 {field}，接口结构可能已变化")
    out = []
    for r in rows:
        if not isinstance(r, dict):
            raise ProviderError("BGeometrics 记录不是对象")
        v = r.get(field)
        if v is None:
            continue
        try:
            value = float(v)
            day = str(r["d"])
        except (KeyError, TypeError, ValueError):
            raise ProviderError(f"BGeometrics 记录字段异常（{field}）")
        if len(day) != 10 or day[4] != "-" or day[7] != "-":
            raise ProviderError(f"BGeometrics 日期格式异常：{day}")
        out.append((day, value))
    out.sort(key=lambda x: x[0])
    days = [d for d, _ in out]
    if len(set(days)) != len(days):
        raise ProviderError("BGeometrics 日期重复")
    return out


def fetch_series(name: str) -> List[Tuple[str, float]]:
    """抓取一个端点并解析。失败抛出 ProviderError，由调用方决定如何降级。

    免费 Key 从环境变量 BGEOMETRICS_TOKEN 读取，通过 URL 参数 ?token= 发送（文档支持）。
    Key 只在本机使用，不写入任何输出文件。
    """
    path, field = ENDPOINTS[name]
    token = os.environ.get("BGEOMETRICS_TOKEN", "").strip()
    params = {"token": token} if token else None
    fixed_field = field
    try:
        r = requests.get(BASE + path, headers=UA, params=params, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise ProviderError(f"BGeometrics 请求失败：{type(e).__name__}") from None
    if r.status_code == 429:
        raise ProviderError("BGeometrics 限流（HTTP 429），本次跳过")
    if r.status_code != 200:
        raise ProviderError(f"BGeometrics HTTP {r.status_code}")
    try:
        rows = r.json()
        if fixed_field is None and isinstance(rows, list) and rows:
            keys = [k for k in rows[0].keys() if k not in ("d", "unixTs")]
            if len(keys) != 1:
                raise ProviderError(f"BGeometrics {name} 数值字段不唯一：{keys}")
            field = keys[0]
            print(f"  [{name}] 自动识别字段：{field}")
    except ValueError:
        raise ProviderError("BGeometrics 返回不是 JSON")
    return parse_bgeometrics(rows, field)
