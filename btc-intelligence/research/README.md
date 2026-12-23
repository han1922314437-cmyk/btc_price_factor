# research/ — BTC 自主量化研究

本目录只用于历史回测研究，不接入自动交易，不改变 BTC Intelligence 的页面展示。

**[投资策略研究档案 · G15-F 手册、分行情回测与 G16 实验](strategy-studies/README.md)**

**[第一阶段研究总结 · E-001 至 E-060](RESEARCH_SUMMARY_V1.md)**

[E-040 至 E-046 研究结论](CALENDAR_FINDINGS.md) · [下载后离线查看交互报告](results/calendar_20261216T030452412963Z.html)

[执行与稳健性报告](EXECUTION_FINDINGS.md) · E-047 至 E-050

[止盈再入、波段仓与宏观信号](SIGNAL_FINDINGS.md) · E-051 至 E-053

[压力测试与综合结论](STRESS_FINDINGS.md) · [前推登记](FORWARD_V1.md) · [v1 校验清单](FREEZE_V1.json)

## 文件

| 文件 | 用途 |
|---|---|
| RESEARCH_PROTOCOL.md | 研究规则（数据、执行、样本划分、基准、预注册、证伪、记录） |
| DATA_AUDIT.md | 数据审查结果与口径核对 |
| HYPOTHESIS_REGISTRY.json | 预注册的假设（登记后不得修改） |
| STRATEGY_REGISTRY.json | 所有运行过的策略定义 |
| RESEARCH_QUEUE.md | 下一轮待研究问题 |
| ANALYSIS_LOG.md | 分析日志（倒序，只追加） |
| REJECTED_HYPOTHESES.md | 已证伪与证据不足的假设 |
| EVIDENCE_REGISTER.md | 证据登记（数据哈希、代码版本、结果文件） |
| engine/ | 回测引擎与运行脚本 |
| results/ | 运行输出（JSON，只追加；TEST_LOCK.json 锁定测试集） |

## 研究进度

[后续研究路线图 E-040 至 E-060](ROADMAP.md)

- [E-013 至 E-022 · 建仓、退出与盈利目标](ENTRY_FINDINGS.md)
- [E-023 至 E-029 · 持仓管理、回撤与跨周期比较](MANAGEMENT_FINDINGS.md)
- [E-030 至 E-036 · 建仓与持仓管理组合研究](COMBINATION_FINDINGS.md) · [交互报告](results/combinations_20261216T024651080910Z.html)
- [E-037 至 E-039 · 风险预算与调仓月份](TIMING_FINDINGS.md)

## 运行

在 `btc-intelligence/` 目录下：

```bash
python3 research/engine/run_baselines.py       # 基准策略
python3 research/engine/run_hypotheses.py      # 已登记假设（测试集同一注册表版本只运行一次）
python3 research/engine/run_hypotheses.py --dev-only   # 仅开发与验证集（调试用）
```

依赖：pandas、numpy（见 requirements.txt 之外的本地环境）。

## 当前结论（截至 2026-12-15）

在本协议、本数据和本样本下，未发现显著有效的因子择时策略。H01–H04 已证伪，H05、H06 证据不足。详见 ANALYSIS_LOG.md。
