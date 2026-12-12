(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const STANDARDS = {
    '0.001': { name: '0.001 M KCl', kappa25: 146 },
    '0.01':  { name: '0.01 M KCl',  kappa25: 1412 },
    '0.1':   { name: '0.1 M KCl',   kappa25: 12880 }
  };

  const CELLS = {
    '0.1':  { nominalK: 0.1,  trueK: 0.098 },
    '1.0':  { nominalK: 1.0,  trueK: 0.980 },
    '10.0': { nominalK: 10.0, trueK: 10.18 }
  };

  const SAMPLES = {
    di:       { name: 'Distilled / DI Water',       kappa25: 3.2,   color: '#e1f5fe' },
    rain:     { name: 'Rainwater',                  kappa25: 36,    color: '#d9f2fc' },
    ro:       { name: 'RO Drinking Water',          kappa25: 55,    color: '#d6f0fb' },
    river:    { name: 'River Water',                kappa25: 320,   color: '#c2d3a2' },
    tap:      { name: 'Municipal Tap Water',        kappa25: 540,   color: '#cfeef7' },
    bore:     { name: 'Borewell / Groundwater',     kappa25: 1180,  color: '#ddd3aa' },
    brackish: { name: 'Brackish / Effluent Water',  kappa25: 4200,  color: '#cbb98b' }
  };

  // Probe home is centered at x=615, tip y=245
  const POS = { wash: -347, kcl: -235, smp: -100 };

  const S = {
    power: false,
    started: false,
    calibrated: false,
    busy: false,
    expect: null,
    next: null,
    mode: 'uS', // 'uS' | 'mS' | 'tds'
    voiceOn: true,
    lastSpoken: '',
    pos: { x: 0, y: 0 },
    posLabel: 'Home Stand',
    liquid: null, // null | 'kcl' | 'smp'
    K: 1.0,
    calG: null,
    curDisplay: 0,
    curRawG: 0,
    unknownKappa: 685,
    currentReadings: [],
    history: [],
    badges: new Set(),
    vivaUnlocked: false,
    vivaScore: null
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
  }

  function unlockBadge(key, toastMsg) {
    if (S.badges.has(key)) return;
    S.badges.add(key);
    const chip = document.querySelector('.m-chip[data-badge="' + key + '"]');
    if (chip) chip.classList.add('unlocked');
    $('masteryCount').textContent = S.badges.size + ' / 6 Challenges Completed';
    if (toastMsg) showToast(toastMsg);
  }

  /* -------------------- Parameter Getters (All User-Editable) -------------------- */
  function getStandard() {
    const val = $('stdSelect').value;
    if (val === 'custom') {
      const name = ($('customStdName').value || 'Custom Std').trim();
      const k = clampNum($('customStdKappa').value, 1, 200000, 1413);
      return { name, kappa25: k };
    }
    return STANDARDS[val];
  }

  function getCell() {
    const val = $('cellSelect').value;
    if (val === 'custom') {
      const l = clampNum($('cellLength').value, 0.05, 10, 1.0);
      const a = clampNum($('cellArea').value, 0.05, 10, 1.0);
      const drift = clampNum($('cellDrift').value, -20, 20, -2.0);
      const nominalK = l / a;
      const trueK = nominalK * (1 + drift / 100);
      return { nominalK, trueK };
    }
    return CELLS[val];
  }

  function getTempParams() {
    const T = clampNum($('tempInput').value, 5, 60, 25);
    const alphaPct = clampNum($('alphaInput').value, 0.5, 4.0, 2.0);
    const atc = $('atcToggle').checked;
    return { T, alphaPct, alpha: alphaPct / 100, atc };
  }

  function getSample() {
    const val = $('sampleSelect').value;
    if (val === 'custom') {
      return {
        key: 'custom',
        name: ($('customSmpName').value || 'Custom Water').trim(),
        kappa25: clampNum($('customSmpKappa').value, 0.5, 150000, 780),
        color: $('customSmpColor').value || '#cfeef7'
      };
    }
    if (val === 'unknown') {
      return {
        key: 'unknown',
        name: 'Unknown Sample',
        kappa25: S.unknownKappa,
        color: '#d0e9f2'
      };
    }
    return { key: val, ...SAMPLES[val] };
  }

  function getTdsFactor() {
    return clampNum($('tdsFactorInput').value, 0.45, 0.90, 0.64);
  }

  function getReplicates() {
    return Math.round(clampNum($('repInput').value, 1, 5, 3));
  }

  function clampNum(raw, min, max, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  /* -------------------- Speech / Voice Narration -------------------- */
  function speak(text) {
    S.lastSpoken = text;
    if (!S.voiceOn || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const clean = text.replace(/µS\/cm/g, 'microsiemens per centimeter')
                        .replace(/cm⁻¹/g, 'per centimeter')
                        .replace(/°C/g, 'degrees Celsius');
      const u = new SpeechSynthesisUtterance(clean);
      u.rate = 1.02;
      window.speechSynthesis.speak(u);
    } catch (_) { /* ignore speech errors */ }
  }

  function say(text, shouldSpeak = true) {
    $('msg').textContent = text;
    if (shouldSpeak) speak(text);
  }

  /* -------------------- SVG & UI Sync -------------------- */
  function syncVisualBadges() {
    const std = getStandard();
    const tp = getTempParams();
    const smp = getSample();

    $('kclLabel').textContent = std.name;
    $('kclSubLabel').textContent = std.kappa25.toLocaleString() + ' µS/cm';
    $('sumStd').textContent = std.name + ' (' + std.kappa25 + ' µS/cm)';

    $('tempValLabel').textContent = tp.T.toFixed(1) + ' °C';
    $('bathTempText').textContent = tp.T.toFixed(1) + '°C';
    $('pillTemp').textContent = 'T = ' + tp.T.toFixed(1) + ' °C';

    // Water bath indicator LED
    if (tp.T > 27) $('bathLed').setAttribute('fill', '#ff7043');
    else if (tp.T < 23) $('bathLed').setAttribute('fill', '#29b6f6');
    else $('bathLed').setAttribute('fill', '#66bb6a');

    $('pillATC').textContent = 'ATC: ' + (tp.atc ? 'ON' : 'OFF');
    $('pillATC').classList.toggle('off', !tp.atc);
    $('dispAtc').textContent = tp.atc ? 'ATC:ON' : 'ATC:OFF';

    $('pillK').innerHTML = 'K = ' + S.K.toFixed(3) + ' cm<sup>&minus;1</sup>';
    $('dispSub').textContent = 'K=' + S.K.toFixed(3) + ' | ' + tp.T.toFixed(1) + '°C';

    if (S.started) {
      $('smpLabel').textContent = smp.name;
      $('smpLiq').setAttribute('fill', smp.color);
    }

    updateCharts();
  }

  function setStepper(activeStep) {
    document.querySelectorAll('.step-pill').forEach((el) => {
      const n = Number(el.dataset.step);
      el.classList.remove('active', 'done');
      if (n < activeStep) el.classList.add('done');
      else if (n === activeStep) el.classList.add('active');
    });
  }

  /* -------------------- Probe Drawing & Animation -------------------- */
  function drawProbe(x, y) {
    S.pos = { x, y };
    $('probe').setAttribute('transform', 'translate(' + x + ' ' + y + ')');
    const px = 615 + x;
    const py = 115 + y;
    const cx = (218 + px) / 2;
    const cy = Math.min(py, 253) - 85;
    $('cable').setAttribute('d', 'M218 253 Q' + cx + ' ' + cy + ' ' + px + ' ' + py);
    window.__probeX = x; window.__probeY = y;
    if (window.VHand) VHand.track(615 + x, 150 + y);
  }

  async function moveProbe(x, y, ms) {
    if (window.VHand) await VHand.grabProbe();
    return new Promise((resolve) => {
      const a = { x: S.pos.x, y: S.pos.y };
      const t0 = performance.now();
      (function frame(t) {
        let p = Math.min(1, (t - t0) / ms);
        p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        drawProbe(a.x + (x - a.x) * p, a.y + (y - a.y) * p);
        if (p < 1) requestAnimationFrame(frame);
        else resolve();
      })(t0);
    });
  }

  async function rinseProbe() {
    S.posLabel = 'Rinse Station';
    $('telPos').textContent = S.posLabel;
    await moveProbe(POS.wash, -22, 850);
    $('probe').classList.add('rinsing');
    await sleep(1500);
    $('probe').classList.remove('rinsing');
    await moveProbe(0, 0, 800);
    if (window.VHand) await VHand.releaseProbe();
    S.posLabel = 'Home Stand';
    $('telPos').textContent = S.posLabel;
  }

  async function dipProbe(x, yDip, liquid, label) {
    const hoverY = liquid === 'smp' ? -35 : -15;
    await moveProbe(x, hoverY, 700);
    await moveProbe(x, yDip, 550);
    S.liquid = liquid;
    if (window.VHand) await VHand.releaseProbe();
    S.posLabel = label;
    $('telPos').textContent = label;
  }

  async function liftProbe(x) {
    const hoverY = S.liquid === 'smp' ? -35 : -15;
    S.liquid = null;
    await moveProbe(x, hoverY, 450);
    await moveProbe(0, 0, 750);
    if (window.VHand) await VHand.releaseProbe();
    S.posLabel = 'Home Stand';
    $('telPos').textContent = S.posLabel;
  }

  /* -------------------- Physics & Live Meter Loop -------------------- */
  function computeTargets() {
    if (!S.power || !S.liquid) return { rawG: 0, dispVal: 0 };

    const cell = getCell();
    const std = getStandard();
    const tp = getTempParams();
    const smp = getSample();

    let trueKappaT;
    let atcDivisor = 1;

    if (S.liquid === 'kcl') {
      trueKappaT = std.kappa25; // KCl standard maintained at 25 °C
    } else {
      trueKappaT = smp.kappa25 * (1 + tp.alpha * (tp.T - 25));
      if (tp.atc) atcDivisor = 1 + tp.alpha * (tp.T - 25);
    }

    const rawG = trueKappaT / cell.trueK;          // True conductance in µS
    const meterKappa = (rawG * S.K) / atcDivisor;  // Meter reading in µS/cm

    let dispVal = meterKappa;
    if (S.mode === 'mS') dispVal = meterKappa / 1000;
    else if (S.mode === 'tds') dispVal = meterKappa * getTdsFactor();

    return { rawG, dispVal, meterKappa };
  }

  function isStable() {
    const { dispVal } = computeTargets();
    return S.power && S.liquid && dispVal > 0 && Math.abs(S.curDisplay - dispVal) / dispVal < 0.018;
  }

  function formatReading(val, mode) {
    if (mode === 'mS') return val >= 10 ? val.toFixed(2) : val.toFixed(3);
    if (val >= 1000) return val.toFixed(0);
    if (val >= 100) return val.toFixed(1);
    return val.toFixed(2);
  }

  function updateLcdVisuals() {
    const bg = $('lcdBg');
    const on = S.power;
    bg.setAttribute('fill', on ? '#b7d796' : '#1d2b1f');
    bg.classList.toggle('meter-glow', on);
    const txtColor = on ? '#142910' : '#5e725c';
    const subColor = on ? '#27441f' : '#8fa88e';

    ['disp', 'dispUnit', 'dispSub'].forEach((id) => $(id).setAttribute('fill', txtColor));
    ['dispMode', 'dispAtc'].forEach((id) => $(id).setAttribute('fill', subColor));
    $('powerLed').setAttribute('fill', on ? '#4caf50' : '#555');

    $('dispMode').textContent = on ? (S.liquid === 'kcl' ? 'CAL' : 'MEAS') : 'OFF';
    $('dispUnit').textContent = S.mode === 'mS' ? 'mS/cm' : (S.mode === 'tds' ? 'mg/L TDS' : 'µS/cm');
  }

  setInterval(() => {
    const { rawG, dispVal } = computeTargets();
    if (S.power && dispVal > 0) {
      S.curDisplay += (dispVal - S.curDisplay) * 0.24 + (Math.random() - 0.5) * dispVal * 0.004;
      S.curRawG += (rawG - S.curRawG) * 0.24;
    } else {
      S.curDisplay *= 0.5;
      S.curRawG *= 0.5;
      if (S.curDisplay < 0.01) S.curDisplay = 0;
      if (S.curRawG < 0.01) S.curRawG = 0;
    }

    $('disp').textContent = S.power
      ? (S.liquid ? formatReading(S.curDisplay, S.mode) : '0.00')
      : '----';

    $('telG').textContent = S.power && S.liquid ? S.curRawG.toFixed(1) + ' µS' : '-- µS';
    $('telR').textContent = S.power && S.liquid && S.curRawG > 0.5 ? (1e6 / S.curRawG).toLocaleString(undefined, { maximumFractionDigits: 0 }) + ' Ω' : '-- Ω';
    if (!S.power || !S.liquid) $('telStable').textContent = 'Standby';
    else $('telStable').textContent = isStable() ? 'Stable ✓' : 'Stabilizing...';
  }, 100);

  /* -------------------- Control Helpers -------------------- */
  function clearCtrl() { $('ctrl').innerHTML = ''; }

  function addButton(label, fn, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('click', fn);
    $('ctrl').appendChild(b);
    return b;
  }

  function setTarget(id) {
    document.querySelectorAll('.target').forEach((e) => e.classList.remove('target'));
    if (id && $(id)) $(id).classList.add('target');
    S.expect = id;
  }

  ['probe', 'kcl', 'sample'].forEach((id) => {
    $(id).addEventListener('click', async () => {
      if (S.busy || S.expect !== id || !S.next) return;
      const fn = S.next;
      S.busy = true;
      S.next = null;
      setTarget(null);
      await fn();
      S.busy = false;
    });
  });

  /* -------------------- Interactive Meter SVG Buttons -------------------- */
  $('svgPowerBtn').addEventListener('click', async () => { if (S.busy) return; await VHand.pressSvg('svgPowerBtn'); togglePower(); });
  $('svgModeBtn').addEventListener('click', async () => {
    if (S.busy) return;
    await VHand.pressSvg('svgModeBtn');
    if (!S.power) return;
    const order = ['uS', 'mS', 'tds'];
    S.mode = order[(order.indexOf(S.mode) + 1) % order.length];
    S.curDisplay = 0;
    updateLcdVisuals();
  });
  $('svgAtcBtn').addEventListener('click', async () => {
    if (S.busy) return;
    await VHand.pressSvg('svgAtcBtn');
    $('atcToggle').checked = !$('atcToggle').checked;
    syncVisualBadges();
  });
  $('svgCalBtn').addEventListener('click', async () => {
    if (S.liquid === 'kcl' && !S.busy) { await VHand.pressSvg('svgCalBtn'); doCalibrate(); }
  });

  function togglePower(forceOn) {
    S.power = forceOn !== undefined ? forceOn : !S.power;
    updateLcdVisuals();
  }

  /* -------------------- Experiment Workflow -------------------- */
  function stepIntro() {
    setStepper(1);
    clearCtrl();
    say('Configure your standard, cell, temperature, or custom water sample below, then click Start Experiment.', false);
    addButton('Start Experiment', async () => {
      clearCtrl();
      say('The hand plugs the mains cord into the wall socket and switches the meter ON...', false);
      await VHand.plugIn();
      await VHand.pressSvg('svgPowerBtn');
      const cell = getCell();
      S.K = cell.nominalK;
      S.started = true;
      S.calibrated = false;
      togglePower(true);
      syncVisualBadges();
      clearCtrl();
      stepRinse(
        stepCalibrate,
        'Step 1: Meter is ON. Click the glowing conductivity probe: the hand will rinse it with distilled water.',
        2
      );
    });
  }

  function stepRinse(afterFn, promptText, stepNum) {
    setStepper(stepNum);
    clearCtrl();
    say(promptText);
    setTarget('probe');
    S.next = async () => {
      say('Rinsing the platinized electrodes with distilled water...', false);
      await rinseProbe();
      afterFn();
    };
  }

  function setKcl(f) { $('kclLiq').setAttribute('y', 328 - 54 * f); $('kclLiq').setAttribute('height', 54 * f); }

  function stepCalibrate() {
    setStepper(3);
    const std = getStandard();
    say('Step 2: Click the ' + std.name + ' beaker: the hand pours the standard and rinses the cell 3 times (manual step 1), then dips it (' + std.kappa25 + ' µS/cm at 25 °C) to dip the probe for calibration.');
    setTarget('kcl');
    S.next = async () => {
      for (let i = 1; i <= 3; i++) {   // Manual step 1: rinse with at least three portions of KCl
        say('Rinse the cell with a portion of ' + std.name + ' (' + i + ' of 3).', false);
        await VHand.pour('#kcl', '#b3e5fc', () => setKcl(1));
        await dipProbe(POS.kcl, 65, 'kcl', std.name + ' Standard');
        await sleep(700);
        await liftProbe(POS.kcl);
        if (i < 3) setKcl(0);
      }
      say('Final portion of KCl is in the beaker. Dipping the cell; wait for the reading at 25 °C.', false);
      await dipProbe(POS.kcl, 65, 'kcl', std.name + ' Standard');
      say('Wait for the reading to stabilize, then click Calibrate Cell Constant.');
      clearCtrl();
      addButton('Calibrate Cell Constant', doCalibrate);
    };
  }

  async function doCalibrate() {
    if (S.busy) return;
    if (!S.power) { say('Turn ON the conductivity meter first.'); return; }
    if (!isStable()) { say('The reading is still stabilizing. Wait a moment, then press Calibrate.'); return; }

    S.busy = true;
    clearCtrl();
    const std = getStandard();
    const gMeasured = S.curRawG;
    S.calG = gMeasured;
    S.K = std.kappa25 / gMeasured;
    S.calibrated = true;
    syncVisualBadges();
    unlockBadge('cal', 'Badge Unlocked: Calibrated Cell Constant K!');

    $('sumGstd').textContent = gMeasured.toFixed(1) + ' µS';
    $('sumK').textContent = S.K.toFixed(4) + ' cm⁻¹ (calibrated)';

    say(
      'Calibration complete! Raw conductance G = ' + gMeasured.toFixed(1) +
      ' µS against ' + std.kappa25 + ' µS/cm gives cell constant K = ' + S.K.toFixed(3) + ' cm⁻¹.'
    );
    await sleep(2200);
    await liftProbe(POS.kcl);
    S.busy = false;
    stepRinse(
      stepPrepareSample,
      'Step 3: Rinse the probe again with distilled water to avoid KCl contamination. Click the probe.',
      4
    );
  }

  async function stepPrepareSample() {
    setStepper(4);
    clearCtrl();
    const smp = getSample();
    await VHand.pour('#sample', smp.color, () => fillSampleBeaker(smp.color));
    say(smp.name + ' is ready in the thermostatic bath. You may adjust temperature or sample settings anytime, then click Pour & Measure Sample.');
    addButton('Dip Probe into Sample', () => {
      clearCtrl();
      stepDipSample();
    });
  }

  function fillSampleBeaker(color) {
    $('smpLiq').setAttribute('fill', color);
    $('smpLiq').setAttribute('y', 246);
    $('smpLiq').setAttribute('height', 48);
    $('smpSurf').setAttribute('cy', 246);
    $('smpSurf').setAttribute('opacity', 0.9);
  }

  function stepDipSample() {
    const smp = getSample();
    fillSampleBeaker(smp.color);
    say('Step 4: Click the glowing ' + smp.name + ' beaker in the thermostatic bath to dip the probe.');
    setTarget('sample');
    S.next = async () => {
      await dipProbe(POS.smp, 40, 'smp', smp.name);
      S.currentReadings = [];
      renderQuickObs();
      say('Wait for stabilization, then record ' + getReplicates() + ' replicate readings.');
      renderRecordButton();
    };
  }

  function renderRecordButton() {
    clearCtrl();
    const total = getReplicates();
    addButton('Record Reading ' + (S.currentReadings.length + 1) + ' of ' + total, recordReplicate);
  }

  function recordReplicate() {
    if (!isStable()) {
      say('Reading is still stabilizing. Wait a second before recording.');
      return;
    }
    const tp = getTempParams();
    const rawG = Number(S.curRawG.toFixed(2));
    const kappaT = Number((rawG * S.K).toFixed(2));
    const kappa25 = Number((kappaT / (1 + tp.alpha * (tp.T - 25))).toFixed(2));

    S.currentReadings.push({ rawG, kappaT, kappa25, T: tp.T, atc: tp.atc });
    renderQuickObs();

    const total = getReplicates();
    if (S.currentReadings.length < total) {
      say('Recorded reading ' + S.currentReadings.length + ' of ' + total + '. Record the next reading.');
      renderRecordButton();
    } else {
      finalizeSampleRun();
    }
  }

  function rateWater(tds) {
    if (tds < 300)  return { label: 'Excellent',    color: '#2e7d32' };
    if (tds < 500)  return { label: 'Good (BIS)',   color: '#558b2f' };
    if (tds < 900)  return { label: 'Fair',         color: '#ef8f00' };
    if (tds < 2000) return { label: 'Poor (Limit)', color: '#d84315' };
    return { label: 'Unacceptable', color: '#b71c1c' };
  }

  function renderQuickObs(extraHtml = '') {
    if (!S.currentReadings.length) {
      $('obsQuick').innerHTML = '';
      return;
    }
    let html = '<table><thead><tr><th>#</th><th>G (&micro;S)</th><th>&kappa;<sub>T</sub> (&micro;S/cm)</th><th>&kappa;<sub>25</sub> (&micro;S/cm)</th></tr></thead><tbody>';
    S.currentReadings.forEach((r, idx) => {
      html += '<tr><td>' + (idx + 1) + '</td><td>' + r.rawG.toFixed(1) + '</td><td>' + r.kappaT.toFixed(1) + '</td><td>' + r.kappa25.toFixed(1) + '</td></tr>';
    });
    html += '</tbody></table>' + extraHtml;
    $('obsQuick').innerHTML = html;
  }

  function finalizeSampleRun() {
    clearCtrl();
    const smp = getSample();
    const tp = getTempParams();
    const kTds = getTdsFactor();
    const n = S.currentReadings.length;

    const meanG = S.currentReadings.reduce((a, b) => a + b.rawG, 0) / n;
    const meanKT = S.currentReadings.reduce((a, b) => a + b.kappaT, 0) / n;
    const meanK25 = S.currentReadings.reduce((a, b) => a + b.kappa25, 0) / n;
    const tds = meanK25 * kTds;
    const verdict = rateWater(tds);

    const entry = {
      id: S.history.length + 1,
      sampleName: smp.key === 'unknown' ? 'Unknown #' + (S.history.length + 1) : smp.name,
      shortLabel: smp.name.split(' ')[0] + ' (' + tp.T.toFixed(0) + '°C)',
      T: tp.T,
      atc: tp.atc,
      meanG,
      kT: meanKT,
      k25: meanK25,
      kTds,
      tds,
      verdict
    };
    S.history.push(entry);

    // Unlock Viva, Manual Calculation Checker & Explorer Badges
    unlockViva();
    $('calcCheckerBox').classList.remove('hidden');
    $('calcFeedback').innerHTML = '';
    setStepper(5);

    if (['di', 'rain', 'ro'].includes(smp.key)) unlockBadge('pure', 'Badge Unlocked: Pure / RO Water Tested!');
    else if (['tap', 'river'].includes(smp.key)) unlockBadge('natural', 'Badge Unlocked: Tap / River Water Tested!');
    else if (['bore', 'brackish'].includes(smp.key) || meanK25 >= 900) unlockBadge('hard', 'Badge Unlocked: High-Mineral Water Tested!');
    if (Math.abs(tp.T - 25) >= 2) unlockBadge('temp', 'Badge Unlocked: Temperature Explorer (T ≠ 25 °C)!');
    if (S.history.length === 1) showToast('First sample done! Try another water sample or adjust temperature to compare.');

    const summaryHtml =
      '<div class="note">' +
      '<strong>Mean &kappa;<sub>25</sub>:</strong> ' + meanK25.toFixed(1) + ' &micro;S/cm<br>' +
      '<strong>TDS (' + kTds.toFixed(2) + ' &times; &kappa;<sub>25</sub>):</strong> ' + tds.toFixed(1) + ' mg/L<br>' +
      '<strong>Quality:</strong> <span class="verdict-pill" style="background:' + verdict.color + '">' + verdict.label + '</span>' +
      '</div>';
    renderQuickObs(summaryHtml);

    refreshObservationTab();
    say('Measurement complete for ' + entry.sampleName + '. Mean conductivity is ' + meanK25.toFixed(1) + ' µS/cm and TDS is ' + tds.toFixed(0) + ' mg/L. You can verify your manual calculations, test another sample, or view the Report and Viva Quiz.');

    addButton('Test Another Sample / Temp', async () => {
      if (S.busy) return;
      S.busy = true;
      clearCtrl();
      $('obsQuick').innerHTML = '';
      $('calcCheckerBox').classList.add('hidden');
      await liftProbe(POS.smp);
      $('smpLiq').setAttribute('height', 0);
      $('smpSurf').setAttribute('opacity', 0);
      S.busy = false;
      stepRinse(stepPrepareSample, 'Rinse the probe before testing the next sample or temperature. Click the probe.', 4);
    });
    addButton('Open Report & Graphs', () => switchTab('observations'), 'btn-secondary');
    addButton('Take Viva Quiz', () => switchTab('viva'), 'btn-secondary');
  }

  /* -------------------- Student Calculation Verifier -------------------- */
  $('checkCalcBtn').addEventListener('click', () => {
    const last = S.history[S.history.length - 1];
    if (!last || !S.calG) return;

    const std = getStandard();
    const expectedK = std.kappa25 / S.calG;
    const expectedK25 = last.k25;
    const expectedTds = last.tds;

    const uK = Number($('stuK').value);
    const uK25 = Number($('stuKappa25').value);
    const uTds = Number($('stuTds').value);

    const check = (val, exp) => Number.isFinite(val) && Math.abs(val - exp) / Math.max(0.01, exp) <= 0.03;

    const okK = check(uK, expectedK);
    const okK25 = check(uK25, expectedK25);
    const okTds = check(uTds, expectedTds);

    const lines = [
      (okK ? '✓ Cell constant K is correct!' : '✗ K = κ_std / G_std = ' + std.kappa25 + ' / ' + S.calG.toFixed(1) + ' = ' + expectedK.toFixed(3) + ' cm⁻¹'),
      (okK25 ? '✓ Conductivity κ₂₅ is correct!' : '✗ κ₂₅ = (K × G) / [1 + α(T−25)] = ' + expectedK25.toFixed(1) + ' µS/cm'),
      (okTds ? '✓ TDS is correct!' : '✗ TDS = k_TDS × κ₂₅ = ' + last.kTds.toFixed(2) + ' × ' + expectedK25.toFixed(1) + ' = ' + expectedTds.toFixed(1) + ' mg/L')
    ];

    if (okK && okK25 && okTds) {
      unlockBadge('calc', 'Badge Unlocked: Calculation Master!');
    }

    $('calcFeedback').innerHTML = lines.map((l) => '<div class="' + (l.startsWith('✓') ? 'calc-ok' : 'calc-err') + '">' + l + '</div>').join('');
  });

  /* -------------------- Observations Table & Charts -------------------- */
  function refreshObservationTab() {
    $('obsCountBadge').textContent = String(S.history.length);
    const body = $('fullObsBody');
    if (!S.history.length) {
      body.innerHTML = '<tr><td colspan="10" class="empty-row">No sample measurements recorded yet. Run the simulation to populate this table.</td></tr>';
    } else {
      body.innerHTML = S.history.map((r) =>
        '<tr>' +
        '<td>' + r.id + '</td>' +
        '<td>' + escapeHtml(r.sampleName) + '</td>' +
        '<td>' + r.T.toFixed(1) + '</td>' +
        '<td>' + (r.atc ? 'ON' : 'OFF') + '</td>' +
        '<td>' + r.meanG.toFixed(1) + '</td>' +
        '<td>' + r.kT.toFixed(1) + '</td>' +
        '<td><strong>' + r.k25.toFixed(1) + '</strong></td>' +
        '<td>' + r.kTds.toFixed(2) + '</td>' +
        '<td><strong>' + r.tds.toFixed(1) + '</strong></td>' +
        '<td><span class="verdict-pill" style="background:' + r.verdict.color + '">' + r.verdict.label + '</span></td>' +
        '</tr>'
      ).join('');
    }
    updateCharts();
  }

  function updateCharts() {
    if (!window.VLabCharts) return;
    const smp = getSample();
    const tp = getTempParams();
    const last = S.history[S.history.length - 1];
    const baseK25 = last ? last.k25 : smp.kappa25;
    const label = last ? last.sampleName : smp.name;

    const temps = [10, 15, 20, 25, 30, 35, 40, 45, 50];
    const uncomp = temps.map((t) => Number((baseK25 * (1 + tp.alpha * (t - 25))).toFixed(1)));
    const comp = temps.map(() => Number(baseK25.toFixed(1)));

    window.VLabCharts.renderTempChart($('tempChart'), { temps, uncomp, comp, sampleLabel: label });
    window.VLabCharts.renderSampleChart($('sampleChart'), S.history);
  }

  /* -------------------- Export CSV / HTML Report / Print -------------------- */
  function syncPrintHeader() {
    const name = ($('repStudent').value || 'Student').trim();
    const roll = ($('repRoll').value || 'N/A').trim();
    const date = $('repDate').value || new Date().toISOString().slice(0, 10);
    $('printStudentHeader').innerHTML =
      '<strong>Student:</strong> ' + escapeHtml(name) +
      ' &nbsp;|&nbsp; <strong>ID/Roll:</strong> ' + escapeHtml(roll) +
      ' &nbsp;|&nbsp; <strong>Date:</strong> ' + escapeHtml(date);
  }

  $('printReportBtn').addEventListener('click', () => {
    syncPrintHeader();
    window.print();
  });

  $('exportCsvBtn').addEventListener('click', () => {
    const std = getStandard();
    const lines = [
      ['Experiment', 'Determination of Conductivity & TDS of a Water Sample'],
      ['Student', $('repStudent').value || 'Student'],
      ['Roll No', $('repRoll').value || 'N/A'],
      ['Standard', std.name + ' (' + std.kappa25 + ' uS/cm)'],
      ['Calibrated Cell Constant K (cm^-1)', S.K.toFixed(4)],
      ['Viva Score', S.vivaScore !== null ? S.vivaScore + '/8' : 'Not attempted'],
      [],
      ['Run #', 'Sample', 'Temp (C)', 'ATC', 'Raw G (uS)', 'Kappa_T (uS/cm)', 'Kappa_25 (uS/cm)', 'k_TDS', 'TDS (mg/L)', 'Quality']
    ];
    S.history.forEach((r) => {
      lines.push([
        r.id, r.sampleName, r.T.toFixed(1), r.atc ? 'ON' : 'OFF',
        r.meanG.toFixed(2), r.kT.toFixed(2), r.k25.toFixed(2),
        r.kTds.toFixed(2), r.tds.toFixed(2), r.verdict.label
      ]);
    });
    const csv = lines.map((row) => row.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    downloadBlob(csv, 'conductivity_lab_report.csv', 'text/csv;charset=utf-8;');
  });

  $('exportHtmlBtn').addEventListener('click', () => {
    syncPrintHeader();
    const std = getStandard();
    const img1 = $('tempChart').toDataURL('image/png');
    const img2 = $('sampleChart').toDataURL('image/png');
    const rowsHtml = $('fullObsBody').innerHTML;

    const doc = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>Conductivity Lab Report</title>
<style>
  body{font-family:Segoe UI,sans-serif;max-width:960px;margin:24px auto;color:#1a272d;padding:0 16px}
  h1{color:#0f4c5c;border-bottom:3px solid #f2a900;padding-bottom:6px}
  table{width:100%;border-collapse:collapse;margin:14px 0}
  th,td{border:1px solid #cfd8dc;padding:7px 9px;text-align:left;font-size:13px}
  th{background:#0f4c5c;color:#fff}
  .meta{background:#e6f2f5;padding:10px 14px;border-radius:6px;margin-bottom:14px}
  .charts{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .charts img{width:100%;border:1px solid #d5e0e4;border-radius:6px}
  .verdict-pill{color:#fff;padding:2px 7px;border-radius:4px;font-weight:700;font-size:12px}
</style></head><body>
<h1>Virtual Chemistry Lab Report: Conductivity of a Water Sample</h1>
<div class="meta">${$('printStudentHeader').innerHTML}<br>
<strong>Standard:</strong> ${escapeHtml(std.name)} (${std.kappa25} &micro;S/cm) &nbsp;|&nbsp;
<strong>Cell Constant K:</strong> ${S.K.toFixed(4)} cm<sup>-1</sup> &nbsp;|&nbsp;
<strong>Viva Score:</strong> ${S.vivaScore !== null ? S.vivaScore + ' / 8' : 'Not attempted'}</div>
<table><thead><tr><th>#</th><th>Sample</th><th>Temp (&deg;C)</th><th>ATC</th><th>Raw G (&micro;S)</th><th>&kappa;<sub>T</sub></th><th>&kappa;<sub>25</sub></th><th>k<sub>TDS</sub></th><th>TDS (mg/L)</th><th>Quality</th></tr></thead><tbody>${rowsHtml}</tbody></table>
<div class="charts"><img src="${img1}" alt="Temperature Curve"><img src="${img2}" alt="Sample Comparison"></div>
</body></html>`;
    downloadBlob(doc, 'conductivity_lab_report.html', 'text/html;charset=utf-8;');
  });

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* -------------------- Viva Quiz (Unlocks After Completing Experiment) -------------------- */
  function unlockViva() {
    if (S.vivaUnlocked) return;
    S.vivaUnlocked = true;
    $('vivaLockBadge').textContent = '✓';
    $('vivaLockBadge').style.background = '#2e7d32';
    $('vivaLockedNotice').classList.add('hidden');
    $('vivaQuizWrap').classList.remove('hidden');
    buildVivaQuestions();
  }

  function getVivaBank() {
    const kUsed = S.K.toFixed(2);
    const numAns = (Number(kUsed) * 500).toFixed(0);
    return [
      {
        q: '1. What is the SI/standard unit of specific conductance (conductivity κ) commonly reported in water analysis?',
        opts: ['Ohm·cm', 'µS/cm or mS/cm', 'cm⁻¹', 'mg/L'],
        ans: 1,
        exp: 'Conductivity κ = K × G has units of S/cm, typically expressed in µS/cm or mS/cm.'
      },
      {
        q: '2. Why do we calibrate a conductivity cell with 0.01 M KCl (1413 µS/cm at 25 °C) before testing a sample?',
        opts: [
          'To neutralize acidic ions in the sample',
          'To determine the exact cell constant K = κ_std / G_measured',
          'To increase the TDS of the water sample',
          'To convert AC current into DC current'
        ],
        ans: 1,
        exp: 'Measuring l/A directly is inaccurate due to fringe fields; calibrating with KCl yields the true cell constant K.'
      },
      {
        q: '3. If your calibrated cell constant is K = ' + kUsed + ' cm⁻¹ and a sample gives conductance G = 500 µS at 25 °C, what is its conductivity κ?',
        opts: [
          (500 / Number(kUsed)).toFixed(0) + ' µS/cm',
          numAns + ' µS/cm',
          '500 µS/cm',
          '0.64 µS/cm'
        ],
        ans: 1,
        exp: 'κ = K × G = ' + kUsed + ' × 500 = ' + numAns + ' µS/cm.'
      },
      {
        q: '4. What happens to the electrical conductivity of a water sample when temperature increases from 25 °C to 45 °C (with ATC OFF)?',
        opts: [
          'It decreases by ~2% per °C',
          'It stays strictly constant',
          'It increases by ~2% per °C due to lower viscosity and higher ionic mobility',
          'It drops to zero at 45 °C'
        ],
        ans: 2,
        exp: 'Higher temperature decreases water viscosity and weakens hydration shells, raising ion mobility (~2% per °C).'
      },
      {
        q: '5. Which conductivity cell constant is best suited for ultrapure / RO water (< 100 µS/cm)?',
        opts: ['K = 0.1 cm⁻¹', 'K = 10 cm⁻¹', 'K = 50 cm⁻¹', 'Any cell without rinsing'],
        ans: 0,
        exp: 'Low-conductivity solutions require closely spaced, large-area electrodes (small K = 0.1 cm⁻¹) to get measurable conductance.'
      },
      {
        q: '6. What does Automatic Temperature Compensation (ATC) actually report?',
        opts: [
          'The temperature of the KCl bottle',
          'The equivalent conductivity normalized to the reference temperature of 25 °C',
          'The boiling point of the dissolved salts',
          'Only the concentration of chloride ions'
        ],
        ans: 1,
        exp: 'ATC divides κ_T by [1 + α(T − 25)] so readings at different temperatures can be fairly compared at 25 °C.'
      },
      {
        q: '7. Why is the conductivity probe rinsed with distilled water between KCl calibration and sample testing?',
        opts: [
          'To cool down the glass beaker',
          'To prevent high-conductivity KCl carryover from contaminating the water sample',
          'To dissolve the platinum electrodes',
          'To increase the cell constant tenfold'
        ],
        ans: 1,
        exp: 'Even trace 0.01 M KCl residue dramatically spikes the conductivity of low-TDS samples like RO or rainwater.'
      },
      {
        q: '8. According to BIS IS 10500:2012, what is the acceptable drinking water limit for TDS?',
        opts: ['≤ 50 mg/L', '≤ 500 mg/L (max permissible 2000 mg/L)', '≤ 5000 mg/L', '≥ 2500 mg/L'],
        ans: 1,
        exp: 'BIS IS 10500 specifies 500 mg/L as the acceptable limit and 2000 mg/L as the permissible limit in the absence of an alternate source.'
      }
    ];
  }

  function buildVivaQuestions() {
    const bank = getVivaBank();
    const form = $('vivaForm');
    form.innerHTML = bank.map((item, qi) =>
      '<div class="viva-q" data-qi="' + qi + '">' +
      '<h4>' + escapeHtml(item.q) + '</h4>' +
      item.opts.map((opt, oi) =>
        '<label class="viva-opt"><input type="radio" name="vq' + qi + '" value="' + oi + '"> <span>' + escapeHtml(opt) + '</span></label>'
      ).join('') +
      '<div class="viva-exp hidden" id="vexp' + qi + '"></div>' +
      '</div>'
    ).join('');
  }

  $('submitVivaBtn').addEventListener('click', () => {
    const bank = getVivaBank();
    let score = 0;
    let unanswered = 0;
    bank.forEach((item, qi) => {
      const chosen = document.querySelector('input[name="vq' + qi + '"]:checked');
      if (!chosen) unanswered++;
    });
    if (unanswered > 0) {
      alert('Please answer all ' + bank.length + ' Viva questions (' + unanswered + ' remaining).');
      return;
    }

    bank.forEach((item, qi) => {
      const chosen = Number(document.querySelector('input[name="vq' + qi + '"]:checked').value);
      const box = $('vexp' + qi);
      box.classList.remove('hidden', 'right', 'wrong');
      if (chosen === item.ans) {
        score++;
        box.classList.add('right');
        box.textContent = 'Correct! ' + item.exp;
      } else {
        box.classList.add('wrong');
        box.textContent = 'Incorrect. Correct answer: "' + item.opts[item.ans] + '". ' + item.exp;
      }
    });

    S.vivaScore = score;
    $('sumViva').textContent = score + ' / ' + bank.length;
    $('vivaResultBox').classList.remove('hidden');
    $('vivaResultBox').innerHTML =
      '<strong>Viva Score: ' + score + ' / ' + bank.length + ' (' + Math.round((score / bank.length) * 100) + '%)</strong> — ' +
      (score >= 6 ? 'Excellent conceptual understanding! Your score has been added to your Lab Report.' : 'Review the explanations above and retry to strengthen your concepts.');
    $('submitVivaBtn').classList.add('hidden');
    $('retryVivaBtn').classList.remove('hidden');
  });

  $('retryVivaBtn').addEventListener('click', () => {
    $('vivaResultBox').classList.add('hidden');
    $('submitVivaBtn').classList.remove('hidden');
    $('retryVivaBtn').classList.add('hidden');
    buildVivaQuestions();
  });

  /* -------------------- Tab Switching & Parameter Listeners -------------------- */
  function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabName));
    $('stepperBar').classList.toggle('hidden', tabName !== 'simulation');
    if (tabName === 'observations') updateCharts();
    if (tabName === 'viva' && !S.vivaUnlocked) {
      $('vivaProgressHint').textContent = S.calibrated
        ? 'Progress: Calibration done ✓ — Now measure at least 1 water sample to unlock.'
        : 'Progress: Start the simulation, calibrate with KCl, and measure 1 water sample.';
    }
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  $('goToSimBtn').addEventListener('click', () => switchTab('simulation'));
  $('startLabFromManualBtn').addEventListener('click', () => switchTab('simulation'));
  $('startLabBottomBtn').addEventListener('click', () => switchTab('simulation'));
  $('goToTheoryBtn').addEventListener('click', () => switchTab('theory'));

  /* -------------------- Interactive ELI5 Ion Pool -------------------- */
  function renderEli5Pool() {
    const salt = Number($('eli5Salt').value);
    const temp = Number($('eli5Temp').value);
    $('eli5SaltLbl').textContent = salt + (salt === 1 ? ' pinch' : ' pinches');
    $('eli5TempLbl').textContent = temp + ' °C' + (temp < 20 ? ' (Cold)' : temp > 35 ? ' (Warm!)' : ' (Room Temp)');

    const estKappa = Math.round((salt === 0 ? 4 : salt * 155) * (1 + 0.02 * (temp - 25)));
    let waterType = 'Tap Water';
    let desc = 'Moderate Stepping Stones';
    if (salt === 0) { waterType = 'Pure / Distilled Water'; desc = 'Almost Empty Pool'; }
    else if (salt <= 1) { waterType = 'RO Drinking Water'; desc = 'Very Few Ions'; }
    else if (salt <= 4) { waterType = 'Tap / River Water'; desc = 'Moderate Stepping Stones'; }
    else if (salt <= 7) { waterType = 'Hard Borewell Water'; desc = 'Crowded Ion Pool'; }
    else { waterType = 'Salty / Brackish Water'; desc = 'Super Busy Ion Highway!'; }

    $('eli5Readout').innerHTML =
      'Estimated Conductivity: <strong>~' + estKappa + ' &micro;S/cm</strong> &bull; Like <strong>' + waterType + '</strong>';
    $('eli5TankLabel').textContent = waterType + ' • ' + desc;

    const dur = Math.max(0.7, 3.6 - (temp - 10) * 0.06).toFixed(2) + 's';
    const count = salt === 0 ? 2 : salt * 4;
    let dotsHtml = '';
    for (let i = 0; i < count; i++) {
      const isPos = i % 2 === 0;
      const left = (8 + ((i * 37) % 84));
      const top = (10 + ((i * 53) % 72));
      const dx = ((i % 2 === 0 ? 1 : -1) * (10 + (i % 16))) + 'px';
      const dy = ((i % 3 === 0 ? -1 : 1) * (8 + (i % 12))) + 'px';
      dotsHtml += '<div class="ion-dot ' + (isPos ? 'pos' : 'neg') + '" style="left:' + left + '%;top:' + top + '%;--dx:' + dx + ';--dy:' + dy + ';--ion-dur:' + dur + '">' + (isPos ? '+' : '−') + '</div>';
    }
    $('eli5Dots').innerHTML = dotsHtml;
  }

  $('eli5Salt').addEventListener('input', renderEli5Pool);
  $('eli5Temp').addEventListener('input', renderEli5Pool);

  // Parameter input listeners
  $('stdSelect').addEventListener('change', () => {
    $('customStdGroup').classList.toggle('hidden', $('stdSelect').value !== 'custom');
    syncVisualBadges();
  });
  $('cellSelect').addEventListener('change', () => {
    $('customCellGroup').classList.toggle('hidden', $('cellSelect').value !== 'custom');
    if (!S.calibrated) S.K = getCell().nominalK;
    syncVisualBadges();
  });
  $('sampleSelect').addEventListener('change', () => {
    const val = $('sampleSelect').value;
    $('customSampleGroup').classList.toggle('hidden', val !== 'custom');
    if (val === 'unknown') S.unknownKappa = Math.round(140 + Math.random() * 1650);
    if (S.started) fillSampleBeaker(getSample().color);
    syncVisualBadges();
  });

  $('tempRange').addEventListener('input', () => {
    $('tempInput').value = $('tempRange').value;
    syncVisualBadges();
  });
  $('tempInput').addEventListener('input', () => {
    $('tempRange').value = clampNum($('tempInput').value, 5, 60, 25);
    syncVisualBadges();
  });

  ['customStdName', 'customStdKappa', 'cellLength', 'cellArea', 'cellDrift',
   'alphaInput', 'atcToggle', 'customSmpName', 'customSmpKappa', 'customSmpColor',
   'tdsFactorInput'].forEach((id) => {
    $(id).addEventListener('input', syncVisualBadges);
    $(id).addEventListener('change', syncVisualBadges);
  });

  // Voice narration toggle & replay
  $('voiceToggleBtn').addEventListener('click', () => {
    S.voiceOn = !S.voiceOn;
    $('voiceToggleBtn').setAttribute('aria-pressed', String(S.voiceOn));
    $('voiceIcon').innerHTML = S.voiceOn ? '&#128266;' : '&#128263;';
    $('voiceLabel').textContent = S.voiceOn ? 'Narration: ON' : 'Narration: OFF';
    if (!S.voiceOn && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  });

  $('replayVoiceBtn').addEventListener('click', () => {
    if (S.lastSpoken) speak(S.lastSpoken);
    else speak($('msg').textContent);
  });

  $('resetAllBtn').addEventListener('click', () => location.reload());

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  /* -------------------- Init -------------------- */
  $('repDate').value = new Date().toISOString().slice(0, 10);
  renderEli5Pool();
  drawProbe(0, 0);
  updateLcdVisuals();
  syncVisualBadges();
  stepIntro();
})();
