import Bottom from "../Bottom";
import { dimensions, factors, reports } from "../source";
import { factorLink } from "../catalog";
import { Directory } from "../Explorer";
export function generateStaticParams() {
  return [...dimensions.map((d) => d.id), "framework", "reports"].map(
    (section) => ({ section }),
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (section === "reports")
    return (
      <main>
        <h1 className="headline">机构研究</h1>
        <div className="grid md:grid-cols-2 gap-5">
          {reports.map((r) => (
            <a
              key={r.slug}
              className="tile paper"
              href={"/v2/reports/" + r.slug + "/"}
            >
              <div className="row">
                <span className="ink">{r.org}</span>
                <small>{r.date}</small>
              </div>
              <h3>{r.question}</h3>
              <p>{r.purpose}</p>
              <span>阅读研究　→</span>
            </a>
          ))}
        </div>
      </main>
    );
  if (section === "framework")
    return (
      <main>
        <small>研究框架</small>
        <Bottom
          names={Object.fromEntries(factors.map((f) => [f.id, f.name_zh]))}
        />
        <h2>四个维度看比特币</h2>
        <div className="grid md:grid-cols-2 gap-5">
          {dimensions.map((d) => (
            <article key={d.id} className="paper">
              <a href={"/v2/" + d.id + "/"} className="ink">
                0{d.order}　{d.name_zh} ↗
              </a>
              <h3>{d.question_zh}</h3>
              <p>{d.limitation_zh}</p>
              <div className="flex flex-wrap gap-2">
                {factors
                  .filter((f) => f.dimension === d.id)
                  .map((f) => (
                    <a className="chip" key={f.id} href={factorLink(f.id)}>
                      {f.name_zh}
                    </a>
                  ))}
              </div>
            </article>
          ))}
        </div>
      </main>
    );
  const d = dimensions.find((d) => d.id === section)!;
  return (
    <main>
      <h1 className="headline">{d.name_zh}</h1>
      <Directory
        factors={factors.filter((f) => f.dimension === section)}
      />
    </main>
  );
}
