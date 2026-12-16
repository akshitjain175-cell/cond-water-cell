/* Live ion "Micro View" + "What changes?" panel (reads data published by script.js) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), svg = $('labSvg');
  if (!svg) return;
  const NS = 'http://www.w3.org/2000/svg', CX = 330, Y0 = 66, Y1 = 166;
  const st = document.createElement('style');
  st.textContent = '.shelf-bottle.sel rect:first-child{stroke:#ff6a00;stroke-width:3}.shelf-bottle.sel{filter:drop-shadow(0 0 4px #ff9a4d)}' +
    '.eff-panel{margin:12px;padding:14px 16px;background:#fff;border-radius:12px;border:1px solid #d9e2ea}' +
    '.eff-panel h3{margin:0 0 8px !important;color:#1b8fcb !important;font-size:1.05rem}' +
    '.eff-slider{display:flex;align-items:center;gap:12px;margin-bottom:10px;color:#33414f;font-weight:600}.eff-slider input{flex:1}' +
    '.eff-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}' +
    '.eff-card{background:#f6f9fc;border:1px solid #d9e2ea;border-radius:10px;padding:10px 12px;font-size:.86rem;line-height:1.45;color:#33414f}' +
    '.eff-card b{display:block;color:#1d2733 !important;margin-bottom:3px}' +
    '.eff-ok{color:#1e8e3e !important;font-weight:700}.eff-bad{color:#d93025 !important;font-weight:700}' +
    '.eff-bar{height:7px;border-radius:4px;background:#e1e8ee;margin:5px 0}.eff-bar i{display:block;height:100%;border-radius:4px;background:#1b8fcb}';
  document.head.appendChild(st);

  /* ---------- Micro view ---------- */
  const ions = $('ions'), pl = $('plateL'), pr = $('plateR'), info = $('microInfo');
  let parts = [], gap = 58, lastN = -1, t = 0, prev = performance.now();
  const setGap = (g) => { gap = g; pl.setAttribute('x', CX - g / 2 - 3.5); pr.setAttribute('x', CX + g / 2 - 3.5); };
  function rebuild(n) {
    ions.innerHTML = ''; parts = [];
    for (let i = 0; i < n; i++) {
      const q = i % 2 ? -1 : 1, c = document.createElementNS(NS, 'circle');
      c.setAttribute('r', 3.3); c.setAttribute('fill', q > 0 ? '#e53935' : '#00897b'); ions.appendChild(c);
      parts.push({ c, q, x: CX - gap / 2 + 6 + Math.random() * (gap - 12), y: Y0 + 8 + Math.random() * (Y1 - Y0 - 16) });
    }
    lastN = n;
  }
  function frame(now) {
    const dt = Math.min(50, now - prev) / 16.7; prev = now; t += dt / 60;
    const m = window.__micro, lab = window.__labInfo && window.__labInfo();
    const K = (lab && lab.cell && lab.cell.nominalK) || 1;
    const g = Math.max(34, Math.min(96, 58 + 26 * Math.log10(K)));
    if (Math.abs(g - gap) > 0.4) setGap(gap + (g - gap) * 0.15);
    const N = m ? Math.round(4 + 36 * Math.log10(1 + m.kappa) / Math.log10(20001)) : 0;
    if (N !== lastN) rebuild(N);
    const mob = m ? Math.max(0.4, Math.min(2.4, 1 + (m.alpha || 0.0191) * (m.T - 25))) : 1;
    const field = Math.sin(t * 2.6), L = CX - gap / 2 + 5, R = CX + gap / 2 - 5;
    for (const p of parts) {
      p.x += p.q * field * 0.9 * mob * dt + (Math.random() - 0.5) * 1.6 * Math.sqrt(mob) * dt;
      p.y += (Math.random() - 0.5) * 1.6 * Math.sqrt(mob) * dt;
      p.x = Math.max(L, Math.min(R, p.x)); p.y = Math.max(Y0 + 6, Math.min(Y1 - 6, p.y));
      p.c.setAttribute('cx', p.x.toFixed(1)); p.c.setAttribute('cy', p.y.toFixed(1));
    }
    info.textContent = m ? N + ' ions shown | ' + m.T.toFixed(1) + ' °C | ' + (m.liquid === 'kcl' ? 'KCl standard' : 'sample') : 'Dip the cell to see the ions';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- "What changes?" panel ---------- */
  const bench = document.querySelector('.bench-card');
  const panel = document.createElement('div');
  panel.className = 'eff-panel';
  panel.innerHTML = '<h3>What changes when you change a value?</h3>' +
    '<div class="eff-slider"><label for="effTemp">Bath temperature</label><input id="effTemp" type="range" min="5" max="60" step="0.5" value="25"><span id="effTempVal">25.0 °C</span></div>' +
    '<div class="eff-grid"><div class="eff-card" id="effA"></div><div class="eff-card" id="effB"></div><div class="eff-card" id="effC"></div><div class="eff-card" id="effD"></div></div>';
  if (bench) bench.appendChild(panel);
  const fmt = (v) => (v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1));
  const level = (k) => (k < 10 ? 'very pure' : k < 100 ? 'low' : k < 1000 ? 'medium' : k < 5000 ? 'high' : 'very high');
  const STD = [[146, '0.001 M KCl'], [1412, '0.01 M KCl'], [12880, '0.1 M KCl']];
  const slider = $('effTemp'), tin = $('tempInput');
  slider.addEventListener('input', () => { tin.value = slider.value; tin.dispatchEvent(new Event('input', { bubbles: true })); tin.dispatchEvent(new Event('change', { bubbles: true })); });

  function update() {
    if (!window.__labInfo) return;
    const { std, cell, tp, smp } = window.__labInfo(), unk = smp.key === 'unknown', K = cell.nominalK, k25 = smp.kappa25;
    if (document.activeElement !== slider) slider.value = tp.T;
    $('effTempVal').textContent = tp.T.toFixed(1) + ' °C';
    const pct = tp.alpha * (tp.T - 25) * 100;
    // shelf highlight
    document.querySelectorAll('.shelf-bottle').forEach((b, i) => b.classList.toggle('sel', STD[i][0] === Math.round(std.kappa25)));
    $('effA').innerHTML = unk ? '<b>Sample ions</b>The unknown sample hides its conductivity. Measure it, then compare.'
      : '<b>Sample ions: ' + smp.name + '</b>&kappa;<sub>25</sub> = ' + fmt(k25) + ' &micro;S/cm (' + level(k25) + ')<div class="eff-bar"><i style="width:' + Math.round(100 * Math.log10(1 + k25) / Math.log10(20001)) + '%"></i></div>More dissolved ions means more charge carriers, so the conductivity rises.';
    $('effB').innerHTML = '<b>Temperature: ' + tp.T.toFixed(1) + ' &deg;C</b>The raw conductivity is ' + (pct >= 0 ? '+' : '') + pct.toFixed(1) + ' % ' + (pct >= 0 ? 'above' : 'below') + ' its 25 &deg;C value (&alpha; = ' + tp.alphaPct.toFixed(2) + ' %/&deg;C). ' +
      (tp.atc ? 'ATC is ON, so the meter divides this out and shows &kappa;<sub>25</sub>.' : 'ATC is OFF, so the reading drifts with temperature.');
    if (unk) $('effC').innerHTML = '<b>Cell constant K = ' + K + '</b>The measured resistance depends on the unknown sample. Choose K so that R stays between 10 &Omega; and 1 M&Omega;.';
    else {
      const kT = k25 * (1 + tp.alpha * (tp.T - 25)), G = kT / K, R = K / (kT * 1e-6), ok = R >= 10 && R <= 1e6;
      $('effC').innerHTML = '<b>Cell constant K = ' + K + '</b>G = &kappa;/K = ' + fmt(G) + ' &micro;S, R &asymp; ' + (R >= 1e6 ? (R / 1e6).toFixed(2) + ' M&Omega;' : fmt(R) + ' &Omega;') + '<br><span class="' + (ok ? 'eff-ok">In the accurate range (10 &Omega; to 1 M&Omega;)' : 'eff-bad">Out of range: pick another cell constant') + '</span>';
    }
    let best = STD[0];
    if (!unk) STD.forEach((s) => { if (Math.abs(Math.log(s[0] / k25)) < Math.abs(Math.log(best[0] / k25))) best = s; });
    $('effD').innerHTML = '<b>Standard: ' + std.name + '</b>&kappa;<sub>25</sub> = ' + fmt(std.kappa25) + ' &micro;S/cm. ' +
      (unk ? 'Pick the standard closest to the value you expect.' : (Math.round(std.kappa25) === best[0] ? '<span class="eff-ok">Best match for this sample.</span>' : 'A closer standard for this sample is ' + best[1] + '.')) +
      (K <= 0.1 && std.kappa25 > 10000 ? '<br><span class="eff-bad">Manual caution: a 0.1 cell must not be standardised with 0.1 M KCl.</span>' : '');
  }
  setInterval(update, 400); update();
})();
