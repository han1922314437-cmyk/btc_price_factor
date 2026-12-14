"""Farside Investors 美国现货 BTC ETF 每日净流量（美元，百万）。

数据来源：Farside 全量页 https://farside.co.uk/bitcoin-etf-flow-all-data/ 的 Total 列。
当前为手动导出模式：脚本不自动抓取（Farside 对脚本请求返回 403），
由用户在浏览器中复制表格，保存为 data/local/farside_etf_flow.csv 后读取。
仅本机私有展示（访问条款待核，未确认可公开发布）。
- 节假日行所有数据列为 "-"，直接跳过（不计入交易日）。
- 解析失败或结构变化时抛出 ProviderError，由调用方保留旧值。
"""

import datetime as dt
from html.parser import HTMLParser
from typing import List, Optional, Tuple

from .errors import ProviderError


class _TableParser(HTMLParser):
    """收集页面中第一个包含 'Date' 与 'Total' 表头的表格的所有行。"""

    def __init__(self):
        super().__init__()
        self.rows: List[List[str]] = []
        self._row = None
        self._cell = None
        self._depth = 0

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self._depth += 1
        elif tag == "tr" and self._depth:
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._cell is not None and self._row is not None:
            self._row.append(" ".join("".join(self._cell).split()))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if self._row:
                self.rows.append(self._row)
            self._row = None
        elif tag == "table" and self._depth:
            self._depth -= 1

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


def _parse_number(text: str) -> Optional[float]:
    t = text.strip().replace(",", "")
    if t in ("", "-", "—"):
        return None
    neg = t.startswith("(") and t.endswith(")")
    if neg:
        t = t[1:-1]
    try:
        v = float(t)
    except ValueError:
        raise ProviderError(f"Farside 数值无法解析：{text!r}")
    return -v if neg else v


def parse_farside_html(html: str) -> List[Tuple[str, float]]:
    """返回 [(YYYY-MM-DD, total_usd_m)]，按日期升序，已跳过节假日行。"""
    p = _TableParser()
    p.feed(html)
    return parse_rows(p.rows)


def parse_manual_csv(text: str) -> List[Tuple[str, float]]:
    """解析手动导出的表格（CSV 或制表符分隔，需包含 Date 与 Total 列）。"""
    import csv
    import io
    sample = text[:2000]
    delim = "\t" if sample.count("\t") > sample.count(",") else ","
    rows = [[c.strip() for c in r] for r in csv.reader(io.StringIO(text), delimiter=delim) if any(c.strip() for c in r)]
    return parse_rows(rows)


def parse_rows(rows: List[List[str]]) -> List[Tuple[str, float]]:
    header_idx = None
    for i, r in enumerate(rows):
        if r and r[0].lower() == "date" and any(c.lower() == "total" for c in r):
            header_idx = i
            break
    if header_idx is None:
        raise ProviderError("Farside 页面未找到 Date/Total 表头，结构可能已变化")
    total_col = [c.lower() for c in rows[header_idx]].index("total")

    out: List[Tuple[str, float]] = []
    seen = set()
    for r in rows[header_idx + 1:]:
        if not r:
            continue
        try:
            d = dt.datetime.strptime(r[0], "%d %b %Y").date().isoformat()
        except ValueError:
            continue  # 汇总行（Total/Average/Maximum 等）
        if d in seen:
            raise ProviderError(f"Farside 日期重复：{d}")
        seen.add(d)
        cells = r[1:]
        if cells and all(c.strip() in ("-", "") for c in cells[:-1]):
            continue  # 节假日行
        if total_col >= len(r):
            raise ProviderError(f"Farside 行列数不足：{d}")
        v = _parse_number(r[total_col])
        if v is None:
            continue
        out.append((d, v))
    if not out:
        raise ProviderError("Farside 未解析到任何有效交易日")
    out.sort(key=lambda x: x[0])
    return out
