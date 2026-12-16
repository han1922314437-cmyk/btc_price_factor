# 证据登记册（EVIDENCE_REGISTER）

每一条研究结论都必须能在本表中找到：数据快照、代码版本、运行结果文件、运行时间。未登记的结果不得写入结论。

| 证据编号 | 日期 | 内容 | 结果文件 | 数据快照（sha256，price.json） | 代码版本（git） | 状态 |
|---|---|---|---|---|---|---|
| E-055–059 | 2026-12-16 | 压力、模拟、目的分类与年度滚动 | results/stress_v1.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | d6fabe58ae51c577b31783328ca848615c82fb16 + run_stress.py SHA256 31c9d3b3f4c3e4a98f86ea83204cdc8bf39ade67ccc11afc2e60ecdb52246c74 | 历史描述与假设模拟 |
| E-060 | 2026-12-16 | v1 前推登记 | FORWARD_V1.md | 未来待采 | FREEZE_V1.json | 等待起算 |
| E-051–053 | 2026-12-16 | 退出再入、趋势仓及宏观门槛 | results/signals_E051_E053.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | d6fabe58ae51c577b31783328ca848615c82fb16 + run_signals.py SHA256 661573fc46baa9b1d6f089048f186b1e87ddc11a0c8d6fb2f8b072308c30f0cd | 描述性，风险匹配未通过，宏观为代理 |
| E-054 | 2026-12-16 | 私有信号覆盖审计与试算 | 仅本机隔离 | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | 同上 | 部分，待补数据和时点 |
| E-047–050 | 2026-12-16 | 跨所覆盖、小时触发、成本与分块检验 | results/execution_E047_E050.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | d6fabe58ae51c577b31783328ca848615c82fb16 + run_execution.py SHA256 f2e5f66f03be540ea11a9ef38e3a845754fbf5ecee4e390eafd942b3a4572029 | E-047 仅覆盖审计，其余描述性 |
| E-040–046 | 2026-12-16 | 日期、现金与配置边界 | results/calendar_20261216T030452412963Z.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | d6fabe58ae51c577b31783328ca848615c82fb16 + run_calendar.py SHA256 502931eaa7be228d6e872635dc7066850895b16ce80b6cb67bdd1ba89c5d4801 | 已见样本描述性 |
| E-037–039 | 2026-12-16 | 风险预算与调仓日期敏感性 | results/timing_20261216T025507076975Z.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | d6fabe58ae51c577b31783328ca848615c82fb16 + run_timing.py SHA256 cf2df359e84e5a47f23caa551bcf5bd2eaf936150fc459acc1fce76e5d127dd1 | 描述性，工作区依赖哈希见清单 |
| E-030–036 | 2026-12-16 | Coinbase 建仓与持仓组合 | results/combinations_20261216T024651080910Z.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | d6fabe58ae51c577b31783328ca848615c82fb16 + run_combinations.py SHA256 a6da3d97c76dac7d0ddfe1ccfe56bf93170de55cf1babe745b52cec293daf34e | 描述性，正式版本 024651080910Z |
| E-023–029 | 2026-12-15 | 资金管理与分段稳健性 | results/management_20261215T112038838249Z.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | cde928870ca9a3b4771c8bc87405cc7e01361601 + 未提交脚本 SHA256 c2411cc478aeca565faa26fb7f1740473ebf224deca8ead5e6bceca7ff6501f2 | 已见历史描述性，登记与其他数据哈希见 JSON |
| E-001 | 2026-12-15 | 基准策略 B0–B3，三档账户（100k/500k/1M），开发/验证/测试与周期分段 | research/results/baselines_20261215T052014Z.json | eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36 | 81291f5（研究代码尚未提交，见 ANALYSIS_LOG） | 有效 |
| E-002 | 2026-12-15 | 六个假设的开发/验证集探索运行（仅调试，未锁定测试集） | research/results/hypotheses_20261215T052145Z.json | 同 E-001 | 81291f5（未提交） | 仅作探索，不作为判定依据 |
| E-003 | 2026-12-15 | 六个假设的正式运行（含唯一一次测试集运行），判定依据 | research/results/hypotheses_20261215T052153Z.json | 同 E-001；注册表哈希 e8ff1b03dd16c76f40e998b3802918fcfe02452960710f28f02b010da00f0314 | 81291f5（未提交） | 有效（测试集已锁定）；判定以预注册证伪条件为准：H01–H04 已证伪，H05、H06 证据不足（见 ANALYSIS_LOG 更正记录） |

| E-004 | 2026-12-15 | Q-03 稳健性：块长 10/30/60 的区间与 P(>0)，事后分析，不改变判定 | research/results/robustness_ci_20261215T052556Z.json | 同 E-001；注册表哈希 e8ff1b03… | 35fa1da（engine/robustness_ci.py 提交前生成，脚本随本次提交） | 有效（描述性） |

| E-005 | 2026-12-15 | Q-02 滚动前推（描述性；样本外与 E-003 测试集重叠，见 WALKFORWARD_REGISTRY） | research/results/walkforward_20261215T053847Z.json | 同 E-001；WALKFORWARD 注册表哈希 349efcab… | 35fa1da（walkforward.py 随本次提交） | 有效（描述性，非独立检验） |

| E-006 | 2026-12-15 | Q-04 账户规模与流动性（修正 A2 后的正式运行；取代 A1 的两次运行，A1 结果保留但 B1 冲击无效） | research/results/liquidity_20261215T055146Z.json | 同 E-001；注册表 LIQUIDITY_REGISTRY.json（A1、A2） | 未提交（engine/run_liquidity.py、backtest.py extra_cost_fn） | 有效（描述性，不参与判定） |

| E-007 | 2026-12-15 | Q-06 早期价格交叉核对（Bitstamp via CryptoDataDownload，2015-07-20 至 2016-12-31，531 个共同日；仅描述性，未运行策略） | 无结果文件（比较脚本为一次性核对，结果已记入 ANALYSIS_LOG） | Bitstamp 文件 sha256 b15cc4db…（仅本机保存，不提交） | 未提交 | 有效（描述性）；注意数据许可 CC BY-NC-SA 4.0 |

| E-008 | 2026-12-15 | Q-01 参数与窗口敏感性（开发/验证版本，20 个网格点 × 正向/反向，仅用开发集与验证集，测试集未读取） | research/results/sensitivity_20261215T060308Z.json | 同 E-001；注册表 SENSITIVITY_REGISTRY.json（哈希 82c7e8a5…） | 未提交（engine/run_sensitivity.py） | 有效（描述性，不参与判定；开发/验证样本已在 E-002/E-003 中查看过） |

| E-009 | 2026-12-15 | 用户自定义最大回撤 D 下的四条固定规则（开发/验证，描述性；页面展示用） | research/results/drawdown_strategies_20261215T060839Z.json | 同 E-001；注册表 DRAWDOWN_STRATEGY_REGISTRY.json | 未提交（engine/run_drawdown_strategies.py） | 有效（描述性，不参与判定；测试集未报告） |

| E-010 | 2026-12-15 | Q-05 ath_drawdown 口径核对（日内高点 vs 收盘价，描述性） | 无结果文件（比较脚本为一次性核对，结果已记入 ANALYSIS_LOG） | Coinbase 日内高点 CSV（本机，未经 sha256 登记） | 未提交 | 有效（描述性）；2015-07 与 2017-03 的 14 天差异未解释 |

| E-011 | 2026-12-15 | R1–R4 稳健性（开发/验证，块自助法与成本/交易带敏感性，描述性） | research/results/robustness_R_20261215T064711Z.json | 同 E-001；注册表 ROBUSTNESS_R_REGISTRY.json | 未提交（engine/run_robustness_R.py） | 有效（描述性，不参与判定；测试集未报告） |

| E-012 | 2026-12-15 | 月度滚动收益与风险目标 | research/results/goals_20261215T065654Z.json | GOAL_REGISTRY.json，数据及脚本哈希见结果 hashes | 本地 engine/run_goals.py | 描述性，窗口与已见测试期重叠 |

## 2026-12-15 · E-013 至 E-022

登记 ENTRY_REGISTRY.json，方法与逐项结果见 ENTRY_FINDINGS.md。公开结果 results/entry_20261215T110111862222Z.json，CSV 校验见 JSON 的 detail_sha256。E-020 与 E-021 私有部分单列 results/private，禁止发布。均为已见历史的描述性比较。

- ENTRY_REGISTRY.json 6e12ae7a7708366e3cd094df1e48f70043809457baba960ab81fa4b967d47f72
- run_entry.py 44b77c078bfd167d7eab8cee6ccf0075e204a204d4dfaf0700706433e8a4bd56
- data.py 9ead0b2425098192726e44e0f54a751c6b219c5e04f810a103b1f136608dcd0d
- run_liquidity.py 687cd49f9fc58cf532c1871bed8700392b719145bf5fc662353018f03fd8f1d0
- data_lags.json 24996a7236f41448c32e450ce705d09aa7048fe90943981c6574a053f6928027
- coinbase_btcusd_daily.csv ae753c4b98b615a2643192030aa4649afaa0e8f521f7fe7ab492ceaa53c44b73
- price.json eb99de42c2b6ecd15d2aa6702ea5644a5ff406c25e531de847ce86ba311e3e36
- rv_30d.json 07f466d9b45d6412e2605110052fdca7691bf19126d18c7b67b9b1bae6eeb4d6
- us_m2_yoy.json 97128360d32c40b33d3d9c51fe90c0b83a369fb47cda9d2934a0ea078862ed86
- real_yield_10y.json 395ac99ad96a0357e613ccb031f786d751f291c69ab0d92a8ea5c4ff2925dc98

## 代码提交

- 研究代码已提交：提交号 35fa1da（"research: 第一阶段基础设施与首批预注册实验"）。
- E-001 至 E-003 运行时的代码与该提交中 engine/ 的内容一致（运行后未修改引擎或脚本的计算逻辑）。以后的证据以 35fa1da 或更新的提交号为准。
- 提交未推送到远程仓库（沙盒无远程凭据）。

## 锁定与复现

- 测试集锁：research/results/TEST_LOCK.json，记录注册表哈希与结果文件。同一注册表版本下，测试集不得再次运行。
- 复现步骤：检查注册表哈希与数据哈希一致 → 运行 `python3 research/engine/run_baselines.py` 与 `python3 research/engine/run_hypotheses.py`（注意：后者在锁存在时只输出开发集与验证集）。
- 所有运行结果文件只追加，不覆盖。

## 已知的可复现性缺口

- 价格数据哈希基于当前 public/data/series/price.json。若该文件在未来被更新，必须在新的证据条目中登记，而不是覆盖旧条目。
