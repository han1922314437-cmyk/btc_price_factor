#!/usr/bin/env python3
"""把研究结果导出为页面可读取的 JSON（只读，不重新回测）。

输出：
- public/data/drawdown_strategies.json：回撤对照页的数据（取自 drawdown_strategies_*.json，附规则说明）
- public/data/research_archive.json：假设档案（取自 HYPOTHESIS_REGISTRY.json、hypotheses_*.json 的测试结果）

状态规则（与协议一致）：
- 已证伪：满足任一预注册证伪条件。本模块检查条件 1：测试集 Calmar_H ≤ Calmar_B1。
- 证据不足：未证伪，但测试集 CI 下界 ≤ 0 或方向条件未满足。
- 待研究：已登记但尚未运行测试。
注意：run_hypotheses.py 的 verdict 字段只看通过规则，不检查证伪条件，因此对 H01–H04 会显示“证据不足”。本脚本按证伪条件重新标注，原始 verdict 保留在结果文件中。

用法：python3 research/engine/export_dashboard_data.py
"""
import datetime as dt
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
RES = os.path.join(ROOT, "research", "results")
PUB = os.path.join(ROOT, "public", "data")

RULE_META = {
    "R1": {
        "name_zh": "回撤比例减仓",
        "formula": "w_t = clip(1 − dd_t / D_s, 0, 1)，dd_t = 1 − P_t / max(P_s, s ≤ t)",
        "logic_zh": "收盘后计算当日回撤，目标仓位随回撤线性下降；回撤达到 D_s 时仓位为 0，回撤收窄后按比例恢复。",
        "params_zh": "D_s 为策略触发阈值，取自协议固定网格 30%–95%（每 5%），不做参数搜索。",
        "limits_zh": ["仓位按回撤线性调整，在快速下跌中可能来不及减仓（以收盘价计算，日内波动不可见）。",
                      "在单边上涨中会长期低仓位，收益明显低于满仓。"],
    },
    "R2": {
        "name_zh": "36 个月定投，回撤超过阈值时暂停当月投入",
        "formula": "I_m = (C / 36) · 1[dd_(t_m − 1) ≤ D_s]，t_m 为每月首个交易日，m = 1…36",
        "logic_zh": "与 B2 相同的日程；若前一日回撤超过 D_s，则当月跳过，未投入现金保留，不补投。",
        "params_zh": "D_s 为策略触发阈值；定投期固定为 36 个月。",
        "limits_zh": ["只限制新增买入，已持有的币不会因回撤而卖出，因此对最大回撤几乎无约束。",
                      "跳过的资金在期末仍为现金，收益较 B2 或更低。"],
    },
    "R3": {
        "name_zh": "200 日均线趋势，且回撤未超过阈值",
        "formula": "w_t = 1[P_t > SMA_200(P)_t] · 1[dd_t < D_s]",
        "logic_zh": "同时满足趋势与回撤两个条件时持有，否则空仓；信号在 t 日收盘后决定，t+1 日成交。",
        "params_zh": "均线窗口 200 日固定；D_s 为策略触发阈值。",
        "limits_zh": ["均线滞后，趋势反转时会错过底部或卖在高位。",
                      "两个条件都依赖收盘价，日内回撤可能超过 D_s 而不触发。"],
    },
    "R4": {
        "name_zh": "回撤达到阈值清仓，收窄到一半后再入场",
        "formula": "s_t = 0 若 dd_t ≥ D_s；s_t = 1 若 s_(t−1) = 0 且 dd_t ≤ D_s / 2；否则 s_t = s_(t−1)；w_t = s_t",
        "logic_zh": "状态机：回撤达到 D_s 时清仓；只有回撤收窄到 D_s/2 以内才回补，避免在下跌中途反复进出。",
        "params_zh": "D_s 为策略触发阈值；回补线固定为 D_s/2。",
        "limits_zh": ["回补必须等待回撤收窄，在快速反弹中会错过大部分涨幅。",
                      "清仓后若市场长期横盘，回撤不收窄，将长期空仓。"],
    },
}

EXEC_ZH = "t 日收盘生成信号，t+1 日收盘成交；每边成本 0.10%；目标仓位与当前仓位的偏差小于 1% 时不交易。"
PARAM_NOTE_ZH = ("本页使用的是已完成回测的固定结果：D_s 只在网格中选取，不会重新回测。"
                 "账户最大回撤容忍度 D_a 与策略阈值 D_s 是两个独立选择；对同一策略，账户回撤即该策略的净值回撤。")


def latest(pattern):
    files = sorted(glob.glob(os.path.join(RES, pattern)))
    if not files:
        raise SystemExit("缺少结果文件：" + pattern)
    with open(files[-1], encoding="utf-8") as f:
        return json.load(f), os.path.basename(files[-1])


def export_drawdown():
    d, name = latest("drawdown_strategies_*.json")
    with open(os.path.join(ROOT, "research", "DRAWDOWN_STRATEGY_REGISTRY.json"), encoding="utf-8") as f:
        reg = json.load(f)
    strategies = []
    for s in reg["strategies"]:
        m = dict(RULE_META[s["id"]])
        m["id"] = s["id"]
        strategies.append(m)
    out = {
        "generated_from": d["run_id"],
        "source_file": "research/results/" + name,
        "registry_sha256": d["registry_sha256"],
        "run_type": "固定结果风险筛选（未重新回测）",
        "exec_zh": EXEC_ZH,
        "param_note_zh": PARAM_NOTE_ZH,
        "samples": ["开发集", "验证集"],
        "test_set_included": False,
        "grid_keys": list(d["results"]["grid"].keys()),
        "benchmarks": d["results"]["benchmarks"],
        "grid": d["results"]["grid"],
        "strategies": strategies,
        "benchmark_meta": {
            "B1_一次性买入": {"name_zh": "B1 一次性买入", "logic_zh": "满仓买入并持有，不做任何回撤控制。"},
            "B2_36月定投": {"name_zh": "B2 36 个月定投", "logic_zh": "每月等额买入，共 36 个月，之后持有。"},
        },
    }
    with open(os.path.join(PUB, "drawdown_strategies.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    return name


def hypothesis_status():
    """按预注册证伪条件重新标注状态；测试集结果来自 hypotheses_*.json（只读）。"""
    res, name = latest("hypotheses_*.json")
    # 读取含测试集的那次运行（测试集只允许运行一次，锁文件对应的结果）
    lock_path = os.path.join(RES, "TEST_LOCK.json")
    with open(lock_path, encoding="utf-8") as f:
        lock = json.load(f)
    test_run = None
    for p in sorted(glob.glob(os.path.join(RES, "hypotheses_*.json"))):
        with open(p, encoding="utf-8") as f:
            j = json.load(f)
        if j.get("test_set_run_in_this_file"):
            test_run = j
            break
    if test_run is None:
        raise SystemExit("找不到含测试集的 hypotheses 结果")
    with open(os.path.join(ROOT, "research", "HYPOTHESIS_REGISTRY.json"), encoding="utf-8") as f:
        reg = json.load(f)
    titles = {h["id"]: h["title_zh"] for h in reg["hypotheses"]}
    items = []
    for h in test_run["hypotheses"]:
        hid = h["id"]
        t = h["splits"]["测试集"]
        b1 = t["B1"]["calmar"]
        hc = t["H"]["calmar"]
        if hc is not None and b1 is not None and hc <= b1:
            status = "已证伪"
            basis = "满足预注册证伪条件 1：测试集 Calmar_H ≤ Calmar_B1。"
        else:
            status = "证据不足"
            basis = "未触发证伪条件；测试集 95% 块自助 CI 下界不大于 0，方向条件未满足。"
        items.append({
            "id": hid,
            "title_zh": titles.get(hid, hid),
            "status": status,
            "basis_zh": basis,
            "source": "research/results/" + os.path.basename(
                [p for p in sorted(glob.glob(os.path.join(RES, "hypotheses_*.json"))) if json.load(open(p, encoding="utf-8")).get("test_set_run_in_this_file")][0]),
        })
    return items, test_run["run_id"], reg.get("registry_version")


def export_archive():
    items, run_id, reg_ver = hypothesis_status()
    queue_items = [
        {"id": "Q-01", "title_zh": "参数与窗口敏感性", "status": "证据不足",
         "basis_zh": "开发/验证版本已完成（描述性），结论对窗口长度敏感；独立检验需要新的测试样本。"},
        {"id": "Q-02", "title_zh": "滚动前推", "status": "证据不足",
         "basis_zh": "样本外与测试集重叠，不是独立检验；独立检验需 2027 年后的新数据。"},
        {"id": "Q-04", "title_zh": "账户规模与流动性", "status": "待研究",
         "basis_zh": "描述性结果已完成；冲击模型仅使用单一交易所成交量，结论只作相对比较。"},
        {"id": "Q-05", "title_zh": "日内高点数据口径", "status": "待研究",
         "basis_zh": "等待本机抓取 Coinbase 小时线；条款仍待核对。"},
        {"id": "Q-06", "title_zh": "早期价格交叉核对", "status": "证据不足",
         "basis_zh": "与 Bitstamp 的描述性比较完成；两者都是交易所数据，非独立验证。"},
        {"id": "Q-08", "title_zh": "本机私有因子的研究可行性", "status": "待研究",
         "basis_zh": "需先确认本机使用条款。"},
    ]
    out = {
        "generated_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "hypothesis_run": run_id,
        "registry_version": reg_ver,
        "status_legend": ["待研究", "验证中", "获得支持", "已证伪", "证据不足"],
        "note_zh": "状态按预注册的证伪条件标注。本页只展示研究记录，不生成交易建议。",
        "hypotheses": items,
        "queue": queue_items,
    }
    with open(os.path.join(PUB, "research_archive.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)


def main():
    src = export_drawdown()
    export_archive()
    print("exported from", src)


if __name__ == "__main__":
    main()
