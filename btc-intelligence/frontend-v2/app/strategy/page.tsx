import Joint from "./JointPanel";
import Comparison from "./Comparison";
import { original } from "../source";
import Engine from "./Engine";
export default function Strategy() {
  const page = original("index.html");
  const start = page.indexOf('<section id="drawdown"'),
    end = page.indexOf("</main>", start);
  if (start < 0 || end < 0) throw Error("原站策略页结构变动");
  const html = page
    .slice(start, end)
    .replace(
      ' hidden aria-labelledby="dd-title"',
      ' aria-labelledby="dd-title"',
    );
  const css = original("css/app.css");
  const tokens = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
  return (
    <main>
      <h1 className="headline">投资策略</h1><Joint /><Comparison />
      <h2 style={{marginTop:40}}>策略实验室 · 自定义回放与压力测试</h2>
      <style>{`#drawdown{${tokens} --radius:16px;}
 @scope (#drawdown) {
 ${css.slice(css.indexOf(".dd-page {"))}
 ${original("css/lab.css")}
 }
 #drawdown .dd-head{display:none}
 #drawdown strong{font-size:inherit;letter-spacing:normal}
 #drawdown .lab-nav{gap:20px}
 #drawdown .lab-nav [aria-pressed=true]{border-color:#f78b18}
 #drawdown h3{font-size:17px}
 #drawdown .dd-card{box-shadow:0 6px 28px #13213208}
 #drawdown details{margin:0;padding:10px 0}
 #drawdown .dd-panel{display:block}
 #drawdown .row{justify-content:flex-start}
 #drawdown b{font-size:inherit}
 #drawdown .lab-nav{flex-wrap:wrap}
 #drawdown [hidden]{display:none!important}
 `}</style>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <Engine />
    </main>
  );
}
