async function loadStudy() {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(location.hostname))
    throw Error("仅本机可用");
  const res = await fetch("/data/local/series/bottom_history.json", {
    cache: "no-store",
  });
  if (!res.ok) throw Error("数据尚未生成");
  const { start, data: d, events } = await res.json();
  window.studyData = { start, d, events };
  const script = document.createElement("script");
  script.src = "bottom-plot.js";
  document.body.appendChild(script);
}
loadStudy().catch(() => {
  document.getElementById("flag").textContent = "未读取到本机历史数据";
  document
    .querySelectorAll("main > :not(.top)")
    .forEach((el) => (el.style.display = "none"));
});
