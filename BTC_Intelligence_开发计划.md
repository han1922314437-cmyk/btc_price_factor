# BTC Intelligence Dashboard V1.0 开发计划

依据：《BTC Intelligence Dashboard V1.0 开发手册》。本计划只规划步骤、产出与验收，不包含代码实现。

## 1. 开工前需要确认的决策

| 编号 | 问题 | 影响 | 建议默认 |
|---|---|---|---|
| D1 | 代码仓库是否公开，使用哪个 GitHub 账号与 Pages 发布 | 数据再分发、Token 保管、部署方式 | 私有仓库开发，确认后再发布 Pages |
| D2 | 是否为 BGeometrics 付费 Token | SOPR、STH-MVRV、Puell 等链上指标的限流与历史窗 | 先用匿名接口预检，不自动购买 |
| D3 | 历史数据如何跨运行持久化（仓库内快照 / 独立数据分支 / 外部存储） | GitHub Actions 每次都是临时环境 | 仓库内按因子分文件保存的 JSON 快照 |
| D4 | 算力指标采用哪个来源（Coin Metrics 或 BGeometrics） | 算力回撤与 Hash Ribbons 的口径一致性 | 以预检中能拿到完整历史的一方为准 |
| D5 | 若 P0 接口受阻，是否接受该项保持“不可用”并继续交付其他模块 | 验收范围 | 按手册执行，记入阻塞清单 |

## 2. 阶段计划

### 阶段 0：参考仓库与接口预检

目标：记录参考仓库 commit SHA，完成所有 P0 来源的真实接口检查，形成数据字典与权限报告。

任务包括：读取 ronoel/btc-cycles 当前提交并记录 SHA；对每个来源记录 HTTP 状态、真实样本字段、单位、日期范围、更新延迟、缺失比例、限流规则、是否需要 Key、使用许可与是否通过；确认 Binance 公共接口在部署地区是否可用；确认 Farside 访问条款，判断非官方解析是否可接受；核对 Coin Metrics Community 的指标权限；核对 DefiLlama 稳定币历史覆盖。

产出：接口预检报告、数据字典、P0 阻塞清单、THIRD_PARTY.md 初稿。

验收：20 个 P0 指标各有明确的“通过 / 受阻 / 待定”结论；未实测的接口不标“通过”。

### 阶段 1：项目骨架与静态界面

目标：建立手册第 7 节的目录结构，完成中文浅色单页 UI 与因子档案，所有卡片在无数据时显示完整空状态。

任务包括：初始化仓库、LICENSE（保留原仓库 MIT 声明）、README、.gitignore、requirements.txt、.env.example；编写 config/factors.json（28 项，含阈值、来源、局限性字段）与 config/sources.json；搭建 index.html、app.css、app.js、charts.js、data.js、components.js；实现左侧五维导航（约 180px）、顶部价格区、五维卡片网格、详情抽屉（大图、价格对照、研究档案、数据信息）；实现 `manifest.json`、`latest.json` 的空状态读取。

产出：可在 http://127.0.0.1:8765/ 打开的空数据页面。

验收：无生产模拟数值；无主题切换、无自定义阈值、无新闻或评分入口；阈值只从 factors.json 读取，不在多个 JS 文件中硬编码。

### 阶段 2：行情、技术面与美国宏观

目标：接通 BTC 价格历史、技术面派生指标、FRED 宏观、ETF 流量和稳定币供应。

任务包括：Binance 分段获取 K 线并与 Bitstamp 早期历史拼接，记录数据源切换日期；Coinbase BTC/USD 行情用于对照；实现纯计算函数（ATH 回撤、MA200W、Mayer、RSI-14、30 日已实现波动率）；接入 FRED 的 M2SL、WALCL、WTREGEN、RRPONTSYD、DFII10、DTWEXBGS，校验真实 CSV 表头，拒绝 HTML 返回；接入 Farside ETF 表格，校验基金列、合计与交易日完整性；接入 DefiLlama 稳定币供应。

产出：对应 P0 指标的历史序列与最新值，单元测试覆盖手册第 10 节的测试表。

验收：相关公式与单位测试通过；每个 P0 指标完成一次真实接口检查；ETF 数据不填零，更早日期显示“不适用”。

### 阶段 3：链上、算力与 CEX

目标：接通链上估值、矿工经济、算力及杠杆市场数据。

任务包括：接入 BGeometrics 或 Coin Metrics 的 MVRV、STH-MVRV、SOPR、Puell；按 D4 决定算力来源并计算 30 日算力相对 365 日峰值的回撤；计算 MVRV 派生的 NUPL、Realized Price 与 Z-Score（只使用截至观测日的历史）；接入 Binance Futures 的资金费率与未平仓合约；计算 Coinbase 溢价（需 USDT/USD 换算，参见风险 R4）；由 Binance 日线 K 线计算现货 CVD 并与逐笔成交抽样对照。

产出：链上与 CEX 的 P0 指标序列，算力展开面板数据。

验收：真实历史与最新值可核对；缺失区段明确标注，缺失不等于 0；限流时执行退避并保留旧值。

### 阶段 4：P1 扩展与基本面

目标：完成 8 项 P1 中可核实的部分，并把未接入项目以明确原因展示。

任务包括：LTH 供应、交易所净流量、强平数据、MA200D（即使卡片为 P1，也需内部计算供 Mayer 使用）；基本面通过 data/manual/fundamentals.csv 人工维护，字段包括主体 ID、性质、数量、披露日期、来源链接、核实日期；ETF 持仓来自发行商披露。

产出：P1 数据状态表；基本面 CSV 与来源说明。

验收：每个数值可追溯到原文链接；无法核实或不适合再分发的数据不展示；基本面状态标为 `manual`，不伪装成实时自动数据。

### 阶段 5：历史对照、自动更新与部署

目标：实现可重复运行的增量更新、失败保留、历史持久化与 GitHub Pages 发布。

任务包括：update_data.py 实现调度、校验、增量合并与原子写入；export_dashboard.py 按因子拆分 series/ 目录；backfill.py 用于历史补齐；GitHub Actions 工作流（定时与手动触发，错误在 CI 中可见）；发布 public/ 的 Pages 工作流；价格 60 秒刷新，失败时显示最近成功值；数据时间以 UTC 记录、界面默认 UTC+8 显示；README 补充本地运行、更新、部署与数据权限说明。

产出：可运行的完整项目、CI 测试结果、部署说明、已知限制文档。

验收：更新失败时历史不被覆盖；重复运行不产生重复记录；手册第 12 节验收清单逐项勾选，未完成项列入阻塞清单。

## 3. P0 指标数据源映射（待阶段 0 核实）

| 指标 | 候选来源 | 阶段 |
|---|---|---|
| BTC 价格历史与最新价 | Binance、Bitstamp（早期）、Coinbase | 2 |
| us_m2_yoy | FRED M2SL | 2 |
| fed_net_liquidity | FRED WALCL、WTREGEN、RRPONTSYD | 2 |
| real_yield_10y | FRED DFII10 | 2 |
| usd_broad | FRED DTWEXBGS | 2 |
| stablecoin_growth | DefiLlama | 2 |
| etf_flow_20d | Farside | 2 |
| ath_drawdown、ma_200w、mayer_multiple、rsi_14、rv_30d | 由价格序列派生 | 2 |
| mvrv | Coin Metrics 或 BGeometrics | 3 |
| sth_mvrv、sopr、puell | BGeometrics | 3 |
| hashrate_drawdown | 待 D4 决定 | 3 |
| funding_7d、open_interest | Binance Futures | 3 |
| coinbase_premium | Coinbase、Binance、USDT/USD 换算来源 | 3 |
| spot_cvd | Binance 现货日 K 线 | 3 |

## 4. 风险与手册中需注意的问题

R1：Mayer Multiple 为 P0，但其分母 MA200D 为 P1。建议 MA200D 在阶段 2 即内部计算，P1 仅指卡片展示。

R2：Spot CVD 依赖 Binance 现货 K 线，若部署地区受限，需同时寻找替代来源，否则 CVD 与 Coinbase 溢价同时受阻。

R3：Farside 为非正式接口，存在条款与稳定性风险；ETF 流量为 P0，建议预检时准备备选（如发行商披露）。

R4：Coinbase 溢价需要 USDT/USD 换算，手册未指定换算来源，需在阶段 0 补充并纳入数据字典。

R5：BGeometrics、Coin Metrics 的历史窗与限流需实测，免费额度可能不足以覆盖全部链上指标。

R6：Z-Score 需要扩展历史市值数据，若来源无法提供完整历史，应标注为不可用。

R7：Fed 净流动性混合周频与日频，且 FRED 单位需逐一核对，否则易产生量级错误。

R8：Binance 公共接口与 GitHub Actions 运行地区可能不同，需在阶段 5 前在 CI 环境中实测一次。

## 5. 里程碑与交付物

| 里程碑 | 完成标志 |
|---|---|
| M0 | 接口预检报告与阻塞清单，D1–D5 已决策 |
| M1 | 空数据状态的完整中文单页，factors.json 落地 |
| M2 | 20 个 P0 中的价格、技术面、宏观、ETF、稳定币可用 |
| M3 | 链上、算力、CEX P0 接入，测试通过 |
| M4 | P1 数据状态明确，基本面 CSV 可追溯 |
| M5 | 自动更新、历史持久化、Pages 部署，验收清单完成 |

## 6. 建议的执行方式

按阶段逐步推进，每阶段结束后提交变更、测试结果与已知限制，再进入下一阶段。P0 优先于 P1。阶段 0 完成前不编写业务代码。
