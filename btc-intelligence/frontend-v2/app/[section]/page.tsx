import Atlas from "../atlas/Atlas";
import { dimensions, factors, reports } from "../source";
import { directions } from "../atlas/directions";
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
      <main className="dashboard-content">
        <h1 className="headline">机构研究</h1>
        <div className="grid md:grid-cols-2 gap-[var(--gap)]">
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
  if (section === "framework") return <Atlas directions={directions()} />;
  const d = dimensions.find((d) => d.id === section)!;
  return (
    <main className="dashboard-content">
      <h1 className="headline">{d.name_zh}</h1>
      <Directory
        factors={factors.filter((f) => f.dimension === section)}
      />
    </main>
  );
}
