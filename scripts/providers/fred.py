"""FRED 宏观序列（fredgraph.csv）解析。

只接受带正确表头的 CSV。遇到 HTML 或表头不符，抛出 ProviderError，
调用方必须保留旧值并标注，不得覆盖为空。
"""
import csv
import io
from typing import List, Optional, Tuple

from .errors import ProviderError

Observation = Tuple[str, Optional[float]]


def parse_fred_csv(text: str, series_id: str) -> List[Observation]:
    stripped = text.lstrip()
    if stripped[:1] == "<" or stripped.lower().startswith("<!doctype"):
        raise ProviderError("FRED 返回 HTML，拒绝解析")
    reader = csv.reader(io.StringIO(text))
    try:
        header = next(reader)
    except StopIteration:
        raise ProviderError("FRED 返回空内容")
    if [h.strip() for h in header] != ["observation_date", series_id]:
        raise ProviderError(f"FRED 表头不符：{header}")
    out: List[Observation] = []
    seen = set()
    for row in reader:
        if not row or len(row) < 2:
            continue
        date, raw = row[0].strip(), row[1].strip()
        if date in seen:
            raise ProviderError(f"重复日期：{date}")
        seen.add(date)
        if raw in ("", "."):
            value = None
        else:
            try:
                value = float(raw)
            except ValueError:
                raise ProviderError(f"非数值：{date} {raw}")
        out.append((date, value))
    return out
