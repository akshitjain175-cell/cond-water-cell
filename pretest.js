/* Pretest (10 theory questions) that gates the Simulation, plus back button on the report panel */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PASS_MIN = 7;   // "more than 6 out of 10"
  const BANK = [
    { q: '1. Which factors decide the conductivity of an aqueous solution?', opts: ['Only its colour', 'The ions present, their concentration, mobility and temperature', 'Only its volume', 'Only the pressure of the air above it'], ans: 1, exp: 'Conductivity depends on the number of ions, how fast they move, and the temperature.' },
    { q: '2. Which unit is normally used to report the conductivity of water?', opts: ['µS/cm', 'mg/L', 'NTU', 'pH units'], ans: 0, exp: 'Conductivity is reported in microsiemens (or micromho) per centimetre.' },
    { q: '3. The cell constant of a conductivity cell is defined as:', opts: ['A / l', 'l / A', 'l × A', 'l + A'], ans: 1, exp: 'C = l / A, the electrode spacing divided by the electrode area, in cm⁻¹.' },
    { q: '4. Why is a standard KCl solution used in this experiment?', opts: ['To colour the sample', 'Its conductivity at 25 °C is accurately known, so the cell constant can be found', 'To remove ions from the cell', 'To cool the bath'], ans: 1, exp: 'Comparing the reading with the known value of KCl calibrates the cell.' },
    { q: '5. When the temperature of a water sample rises, its conductivity:', opts: ['Decreases', 'Stays exactly the same', 'Increases by roughly 2 % per °C', 'Becomes zero'], ans: 2, exp: 'Warmer water lets ions move faster. The manual uses 1.91 % per °C.' },
    { q: '6. Distilled water has a very low conductivity because:', opts: ['It contains very few dissolved ions', 'It is always cold', 'It contains a lot of salt', 'It is a metal'], ans: 0, exp: 'Pure water has almost no ions to carry current.' },
    { q: '7. How are conductance G and resistance R related?', opts: ['G = R', 'G = 1 / R', 'G = R²', 'G = R + 1'], ans: 1, exp: 'Conductance is the reciprocal of resistance.' },
    { q: '8. A cell with a high cell constant (K = 10) is best suited for:', opts: ['Very pure water', 'Highly conductive samples such as seawater or effluent', 'Measuring pH', 'Measuring turbidity'], ans: 1, exp: 'A high cell constant keeps the measured resistance in range for strongly conducting samples.' },
    { q: '9. Which of these water samples would normally show the highest conductivity?', opts: ['Distilled water', 'Rainwater', 'Brackish water', 'Reverse-osmosis (RO) water'], ans: 2, exp: 'Brackish water carries many dissolved salts, so it has far more ions than the others.' },
    { q: '10. What does Automatic Temperature Compensation (ATC) do?', opts: ['It heats the sample to 25 °C', 'It converts the reading to its equivalent value at 25 °C', 'It changes the cell constant', 'It switches the meter off when the sample is warm'], ans: 1, exp: 'ATC divides the reading by [1 + α (t − 25)] so results at different temperatures can be compared.' }
  ];
  const form = $('pretestForm');
  if (!form) return;
  let passed = false;
  try { passed = sessionStorage.getItem('condPretestPassed') === '1'; } catch (e) { /* storage unavailable */ }

  function lockUI() {
    const b = $('simLockBadge');
    if (b) { b.innerHTML = passed ? '&#10003;' : '&#128274;'; b.style.background = passed ? '#2e7d32' : '#555'; }
    const g = $('goSimFromPretestBtn');
    if (g) g.classList.toggle('hidden', !passed);
  }
  function showGate(msg) { const g = $('pretestGate'); if (g) { g.textContent = msg; g.classList.remove('hidden'); } }
  function build() {
    form.innerHTML = BANK.map((it, qi) => '<div class="viva-q"><h4>' + it.q + '</h4>' +
      it.opts.map((o, oi) => '<label class="viva-opt"><input type="radio" name="pq' + qi + '" value="' + oi + '"> <span>' + o + '</span></label>').join('') +
      '<div class="viva-exp hidden" id="pexp' + qi + '"></div></div>').join('');
  }
  build(); lockUI();

  /* Gate: block every route into the Simulation until the pretest is passed (capture phase runs before script.js) */
  document.addEventListener('click', (e) => {
    if (passed) return;
    //return;
    const t = e.target.closest && e.target.closest('.tab-btn[data-tab="simulation"], #goToSimBtn, #startLabFromManualBtn, #startLabBottomBtn');
    if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    document.querySelector('.tab-btn[data-tab="pretest"]').click();
    showGate('The Simulation is locked. Score more than 6 out of 10 in this Pretest (at least 7) to unlock it.');
  }, true);

  $('submitPretestBtn').addEventListener('click', () => {
    let score = 0, left = 0;
    BANK.forEach((it, qi) => { if (!document.querySelector('input[name="pq' + qi + '"]:checked')) left++; });
    if (left) { alert('Please answer all ' + BANK.length + ' questions (' + left + ' remaining).'); return; }
    BANK.forEach((it, qi) => {
      const c = Number(document.querySelector('input[name="pq' + qi + '"]:checked').value), box = $('pexp' + qi);
      box.classList.remove('hidden', 'right', 'wrong');
      if (c === it.ans) { score++; box.classList.add('right'); box.textContent = 'Correct! ' + it.exp; }
      else { box.classList.add('wrong'); box.textContent = 'Incorrect. Correct answer: "' + it.opts[it.ans] + '". ' + it.exp; }
    });
    const ok = score >= PASS_MIN, r = $('pretestResult');
    r.classList.remove('hidden');
    r.innerHTML = '<strong>Pretest score: ' + score + ' / ' + BANK.length + '</strong> ' + (ok
      ? '&mdash; Passed! The Simulation is now unlocked. Read the Procedure, then start the experiment.'
      : '&mdash; You need more than 6 (at least 7) to unlock the Simulation. Revisit the Theory tab and retry.');
    if (ok) { passed = true; try { sessionStorage.setItem('condPretestPassed', '1'); } catch (e) { /* ignore */ } const g = $('pretestGate'); if (g) g.classList.add('hidden'); }
    lockUI();
    $('submitPretestBtn').classList.add('hidden'); $('retryPretestBtn').classList.remove('hidden');
  });
  $('retryPretestBtn').addEventListener('click', () => {
    $('pretestResult').classList.add('hidden'); $('submitPretestBtn').classList.remove('hidden'); $('retryPretestBtn').classList.add('hidden'); build();
  });
  const go = $('goSimFromPretestBtn');
  if (go) go.addEventListener('click', () => document.querySelector('.tab-btn[data-tab="simulation"]').click());
  const back = $('backToSimBtn');
  if (back) back.addEventListener('click', () => document.querySelector('.tab-btn[data-tab="simulation"]').click());
})();
