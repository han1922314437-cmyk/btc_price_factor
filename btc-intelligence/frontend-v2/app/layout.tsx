import "./style.css";
export const metadata = { title: "比特币研究" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <nav>
          <a className="brand" href="/v2/">
            <svg width="34" height="34" viewBox="0 0 32 32">
              <path d="M2 25L13 5H20L9 25ZM13 25L22 9L26 16L21 25Z" />
              <circle cx="28" cy="23" r="3.5" fill="#f78b18" />
            </svg>
            比特币研究
          </a>
          <div className="flex gap-5 items-center">
            <a href="/v2/">总览</a>
            {["探索数据", "策略研究", "研究中心"].map((name, i) => (
              <div className="group relative py-3" key={name}>
                <button>{name} ﹀</button>
                <div className="absolute hidden group-hover:grid group-focus-within:grid bg-white shadow-xl rounded-xl p-4 gap-3 w-36 right-0 top-10">
                  {[
                    [
                      ["梅耶倍数", "/v2/mayer/"],
                      ["链上与估值", "/v2/onchain/"],
                      ["市场结构", "/v2/cex/"],
                      ["流动性", "/v2/liquidity/"],
                      ["技术面", "/v2/technical/"],
                    ],
                    [["投资策略研究", "/v2/strategy/"]],
                    [
                      ["机构报告", "/v2/reports/"],
                      ["研究框架", "/v2/framework/"],
                    ],
                  ][i].map(([label, url]) => (
                    <a href={url} key={url}>
                      {label}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </nav>
        {children}
        <footer>
          比特币研究　·　日线数据均按协调世界时展示　　
          <a href="/#overview">原版总览 ↗</a>
        </footer>
      </body>
    </html>
  );
}
