"""数据源登记。与 config/sources.json 的 status 保持一致。

只有 status 为 tested 的来源会被采集。pending_terms、blocked、candidate
来源在条款或实测确认之前不会请求，对应指标保持 unavailable。
"""
ACTIVE_SOURCES = {"fred", "coinbase", "defillama"}

PENDING_SOURCES = {
    "coinmetrics": "条款待核（非商业许可冲突）",
    "okx": "条款待核（美国用户资格）",
    "deribit": "条款待核",
    "kraken": "条款待核",
    "farside": "条款待核（非正式接口）",
    "bgeometrics": "已实测可达（mvrv/sopr/puell/sth-mvrv，HTTP 200）；仅发布派生指标，授权待确认，未启用",
    "coinbase_derivatives": "需 API Key，合约代码待确认",
    "binance": "美国运行器受限（451）",
    "bitstamp": "robots.txt 禁止抓取",
}


def is_active(source_id: str) -> bool:
    return source_id in ACTIVE_SOURCES
