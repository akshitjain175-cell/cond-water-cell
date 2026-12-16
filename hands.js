/* Apparatus intro + shelf + 2D virtual hands (loads before script.js) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const f = (c) => 'fill="' + c + '"';
  const ITEMS = [
    { id: 'meter', n: 'Digital Conductivity Meter', req: 1, w: 'Displays the conductance / conductivity of the solution.', h: 'You need the instrument whose LCD shows conductivity.', i: '<rect x="8" y="12" width="44" height="38" rx="8" fill="#e9edf1" stroke="#9aa5ae"/><rect x="12" y="16" width="36" height="17" rx="3" fill="#263238"/><rect x="14" y="18" width="32" height="13" fill="#b7d796"/><circle cx="18" cy="41" r="3.5" fill="#d32f2f"/><circle cx="27" cy="41" r="3.5" fill="#37474f"/><circle cx="36" cy="41" r="3.5" fill="#f2a900"/><circle cx="45" cy="41" r="3.5" fill="#2e7d6b"/>' },
    { id: 'cell', n: 'Conductivity Cell (Probe)', req: 1, w: 'Platinum electrodes that touch the solution; its cell constant is C (cm⁻¹).', h: 'Something must dip into the liquid and sense the ions.', i: '<rect x="25" y="5" width="10" height="30" rx="3" ' + f('#eceff1') + ' stroke="#546e7a"/><rect x="27" y="35" width="6" height="17" ' + f('#90a4ae') + '/>' },
    { id: 'stand', n: 'Probe Stand', req: 1, w: 'Holds the cell steady between measurements.', h: 'The probe needs something to hold it upright.', i: '<rect x="10" y="50" width="40" height="5" ' + f('#64748b') + '/><rect x="38" y="8" width="4" height="42" ' + f('#94a3b8') + '/><rect x="14" y="10" width="26" height="4" ' + f('#94a3b8') + '/>' },
    { id: 'kcl', n: '0.01 M KCl Standard', req: 1, w: 'Known-conductivity standard (1412 µS/cm at 25 °C) used to find the cell constant.', h: 'You need a solution of known conductivity to calibrate with.', i: '<rect x="18" y="16" width="24" height="38" rx="4" ' + f('#b3e5fc') + ' stroke="#546e7a"/><rect x="24" y="6" width="12" height="10" ' + f('#78909c') + '/><text x="30" y="40" font-size="8" text-anchor="middle" ' + f('#0f4c5c') + '>KCl</text>' },
    { id: 'wash', n: 'Distilled Water Wash Bottle', req: 1, w: 'Rinses the cell between solutions.', h: 'Something is needed to rinse the electrode between solutions.', i: '<rect x="18" y="20" width="22" height="34" rx="5" ' + f('#e1f5fe') + ' stroke="#455a64"/><path d="M29 20V10L46 6" fill="none" stroke="#455a64" stroke-width="3"/>' },
    { id: 'sample', n: 'Water Sample Bottle', req: 1, w: 'The unknown water whose conductivity is measured.', h: 'What are you actually measuring? Bring the sample.', i: '<rect x="18" y="16" width="24" height="38" rx="4" ' + f('#cfeef7') + ' stroke="#546e7a"/><rect x="24" y="6" width="12" height="10" ' + f('#78909c') + '/><text x="30" y="40" font-size="7" text-anchor="middle" ' + f('#0f4c5c') + '>H₂O</text>' },
    { id: 'beaker', n: 'Beakers (100 mL)', req: 1, w: 'Hold the KCl, the sample and the rinse waste.', h: 'You need glass vessels to hold the solutions.', i: '<path d="M16 10h28l-2 42H18z" ' + f('#e3f2fd') + ' stroke="#546e7a" stroke-width="2"/><rect x="19" y="32" width="22" height="18" ' + f('#81d4fa') + '/>' },
    { id: 'bath', n: 'Thermostatic Water Bath', req: 1, w: 'Holds the solution at the required temperature (25 °C for calibration).', h: 'Temperature must be adjusted to 25 °C — what controls that?', i: '<rect x="6" y="28" width="48" height="24" rx="4" ' + f('#455a64') + '/><rect x="10" y="32" width="40" height="16" ' + f('#4fc3f7') + '/>' },
    { id: 'thermo', n: 'Thermometer', req: 1, w: 'Temperature t is noted to ±0.1 °C.', h: 'The manual asks for temperature to ±0.1 °C.', i: '<rect x="27" y="5" width="6" height="40" rx="3" ' + f('#fff') + ' stroke="#546e7a"/><circle cx="30" cy="48" r="7" ' + f('#e53935') + '/><rect x="29" y="18" width="2" height="28" ' + f('#e53935') + '/>' },
    { id: 'cord', n: 'Mains Power Cord', req: 1, w: 'Plugs the meter into the wall socket.', h: 'The meter has to be connected to electricity.', i: '<path d="M8 44C20 10 36 60 44 20" fill="none" stroke="#263238" stroke-width="3"/><rect x="40" y="8" width="10" height="14" rx="2" ' + f('#455a64') + '/>' },
    { id: 'ph', n: 'pH Meter', w: 'Measures pH (Experiment 1a, not conductivity).', i: '<rect x="20" y="8" width="20" height="30" rx="3" ' + f('#546e7a') + '/><rect x="26" y="38" width="8" height="16" ' + f('#b0bec5') + '/>' },
    { id: 'burette', n: 'Burette', w: 'Used in titrations.', i: '<rect x="27" y="4" width="6" height="46" ' + f('#e3f2fd') + ' stroke="#546e7a"/><rect x="25" y="26" width="10" height="4" ' + f('#ef5350') + '/>' },
    { id: 'pipette', n: 'Pipette', w: 'Delivers a fixed volume.', i: '<path d="M30 4v36l-3 14h6z" ' + f('#e3f2fd') + ' stroke="#546e7a"/><ellipse cx="30" cy="22" rx="6" ry="6" ' + f('#e3f2fd') + ' stroke="#546e7a"/>' },
    { id: 'burner', n: 'Bunsen Burner', w: 'Heats samples.', i: '<rect x="25" y="20" width="10" height="30" ' + f('#78909c') + '/><path d="M30 6c8 8 4 12 0 14-4-2-8-6 0-14z" ' + f('#ff9800') + '/>' },
    { id: 'tubes', n: 'Test Tube Rack', w: 'Holds test tubes.', i: '<rect x="8" y="26" width="44" height="6" ' + f('#8d6e63') + '/><rect x="14" y="8" width="8" height="30" rx="4" ' + f('#e3f2fd') + ' stroke="#546e7a"/><rect x="38" y="8" width="8" height="30" rx="4" ' + f('#e3f2fd') + ' stroke="#546e7a"/>' },
    { id: 'flask', n: 'Conical Flask', w: 'Used for titrations / mixing.', i: '<path d="M24 6h12v16l14 30H10l14-30z" ' + f('#e3f2fd') + ' stroke="#546e7a" stroke-width="2"/>' },
    { id: 'nephelo', n: 'Nephelometer (Turbidity)', w: 'Measures turbidity in NTU.', i: '<rect x="8" y="16" width="44" height="30" rx="4" ' + f('#455a64') + '/><circle cx="30" cy="30" r="8" ' + f('#263238') + '/>' },
    { id: 'stirrer', n: 'Magnetic Stirrer', w: 'Stirs solutions.', i: '<rect x="8" y="36" width="44" height="14" rx="3" ' + f('#607d8b') + '/><circle cx="40" cy="43" r="3" ' + f('#f2a900') + '/>' },
    { id: 'litmus', n: 'Litmus Paper', w: 'Rough acid/base test.', i: '<rect x="20" y="8" width="8" height="44" ' + f('#ef5350') + '/><rect x="32" y="8" width="8" height="44" ' + f('#42a5f5') + '/>' },
    { id: 'cyl', n: 'Measuring Cylinder', w: 'Measures liquid volume.', i: '<rect x="22" y="6" width="16" height="46" ' + f('#e3f2fd') + ' stroke="#546e7a"/><rect x="24" y="30" width="12" height="20" ' + f('#81d4fa') + '/>' }
  ];
  const ico = (it) => '<svg viewBox="0 0 60 60" aria-hidden="true">' + it.i + '</svg>';
  const order = [10, 0, 14, 3, 12, 5, 16, 8, 11, 1, 18, 6, 13, 4, 17, 9, 15, 2, 19, 7].map((k) => ITEMS[k]);
  const sel = new Set();
  let busy = false, hintStep = 0, hintId = null;

  /* ---------- 2D virtual hand ---------- */
  const hand = document.createElement('div');
  hand.id = 'hand';
  hand.innerHTML = '<div id="held"></div><svg class="hand-svg" viewBox="0 0 100 165" aria-hidden="true"><rect x="14" y="124" width="72" height="50" fill="#eef2f5" stroke="#cfd8dc"/><rect x="30" y="102" width="40" height="26" fill="#f1c19a"/><ellipse class="th" cx="18" cy="86" rx="9" ry="19" transform="rotate(-28 18 86)"/><rect x="20" y="58" width="60" height="50" rx="14" class="pm"/><rect class="f f1" x="22" y="26" width="13" height="42" rx="6.5"/><rect class="f" x="37" y="20" width="13" height="48" rx="6.5"/><rect class="f" x="52" y="24" width="13" height="44" rx="6.5"/><rect class="f" x="67" y="34" width="12" height="34" rx="6"/></svg>';
  document.body.appendChild(hand);
  const stream = document.createElement('div');
  stream.id = 'pourStream';
  document.body.appendChild(stream);

  const H = {
    s: 0.8, rot: 0, holdingProbe: false,
    tf(x, y) { const pt = hand.dataset.pose === 'point'; const ax = pt ? 28 : 50, ay = pt ? 20 : 45; return 'translate(' + x + 'px,' + y + 'px) rotate(' + H.rot + 'deg) scale(' + H.s + ') translate(' + (-ax) + 'px,' + (-ay) + 'px)'; },
    to(x, y, ms) {
      hand.style.transition = 'transform ' + ms + 'ms cubic-bezier(.4,0,.2,1), opacity .3s';
      hand.style.opacity = 1;
      hand.style.transform = H.tf(x, y);
      return sleep(ms);
    },
    pose(p) { hand.dataset.pose = p; },
    hold(svgHtml, rot) { $('held').innerHTML = svgHtml || ''; $('held').style.transform = 'rotate(' + (rot || 0) + 'deg)'; },
    svg(x, y) {
      const s = $('labSvg'), p = s.createSVGPoint();
      p.x = x; p.y = y;
      const c = p.matrixTransform(s.getScreenCTM());
      H.s = Math.max(0.55, Math.min(1.1, s.getScreenCTM().a * 1.05));
      return [c.x, c.y];
    },
    async toSvg(x, y, ms) { const [a, b] = H.svg(x, y); return H.to(a, b, ms); },
    track(x, y) {
      if (!H.holdingProbe) return;
      const [a, b] = H.svg(x + 16, y);   // hand sits to the RIGHT of the probe, fingers pointing at it
      hand.style.transition = 'none';
      hand.style.transform = H.tf(a, b);
    },
    async grabProbe() {
      if (H.holdingProbe) return;
      H.pose('open'); H.rot = -80;
      await H.toSvg(631 + (window.__probeX || 0), 150 + (window.__probeY || 0), 650);
      H.pose('grab'); await sleep(220);
      H.holdingProbe = true;
    },
    async releaseProbe() {
      if (!H.holdingProbe) return;
      H.holdingProbe = false; H.pose('open'); await sleep(250); await H.away();
    },
    async away() { H.hold(null); H.pose('open'); H.rot = 0; hand.style.transition = 'transform .7s ease, opacity .5s'; hand.style.opacity = 0; hand.style.transform = H.tf(innerWidth, innerHeight); await sleep(450); },
    async pressSvg(id) {
      const b = $(id).getBBox();
      H.pose('point');
      await H.toSvg(b.x + b.width / 2, b.y + b.height / 2, 600);
      $(id).classList.add('pressed'); await sleep(220);
      $(id).classList.remove('pressed'); H.pose('open'); await sleep(120); await H.away();
    },
    async plugIn() {
      const pg = $('plug'), cord = $('pwrCord');
      const draw = (dx, dy) => { pg.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')'); const px = 238 + dx, py = 146 + dy; cord.setAttribute('d', 'M110 168 Q' + (110 + px) / 2 + ' ' + (Math.max(168, py) + 50) + ' ' + px + ' ' + py); };
      H.pose('open'); await H.toSvg(238, 146, 650); H.pose('grab'); await sleep(200);
      const [tx, ty] = H.svg(124, 78), t0 = performance.now(), D = 1000;
      H.to(tx, ty, D);
      await new Promise((res) => (function fr(t) { const p = Math.min(1, (t - t0) / D), e = p * p * (3 - 2 * p); draw(-114 * e, -68 * e); p < 1 ? requestAnimationFrame(fr) : res(); })(t0));
      H.pose('open'); $('socket').classList.add('live'); await sleep(250); await H.away();
    },
    async pour(sel, color, fill) {
      const el = document.querySelector(sel), b = el.getBBox();
      const bottle = '<svg viewBox="0 0 60 60"><rect x="18" y="16" width="24" height="38" rx="4" fill="' + color + '" stroke="#546e7a"/><rect x="24" y="6" width="12" height="10" fill="#78909c"/></svg>';
      const [sx, sy] = H.svg(b.x + b.width / 2 + 70, b.y - 60);
      hand.style.transition = 'none'; hand.style.opacity = 0; H.rot = 0; hand.style.transform = H.tf(sx + 200, sy - 120);
      await sleep(30); H.pose('grab'); H.hold(bottle, 0);
      await H.to(sx, sy, 800);
      const [px, py] = H.svg(b.x + b.width / 2, b.y + 10);
      await H.to(sx - 30, sy + 5, 350); H.hold(bottle, -105);
      stream.style.cssText = 'left:' + px + 'px;top:' + (sy + 28) + 'px;height:' + Math.max(30, py - sy - 20) + 'px;background:' + color + ';opacity:1';
      await sleep(250); fill(); await sleep(900);
      stream.style.opacity = 0; H.hold(bottle, 0); await sleep(250); await H.away();
    }
  };
  window.VHand = H;
  H.away();

  /* ---------- Stage builders ---------- */
  const sec = $('tab-simulation'), lab = document.createElement('div');
  lab.id = 'labStage'; lab.className = 'hidden';
  while (sec.firstChild) lab.appendChild(sec.firstChild);
  const stage = document.createElement('div');
  stage.id = 'apparatusStage'; stage.className = 'card';
  stage.innerHTML =
    '<div id="appIntro"><h2>Step 1: Know Your Apparatus</h2><p class="lead">These are the instruments and materials needed to measure conductivity (IIT Delhi CEL212, Expt. 1). Read what each one does &mdash; you will have to pick them yourself on the next screen.</p><div class="app-grid" id="appList"></div><div class="ctrl-row mt-md"><button id="appNextBtn" class="btn-primary btn-lg" type="button">I have learnt them &mdash; open the shelf &rarr;</button></div></div>' +
    '<div id="appShelf" class="hidden"><div class="shelf-head"><div><h2>Chemistry &amp; Environment Lab Shelf</h2><p class="muted">Click an apparatus to pick it with your hand. Click it again to put it back.</p></div><button id="hintBtn" class="hint-btn" type="button" title="Hints" aria-label="Hints">i</button></div><div id="hintBox" class="hint-box hidden"></div><div id="shelfMsg" class="shelf-msg"></div><div class="shelf" id="shelf"></div><div class="tray-wrap"><strong>Your tray (<span id="trayCount">0</span>)</strong><div id="tray" class="tray"></div></div><div class="ctrl-row mt-md"><button id="appProceedBtn" class="btn-primary btn-lg" type="button">Proceed to the Experiment &rarr;</button></div></div>';
  sec.append(stage, lab);

  $('appList').innerHTML = ITEMS.filter((i) => i.req).map((it, k) => '<div class="app-card">' + ico(it) + '<div><strong>' + (k + 1) + '. ' + it.n + '</strong><p>' + it.w + '</p></div></div>').join('');
  const shelf = $('shelf');
  for (let r = 0; r < 4; r++) {
    const row = document.createElement('div'); row.className = 'shelf-row';
    order.slice(r * 5, r * 5 + 5).forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'shelf-item'; b.dataset.id = it.id;
      b.innerHTML = ico(it) + '<span>' + it.n + '</span>';
      b.addEventListener('click', () => toggle(it, b));
      row.appendChild(b);
    });
    shelf.appendChild(row);
  }
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  async function toggle(it, btn) {
    if (busy) return;
    busy = true; H.s = 0.8;
    const adding = !sel.has(it.id), tray = $('tray');
    const [ax, ay] = mid(btn);
    const tr = tray.getBoundingClientRect(), [tx, ty] = [tr.left + 40 + sel.size * 8, tr.top + tr.height / 2];
    H.pose('open');
    if (adding) { await H.to(ax, ay, 600); H.pose('grab'); H.hold(ico(it)); btn.classList.add('lifted'); await sleep(200); await H.to(tx, ty, 700); }
    else { await H.to(tx, ty, 600); H.pose('grab'); H.hold(ico(it)); await sleep(200); await H.to(ax, ay, 700); btn.classList.remove('lifted'); }
    H.hold(null); H.pose('open');
    if (adding) { sel.add(it.id); btn.classList.add('picked'); } else { sel.delete(it.id); btn.classList.remove('picked'); }
    tray.innerHTML = ITEMS.filter((x) => sel.has(x.id)).map((x) => '<span class="chip">' + ico(x) + x.n + '</span>').join('') || '<em class="muted">Nothing picked yet</em>';
    $('trayCount').textContent = sel.size;
    $('shelfMsg').textContent = ''; $('hintBtn').classList.remove('shine');
    await H.away(); busy = false;
  }
  $('tray').innerHTML = '<em class="muted">Nothing picked yet</em>';
  $('appNextBtn').addEventListener('click', () => { $('appIntro').classList.add('hidden'); $('appShelf').classList.remove('hidden'); });

  const missing = () => ITEMS.filter((i) => i.req && !sel.has(i.id));
  const wrong = () => ITEMS.filter((i) => !i.req && sel.has(i.id));
  $('hintBtn').addEventListener('click', () => {
    const m = missing(), w = wrong(), box = $('hintBox');
    $('hintBtn').classList.remove('shine'); box.classList.remove('hidden');
    document.querySelectorAll('.shelf-item.glow').forEach((e) => e.classList.remove('glow'));
    if (w.length) { box.textContent = 'Hint: "' + w[0].n + '" is not used in the conductivity experiment. Click it to put it back.'; document.querySelector('.shelf-item[data-id="' + w[0].id + '"]').classList.add('glow'); return; }
    if (!m.length) { box.textContent = 'Great — you have everything. Press Proceed.'; return; }
    if (hintId !== m[0].id) { hintId = m[0].id; hintStep = 0; }
    if (hintStep === 0) { box.textContent = 'Hint: ' + m[0].h + ' (' + m.length + ' item' + (m.length > 1 ? 's' : '') + ' still missing. Press i again to see where it is.)'; hintStep = 1; }
    else { box.textContent = 'Look at the glowing item on the shelf: ' + m[0].n + '.'; document.querySelector('.shelf-item[data-id="' + m[0].id + '"]').classList.add('glow'); hintStep = 0; }
  });
  $('appProceedBtn').addEventListener('click', async () => {
    if (busy) return;
    const m = missing(), w = wrong();
    if (m.length || w.length) {
      $('shelfMsg').textContent = m.length ? 'You have forgotten ' + m.length + ' required apparatus. Press the glowing i button for a hint.' : 'Some picked items are not needed here. Press the glowing i button for a hint.';
      $('hintBtn').classList.add('shine'); return;
    }
    $('shelfMsg').textContent = 'All apparatus collected. Setting up the bench...';
    await sleep(900);
    stage.classList.add('hidden'); lab.classList.remove('hidden');
  });
})();
