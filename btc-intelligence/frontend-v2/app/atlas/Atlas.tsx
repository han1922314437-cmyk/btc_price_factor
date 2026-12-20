"use client";
import {
  useState,
  useRef,
  useLayoutEffect,
  useCallback,
  type CSSProperties,
} from "react";
import { questions, colors, ink, type Graph } from "./graph";
import { attach } from "./input";
import "./atlas.css";

export default function Atlas({ directions }: { directions: Graph }) {
  const [four, tab] = useState(false),
    [core, mode] = useState(false),
    [version, reset] = useState(0);
  function view(value: boolean) {
    mode(value);
    reset((v) => v + 1);
  }
  return (
    <main className="atlas">
      <header>
        <div className="tools tabs" role="group" aria-label="研究视角">
          {["三大研究问题", "四大分析方向"].map((name, i) => (
            <button
              key={name}
              aria-pressed={four === !!i}
              onClick={() => {
                tab(!!i);
                view(false);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="tools" role="group" aria-label="图谱视图">
          <button aria-pressed={!core} onClick={() => view(false)}>
            全图
          </button>
          <button aria-pressed={core} onClick={() => view(true)}>
            主干
          </button>
          <i />
          <button onClick={() => view(core)}>复位</button>
        </div>
      </header>
      <MapView
        key={version}
        graph={four ? directions : questions}
        core={core}
      />
    </main>
  );
}
function MapView({ graph, core }: { graph: Graph; core: boolean }) {
  const { records, pairs, topics, four } = graph;
  const palette = four ? [...colors.slice(0, 3), "#82BCF2"] : colors;
  const ref = useRef<SVGSVGElement>(null);
  const [locked, lock] = useState(-1),
    [hover, look] = useState(-1),
    [filter, select] = useState(-1),
    [small, portrait] = useState(false);
  const choose = useCallback((id: number) => {
    lock((old) => (old === id ? -1 : id));
    look(-1);
    select(-1);
  }, []);
  useLayoutEffect(
    () => attach(ref.current!, graph, core, choose, look, portrait),
    [graph, core, choose],
  );
  const k = filter >= 0 ? -1 : locked >= 0 ? locked : hover;
  const ids = new Set<number>(),
    hot = new Set<number>();
  function around(id: number) {
    ids.add(id);
    pairs.forEach(([a, b], i) => {
      if (a === id || b === id) {
        ids.add(a);
        ids.add(b);
        hot.add(i);
      }
    });
  }
  if (filter >= 0)
    records.forEach(([, g], i) => {
      if (g === filter) around(i);
    });
  else if (k >= 0) {
    around(k);
    if (records[k][2] === 2)
      records.forEach(([, g, l], i) => {
        if (g === k && l === 1) around(i);
      });
  }
  return (
    <>
      <section>
        <svg
          ref={ref}
          role="group"
          aria-label={four ? "四大分析方向" : "三大研究问题"}
        >
          <defs>
            {palette.map((color, i) => (
              <radialGradient key={i} id={"glow" + i}>
                {[
                  [0, 0.48],
                  [0.33, 0.36],
                  [0.5, 0.2],
                  [0.75, 0.055],
                  [1, 0],
                ].map(([offset, alpha]) => (
                  <stop
                    key={offset}
                    offset={offset}
                    stopColor={color}
                    stopOpacity={alpha}
                  />
                ))}
              </radialGradient>
            ))}
          </defs>
          <g>
            <g
              style={
                {
                  "--color":
                    palette[filter >= 0 ? filter : k >= 0 ? records[k][1] : 3],
                } as CSSProperties
              }
            >
              {pairs.map(([a, b, aux], i) => (
                <line
                  key={i}
                  className={
                    "edge" +
                    (aux ? " alt" : a < 6 && b < 6 ? " main" : "") +
                    (hot.has(i) ? " hot" : ids.size ? " dim" : "")
                  }
                />
              ))}
            </g>
            {records.map(([title, g, l, , , , , , desc], i) => {
              const r = [6.4, 10, 19][l];
              return (
                <g
                  key={i}
                  role="button"
                  tabIndex={0}
                  aria-label={title}
                  aria-pressed={locked === i}
                  className={
                    "node level" +
                    l +
                    (k === i
                      ? " active"
                      : ids.size && !ids.has(i)
                        ? " dim"
                        : "")
                  }
                  style={
                    { "--color": palette[g], "--ink": ink[g] } as CSSProperties
                  }
                  onPointerEnter={(e) => {
                    if (!e.buttons && e.pointerType === "mouse" && locked < 0)
                      look(i);
                  }}
                  onPointerLeave={() => look(-1)}
                  onFocus={() => look(i)}
                  onBlur={() => look(-1)}
                  onKeyDown={(e) => {
                    if (["Enter", " "].includes(e.key)) {
                      e.preventDefault();
                      choose(i);
                    }
                  }}
                >
                  <circle r={r + 12} fill="transparent" />
                  {l === 2 && (
                    <circle
                      className="aura"
                      r={r * 2.65}
                      fill={"url(#glow" + g + ")"}
                      pointerEvents="none"
                    />
                  )}
                  <circle className="point" r={r} />
                  <text className="label" textAnchor="middle">
                    {title}
                  </text>
                  {four && l === 2 && (
                    <text
                      className="question"
                      textAnchor="middle"
                      style={{ fontSize: 15, fontWeight: 400, fill: "#74777f" }}
                    >
                      {desc}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </section>
      <footer>
        <div className="keys">
          {topics.map((name, i) => (
            <button
              key={name}
              className={filter >= 0 && filter !== i ? "off" : ""}
              aria-pressed={filter === i}
              onClick={() => {
                lock(-1);
                look(-1);
                select(filter === i ? -1 : i);
              }}
            >
              <i style={{ background: palette[i] }} />
              {name}
            </button>
          ))}
        </div>
        <div className="hint">
          {k >= 0 ? (
            <>
              <strong>{records[k][0]}</strong>
              {records[k][8]}
            </>
          ) : filter >= 0 ? (
            "已突出显示" + topics[filter] + "的关联路径"
          ) : small ? (
            "点按节点查看关联 · 拖动调整布局"
          ) : four ? (
            records.length -
            topics.length +
            " 项指标　·　点击锁定关联　·　拖动调整布局"
          ) : null}
        </div>
      </footer>
    </>
  );
}
