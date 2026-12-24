import { factors, dimensions } from "../../source";
import { factorLink } from "../../catalog";
import { Observation } from "../../Explorer";
export function generateStaticParams() {
  return factors
    .filter((f) => f.id !== "mayer_multiple")
    .map(({ id }) => ({ id }));
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const f = factors.find((x) => x.id === id)!,
    d = dimensions.find((x) => x.id === f.dimension)!;
  return (
    <main className="dashboard-content">
      <a href={"/v2/" + d.id + "/"}>← {d.name_zh}</a>
      <h1 className="headline">{f.name_zh}</h1>
      <p>{f.definition_zh}</p>
      <Observation detail id={f.id} name={f.name_zh} unit={f.unit} />
      <h2>如何理解</h2>
      <p>{f.reader_guide?.use}</p>
      <p>{f.limitations_zh}</p>
      <details open>
        <summary>计算方法</summary>
        <p>{f.reader_guide?.calculation}</p>
        <code className="break-words">{f.formula}</code>
      </details>
      <div className="flex flex-wrap gap-2 my-[var(--section)]">
        {factors
          .filter((x) => f.related_factors?.includes(x.id))
          .map((x) => (
            <a key={x.id} className="chip" href={factorLink(x.id)}>
              {x.name_zh} ↗
            </a>
          ))}
      </div>
      <a href={"/#factor/" + id}>原版扩展研究 ↗</a>
    </main>
  );
}
