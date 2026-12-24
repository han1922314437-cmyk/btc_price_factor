import Navigation from "./Navigation";
import "./style.css";
export const metadata = { title: "比特币研究" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body data-btc-theme="C">
        <nav>
          <a className="brand" href="/v2/">
            <img src="/v2/wukong-mark.svg" width="34" height="30" alt="比特币研究首页" />
          </a>
          <Navigation />
        </nav>
        {children}
      </body>
    </html>
  );
}
