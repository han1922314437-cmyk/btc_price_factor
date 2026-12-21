import type { ECharts } from "echarts/core";

export function observePlot(element: HTMLElement, chart: ECharts) {
  let previous = 12;
  const observer = new ResizeObserver(() => {
    chart.resize();
    const fontSize = Number(getComputedStyle(element).getPropertyValue("--axis-size")) || 12;
    if (fontSize === previous) return;
    previous = fontSize;
    chart.setOption({ xAxis: { axisLabel: { fontSize } }, yAxis: { axisLabel: { fontSize } } });
  });
  observer.observe(element);
  return observer;
}
