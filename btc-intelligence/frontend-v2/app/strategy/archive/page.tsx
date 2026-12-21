import { original } from "../../source";
import CashLab from "../CashLab";
import { AllocationGuide } from "../Guide";
import Engine from "../Engine";
export default function Strategy() {
  const page = original("index.html");
  const start = page.indexOf('<section id="drawdown"'),
    end = page.indexOf("</main>", start);
  if (start < 0 || end < 0) throw Error("原站策略页结构变动");
  const html = page
    .slice(start, end)
    .replace(
      '</button>\n        </div>\n        <div id="lab-stress"',
      '</button><button data-lab="cash" aria-pressed="false">联合策略实验室</button></div><div id="lab-cash" hidden></div><div id="lab-stress"',
    )
    .replace(
      ' hidden aria-labelledby="dd-title"',
      ' aria-labelledby="dd-title"',
    );
  const css = original("css/app.css");
  const tokens = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
  return (
    <main>
      <h1 className="headline">历史研究与压力测试</h1>
      <style>{`#drawdown{${tokens} --radius:16px;}
 @scope (#drawdown) {
 ${css.slice(css.indexOf(".dd-page {"))}
 ${original("css/lab.css")}
 }
 #drawdown:has(#lab-cash:not([hidden])) #strategy{display:none}
 #strategy .pick button.guide-link{display:block;text-align:left;color:#3268dc;background:none;border:none;padding:8px 0 0;font-size:13px;cursor:pointer}
 #strategy article.pick{cursor:pointer}
 #strategy article.pick details{cursor:auto}
 #strategy article.pick summary{cursor:pointer}
 #strategy .pick button.guide-link:hover{text-decoration:underline}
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
      <CashLab />
      <AllocationGuide />
    </main>
  );
}
