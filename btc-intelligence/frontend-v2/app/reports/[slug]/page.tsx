import { reports, factors } from "../../source";
import { ReportChart } from "../../Explorer";
export function generateStaticParams() {
  return reports.map(({ slug }) => ({ slug }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params,
    r = reports.find((x) => x.slug === slug)!;
  return (
    <main className="dashboard-content">
      <a href="/v2/reports/">← 机构报告</a>
      <div className="mt-[var(--section)] ink">
        {r.org}　·　{r.date}
      </div>
      <h1 className="headline">{r.question}</h1>
      <p>{r.purpose}</p>
      <article className="my-[var(--section)]">
        <small>报告结论 · 截至发布日</small>
        <h3>{r.finding}</h3>
        <a href={r.url} target="_blank" rel="noopener noreferrer">
          阅读原文　↗
        </a>
      </article>
      <h2>对照历史数据</h2>
      <p>{r.note}</p>
      <ReportChart
        items={r.ids.map((id) =>
          id === "btc"
            ? { id: "price", name: "比特币价格", unit: "usd" }
            : {
                id,
                name: factors.find((f) => f.id === id)!.name_zh,
                unit: factors.find((f) => f.id === id)!.unit,
              },
        )}
      />
      <a href={"/#studies/" + slug}>原版多指标对照图 ↗</a>
    </main>
  );
}
