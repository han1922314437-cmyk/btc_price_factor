import { layout } from "./physics";
import type { Graph } from "./graph";

export function attach(
  svg: SVGSVGElement,
  graph: Graph,
  core: boolean,
  choose: (id: number) => void,
  hover: (id: number) => void,
  portrait: (value: boolean) => void,
) {
  const world = svg.querySelector("g")!;
  const groups = Array.from(svg.querySelectorAll<SVGGElement>(".node")),
    lines = Array.from(svg.querySelectorAll("line"));
  const controller = new AbortController(),
    options = { signal: controller.signal };
  let model: ReturnType<typeof layout>,
    small: boolean,
    zoom = 1,
    x = 0,
    y = 0,
    frame = 0,
    heat = 0;
  let drag:
    { pointer: number; id: number; p: DOMPoint; moved: boolean } | undefined;
  function paint() {
    world.setAttribute(
      "transform",
      "translate(" + x + " " + y + ") scale(" + zoom + ")",
    );
    model.nodes.forEach((n) =>
      groups[n.id].setAttribute(
        "transform",
        "translate(" + n.x + " " + n.y + ")",
      ),
    );
    model.edges.forEach(({ a, b }, i) => {
      const l = lines[i];
      l.x1.baseVal.value = a.x;
      l.y1.baseVal.value = a.y;
      l.x2.baseVal.value = b.x;
      l.y2.baseVal.value = b.y;
    });
  }
  function initialize() {
    if (controller.signal.aborted) return;
    small = svg.clientWidth / svg.clientHeight < 0.93;
    portrait(small);
    groups.forEach((g) => (g.style.display = ""));
    model = layout(
      graph,
      small,
      core,
      Array.from(svg.querySelectorAll<SVGTextElement>(".label")),
      Array.from(svg.querySelectorAll<SVGTextElement>(".question")),
    );
    svg.setAttribute("viewBox", "0 0 " + model.W + " " + model.H);
    model.nodes.forEach(
      (n) => (groups[n.id].style.display = n.visible ? "" : "none"),
    );
    model.edges.forEach(
      ({ a, b }, i) =>
        (lines[i].style.display = a.visible && b.visible ? "" : "none"),
    );
    zoom = 1;
    x = y = 0;
    drag = undefined;
    paint();
  }
  function tick() {
    model.step(drag ? model.nodes[drag.id] : undefined);
    paint();
    frame = --heat > 0 ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    heat = 140;
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function point(e: MouseEvent) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM()!.inverse(),
    );
  }
  svg.addEventListener(
    "pointerdown",
    (e) => {
      if (drag) return;
      drag = {
        pointer: e.pointerId,
        p: point(e),
        moved: false,
        id: groups.findIndex((g) => g.contains(e.target as Node)),
      };
      svg.setPointerCapture(e.pointerId);
    },
    options,
  );
  svg.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || drag.pointer !== e.pointerId) return;
      const p = point(e),
        dx = p.x - drag.p.x,
        dy = p.y - drag.p.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      drag.p = p;
      const n = model.nodes[drag.id];
      if (n) {
        n.x += dx / zoom;
        n.y += dy / zoom;
        n.vx = n.vy = 0;
        wake();
      } else {
        x += dx;
        y += dy;
      }
      paint();
    },
    options,
  );
  svg.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || drag.pointer !== e.pointerId) return;
      const { id, moved } = drag;
      drag = undefined;
      hover(-1);
      const n = model.nodes[id];
      if (!moved) choose(id);
      else if (n) {
        n.ax = n.x;
        n.ay = n.y;
        wake();
      }
    },
    options,
  );
  svg.addEventListener(
    "pointercancel",
    () => {
      drag = undefined;
      wake();
    },
    options,
  );
  svg.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = point(e),
        z = Math.max(0.7, Math.min(3, zoom * Math.exp(-0.0014 * e.deltaY)));
      x = p.x - ((p.x - x) * z) / zoom;
      y = p.y - ((p.y - y) * z) / zoom;
      zoom = z;
      paint();
    },
    { ...options, passive: false },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") choose(-1);
    },
    options,
  );
  initialize();
  if (document.fonts.status === "loading")
    document.fonts.ready.then(initialize);
  const resize = new ResizeObserver(() => {
    if (small !== svg.clientWidth / svg.clientHeight < 0.93) initialize();
  });
  resize.observe(svg);
  return () => {
    controller.abort();
    resize.disconnect();
    cancelAnimationFrame(frame);
  };
}
