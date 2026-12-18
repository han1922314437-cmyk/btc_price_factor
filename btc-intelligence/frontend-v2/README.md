# 比特币研究第二版

在仓库的 btc-intelligence/frontend-v2 目录运行。推荐 Node 24、Python 3。

```sh
npm ci
npm test
npm run build
python3 preview.py
```

打开 http://127.0.0.1:8216/v2/ 或 http://127.0.0.1:8216/v2/mayer/ 。旧页面保留在根路径。预览服务仅供本机使用，不要将本机 public/data/local 上传或公开。

## 发布边界

前端静态导出至 out/。后续可将其内容挂载在已有站点的 /v2/，沿用原站 /data/ 读数。此提交不改变部署或采集工作流。保持旧站根路径以支持原有研究入口。当前按域名根路径部署，子路径部署需另行配置。

总览和梅耶倍数详情使用公开的 latest.json、series/price.json、series/mayer_multiple.json。缺少同日读数不合并解读。分位仅为展示统计，不回写数据。梅耶倍数按 1 分界，不计算综合评分。其他模块仍链接原站。本机专用指标的合并仍由旧版处理。

原始序列一致性测试依赖仓库中的公开数据快照。缺失或仅在 data 分支上可用时，请按原站工作流准备数据。
