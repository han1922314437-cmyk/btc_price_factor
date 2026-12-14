# 阶段 0 补充：期货与 CVD 替代方案

预检日期：2026-12-14（UTC）。方法与主报告相同：网页抓取工具访问公开端点，未使用 Key。结果只代表本沙箱的访问情况，不代表 GitHub Actions 美国运行环境。

## 1. 资金费率与未平仓量

| 来源 | 端点 | 结果 | 说明 |
|---|---|---|---|
| OKX | `/api/v5/public/funding-rate`（BTC-USDT-SWAP） | 通过 | 返回当前资金费率与结算时间，最新值约 -0.005% |
| OKX | `/api/v5/public/funding-rate-history` | 通过 | 返回历史结算值，含 realizedRate |
| OKX | `/api/v5/public/open-interest` | 通过（时效待核） | 当前值可取，但返回时间戳停在 2026 年 10 月左右，需复核 |
| OKX | `/api/v5/rubik/stat/contracts/open-interest-history`（1D） | 通过（时效待核） | 返回按日未平仓量，字段依次为时间、合约张数、币量、美元值；最新时间戳同样偏早 |
| Deribit | `get_funding_rate_history`（BTC-PERPETUAL） | 通过 | 按小时返回，含指数价格；为 BTC 本位口径，与 USDT 本位不同 |
| Kraken Futures | `/derivatives/api/v3/tickers` | 通过 | 行情中含 fundingRate 与 openInterest；历史接口报客户端错误 |
| Bybit | `/v5/market/funding/history` | 受阻 | 客户端错误 |
| Coinalyze | 资金费率历史 | 受阻 | 客户端错误，可能需要 Key |
| CoinGlass | — | 不考虑 | 需付费 Key，超出预算目标 |

## 2. 现货 CVD

| 来源 | 端点 | 结果 | 说明 |
|---|---|---|---|
| OKX | `/api/v5/rubik/stat/taker-volume`（ccy=BTC，instType=SPOT，1D） | 通过 | 按日返回主动买入量与主动卖出量，历史可回溯约一年以上；可直接计算每日净差与滚动累计 |
| OKX | 同上，instType=CONTRACTS | 未测 | 可用于合约 CVD，待测 |
| Coinbase | `/products/BTC-USD/trades` | 通过但受限 | 成交带买卖方向，但只能分页回溯近期，不适合长历史 |

使用 OKX 的 taker-volume 时需注意：时间戳按 UTC+8 对齐，例如 1797177600000 对应 UTC 12 月 13 日 16:00，需转换为 UTC 后再与其他来源对齐；字段顺序需对照 OKX 官方文档确认（样本中第二列为卖出量、第三列为买入量，待核）。

## 3. 更新后的阻塞与待办

1. 服务条款：OKX、Deribit、Kraken 的服务条款限制美国用户交易，需核对公开行情接口的使用条款是否允许本项目用途。
2. 运行环境实测：在 GitHub Actions 上复测 OKX 与 Deribit 端点。
3. 时效复核：OKX 的 open-interest 与 open-interest-history 最新时间戳偏早，需确认是否为接口延迟或缓存。
4. 口径说明：以上均为单一交易所数据，不能表述为全市场数据。
5. 合约 CVD：待测 OKX taker-volume（CONTRACTS）。

## 4. 建议

资金费率与未平仓量以 OKX 为主来源，Deribit 为备用；现货 CVD 使用 OKX 现货 taker-volume。若运行环境测试不通过，则按手册第 6.1 节记为阻塞，页面显示“尚未接入”。
