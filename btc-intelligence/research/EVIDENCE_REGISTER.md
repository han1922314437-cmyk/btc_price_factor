# 证据登记册（EVIDENCE_REGISTER）

每一条研究结论都必须能在本表中找到：数据快照、代码版本、运行结果文件、运行时间。未登记的结果不得写入结论。

| 证据编号 | 日期 | 内容 | 结果文件 | 数据快照（sha256，price.json） | 代码版本（git） | 状态 |
|---|---|---|---|---|---|---|
| E-001 | 2026-12-15 | 基准策略 B0–B3，三档账户（100k/500k/1M），开发/验证/测试与周期分段 | research/results/baselines_20261215T052014Z.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | 81291f5（研究代码尚未提交，见 ANALYSIS_LOG） | 有效 |
| E-002 | 2026-12-15 | 六个假设的开发/验证集探索运行（仅调试，未锁定测试集） | research/results/hypotheses_20261215T052145Z.json | 同 E-001 | 81291f5（未提交） | 仅作探索，不作为判定依据 |
| E-003 | 2026-12-15 | 六个假设的正式运行（含唯一一次测试集运行），判定依据 | research/results/hypotheses_20261215T052153Z.json | 同 E-001；注册表哈希 e8ff1b03dd16c76f40e998b3802918fcfe02452960710f28f02b010da00f0314 | 81291f5（未提交） | 有效（测试集已锁定） |

## 锁定与复现

- 测试集锁：research/results/TEST_LOCK.json，记录注册表哈希与结果文件。同一注册表版本下，测试集不得再次运行。
- 复现步骤：检查注册表哈希与数据哈希一致 → 运行 `python3 research/engine/run_baselines.py` 与 `python3 research/engine/run_hypotheses.py`（注意：后者在锁存在时只输出开发集与验证集）。
- 所有运行结果文件只追加，不覆盖。

## 已知的可复现性缺口

- 研究代码尚未提交到 git。提交后，E-001 至 E-003 的代码版本需要更新为新提交号，并在 ANALYSIS_LOG 中记录。
- 价格数据哈希基于当前 public/data/series/price.json。若该文件在未来被更新，必须在新的证据条目中登记，而不是覆盖旧条目。
