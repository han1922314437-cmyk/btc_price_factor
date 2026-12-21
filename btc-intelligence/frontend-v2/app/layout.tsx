import Navigation from "./Navigation";
import "./style.css";
export const metadata = { title: "比特币研究" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <nav style={{ justifyContent: "flex-end" }}>
          <Navigation />
        </nav>
        {children}
      </body>
    </html>
  );
}
