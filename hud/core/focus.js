/* ============================================================
   Rayo · the beam — points from the reactor to the panel she is talking about.
   RayoFocus.show('memory') draws it once and dims the other panels; clear() ends it.
   The path is worked out from where the panel really is, so it follows any layout change.
   ============================================================ */
(() => {
  'use strict';
  const root = document.documentElement, stage = document.querySelector('.stage');
  const TARGETS = {                       // panel → [element to frame, the cluster that stays bright]
    cpu: ['.vitals .vrow:nth-of-type(2)', '.vitals'], memory: ['.vitals .vrow:nth-of-type(3)', '.vitals'],
    storage: ['.vitals .vrow:nth-of-type(4)', '.vitals'], power: ['#pwr'], network: ['.netblk'],
    heat: ['.cooling'], weather: ['.worb'], calendar: ['.clock'], office: ['.office'],
  };
  const ROUND = new Set(['heat', 'weather', 'calendar']);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'beam'); svg.setAttribute('viewBox', '0 0 1920 1200'); svg.setAttribute('aria-hidden', 'true');
  const add = (tag, cls) => { const n = document.createElementNS(NS, tag); n.setAttribute('class', cls); svg.appendChild(n); return n; };
  const soft = add('path', 'soft'), line = add('path', 'line'), frame = add('path', 'frame'), start = add('circle', 'dot'), end = add('circle', 'dot end');
  [soft, line].forEach((p) => p.setAttribute('pathLength', '1'));
  [start, end].forEach((c) => c.setAttribute('r', '4'));
  stage.appendChild(svg);
  const ring = document.createElement('div'); ring.className = 'actring'; ring.setAttribute('aria-hidden', 'true'); stage.appendChild(ring);

  const C = { x: 960, y: 530, r: 208 };                      // the reactor while she answers (css/voice.css)
  const f = (n) => n.toFixed(1);
  function box(el) {                                          // where it is, in the stage's own 1920×1200 units
    const s = stage.getBoundingClientRect(), k = 1920 / s.width, b = el.getBoundingClientRect();
    return { l: (b.left - s.left) * k, t: (b.top - s.top) * k, r: (b.right - s.left) * k, b: (b.bottom - s.top) * k };
  }
  let now = null;
  function clear() {
    if (!now) return;
    now = null; root.classList.remove('rv-focus');
    document.querySelectorAll('.stage > .lit').forEach((n) => n.classList.remove('lit'));
  }
  function show(panel) {
    const t = TARGETS[panel], el = t && document.querySelector(t[0]);
    if (!el) return clear();
    if (now === panel) return;
    clear(); now = panel;
    (t[1] ? document.querySelector(t[1]) : el).classList.add('lit');
    const b = box(el), pad = panel in { cpu: 1, memory: 1, storage: 1 } ? 6 : ROUND.has(panel) ? 0 : 16;
    const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
    let ex, ey, bend;
    if (ROUND.has(panel)) {
      const R = Math.min(b.r - b.l, b.b - b.t) / 2 + 12;
      frame.setAttribute('d', `M${f(cx - R)} ${f(cy)}a${f(R)} ${f(R)} 0 1 1 ${f(2 * R)} 0a${f(R)} ${f(R)} 0 1 1 ${f(-2 * R)} 0Z`);
      if (panel === 'heat') { ex = cx; ey = cy - R; bend = null; }
      else { const d = cx < C.x ? 1 : -1; ex = cx + d * R; ey = cy; bend = ex + d * 70; }
    } else {
      const l = b.l - pad, tp = b.t - pad, r = b.r + pad, bt = b.b + pad, c = 12, d = cx < C.x ? 1 : -1;
      frame.setAttribute('d', `M${f(l + c)} ${f(tp)}H${f(r)}V${f(bt - c)}L${f(r - c)} ${f(bt)}H${f(l)}V${f(tp + c)}Z`);
      ex = d > 0 ? r : l; ey = cy; bend = ex + d * 60;
    }
    // leave the rim in the direction of the bend, then run level into the panel
    // (panels level with the answer cards are reached round the outside, above the cards and down the gutter)
    const low = bend != null && ey > 750;
    if (low) bend = ex + Math.sign(bend - ex) * 18;
    const bx = bend == null ? ex : bend, by = low ? 742 : ey;
    const a = Math.atan2(by - C.y, bx - C.x), sx = C.x + Math.cos(a) * C.r, sy = C.y + Math.sin(a) * C.r;
    const d = `M${f(sx)} ${f(sy)}L${f(bx)} ${f(by)}` + (low ? `V${f(ey)}` : '') + (bend == null ? '' : `L${f(ex)} ${f(ey)}`);
    soft.setAttribute('d', d); line.setAttribute('d', d);
    start.setAttribute('cx', f(sx)); start.setAttribute('cy', f(sy)); end.setAttribute('cx', f(ex)); end.setAttribute('cy', f(ey));
    svg.classList.remove('go'); root.classList.add('rv-focus');
    void svg.getBoundingClientRect(); svg.classList.add('go');
  }
  window.RayoFocus = { show, clear, panels: Object.keys(TARGETS) };
})();
