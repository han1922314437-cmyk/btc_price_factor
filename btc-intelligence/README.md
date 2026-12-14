# BTC Intelligence Dashboard V1.0

比特币五维数据研究终端。个人使用的纯数据研究页面，不是交易系统、AI 分析平台或价格预测系统。

## 当前状态

阶段 1：项目骨架、因子档案与静态空数据页面。页面尚未接入任何生产数据，所有数值均显示为空状态及原因。

## 目录

- `config/factors.json`：28 项因子档案，阈值的唯一来源。
- `config/sources.json`：数据来源登记与条款状态。
- `public/`：静态页面（GitHub Pages 发布目录）。
- `data/manual/`：人工核实的基本面 CSV。
- `scripts/`：数据采集与计算（阶段 2 起实现）。
- `tests/`：单元测试（阶段 2 起实现）。

## 本地运行

```bash
python -m http.server 8765 --directory public
```

然后访问 http://127.0.0.1:8765/ 。请使用 HTTP 服务，不要直接打开 file://。

## 数据与许可

第三方数据的访问、缓存与再分发条款见 `THIRD_PARTY.md` 与 `config/sources.json`。API Key 只通过环境变量或 GitHub Secrets 读取，不提交仓库。
