// 전체 좌석 배치도 (T2 두 시안 공통, A/B 비교 대상 아님) — Figma T2 공통-001·002 (86:802, 86:1320)
// 1~3층을 한 화면에 SVG 로 그리고, 두 손가락 벌리기/오므리기로만 확대·축소한다(버튼 없음, 2026-12-15 연구자 요청).
// 확대하면 열·좌석 번호가 보인다(부가). PC 점검용으로 Ctrl+휠도 확대로 처리한다.
(function (root) {
  const L = root.UT_LOGIC, NS = "http://www.w3.org/2000/svg";
  const W = 372, X0 = 30, PX = 11.4, SW = 9, AISLE = 10, HEAD = 24, GAP = 8;
  const geo = fi => fi === 0 ? { py: 6, sh: 4.6 } : { py: 8.4, sh: 6.4 };
  const colX = c => X0 + (c - 1) * PX + (c > 14 ? AISLE : 0);
  const s = (tag, a = {}, txt) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };

  function layout() {
    let y = 30; const out = [];
    L.FLOORS.forEach((f, fi) => { const g = geo(fi), h = HEAD + f.rows * g.py + 8; out.push({ f, fi, y, h, g }); y += h + GAP; });
    return { floors: out, H: y };
  }

  // opts: { time, selected, onSeat(seatId, booked), onZoom(scale) }
  function create(opts) {
    const { floors, H } = layout();
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "seatmap", role: "img", "aria-label": "전체 좌석 배치도" });
    svg.append(s("rect", { x: 106, y: 2, width: 160, height: 20, rx: 3, fill: "#7A7F87" }), s("text", { x: 186, y: 15.5, "text-anchor": "middle", "font-size": 8, "font-weight": 700, fill: "#fff" }, "STAGE"));
    const seatEls = {}, R = L.REMAIN[opts.time];
    floors.forEach(({ f, fi, y, h, g }) => {
      const grp = s("g", { "data-floor": f.id });
      grp.append(s("rect", { x: 0.5, y, width: W - 1, height: h, rx: 6, fill: "#FAFBFC", stroke: "#D5D9E0", "stroke-width": 0.8 }));
      grp.append(s("text", { x: 8, y: y + 13, "font-size": 9, "font-weight": 700, fill: "#222" }, f.id));
      grp.append(s("text", { x: 30, y: y + 13, "font-size": 5.6, fill: "#777" }, f.desc));
      grp.append(s("text", { x: W - 8, y: y + 13, "text-anchor": "end", "font-size": 7.6, "font-weight": 700, fill: "#1E5BB8" }, `잔여 ${R.floors[f.id]}석`));
      const top = y + HEAD;
      for (let c = 1; c <= L.COLS; c++) grp.append(s("text", { x: colX(c) + SW / 2, y: top - 1.6, "text-anchor": "middle", "font-size": 2.8, fill: "#888", class: "zl" }, String(c)));
      for (let r = 1; r <= f.rows; r++) {
        const ry = top + (r - 1) * g.py;
        grp.append(s("text", { x: 17, y: ry + g.sh - 0.6, "text-anchor": "middle", "font-size": fi === 0 ? 3.4 : 4.2, fill: "#999", class: fi === 0 && r % 5 !== 1 ? "zl" : "" }, String(r)));
        for (let c = 1; c <= L.COLS; c++) {
          const id = `${f.id}-${r}-${c}`, bk = L.booked(fi, r, c, opts.time), gr = f.grade(r);
          const rect = s("rect", { x: colX(c), y: ry, width: SW, height: g.sh, rx: 1, fill: bk ? "#D3D6DB" : L.GRADES[gr].color, "data-seat": id, "data-booked": bk ? 1 : 0, "data-grade": gr, class: "seat" });
          grp.append(rect); seatEls[id] = { rect, x: colX(c), y: ry, h: g.sh, gr, bk };
        }
      }
      svg.append(grp);
    });
    let selNum = null;
    function setSelected(id) {
      Object.values(seatEls).forEach(o => { o.rect.setAttribute("fill", o.bk ? "#D3D6DB" : L.GRADES[o.gr].color); o.rect.removeAttribute("stroke"); });
      if (selNum) { selNum.remove(); selNum = null; }
      const o = id && seatEls[id]; if (!o) return;
      o.rect.setAttribute("fill", "#1E5BB8"); o.rect.setAttribute("stroke", "#0B3A80"); o.rect.setAttribute("stroke-width", 0.6);
      selNum = s("text", { x: o.x + SW / 2, y: o.y + o.h / 2 + 1.1, "text-anchor": "middle", "font-size": 2.9, "font-weight": 700, fill: "#fff", class: "zl", "pointer-events": "none" }, id.split("-")[2]);
      svg.append(selNum);
    }
    setSelected(opts.selected);

    // ── 확대·축소 (viewBox) ──
    let vb = { x: 0, y: 0, w: W, h: H };
    const scale = () => W / vb.w;
    const apply = () => {
      vb.w = Math.min(W, Math.max(W / 5, vb.w)); vb.h = H * vb.w / W;
      vb.x = Math.min(Math.max(0, vb.x), W - vb.w); vb.y = Math.min(Math.max(0, vb.y), H - vb.h);
      svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
      const z = scale() >= 1.8; svg.classList.toggle("zoomed", z); svg.style.touchAction = scale() > 1.01 ? "none" : "pan-y";
    };
    const pts = new Map(); let pinch = null, pan = null, moved = false, gestureMax = 1, downTarget = null;
    const frac = (cx, cy) => { const r = svg.getBoundingClientRect(); return { fx: (cx - r.left) / r.width, fy: (cy - r.top) / r.height, rw: r.width }; };
    const zoomAt = (newW, cx, cy, ref) => { const p = frac(cx, cy), P = { x: ref.x + p.fx * ref.w, y: ref.y + p.fy * ref.h }; vb.w = newW; vb.h = H * newW / W; vb.x = P.x - p.fx * vb.w; vb.y = P.y - p.fy * vb.h; apply(); };
    svg.addEventListener("pointerdown", e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { moved = false; downTarget = e.target; pan = { x: e.clientX, y: e.clientY, vb: { ...vb } }; gestureMax = scale(); }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), vb: { ...vb }, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; moved = true; try { svg.setPointerCapture(e.pointerId); } catch (_) {} }
    });
    svg.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!pinch.d) return;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, p0 = frac(pinch.mx, pinch.my), P = { x: pinch.vb.x + p0.fx * pinch.vb.w, y: pinch.vb.y + p0.fy * pinch.vb.h };
        vb.w = pinch.vb.w * pinch.d / d; vb.h = H * vb.w / W; apply(); const p1 = frac(mx, my); vb.x = P.x - p1.fx * vb.w; vb.y = P.y - p1.fy * vb.h; apply();
        gestureMax = Math.max(gestureMax, scale()); e.preventDefault(); return;
      }
      if (pan && pts.size === 1) {
        const dx = e.clientX - pan.x, dy = e.clientY - pan.y; if (Math.hypot(dx, dy) > 6) moved = true;
        if (scale() > 1.01 && moved) { const k = vb.w / frac(0, 0).rw; vb.x = pan.vb.x - dx * k; vb.y = pan.vb.y - dy * k; apply(); e.preventDefault(); }
      }
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
      if (pinch && pts.size < 2) { const z = scale(); pinch = null; pan = null; opts.onZoom && opts.onZoom(z); return; }
      if (pts.size === 0) {
        if (!moved && e.type === "pointerup" && downTarget && downTarget.dataset && downTarget.dataset.seat) opts.onSeat(downTarget.dataset.seat, downTarget.dataset.booked === "1");
        pan = null; downTarget = null;
      }
    };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    svg.addEventListener("wheel", e => { if (!e.ctrlKey) return; e.preventDefault(); zoomAt(vb.w * (e.deltaY > 0 ? 1.15 : 0.87), e.clientX, e.clientY, { ...vb }); clearTimeout(svg._wt); svg._wt = setTimeout(() => opts.onZoom && opts.onZoom(scale()), 300); }, { passive: false });
    apply();
    return { el: svg, setSelected, seatInfo: id => seatEls[id] };
  }

  function seatLabel(id) { const [fl, r, c] = id.split("-"); const f = L.FLOORS.find(x => x.id === fl); const g = L.GRADES[f.grade(+r)]; return `${fl} ${r}열 ${c}번 · ${g.name} ${g.price}`; }

  root.UT_SEATMAP = { create, seatLabel };
})(window);
