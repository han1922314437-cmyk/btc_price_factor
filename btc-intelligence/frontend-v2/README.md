# 比特币研究第二版

## 一键启动

在 VS Code 打开仓库根目录（包含 start.py），使用 Python 3.8+ 和 Node.js 24（含 npm）。在终端运行

```sh
python3 start.py
```

首次运行会安装依赖并构建，随后自动打开默认浏览器。保持终端运行，按 Control + C 停止。默认地址为 http://127.0.0.1:8216/v2/，端口被占用时以终端显示的地址为准。设置 BTC_NO_OPEN=1 可关闭自动打开浏览器。

再次运行会检查依赖与前端源码变化，未变化时直接启动。脚本不会执行 git pull 或重新采集数据。

## 手动运行

在仓库的 btc-intelligence/frontend-v2 目录运行。

```sh
npm ci
npm test
npm run build
python3 preview.py
```

打开 http://127.0.0.1:8216/v2/ 或 http://127.0.0.1:8216/v2/mayer/ 。旧页面保留在根路径。预览服务仅供本机使用，不要将本机 public/data/local 上传或公开。

## 发布边界

前端静态导出至 out/。后续可将其内容挂载在已有站点的 /v2/，沿用原站 /data/ 读数。此提交不改变部署或采集工作流。保持旧站根路径以支持原有研究入口。当前按域名根路径部署，子路径部署需另行配置。

总览和梅耶倍数详情使用公开的 latest.json、series/price.json、series/mayer_multiple.json。缺少同日读数不合并解读。分位仅为展示统计，不回写数据。梅耶倍数按 1 分界，不计算综合评分。其他模块和本机数据处理见下文。

原始序列一致性测试依赖仓库中的公开数据快照。缺失或仅在 data 分支上可用时，请按原站工作流准备数据。

## 模块与依赖

- /v2/onchain/、/v2/cex/、/v2/liquidity/、/v2/technical/ 按 factors.json 列出未合并指标。重点筛选沿用 dashboard_factor_ids。/v2/factor/<id>/ 提供通用历史图，梅耶倍数保留独立地址。
- /v2/framework/ 区分底部研究与指标目录。/v2/reports/ 读取原有机构报告，按指标切换历史数据。复杂叠图和专项分析仍可从对应原版入口访问。
- /v2/strategy/ 复用原站策略脚本、回放和图表，需与 /js/、/research/、/data/ 同源部署。进入或离开策略页使用整页导航，隔离原版全局事件。
- npm run build 自动运行 prepare.mjs，使用原有脚本生成数据适配文件，复用成本历史、杠杆序列及本机数据合并逻辑。仅回环地址读取可选本机数据。构建不复制任何私有 JSON。旧站代码或配置更改后需重新构建并运行测试。
