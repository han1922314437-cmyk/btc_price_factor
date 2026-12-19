function bindStudyInput(canv, cache, view) {
  let drag = null;
  canv.forEach((c, k) => {
    let pos = (e) => {
      const { L, R } = view.bounds();
      return Math.max(
        L,
        Math.min(
          R,
          Math.round(
            (e.clientX - c.getBoundingClientRect().left - 10) / cache[k].dx + L,
          ),
        ),
      );
    };
    c.onpointerdown = (e) => {
      const { L } = view.bounds();
      c.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, left: L, moved: false };
    };
    c.onpointermove = (e) => {
      const { L, R, I, pinned } = view.bounds();
      if (drag) {
        if (Math.abs(drag.x - e.clientX) > 4) drag.moved = true;
        if (drag.moved)
          view.move(drag.left + (drag.x - e.clientX) / cache[k].dx, R - L);
      } else if (!pinned && I !== pos(e)) {
        view.select(pos(e), false);
      }
    };
    c.onpointerup = (e) => {
      if (drag && !drag.moved && Math.abs(drag.x - e.clientX) <= 4) {
        view.select(pos(e), true);
      }
      drag = null;
    };
    c.onlostpointercapture = c.onpointercancel = () => (drag = null);
    c.ondblclick = () => view.reset();
    c.onwheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { L, R, N } = view.bounds();
      let i = pos(e),
        size = Math.max(
          14,
          Math.min(N, Math.round((R - L) * (e.deltaY > 0 ? 1.25 : 0.8))),
        );
      view.move(i - ((i - L) * size) / (R - L), size);
    };
    c.onkeydown = (e) => {
      const { L, R, I } = view.bounds();
      if (e.key === "Escape") {
        view.select(I, false);
      }
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        view.select(
          Math.min(R, Math.max(L, I + (e.key == "ArrowLeft" ? -1 : 1))),
          true,
        );
      }
    };
  });
}
