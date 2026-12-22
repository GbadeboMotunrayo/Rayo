/* ============================================================
   R7 — the reactor in real 3D (three.js r160, vendored in hud/vendor/three)
   Replaces the CSS rings, ruler, blades and core with one small WebGL canvas
   the size of the reactor (not the whole screen). Everything else stays CSS.

   Cost rules (docs/MOTION.md §8):
   - Ambient spin renders on the shared 10 fps beat, like the CSS loops did.
   - While you interact (pointer moving, a press, voice changing state) it
     renders at 30 fps for about a second, so tilts and springs stay smooth.
   - Calm mode, a covered desktop, a hidden page: the loop stops entirely.
   - No WebGL, or reduced motion: the CSS reactor stays (html.r3d not added),
     or one still frame is drawn.
   Colours come from the theme tokens and follow a theme change.
   ============================================================ */
import * as THREE from '../vendor/three/three.module.min.js';

(() => {
  const root = document.documentElement;
  const reactor = document.querySelector('.reactor');
  if (!reactor || new URLSearchParams(location.search).get('r3d') === '0') return;

  const canvas = document.createElement('canvas');
  canvas.className = 'r3d-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (e) {
    console.log('[rayo] 3D reactor unavailable, keeping the CSS one:', e.message);
    return;
  }
  reactor.prepend(canvas);
  root.classList.add('r3d');
  { const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    console.log('[rayo] 3D reactor on:', dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl'); }
  renderer.setClearColor(0x000000, 0);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIZE = 560;                                   // the reactor's design box
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 4000);
  camera.position.z = (SIZE / 2) / Math.tan(THREE.MathUtils.degToRad(15));   // 560 world units fill the view

  // ---- theme colours ---------------------------------------------------------
  const tok = (n, d) => { const v = getComputedStyle(root).getPropertyValue(n).trim(); return new THREE.Color(v || d); };
  let C = {};
  function readColours() {
    C = { ice: tok('--ice', '#78d2ee'), bright: tok('--ice-bright', '#a6ecff'), deep: tok('--ice-deep', '#1f6f86'),
          hi: tok('--ice-hi', '#e9f9ff'), abyss: tok('--ice-abyss', '#0c3b49') };
  }
  readColours();
  let lastTok = getComputedStyle(root).getPropertyValue('--ice').trim() + getComputedStyle(root).getPropertyValue('--ice-bright').trim();

  // ---- rings: a faint full band + a bright arc whose head leads the spin -----
  const arcMat = (head) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { cB: { value: C.bright.clone() }, cM: { value: C.ice.clone() }, head: { value: head } },
    vertexShader: 'varying float u; void main(){ u = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 cB; uniform vec3 cM; uniform float head; varying float u;
      void main(){ float d = abs(u - head); vec3 c = mix(cB, cM, smoothstep(0., .33, d));
        float a = 1. - smoothstep(.3, 1., d); gl_FragColor = linearToOutputTexel(vec4(c, 1.)); gl_FragColor = vec4(gl_FragColor.rgb * a, a); }`,
  });
  // radius, period (s), direction (1 = counter-clockwise on screen), start angle
  const RINGS = [[267.5, 14, 1, 0], [225.5, 12, -1, 3.1], [187.5, 10, -1, 4.2], [153.5, 8, 1, 2.1], [120.5, 6, -1, 5.2]];
  const AXIS = new THREE.Vector3(1, -0.3, 0).normalize();
  const rings = [], faintMats = [];
  RINGS.forEach(([r, period, dir, a0], i) => {
    const tilt = new THREE.Group();                    // tips back on the shared axis while thinking
    const spin = new THREE.Group();                    // spins in its own plane
    const fm = new THREE.MeshBasicMaterial({ color: C.ice, transparent: true, opacity: .16, depthWrite: false });
    faintMats.push(fm);
    // five different builds, so they read as parts of a machine: hairline, wide band, cut segments, hairline, band
    if (i === 1 || i === 4) { fm.opacity = .11; spin.add(new THREE.Mesh(new THREE.RingGeometry(r - 6, r + 5, 160), fm)); }
    else if (i === 2) { fm.opacity = .24; for (let k = 0; k < 9; k++) spin.add(new THREE.Mesh(new THREE.RingGeometry(r - 3, r + 3, 20, 1, k * Math.PI * 2 / 9, Math.PI * 2 / 9 * .8), fm)); }
    else spin.add(new THREE.Mesh(new THREE.TorusGeometry(r, .9, 6, 160), fm));
    const arc = new THREE.Mesh(new THREE.TorusGeometry(r, [2.2, 1.6, 2.6, 1.4, 2][i], 6, 90, THREE.MathUtils.degToRad(165)), arcMat(dir > 0 ? 1 : 0));
    spin.add(arc);
    spin.rotation.z = a0;
    tilt.add(spin); scene.add(tilt);
    rings.push({ tilt, spin, arc, speed: dir * Math.PI * 2 / period, ang: 0, i });
  });

  // ruler: 72 tick marks (every 5°), turning slowly the other way
  const ruler = new THREE.Group();
  const tickMat = new THREE.MeshBasicMaterial({ color: C.bright, transparent: true, opacity: .55, depthWrite: false });
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 9, 1), tickMat, 72);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
  for (let k = 0; k < 72; k++) {
    const a = k / 72 * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2);
    const big = k % 6 === 0;                             // a longer mark every 30°
    ticks.setMatrixAt(k, m4.compose(v.set(Math.cos(a) * (big ? 205 : 202.5), Math.sin(a) * (big ? 205 : 202.5), 0), q, big ? new THREE.Vector3(1.6, 1.7, 1) : s1));
  }
  ruler.add(ticks);
  const rulerTilt = new THREE.Group(); rulerTilt.add(ruler); scene.add(rulerTilt);

  // the coil housing: a dark machined collar round the core, and 12 lit coils set into it.
  // The coils are the "blades": they glow bright and dim together.
  const bladeTilt = new THREE.Group(); scene.add(bladeTilt);
  const housingMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .92 });
  bladeTilt.add(new THREE.Mesh(new THREE.RingGeometry(74, 113, 96), housingMat));
  const lipMat = new THREE.MeshBasicMaterial({ color: C.ice, transparent: true, opacity: .6, depthWrite: false });
  [[112, 113.6], [80, 81.2]].forEach(([a, b]) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 96), lipMat); m.position.z = 1; bladeTilt.add(m); });
  const bladeMat = new THREE.MeshBasicMaterial({ color: C.bright, transparent: true, opacity: .85, depthWrite: false });
  const seatMat = new THREE.MeshBasicMaterial({ color: C.ice, transparent: true, opacity: .16, depthWrite: false });
  const coil = (r0, r1, deg, mat, z) => { const w = THREE.MathUtils.degToRad(deg), g = new THREE.InstancedMesh(new THREE.RingGeometry(r0, r1, 8, 1, -w / 2, w), mat, 12);
    for (let k = 0; k < 12; k++) { q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), k / 12 * Math.PI * 2); g.setMatrixAt(k, m4.compose(v.set(0, 0, z), q, s1)); }
    g.renderOrder = z; bladeTilt.add(g); return g; };               // drawn after the collar, or it covers them
  coil(85, 108, 23, seatMat, 1.5);
  const coils = coil(91, 102, 17, bladeMat, 2);
  for (let k = 0; k < 12; k++) coils.setColorAt(k, new THREE.Color(1, 1, 1));

  // the core: a glass sphere with a white-hot centre, slow filaments of light and a bright rim
  const coreMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, cH: { value: C.hi.clone() }, cI: { value: C.ice.clone() }, cD: { value: C.deep.clone() }, cA: { value: C.abyss.clone() } },
    vertexShader: 'varying vec3 n; varying vec3 p; varying vec3 e; void main(){ n = normalize(normalMatrix * normal); p = normal; vec4 m = modelViewMatrix * vec4(position,1.); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float t; uniform vec3 cH, cI, cD, cA; varying vec3 n; varying vec3 p; varying vec3 e;
      void main(){
        float f = clamp(dot(normalize(n), normalize(e)), 0., 1.), r = sqrt(1. - f * f);     // r: 0 at the centre, 1 at the edge
        vec3 w = p * 4.2; w += .9 * sin(w.yzx * 1.7 + t * .5); w += .5 * sin(w.zxy * 2.9 - t * .35);
        float fil = pow(1. - abs(sin(w.x + w.y * .7 + w.z * .4)), 5.);
        vec3 c = mix(cA * .55, cD, smoothstep(1., .45, r));
        c += cI * fil * .7 * smoothstep(1., .3, r);
        c = mix(c, cI, smoothstep(.62, .3, r) * .85);
        c = mix(c, cH, smoothstep(.42, .1, r));
        c += cI * pow(r, 9.) * .95;                                                          // rim light
        c += cH * smoothstep(.34, .0, distance(n.xy, vec2(-.44, .58))) * .22;           // glass highlight
        gl_FragColor = linearToOutputTexel(vec4(c, 1.)); }`,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(72, 48, 32), coreMat);
  scene.add(core);
  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,.9)'); grd.addColorStop(.35, 'rgba(255,255,255,.28)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const haloMat = new THREE.SpriteMaterial({ map: haloTex, color: C.ice, transparent: true, opacity: .42, depthWrite: false, blending: THREE.AdditiveBlending });
  const halo = new THREE.Sprite(haloMat); halo.scale.set(430, 430, 1); halo.position.z = -40; scene.add(halo);
  housingMat.color.copy(C.abyss).multiplyScalar(.28);

  function recolour() {
    readColours();
    rings.forEach((r) => { r.arc.material.uniforms.cB.value.copy(C.bright); r.arc.material.uniforms.cM.value.copy(C.ice); });
    faintMats.forEach((m) => m.color.copy(C.ice));
    tickMat.color.copy(C.bright); bladeMat.color.copy(C.bright); lipMat.color.copy(C.ice); seatMat.color.copy(C.ice); housingMat.color.copy(C.abyss).multiplyScalar(.28); haloMat.color.copy(C.ice);
    const u = coreMat.uniforms; u.cH.value.copy(C.hi); u.cI.value.copy(C.ice); u.cD.value.copy(C.deep); u.cA.value.copy(C.abyss);
    draw();
  }

  // ---- size: match the canvas's on-screen pixels (never the whole window) ----
  function resize() {
    const b = canvas.getBoundingClientRect();
    const px = Math.max(64, Math.round(Math.max(b.width, b.height) * Math.min(devicePixelRatio || 1, 1.5)));
    renderer.setPixelRatio(1);
    renderer.setSize(px, px, false);
    draw();
  }

  // ---- input: pointer tilt, press, voice tilt ---------------------------------
  let lastInput = 0, tx = 0, ty = 0, tilt = { x: 0, y: 0 }, think = 0, press = 1, pressT = 1;
  addEventListener('pointermove', (e) => {
    const b = reactor.getBoundingClientRect();
    const nx = (e.clientX - (b.left + b.width / 2)) / innerWidth, ny = (e.clientY - (b.top + b.height / 2)) / innerHeight;
    tx = THREE.MathUtils.clamp(ny, -1, 1) * 0.5; ty = THREE.MathUtils.clamp(nx, -1, 1) * 0.6;
    poke();
  }, { passive: true });
  const hub = document.getElementById('hub-hit');
  if (hub) {
    hub.addEventListener('pointerdown', () => { pressT = 0.93; poke(); });
    addEventListener('pointerup', () => { pressT = 1; poke(); });
  }

  // ---- frame loop ---------------------------------------------------------------
  let raf = 0, last = 0, clockT = 0, lastTalk = 0;                   // 15 fps while a voice is moving the core
  const stopped = () => document.hidden || root.classList.contains('rayo-calm') || root.classList.contains('rayo-idle');
  function poke() { lastInput = performance.now(); start(); }
  function start() { if (!raf && !reduced && !stopped()) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    raf = 0;
    if (stopped()) { draw(); return; }                                 // freeze where it is
    const busy = now - lastInput < 1200 || Math.abs(think - thinkTarget()) > .002 || Math.abs(press - pressT) > .002;
    const step = busy ? 33 : now - lastTalk < 400 ? 66 : 100;                                       // 30 fps while you act, else the 10 fps beat
    if (now - last >= step - 2) {
      const dt = Math.min((now - last) / 1000, .25); last = now;
      advance(dt); draw();
    }
    raf = requestAnimationFrame(frame);
  }
  const thinkTarget = () => (/\brv-thinking\b/.test(root.className) ? THREE.MathUtils.degToRad(64) : 0);
  // each voice state has its own movement: rings slow to listen and race to think; the coils fire in
  // turn while she acts; the core and halo swell with whoever is speaking
  let pace = 1, lvl = 0, lvlT = 0, lastLit = '';
  addEventListener('rayo:level', (e) => { lastTalk = performance.now(); lvlT = Math.max(0, Math.min(1, +e.detail || 0)); });
  const paceTarget = (c) => (/\brv-listening\b/.test(c) ? .3 : /\brv-(thinking|acting)\b/.test(c) ? 3 : 1);
  const coilCol = new THREE.Color();
  function fireCoils(on) {
    const lead = Math.floor(clockT * 14) % 12, sig = on ? String(lead) : 'all';
    if (!coils || sig === lastLit) return;
    lastLit = sig;
    for (let k = 0; k < 12; k++) coils.setColorAt(k, coilCol.setScalar(on ? Math.max(.12, 1 - ((k + lead) % 12) * .2) : 1));
    coils.instanceColor.needsUpdate = true;
  }
  function advance(dt) {
    const cls = root.className, ease = 1 - Math.exp(-dt * 14);
    pace += (paceTarget(cls) - pace) * (1 - Math.exp(-dt * 5));
    lvl += ((/\brv-(listening|speaking)\b/.test(cls) ? lvlT : 0) - lvl) * ease;
    fireCoils(/\brv-acting\b/.test(cls));
    haloMat.opacity = .42 + lvl * .4;
    clockT += dt; coreMat.uniforms.t.value = clockT;
    const k = 1 - Math.exp(-dt * 7);                                    // critically-damped-ish follow
    tilt.x += (tx - tilt.x) * k; tilt.y += (ty - tilt.y) * k;
    think += (thinkTarget() - think) * (1 - Math.exp(-dt * 6));
    press += (pressT - press) * (1 - Math.exp(-dt * 18));
    rings.forEach((r) => { r.ang += r.speed * pace * dt; r.spin.rotation.z = r.ang; });
    ruler.rotation.z += 2 * Math.PI / 40 * dt;
    bladeMat.opacity = .55 + .45 * (0.5 + 0.5 * Math.sin(clockT * Math.PI * 2 / 3));
    core.scale.setScalar(press * (1 + lvl * .13 + .02 * Math.sin(clockT * Math.PI * 2 / 3)));
  }
  const base = new THREE.Quaternion(), qa = new THREE.Quaternion();
  function draw() {
    // whole reactor leans towards the pointer; rings also tip back while thinking, outer → inner
    base.setFromEuler(new THREE.Euler(-0.12 + tilt.x, 0.1 + tilt.y, 0));
    rings.forEach((r) => { qa.setFromAxisAngle(AXIS, think * (1 - r.i * 0.04)); r.tilt.quaternion.copy(base).multiply(qa); });
    qa.setFromAxisAngle(AXIS, think * .82); rulerTilt.quaternion.copy(base).multiply(qa); bladeTilt.quaternion.copy(base).multiply(qa);
    core.quaternion.copy(base);
    renderer.render(scene, camera);
  }

  // restart when calm / idle ends or voice changes; recolour on a theme change
  new MutationObserver((list) => {
    // the voice level also writes to <html style> ~20×/s: only recolour when a colour token really changed
    if (list.some((m) => m.attributeName === 'data-theme' || m.attributeName === 'style')) {
      const now = getComputedStyle(root).getPropertyValue('--ice').trim() + getComputedStyle(root).getPropertyValue('--ice-bright').trim();
      if (now !== lastTok) { lastTok = now; recolour(); }
    }
    if (/\brv-/.test(root.className)) lastInput = performance.now();
    start();
  }).observe(root, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
  document.addEventListener('visibilitychange', start);
  new ResizeObserver(resize).observe(canvas);
  addEventListener('resize', () => setTimeout(resize, 50));        // the stage scales by transform, not size
  resize();
  start();
})();
