import type { Graph } from "./graph";
export function layout(
  graph: Graph,
  small: boolean,
  core: boolean,
  labels: SVGTextElement[],
  questions: SVGTextElement[],
) {
  const { four, records, pairs } = graph;
  const W = small ? 510 : 1290,
    H = small ? (four ? 1040 : 994) : 746;
  const nodes = records.map(([, group, level, x, y, u, v, dir], id) => {
    const visible =
      !core ||
      (four
        ? level > 0
        : (level > 0 && ![9, 13].includes(id)) || [11, 12].includes(id));
    const r = [6.4, 10, 19][level],
      size = (
        small && four ? [15, 16, 22] : small ? [17, 18, 21] : [16, 18, 24]
      )[level];
    const sign = dir === "t" ? -1 : 1,
      base = sign * (r + 8 + size * 0.5) + size * 0.35;
    const label = labels[id];
    label.style.fontSize = size + "px";
    label.setAttribute("y", String(base));
    const q = questions[id];
    if (q) {
      q.setAttribute("y", String(base + 25));
      q.style.fontSize = small ? "14px" : "15px";
    }
    const extra = q ? 25 : 0;
    const ax = small ? u : x,
      ay = small ? v : y;
    return {
      id,
      group,
      level,
      visible,
      x: ax,
      y: ay,
      ax,
      ay,
      vx: 0,
      vy: 0,
      fx: 0,
      fy: 0,
      weight: [1, 1.5, 3][level],
      hw:
        Math.max(
          label.getComputedTextLength(),
          extra ? q.getComputedTextLength() : 0,
        ) /
          2 +
        3,
      hh: r + size * 0.6 + 5 + extra / 2,
      cy: sign * (size * 0.6 + 5) + extra / 2,
    };
  });
  const edges = pairs.map(([i, j]) => {
    const a = nodes[i],
      b = nodes[j];
    return { a, b, rest: Math.hypot(a.x - b.x, a.y - b.y) * 0.96 };
  });
  type Body = (typeof nodes)[number];
  function step(held?: Body) {
    const active = nodes.filter((n) => n.visible);
    for (const n of active) {
      n.fx = (n.ax - n.x) * 0.032;
      n.fy = (n.ay - n.y) * 0.032;
    }
    function pair(a: Body, b: Body, fx: number, fy: number) {
      a.fx += fx;
      a.fy += fy;
      b.fx -= fx;
      b.fy -= fy;
    }
    for (const e of edges) {
      if (!e.a.visible || !e.b.visible) continue;
      let { a, b } = e,
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy) || 1;
      let f = ((d - e.rest) * 0.046) / d;
      pair(a, b, dx * f, dy * f);
    }
    for (let i = 0; i < active.length; i++)
      for (let j = 0; j < i; j++) {
        let a = active[i],
          b = active[j],
          dx = a.x - b.x,
          dy = a.y - b.y,
          d = Math.max(1, Math.hypot(dx, dy)),
          f = 1250 / (d * d + 420) / d;
        pair(a, b, dx * f, dy * f);
        const gapX = a.hw + b.hw + 9 - Math.abs(dx),
          gapY = a.hh + b.hh + 10 - Math.abs(dy + a.cy - b.cy);
        if (gapX > 0 && gapY > 0) {
          if (gapX < gapY) pair(a, b, Math.sign(dx || 1) * gapX * 0.22, 0);
          else pair(a, b, 0, Math.sign(dy + a.cy - b.cy || 1) * gapY * 0.22);
        }
      }
    for (const n of active) {
      if (held === n) continue;
      n.vx = (n.vx + n.fx / n.weight) * 0.78;
      n.vy = (n.vy + n.fy / n.weight) * 0.78;
      n.x = Math.max(n.hw + 7, Math.min(W - n.hw - 7, n.x + n.vx));
      n.y = Math.max(
        n.hh - n.cy + 10,
        Math.min(H - n.hh - n.cy - 10, n.y + n.vy),
      );
    }
  }

  for (let i = 0; i < 120; i++) step();
  return { nodes, edges, W, H, step };
}
