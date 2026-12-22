/* ============================================================
   Rayo core driver
   - Renders live system stats into the HUD.
   - Data provider: tries GET ./stats.json (the real overlay writes
     this from /proc every second); if absent, generates smooth
     mock data so the HUD looks alive in a plain browser preview.
   ============================================================ */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---- write only what changed ---------------------------------------------
  // The overlay is one full-screen transparent window: every DOM write, even of
  // the same value, makes WebKit repaint and GNOME re-composite it. The stats tick
  // runs every second and most values sit still, so unchanged ones are skipped
  // (measured 2 Dec 2026: the tick alone kept WebKit at ~27% of a core).
  const T = (n, txt) => { if (typeof n === 'string') n = $(n); txt = String(txt); if (n && n.textContent !== txt) n.textContent = txt; };
  const A = (n, k, v) => { v = String(v); if (n && n.getAttribute(k) !== v) n.setAttribute(k, v); };

  // ---- fit the fixed 1920x1200 design into any screen (letterbox) ----------
  function fitScale() {
    const stage = document.querySelector('.stage');
    if (!stage) return;
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1200);
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  }
  window.addEventListener('resize', fitScale);
  fitScale();

  // ---- fan speedometer (geometry ported from Carpadi SpeedGauge) -----------
  // A 270° arc with a 90° gap at the bottom, tick marks, and a sweeping needle;
  // the live RPM sits in the open gap. Static parts are drawn once; each second
  // we move the fill arc + needle and recolour by how hard the fan is working
  // (calm ice → gold → red) so a glance tells you something's overworking it.
  const G = { START: -135, SWEEP: 270, cx: 100, cy: 100, r: 78, stroke: 9 };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const polar = (cx, cy, r, ang) => {
    const a = (ang - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };
  const arcPath = (cx, cy, r, a0, a1) => {
    const s = polar(cx, cy, r, a0), e = polar(cx, cy, r, a1);
    const large = (a1 - a0) > 180 ? 1 : 0;
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
  };
  const svgEl = (name, attrs) => {
    const el = document.createElementNS(SVGNS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };
  const fanColor = (f) => f >= 0.85 ? 'var(--red)' : f >= 0.6 ? 'var(--gold)' : 'var(--ice)';
  let gauge = null;
  function buildGauge() {
    const svg = $('fan-gauge');
    if (!svg || gauge) return;
    const { START, SWEEP, cx, cy, r, stroke } = G;
    // soft radial aura behind the whole gauge (CSS filters don't render in the
    // WebKitGTK overlay, so the glow is built from geometry: a gradient disc +
    // stacked translucent arcs, not a blur).
    const defs = document.createElementNS(SVGNS, 'defs');
    const rg = document.createElementNS(SVGNS, 'radialGradient');
    rg.setAttribute('id', 'fan-aura');
    [['0%', '.30'], ['55%', '.09'], ['100%', '0']].forEach(([o, op]) => {
      const s = document.createElementNS(SVGNS, 'stop');
      s.setAttribute('offset', o); s.setAttribute('stop-color', 'var(--ice)'); s.setAttribute('stop-opacity', op);
      rg.appendChild(s);
    });
    defs.appendChild(rg); svg.appendChild(defs);
    svg.appendChild(svgEl('circle', { class: 'g-aura', cx, cy, r: 90, fill: 'url(#fan-aura)' }));
    // glow halo behind the fill: two widening translucent arcs = a soft bloom
    const emptyArc = arcPath(cx, cy, r, START, START + 0.001);
    const glow2 = svgEl('path', { class: 'g-glow', d: emptyArc, 'stroke-width': stroke + 16, stroke: 'var(--ice)', 'stroke-linecap': 'round', opacity: .12, fill: 'none' });
    const glow1 = svgEl('path', { class: 'g-glow', d: emptyArc, 'stroke-width': stroke + 7, stroke: 'var(--ice)', 'stroke-linecap': 'round', opacity: .30, fill: 'none' });
    svg.appendChild(glow2); svg.appendChild(glow1);
    svg.appendChild(svgEl('path', { class: 'g-track', 'stroke-width': stroke,
      d: arcPath(cx, cy, r, START, START + SWEEP) }));
    const fill = svgEl('path', { class: 'g-fill', 'stroke-width': stroke,
      d: arcPath(cx, cy, r, START, START + 0.001), stroke: 'var(--ice)' });
    svg.appendChild(fill);
    for (let i = 0; i <= 10; i++) {
      const ang = START + (i / 10) * SWEEP;
      const o = polar(cx, cy, r + 4, ang), inn = polar(cx, cy, r - stroke - 4, ang);
      svg.appendChild(svgEl('line', { class: 'g-tick' + (i % 5 === 0 ? ' maj' : ''),
        x1: o.x.toFixed(2), y1: o.y.toFixed(2), x2: inn.x.toFixed(2), y2: inn.y.toFixed(2),
        'stroke-width': i % 5 === 0 ? 2 : 1 }));
    }
    // needle: a short pointer just inside the arc, so it never crosses the number. Its ends are computed directly with polar() — no
    // CSS transform (WebKitGTK mis-pivots transform-origin on SVG and flings it
    // off-screen). At rest it points to the start of the sweep.
    const t0 = polar(cx, cy, r - stroke + 2, START), h0 = polar(cx, cy, r - stroke - 9, START);
    const nglow = svgEl('line', { class: 'g-nglow', x1: h0.x.toFixed(2), y1: h0.y.toFixed(2),
      x2: t0.x.toFixed(2), y2: t0.y.toFixed(2), 'stroke-width': 8, stroke: 'var(--ice)', 'stroke-linecap': 'round', opacity: .25 });
    svg.appendChild(nglow);
    const needle = svgEl('line', { class: 'g-needle', x1: h0.x.toFixed(2), y1: h0.y.toFixed(2),
      x2: t0.x.toFixed(2), y2: t0.y.toFixed(2), 'stroke-width': 3.5, stroke: 'var(--ice)' });
    svg.appendChild(needle);
    const val = svgEl('text', { class: 'g-val', x: cx, y: 112 }); val.textContent = '—';
    const unit = svgEl('text', { class: 'g-unit', x: cx, y: 133 }); unit.textContent = 'RPM';
    const lbl = svgEl('text', { class: 'g-lbl', x: cx, y: 182 }); lbl.textContent = 'CPU FAN';
    svg.append(val, unit, lbl);
    gauge = { fill, needle, nglow, glow1, glow2, val, lbl, unit };
  }
  // Colour follows the CPU temperature, which is what matters, not how close the
  // fan is to its maximum: this laptop's fan sits near max at ordinary loads, so
  // the old rule kept the gauge red all day. The arc still shows the real RPM.
  const heatColor = (t) => t >= 90 ? 'var(--red)' : t >= 80 ? 'var(--gold)' : 'var(--ice)';
  function updateGauge(rpm, maxRpm, label, temp) {
    if (!gauge) return;
    const mx = maxRpm > 0 ? maxRpm : 8100;
    const frac = clamp(rpm / mx, 0, 1);
    const { START, SWEEP, cx, cy, r, stroke } = G;
    const ang = START + frac * SWEEP;
    const col = temp != null ? heatColor(temp) : fanColor(frac);
    const dNow = arcPath(cx, cy, r, START, Math.max(START + 0.001, ang));
    A(gauge.fill, 'd', dNow);
    A(gauge.fill, 'stroke', col);
    A(gauge.glow1, 'd', dNow); A(gauge.glow1, 'stroke', col);
    A(gauge.glow2, 'd', dNow); A(gauge.glow2, 'stroke', col);
    const tip = polar(cx, cy, r - stroke + 2, ang), heel = polar(cx, cy, r - stroke - 9, ang);
    for (const n of [gauge.needle, gauge.nglow]) { A(n, 'x1', heel.x.toFixed(2)); A(n, 'y1', heel.y.toFixed(2)); }
    A(gauge.needle, 'x2', tip.x.toFixed(2));
    A(gauge.needle, 'y2', tip.y.toFixed(2));
    A(gauge.needle, 'stroke', col);
    A(gauge.nglow, 'x2', tip.x.toFixed(2));
    A(gauge.nglow, 'y2', tip.y.toFixed(2));
    A(gauge.nglow, 'stroke', col);
    T(gauge.val, Math.round(rpm || 0));
    if (gauge.unit) T(gauge.unit, temp != null ? `RPM · ${Math.round(temp)}°C` : 'RPM');
    if (label) T(gauge.lbl, String(label).toUpperCase());
  }
  buildGauge();

  // Values are set directly once per second; the progress bars glide via their
  // CSS `transition: width` (see stylesheet). We deliberately do NOT re-paint
  // every frame: doing so kept restarting the CSS transition and made the
  // numbers/bars flicker ("glitch") in the info panels.

  // ---- mock provider: realistic drift when no stats.json present -----------
  const mock = {
    t: 0, cpu: 8, mem: 63, disk: 53, batt: 100, sig: 86,
    down: 0, up: 0, ssid: 'Airtel_W304VA PRO_5DC3_5G',
    freq: 2.6, boot: Date.now() - 1000 * 60 * 60 * 26,
    step() {
      this.t += 1;
      // cpu jitters with occasional spikes
      const spike = Math.random() < 0.06 ? Math.random() * 40 : 0;
      this.cpu = clamp(this.cpu + (Math.random() - 0.5) * 8 + spike - this.cpu * 0.05, 1, 99);
      this.mem = clamp(this.mem + (Math.random() - 0.5) * 2, 40, 80);
      this.sig = clamp(this.sig + (Math.random() - 0.5) * 4, 60, 98);
      this.freq = (1.6 + this.cpu / 100 * 2.6).toFixed(2);
      this.down = Math.max(0, this.down + (Math.random() - 0.5) * 400 + (Math.random() < 0.1 ? 3000 : 0)) * 0.6;
      this.up = Math.max(0, this.up + (Math.random() - 0.5) * 200) * 0.6;
      return {
        // honest placeholder state — NOT claiming charging when we don't know
        battery: Math.round(this.batt), charging: false,
        batt_status: 'Discharging', batt_min: 142,
        cpu: this.cpu, mem: this.mem, disk: this.disk,
        signal: this.sig, ssid: this.ssid, freq: this.freq,
        mem_used: '4.6', mem_total: '6.9', disk_used: '124', disk_total: '233',
        down: this.down, up: this.up, boot: this.boot, mock: true,
        month_bytes: (this.monthB = (this.monthB || 8.4e9) + this.down + this.up),
        // fan tracks cpu load: idle ~2500, busy → toward 8100
        fan: Math.round(2400 + this.cpu / 100 * 5200), fan_max: 8100, fan_label: 'CPU FAN',
        wx_temp: '+27°C', wx_cond: 'Partly cloudy', wx_loc: 'Lagos', wx_feels: '+30°C'
      };
    }
  };

  // Once the bridge is confirmed missing we stop hammering the network and run
  // on mock data. The desktop overlay writes stats.json, flipping this back on.
  let bridge = true;
  async function fetchStats() {
    if (bridge) {
      try {
        const r = await fetch('./stats.json', { cache: 'no-store' });
        if (r.ok) { const d = await r.json(); d.mock = false; return d; }
        bridge = false;                       // 404 → no bridge, go mock
      } catch (e) { bridge = false; }
    }
    return mock.step();
  }

  // ---- formatting ----------------------------------------------------------
  const fmtRate = (bytes) => {
    if (bytes < 1024) return `${bytes.toFixed(0)} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
  };
  // cumulative totals (month usage): scale up to GiB/TiB
  const fmtTotal = (bytes) => {
    if (bytes == null || isNaN(bytes)) return '—';
    const gib = bytes / 1073741824;
    if (gib >= 1024) return `${(gib / 1024).toFixed(2)} TiB`;
    if (gib >= 1) return `${gib.toFixed(2)} GiB`;
    return `${(bytes / 1048576).toFixed(0)} MiB`;
  };
  const fmtDur = (min) => {
    if (min == null) return '';
    if (min <= 0) return '';
    const h = Math.floor(min / 60), m = min % 60;
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  };
  // short on purpose: it shares one 310px row with POWER GRID and the %. The gold colour
  // and bar already say "charging", so the label only adds the time or the reason.
  const battLabel = (d) => {
    const status = d.batt_status || (d.charging ? 'Charging' : 'Discharging');
    if (d.power === 'plugged') {                    // connected, not charging: full or held at the limit
      if (status === 'Full' || d.battery >= 99) return 'plugged in · full';
      if (d.charge_limit && d.battery >= d.charge_limit - 2) return `held at ${d.charge_limit}%`;
      // charger in, battery well below its limit, yet nothing flowing in: a weak or faulty
      // charger, cable or port. Say so rather than a reassuring "plugged in".
      return d.charge_limit && d.battery < d.charge_limit - 2 ? 'not charging' : 'plugged in';
    }
    if (status === 'Full' || d.battery >= 100 && d.charging) return 'full · on AC';
    const t = fmtDur(d.batt_min);
    // a weak charger (or one barely trickling) gives absurd estimates like 2689h: say so instead
    if (status === 'Charging') return d.batt_min > 1440 ? 'charging slowly' : t ? `${t} to full` : 'charging';
    if (status === 'Discharging') return t ? `${t} left` : 'on battery';
    return d.charging ? 'charging' : 'on battery';
  };
  const fmtUptime = (bootMs) => {
    let s = Math.floor((Date.now() - bootMs) / 1000);
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60);
    return (d ? `${d}d ` : '') + `${h}h ${m}m`;
  };

  // ---- render --------------------------------------------------------------
  // fills scale instead of resizing, so a new value each second costs no layout
  // (docs/MOTION.md §4); a .bar also gets a .tip layer that carries the glowing dot
  // A bar inside the closed Bench is not drawn: its 800 ms glide would still
  // repaint the whole window every second (~15% of a core per bar, measured).
  // It keeps the value and glides to it when the Bench opens.
  const bench = $('bench');
  const inClosedBench = (el) => bench && !bench.classList.contains('open') && bench.contains(el);
  function paintBar(el, v) {
    const p = clamp(v, 0, 100).toFixed(1);
    if (inClosedBench(el)) { el.dataset.pending = p; return; }
    delete el.dataset.pending;
    if (el.dataset.p === p) return;                       // same value: nothing to glide
    el.dataset.p = p;
    el.style.transform = `scaleX(${(p / 100).toFixed(4)})`;
    const bar = el.parentElement;
    if (!bar || !bar.classList.contains('bar')) return;
    let tip = bar.querySelector(':scope > .tip');
    if (!tip) { tip = document.createElement('span'); tip.className = 'tip'; bar.appendChild(tip); }
    tip.style.transform = `translateX(${(p - 100).toFixed(2)}%)`;
  }
  if (bench) new MutationObserver(() => {
    if (bench.classList.contains('open')) bench.querySelectorAll('[data-pending]').forEach((el) => paintBar(el, +el.dataset.pending));
  }).observe(bench, { attributes: true, attributeFilter: ['class'] });

  function setGauge(gid, nid, v) {
    const g = $(gid), p = clamp(v, 0, 100).toFixed(1); if (g && g.style.getPropertyValue('--p') !== p) g.style.setProperty('--p', p);
    T(nid, Math.round(v));
  }

  function render(d) {
    // honest data-source badge (LIVE / STALE / SIM)
    const src = $('data-src');
    if (src) {
      const stale = !d.mock && d.ts && (Date.now() - d.ts > 5000);
      src.textContent = d.mock ? 'SIM' : stale ? 'STALE' : 'LIVE';
      src.classList.toggle('sim', !!(d.mock || stale));
    }

    // power / capacity — and the colour of every letter follows the power state
    const batt = d.battery;
    const pw = d.mock ? 'battery' : (d.power || 'battery');
    if (document.documentElement.dataset.power !== pw) {
      document.documentElement.classList.remove('pw-charging', 'pw-plugged', 'pw-battery', 'pw-low');
      document.documentElement.classList.add('pw-' + pw);
      document.documentElement.dataset.power = pw;
    }
    T('pwr-v', `${Math.round(batt)}%`);
    T('pwr-a', battLabel(d));
    if ($('pwr')) $('pwr').classList.toggle('charging', !!d.charging && d.batt_status !== 'Full');
    if ($('pwr-b')) paintBar($('pwr-b'), batt);
    T('t-month', fmtTotal(d.month_bytes));
    // the yearly total began when it was added; say so until it covers the whole year
    const yr = new Date().getFullYear(), since = d.year_since || '';
    const partial = since && since !== `${yr}-01-01`;
    const sinceTxt = partial ? 'since ' + new Date(since + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
    T('t-year', d.year_bytes != null ? fmtTotal(d.year_bytes) : '—');
    const yk = $('t-year-k'), ykHtml = `DATA &middot; ${yr}${sinceTxt ? `<small>${sinceTxt}</small>` : ''}`;
    if (yk && yk.dataset.html !== ykHtml) { yk.innerHTML = ykHtml; yk.dataset.html = ykHtml; }

    // vitals arc gauges
    const cpu = d.cpu, mem = d.mem, disk = d.disk;
    setGauge('sys-g', 'sys-v', cpu); T('sys-a', `${d.freq} GHz`);
    setGauge('mem-g', 'mem-v', mem); T('mem-a', `${d.mem_used} / ${d.mem_total} GiB`);
    setGauge('disk-g', 'disk-v', disk); T('disk-a', `${d.disk_used} / ${d.disk_total} GiB`);

    // weather orb
    const clean = (s) => (s || '').replace('+', '');
    if ($('wx-t')) {
      const t = clean(d.wx_temp).match(/^(-?\d+)\s*(°[CF])?/);   // big number, small unit
      T('wx-t', t ? t[1] : (clean(d.wx_temp) || '—'));
      T('wx-u', t && t[2] ? t[2] : '');
      T('wx-c', d.wx_cond || '—');
      const loc = d.wx_loc || '';
      T('wx-loc', /^[\d.,\s-]+$/.test(loc) ? '' : loc.split(',')[0]);
      T('wx-fl', d.wx_feels ? 'feels ' + clean(d.wx_feels) : '');
    }

    // network
    T('t-ssid', d.ssid.length > 20 ? d.ssid.slice(0, 19) + '…' : d.ssid);
    T('t-down', fmtRate(d.down));
    T('t-up', fmtRate(d.up));
    T('t-up2', fmtUptime(d.boot));

    // Bench mode readouts (only when the overlay exists)
    if ($('b-cpu')) {
      const temp = d.cpu_temp;
      const tstr = (temp != null ? temp + '°C' : '—');
      T('b-cpu', Math.round(cpu));
      T('b-freq', d.freq + ' GHz');
      T('b-freq2', d.freq + ' GHz');
      if ($('b-cpu-b')) paintBar($('b-cpu-b'), cpu);
      T('b-mem', Math.round(mem));
      if ($('b-mem-b')) paintBar($('b-mem-b'), mem);
      T('b-temp', tstr);
      T('b-temp2', tstr);
      if ($('b-temp-b')) paintBar($('b-temp-b'), temp != null ? clamp(temp, 0, 100) : 0);
      T('b-pwr', Math.round(d.battery) + '%');
      T('b-data', fmtTotal(d.month_bytes));
      T('b-data-y', d.year_bytes != null ? fmtTotal(d.year_bytes) : '—');
      if ($('b-ssid') && d.ssid) T('b-ssid', d.ssid.length > 22 ? d.ssid.slice(0, 21) + '…' : d.ssid);
      T('b-load', Math.round(cpu));
      T('b-disk2', Math.round(disk));
      T('b-down', fmtRate(d.down));
    }

    // fan speedometer
    updateGauge(d.fan, d.fan_max, d.fan_label, d.cpu_temp);

    renderStatus(d); renderOffice(d.office); renderNext(d.next_event);
    window.dispatchEvent(new CustomEvent('rayo:data', { detail: d }));   // iron.js: radar, alert mode, micro-text

    // hub reacts to CPU load by pulsing faster/brighter
    // (in 0.2 s steps, and only when the step changes: a new duration every second
    // re-times both animations and repaints them each time)
    const pulse = (Math.round((3 - cpu / 100 * 1.6) * 5) / 5).toFixed(1) + 's';
    const orb = document.querySelector('.orb .core'); if (orb && orb.style.animationDuration !== pulse) orb.style.animationDuration = pulse;
    const blades = document.querySelector('.blades'); if (blades && blades.style.animationDuration !== pulse) blades.style.animationDuration = pulse;
  }

  // ---- top strip + Bench: real status words (stats.py), not decoration --------
  const word = (id, text, cls, title) => {
    const el = $(id); if (!el) return;
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('note', cls === 'note'); el.classList.toggle('bad', cls === 'bad'); el.classList.toggle('ok', cls === 'ok');
    if (title != null) el.title = title;
    if (el.dataset.last !== undefined && el.dataset.last !== text) window.dispatchEvent(new CustomEvent('rayo:wake'));
    el.dataset.last = text;
  };
  function renderStatus(d) {
    if (d.mock) { word('st-sys', 'SIM', 'note'); word('st-link', 'SIM', 'note'); word('st-threat', 'SIM', 'note'); return; }
    const sys = d.sys_state || '—';
    word('st-sys', sys, sys === 'NOMINAL' ? '' : sys === 'HOT' ? 'bad' : 'note');
    const link = d.link || '—';
    word('st-link', link, link === 'ACTIVE' ? '' : link === 'OFFLINE' ? 'bad' : 'note',
      link === 'CLOSED' ? 'The mgoffice tunnel is closed. Say "open office".' : '');
    const t = d.threat;
    const threat = !t ? 'UNCHECKED' : t.bad ? `${t.bad} OPEN` : t.warn ? 'LOW' : 'NONE';
    word('st-threat', threat, !t ? 'note' : t.bad ? 'bad' : t.warn ? 'note' : '',
      t ? (t.bad ? `${t.bad} problem(s), ${t.warn} warning(s). First: ${t.first}. Details: ./security/security-check.sh` : `${t.warn} warning(s). Details: ./security/security-check.sh`) : '');
    if ($('b-link')) word('b-link', link, link === 'ACTIVE' ? 'ok' : 'note');
    if ($('b-audit')) word('b-audit', t ? `${t.bad} FAULTS · ${t.warn} WARN` : 'NOT RUN', t && !t.bad ? (t.warn ? 'note' : 'ok') : 'bad');
    const cli = $('b-cli-res');
    if (cli) {
      const txt = !t ? '… security audit not run yet' : t.bad ? `✗ ${t.bad} fault(s): ${t.first}` : t.warn ? `⚠ ${t.warn} warning(s), no faults` : '✓ all systems nominal · 0 faults';
      if (cli.textContent !== txt) { cli.textContent = txt; cli.style.color = !t || t.bad ? '#ff9a9d' : t.warn ? 'var(--gold)' : '#7fe3b0'; }
    }
  }

  // ---- MG.OFFICE card -------------------------------------------------------
  function renderOffice(o) {
    const box = $('office'); if (!box) return;
    if (!o) { box.hidden = true; return; }
    box.hidden = false;
    const ok = o.state === 'ok';
    box.classList.toggle('off', !ok);
    box.classList.toggle('need', ok && o.need > 0);
    const MSG = { closed: ['LINK CLOSED', 'tap to connect'], nokey: ['NOT CONNECTED', 'tap to connect'],
                  badkey: ['KEY REFUSED', 'check office.key'], error: ['NO ANSWER', 'the Office did not reply'] };
    if (!ok) {
      const [a, b] = MSG[o.state] || MSG.error;
      T('of-n', a); T('of-k', '');
      $('of-top').innerHTML = `<small>${b}</small>`;
      return;
    }
    const prev = Number($('of-n').dataset.n || 0);
    T('of-n', o.need); $('of-n').dataset.n = o.need;
    T('of-k', o.need === 1 ? 'NEEDS YOU' : o.need ? 'NEED YOU' : 'ALL CLEAR');
    const top = o.top ? `${esc(o.top.title)}<small>${esc(o.top.who || '')}</small>` : '';
    if ($('of-top').innerHTML !== top) $('of-top').innerHTML = top;
    T('of-on', `${o.on} / ${o.of}`);
    T('of-done', o.done_24h);
    if (o.need > prev) window.dispatchEvent(new CustomEvent('rayo:wake'));
  }
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- brief: NEXT (calendar) -------------------------------------------------
  function renderNext(ev) {
    const row = $('b-next'); if (!row) return;
    if (!ev) { row.hidden = true; return; }
    const at = new Date(ev.at), now = new Date();
    const p = (x) => String(x).padStart(2, '0');
    const today = at.toDateString() === now.toDateString();
    const when = ev.allday ? (today ? 'TODAY' : 'TOMORROW') : `${today ? '' : 'TOMORROW '}${p(at.getHours())}:${p(at.getMinutes())}`;
    const mins = Math.round((at - now) / 60000);
    const soon = !ev.allday && mins >= 0 && mins <= 90 ? `in ${mins} min` : '';
    const html = `${esc(when)} · ${esc(ev.title)}${soon ? `<small>${soon}</small>` : ''}`;
    if ($('b-next-v').innerHTML !== html) $('b-next-v').innerHTML = html;
    row.hidden = false;
  }

  function clock() {
    const n = new Date();
    const p = (x) => String(x).padStart(2, '0');
    T('t-time', `${p(n.getHours())}:${p(n.getMinutes())}`);
    const mon = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    const day = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
    T('cd-date', `${mon[n.getMonth()]} ${n.getDate()}`);
    T('cd-day', day[n.getDay()]);
  }

  // ---- loops ---------------------------------------------------------------
  // One update per second. Bars glide via CSS transitions; no per-frame repaint
  // (that caused the info-panel flicker). The clock updates on its own second.
  // Covered by windows (rayo-idle, set by the overlay): nothing is drawn, not even the
  // numbers; only the 5-minute history keeps recording (rayo:quiet). When it shows again
  // everything catches up at once.
  const root = document.documentElement, covered = () => root.classList.contains('rayo-idle');
  async function tick() {
    const d = await fetchStats();
    if (covered()) window.dispatchEvent(new CustomEvent('rayo:quiet', { detail: d })); else render(d);
  }
  let wasCovered = covered();
  new MutationObserver(() => {
    const c = covered(); if (c === wasCovered) return;
    wasCovered = c; if (!c) { clock(); tick(); }
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  clock(); setInterval(() => { if (!covered()) clock(); }, 1000);
  tick(); setInterval(tick, 1000);
})();
