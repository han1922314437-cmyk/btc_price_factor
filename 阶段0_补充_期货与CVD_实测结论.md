# 阶段 0 补充：期货与 CVD 的 GitHub Actions 实测结论

运行信息：GitHub Actions（ubuntu-latest），运行器国家 **US**，运行时间 2026-12-14 03:41 UTC，仓库 han1922314437-cmyk/btc_price_factor，提交 8cd1412，运行 #1。原始结果见 `precheck-results.txt`。

## 1. 实测结果

| 端点 | HTTP | 结论 |
|---|---|---|
| OKX 资金费率（当前） | 200 | 通过 |
| OKX 资金费率历史 | 200 | 通过 |
| OKX 未平仓量（当前） | 200 | 通过，时间戳为当前时间，此前的滞后判断为沙箱缓存所致 |
| OKX 未平仓量历史（1D） | 200 | 通过，最新一根为 UTC+8 的 12 月 14 日零点（UTC 12 月 13 日 16:00） |
| OKX 现货 taker-volume（1D） | 200 | 通过，可用于现货 CVD |
| OKX 合约 taker-volume（1D） | 200 | 通过，可用于合约 CVD |
| Deribit 资金费率历史（BTC-PERPETUAL） | 200 | 通过，BTC 本位口径 |
| Kraken Futures 行情 | 200 | 通过，含资金费率与未平仓量 |
| Coinbase BTC-USD 日线 | 200 | 通过 |
| Binance 合约 ping（对照） | 451 | 受阻，提示“受限地区” |
| Binance 现货 K 线（对照） | 451 | 受阻，提示“受限地区” |

Binance 的 451 响应明确引用了其条款中的地区限制，说明 GitHub 美国运行器无法使用 Binance，支持放弃 Binance 改用 OKX 的决定。

## 2. 结论

技术可达性已经确认：在 GitHub Actions 美国运行器上，OKX 的资金费率、未平仓量和现货/合约 taker-volume 都能正常获取。因此 funding_7d、open_interest 和 spot_cvd 三项 P0 指标在技术上可以接入，主来源为 OKX，备用为 Deribit（仅资金费率）。

## 3. 唯一剩余阻塞：服务条款

OKX、Deribit、Kraken 的服务条款都限制美国用户交易。技术可达并不代表条款允许本项目用美国运行器获取这些公开行情用于数据发布。需要逐个核对以下内容后，才能把它们列为生产数据来源：

1. 公开行情接口是否允许在美国 IP 下访问和使用。
2. 数据是否可以被存入公开仓库（与阶段 0 报告中的再分发问题相关）。
3. 是否需要署名或注明来源。

在条款核对完成前，建议把三项数据标记为“技术可达，待条款确认”，不在页面上正式展示。

## 4. 口径提醒

- OKX 数据为单一交易所，不能表述为全市场。
- OKX 的 taker-volume 时间戳按 UTC+8 对齐，接入时需转换为 UTC。
- OKX 的字段顺序需对照官方文档确认：样本中第二列为卖出量，第三列为买入量。
- Deribit 资金费率为 BTC 本位，与 OKX 的 USDT 本位口径不同，需在档案中分别注明。
