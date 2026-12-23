# BTC 投资策略研究档案

整理于 2026-12-23。建议从 [G15-F 策略手册](06-manual/G15-F.pdf) 开始，核对 [逐窗口结果](06-manual/data.json)，再看 [G16 对照实验](07-g16/g16-review/README.md)。这些历史实验不参与线上策略计算。

| 研究主题 | 阅读入口 |
|---|---|
| 周期策略、八维评估及 G3、G12、G13 | [周期研究](01-cycle/cycle-review/README.md) · [八维报告](01-cycle/cycle-review/eight.html) |
| 交易时机 | [建仓](02-trades/entry-p0/README.md) · [退出](02-trades/exit-p0/README.md) · [重新入场](02-trades/reentry-p0/README.md) |
| 现金收益与目标研究 | [现金假设](03-cash/cash-study/README.txt) · [验证报告](03-cash/cash-research2/report.html) · [目标比较](03-cash/goal-study/compare.csv) |
| 行情分类 | [分阶段研究](04-regimes/p0-stage/README.md) · [六种行情](04-regimes/regime-v2/README.md) |
| G15 早期实验 | [实验口径](05-g15/g15-study/README.md) · [压力测试](05-g15/g15-study/stress.csv) |
| G15-F 手册复算 | [计算脚本](06-manual/run.mjs) · [统计函数](06-manual/stats.py) |
| G16 候选实验 | [对照汇总](07-g16/g16-review/summary.csv) · [窗口明细](07-g16/g16-review/windows.csv) |
| 复苏信号 | [双路径记录](08-signals/recovery-D-review/dual_recovery.csv) |

## 比较前先核对口径

早期 G15 用 1,000 美元，截至 2026-12-13。手册用 100,000 美元，G16 对照用 10,000 美元，后两者截至 2026-12-15。交易冲击随金额变化。手册 data.json 的 gain 是累计收益小数，dd 是回撤幅度正数，target 为 0 表示持有至到期。历史窗口重叠，研究结果不能当作独立样本外验证。

## 来源与复查

[清单](manifest.csv) 记录原始相对路径、归档位置、文件大小和 SHA-256。相对来源根目录为 ~/Documents/ChatGPT/btc_price_factor。G3、G15 两份大型 windows.csv 只在原处保留，详见清单。HTML 报告下载后在本地打开。

脚本保留研究时的版本，部分依赖本机路径、旧版引擎或本地数据。请在副本中运行，避免覆盖已有结果。手册与 G16 可分别在各自副本中执行 node --experimental-strip-types run.mjs 快照文件 项目绝对路径/frontend-v2/app/ 。原始 /api/joint/ranking/ 快照未打包，哈希见 G16 说明。仅有结果文件不能还原全部输入。
