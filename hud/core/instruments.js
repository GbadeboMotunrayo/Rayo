/* ============================================================
   Instruments: cut-corner plates, the clock and weather dials, history traces.
   Cost rules (docs/MOTION.md): nothing loops here.
   - Plates are drawn once per theme, as SVG images the CSS uses as border-images.
   - Dials change when the minute, the temperature or the next event does.
   - Traces add one averaged sample every 5 s (60 samples = the last 5 minutes).
     The Bench's copies are drawn only while the Bench is open.
   ============================================================ */
(() => {
  'use strict';
  const root = document.documentElement, $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, at, parent) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (parent) parent.appendChild(n); return n; };
  const set = (n, k, v) => { v = String(v); if (n && n.getAttribute(k) !== v) n.setAttribute(k, v); };

  // ---- plates -----------------------------------------------------------------
  const tok = (k) => getComputedStyle(root).getPropertyValue(k).trim();
  const url = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  // 96px tile, sliced at 32: the corners keep their shape, the middle stretches
  function plate({ line, lit, fill = tok('--ink-2'), wash = .07, flip = false, cut = 14, edge = .2 }) {
    const c = cut, shape = `M${c} .5H95.5V${96 - c}L${96 - c} 95.5H.5V${c}Z`;
    return url(`<svg xmlns="${NS}" width="96" height="96"><defs><linearGradient id="g" x2="0" y2="1">`
      + `<stop stop-color="${lit}" stop-opacity="${wash}"/><stop offset="1" stop-color="${lit}" stop-opacity="${wash * .15}"/></linearGradient></defs>`
      + `<g${flip ? ' transform="matrix(-1 0 0 1 96 0)"' : ''} fill="none"><path d="${shape}" fill="${fill}"/><path d="${shape}" fill="url(#g)" stroke="${line}" stroke-opacity="${edge}"/>`
      + `<path d="M.5 ${c + 12}V${c}L${c} .5H${c + 12}M95.5 ${84 - c}V${96 - c}L${96 - c} 95.5H${84 - c}" stroke="${lit}" stroke-opacity=".85" stroke-width="1.5"/></g></svg>`);
  }
  function plates() {
    const ice = tok('--ice'), hi = tok('--ice-bright'), gold = tok('--gold'), red = tok('--red');
    const P = {
      '--plate-l': plate({ line: ice, lit: hi }), '--plate-r': plate({ line: ice, lit: hi, flip: true }),
      '--plate-gold': plate({ line: gold, lit: gold, edge: .4 }),
      '--plate-s': plate({ line: ice, lit: hi, cut: 16, edge: .3 }), '--plate-hot': plate({ line: hi, lit: hi, cut: 16, edge: .8, wash: .24 }),
      '--plate-red': plate({ line: red, lit: red, cut: 16, edge: .55, wash: .2 }), '--plate-redhot': plate({ line: red, lit: red, cut: 16, edge: 1, wash: .5 }),
      '--cross': url(`<svg xmlns="${NS}" width="96" height="96"><path d="M0 0H4M92 0H96M0 0V4M0 92V96" stroke="${ice}" stroke-opacity=".2" stroke-width="2"/></svg>`),
      '--plate': tok('--ink-2'),
    };
    for (const k in P) root.style.setProperty(k, P[k]);
    root.classList.add('plates');
  }
  new MutationObserver(plates).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (root.dataset.theme) plates();

  // ---- dial geometry (0° = 12 o'clock, clockwise) --------------------------------
  const C = 123;
  const pt = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  const arc = (r, a, b) => { b = Math.min(b, a + 359.99); const [x, y] = pt(r, a), [u, v] = pt(r, b); return `M${x.toFixed(2)} ${y.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`; };
  // n separate blocks between two angles, the first `on` of them lit
  const blocks = (r, a, b, from, to, n, gap) => { const s = (b - a) / n; let d = ''; for (let k = from; k < to; k++) d += arc(r, a + k * s + gap / 2, a + (k + 1) * s - gap / 2); return d; };
  const num = (svg, r, deg, txt) => { const [x, y] = pt(r, deg); el('text', { class: 'num', x: x.toFixed(1), y: y.toFixed(1) }, svg).textContent = txt; };

  // ---- clock: outer ring = the day in 24 hours, inner ring = the hour in 60 minutes
  const ck = $('dial-clock'); let ckHour, ckNow, ckMin, ckEv, ckSig = '', next = null;
  if (ck) {
    el('path', { class: 'trk', 'stroke-width': 9, d: blocks(116, 0, 360, 0, 24, 24, 2) }, ck);
    ckHour = el('path', { class: 'on', 'stroke-width': 9 }, ck);
    ckNow = el('path', { class: 'hot', 'stroke-width': 9 }, ck);
    el('circle', { class: 'hair', cx: C, cy: C, r: 106 }, ck);
    el('path', { class: 'trk', 'stroke-width': 7, d: blocks(98, 0, 360, 0, 60, 60, 4) }, ck);
    ckMin = el('path', { class: 'on', 'stroke-width': 7 }, ck);
    ['0', '6', '12', '18'].forEach((t, k) => num(ck, 83, k * 90, t));
    ckEv = el('circle', { class: 'ev', r: 6, visibility: 'hidden' }, ck);
  }
  function clock() {
    if (!ck) return;
    const n = new Date(), h = n.getHours(), m = n.getMinutes(), sig = `${n.toDateString()}${h}:${m}|${next ? next.at : ''}`;
    if (sig === ckSig) return; ckSig = sig;
    set(ckHour, 'd', blocks(116, 0, 360, 0, h, 24, 2) || 'M0 0');
    set(ckNow, 'd', arc(116, h * 15 + 1, h * 15 + 1 + Math.max(.5, 13 * m / 60)));       // the current hour fills up
    set(ckMin, 'd', blocks(98, 0, 360, 0, m, 60, 4) || 'M0 0');
    const at = next && !next.allday ? new Date(next.at) : null, show = at && at.toDateString() === n.toDateString();
    if (show) { const [x, y] = pt(116, (at.getHours() + at.getMinutes() / 60) * 15); set(ckEv, 'cx', x.toFixed(1)); set(ckEv, 'cy', y.toFixed(1)); }
    set(ckEv, 'visibility', show ? 'visible' : 'hidden');
  }

  // ---- weather: a thermometer from 0 to 50 °C bent into a dial; the gold mark is "feels like"
  const wx = $('dial-wx'), W0 = -135, WS = 270; let wxOn, wxFeel;
  if (wx) {
    el('path', { class: 'trk', 'stroke-width': 9, d: blocks(116, W0, W0 + WS, 0, 50, 50, 1.6) }, wx);
    wxOn = el('path', { class: 'on', 'stroke-width': 9 }, wx);
    el('path', { class: 'hair', d: arc(106, W0, W0 + WS) }, wx);
    for (let t = 0; t <= 50; t += 10) num(wx, 95, W0 + WS * t / 50, t);
    wxFeel = el('path', { class: 'feel', visibility: 'hidden' }, wx);
  }
  const celsius = (s) => { const m = /(-?\d+)\s*°?\s*([CF])?/.exec(String(s || '').replace('+', '')); return m ? (m[2] === 'F' ? (m[1] - 32) / 1.8 : +m[1]) : null; };
  const clip = (t) => Math.max(0, Math.min(50, t));
  function weather(d) {
    if (!wx) return;
    const t = celsius(d.wx_temp), f = celsius(d.wx_feels);
    set(wxOn, 'd', t == null ? 'M0 0' : blocks(116, W0, W0 + WS, 0, Math.round(clip(t)), 50, 1.6) || 'M0 0');
    if (f != null) { const a = W0 + WS * clip(f) / 50, p = (r, o) => pt(r, a + o).map((v) => v.toFixed(1)).join(' '); set(wxFeel, 'd', `M${p(110, 0)}L${p(100, -3.4)}L${p(100, 3.4)}Z`); }
    set(wxFeel, 'visibility', f == null ? 'hidden' : 'visible');
  }

  // ---- storage cells, warning colours, charge limit --------------------------------
  const cells = $('disk-c'); if (cells) for (let i = 0; i < 10; i++) cells.appendChild(document.createElement('i'));
  const warn = (id, v, gold, red) => { const n = $(id), c = v >= red ? 'var(--red)' : v >= gold ? 'var(--gold)' : 'var(--ice)'; if (n && n.dataset.c !== c) { n.dataset.c = c; n.style.setProperty('--g', c); } };
  const bar = document.querySelector('#pwr .bar'); let lim = null;
  function details(d) {
    warn('sys-g', d.cpu, 85, 95); warn('mem-g', d.mem, 90, 96); warn('disk-g', d.disk, 85, 95);
    if (cells) { const on = Math.round(d.disk / 10); if (+cells.dataset.on !== on) { cells.dataset.on = on; [...cells.children].forEach((c, i) => c.classList.toggle('on', i < on)); } }
    if (bar && d.charge_limit && d.charge_limit < 100) {
      if (!lim) { lim = document.createElement('span'); lim.className = 'lim'; bar.appendChild(lim); }
      if (lim.dataset.v !== String(d.charge_limit)) { lim.dataset.v = d.charge_limit; lim.style.setProperty('--lim', d.charge_limit + '%'); lim.title = `Charging stops at ${d.charge_limit}%`; }
    }
  }

  // ---- traces ------------------------------------------------------------------------
  const N = 60, EVERY = 5, bench = $('bench');
  const hist = { cpu: [], mem: [], temp: [], down: [], up: [] }, sum = {}; let ticks = 0;
  const rate = (b) => (b < 1048576 ? `${(b / 1024).toFixed(0)} KiB` : `${(b / 1048576).toFixed(1)} MiB`);
  const peak = (list) => Math.max(65536, ...list);                 // at least 64 KiB/s tall, so idle chatter stays low
  const views = [...document.querySelectorAll('svg.trace')].map((svg) => {
    svg.setAttribute('viewBox', '0 0 100 40'); svg.setAttribute('preserveAspectRatio', 'none');
    el('path', { class: 'bs', d: 'M0 40H100' }, svg);
    return { svg, key: svg.dataset.k, ar: el('path', { class: 'ar', d: 'M0 0' }, svg), ln: el('path', { class: 'ln', d: 'M0 0' }, svg), inBench: !!bench && bench.contains(svg) };
  });
  function paint(onlyBench) {
    const open = bench && bench.classList.contains('open');
    for (const w of views) {
      if (w.inBench ? !open : onlyBench) continue;
      const h = hist[w.key]; if (!h || h.length < 2) continue;
      const top = w.key === 'down' || w.key === 'up' ? peak([...hist.down, ...hist.up]) : 100;
      const p = h.map((v, i) => `${(100 - (h.length - 1 - i) * 100 / (N - 1)).toFixed(1)} ${(39 - Math.min(1, v / top) * 37).toFixed(1)}`);
      set(w.ln, 'd', 'M' + p.join('L')); set(w.ar, 'd', `M${p[0].split(' ')[0]} 40L${p.join('L')}L100 40Z`);
    }
    if (!open) return;
    const say = (id, k, f) => { const n = $(id), h = hist[k]; if (n && h.length) { const t = `${f(h[h.length - 1])} · peak ${f(Math.max(...h))}`; if (n.textContent !== t) n.textContent = t; } };
    say('bt-cpu', 'cpu', (v) => `${Math.round(v)}%`); say('bt-mem', 'mem', (v) => `${Math.round(v)}%`);
    say('bt-temp', 'temp', (v) => `${Math.round(v)}°C`); say('bt-down', 'down', rate);
  }
  function sample(d, quiet) {
    const now = { cpu: d.cpu, mem: d.mem, temp: d.cpu_temp, down: d.down, up: d.up };
    for (const k in now) if (now[k] != null) (sum[k] = sum[k] || []).push(+now[k]);
    if (++ticks > 2 && ticks % EVERY) return;                       // the first two show at once, then every 5 s
    for (const k in sum) { if (!sum[k].length) continue; hist[k].push(sum[k].reduce((a, b) => a + b, 0) / sum[k].length); if (hist[k].length > N) hist[k].shift(); sum[k] = []; }
    if (!quiet) paint(false);
  }
  if (bench) new MutationObserver(() => paint(true)).observe(bench, { attributes: true, attributeFilter: ['class'] });

  clock();
  addEventListener('rayo:quiet', (e) => sample(e.detail || {}, true));          // covered: record, draw nothing
  addEventListener('rayo:data', (e) => { const d = e.detail || {}; next = d.next_event || null; clock(); weather(d); details(d); sample(d); });
})();
