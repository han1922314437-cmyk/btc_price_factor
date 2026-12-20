# 联合策略回测

在 /v2/strategy/ 顶部修改参数，点击「运行回测」。表格下方可以下载逐窗口 CSV。旧版「历史策略对比」是独立的固定快照。仓位输入按百分点计，回撤警戒值只用于事后统计。成本倍数同时作用于手续费和成交冲击。

## 数据范围

每次运行重新读取 /research/replay.json。收盘价、前日波动率、前日趋势和成交冲击必须同步更新。价格回放由 research/engine/export_lab_inputs.py 生成，不会随首页实时行情自动更新。仅在完整月初之间做滚动回放，末次清仓可以早于数据截止日。

- 存档信号来自 app/strategy/joint.json，原始来源和构造见 strategy_signals.py。每天一个字节，低两位为 MVRV 区间（0 表示至少 1，1 表示 0.7 至 1 之间，2 表示低于 0.7），4 表示底部达标，8 表示底部缺项，16 表示复苏达标，32 表示复苏未知。日期从 start 起连续递增。仅存布尔条件和分档，无法任意修改阈值。
- 本地模式从 /data/local/series/ 读取 bottom_history.json 和 recovery.json，分别由 bottom_history.py 和 recovery.py 生成。只使用共同日期。后台提供的修订、估算、回填和配置可能导致差异。无法访问本地文件时明确报错。缺失条件不当作达标，已释放的仓位不撤销。

## 离线复核

在 btc-intelligence/frontend-v2 下执行：

```sh
node joint-study.mjs > joint-summary.csv
node --test tests/joint.mjs
```

默认 10 万美元。42 条规则 × 3 个期限 × 2 个成本情景。窗口重叠，不能作为独立样本。需更新存档时，先按 strategy_signals.py 所需的 archive 缓存准备完整数据，再执行 python3 strategy_signals.py 和 node joint-snapshot.cjs，重新核对回归基准并构建。更新本地信号无需重建静态存档。

## 点击运行时自动更新

默认「自动更新」需要项目本地 Python 服务（start.py 或 dev.py）。POST /api/joint/refresh/ 启动后台同步，GET 查询进度，同时运行的请求共享任务。静态站点没有这个接口，可改用存档模式。自动模式不覆盖首页、原始回放、存档信号或下方固定比较表。

以 replay.json 为价格基线，用 Coinbase BTC-USD 补至 UTC 昨日。增量日的冲击使用前 30 日成交额中位数和前日已知波动率，收盘价缺日即停止。以 joint.json 为信号基线，追加 Coin Metrics 及 bitcoin-data.com 的历史日值。复用原底部和复苏判断，复苏允许现有条件已足够确定结果的部分缺项日。尾部取两种信号都能判断的最后共同日；中间缺失不触发。每次重新请求各数据源，增量回看 14 天，保留本地 .daily/joint 缓存。来源延迟或失败会显示提示；没有可追加的共同信号时停止。末次清仓日仍为完整月初，非盘中行情。
