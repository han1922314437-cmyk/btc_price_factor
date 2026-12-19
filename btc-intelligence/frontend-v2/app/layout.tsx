import Navigation from "./Navigation";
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
          <Navigation />
        </nav>
        {children}
      </body>
    </html>
  );
}
