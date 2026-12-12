(function (global) {
  'use strict';

  let tempChartInstance = null;
  let sampleChartInstance = null;

  function renderTempChart(canvas, data) {
    if (!canvas) return;
    const { temps, uncomp, comp, sampleLabel } = data;

    if (typeof global.Chart === 'function') {
      if (tempChartInstance) tempChartInstance.destroy();
      tempChartInstance = new global.Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: temps.map((t) => t + ' °C'),
          datasets: [
            {
              label: 'Uncompensated κ_T (µS/cm)',
              data: uncomp,
              borderColor: '#e65100',
              backgroundColor: 'rgba(230, 81, 0, 0.12)',
              borderWidth: 2.5,
              tension: 0.2,
              fill: false
            },
            {
              label: 'ATC Normalized κ_25 (µS/cm)',
              data: comp,
              borderColor: '#0f4c5c',
              backgroundColor: 'rgba(15, 76, 92, 0.12)',
              borderWidth: 2.5,
              borderDash: [6, 4],
              tension: 0,
              fill: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          plugins: {
            title: { display: true, text: sampleLabel + ' — Temperature Effect' },
            legend: { position: 'bottom' }
          },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: 'Conductivity (µS/cm)' } },
            x: { title: { display: true, text: 'Bath Temperature (°C)' } }
          }
        }
      });
      return;
    }

    drawLineFallback(canvas, temps, uncomp, comp, sampleLabel);
  }

  function renderSampleChart(canvas, rows) {
    if (!canvas) return;
    const labels = rows.length ? rows.map((r) => r.shortLabel) : ['No runs yet'];
    const k25Vals = rows.length ? rows.map((r) => Number(r.k25.toFixed(1))) : [0];
    const tdsVals = rows.length ? rows.map((r) => Number(r.tds.toFixed(1))) : [0];

    if (typeof global.Chart === 'function') {
      if (sampleChartInstance) sampleChartInstance.destroy();
      sampleChartInstance = new global.Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'κ_25 (µS/cm)',
              data: k25Vals,
              backgroundColor: 'rgba(15, 76, 92, 0.85)',
              borderRadius: 4
            },
            {
              label: 'Estimated TDS (mg/L)',
              data: tdsVals,
              backgroundColor: 'rgba(242, 169, 0, 0.88)',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          plugins: {
            legend: { position: 'bottom' },
            title: { display: true, text: 'Measured Samples vs. TDS' }
          },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: 'Value (µS/cm or mg/L)' } }
          }
        }
      });
      return;
    }

    drawBarFallback(canvas, labels, k25Vals, tdsVals);
  }

  /* ---------- Built-in Canvas fallbacks if offline without Chart.js ---------- */
  function drawLineFallback(canvas, temps, uncomp, comp, title) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const pad = { l: 58, r: 20, t: 34, b: 44 };
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);

    const maxVal = Math.max(10, ...uncomp, ...comp) * 1.15;
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    ctx.fillStyle = '#0a3440';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title + ' — Temperature Curve', w / 2, 18);

    drawAxes(ctx, pad, pw, ph, maxVal, temps.map((t) => t + '°C'));

    const plotSeries = (arr, color, dashed) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      if (dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = pad.l + (i / Math.max(1, arr.length - 1)) * pw;
        const y = pad.t + ph - (v / maxVal) * ph;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };

    plotSeries(uncomp, '#e65100', false);
    plotSeries(comp, '#0f4c5c', true);

    ctx.font = '11px Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e65100';
    ctx.fillRect(pad.l, h - 16, 14, 3);
    ctx.fillText('Uncompensated κ_T', pad.l + 18, h - 11);
    ctx.fillStyle = '#0f4c5c';
    ctx.fillRect(pad.l + 150, h - 16, 14, 3);
    ctx.fillText('ATC κ_25', pad.l + 168, h - 11);
  }

  function drawBarFallback(canvas, labels, k25Vals, tdsVals) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const pad = { l: 58, r: 20, t: 34, b: 48 };
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);

    const maxVal = Math.max(10, ...k25Vals, ...tdsVals) * 1.15;
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    ctx.fillStyle = '#0a3440';
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Measured Samples: κ_25 & TDS', w / 2, 18);

    drawAxes(ctx, pad, pw, ph, maxVal, labels, true);

    const groupW = pw / Math.max(1, labels.length);
    const barW = Math.min(24, groupW * 0.34);

    labels.forEach((_, i) => {
      const cx = pad.l + groupW * (i + 0.5);
      const h1 = (k25Vals[i] / maxVal) * ph;
      const h2 = (tdsVals[i] / maxVal) * ph;

      ctx.fillStyle = '#0f4c5c';
      ctx.fillRect(cx - barW - 2, pad.t + ph - h1, barW, h1);
      ctx.fillStyle = '#f2a900';
      ctx.fillRect(cx + 2, pad.t + ph - h2, barW, h2);
    });

    ctx.font = '11px Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f4c5c';
    ctx.fillRect(pad.l, h - 15, 10, 10);
    ctx.fillStyle = '#1a272d';
    ctx.fillText('κ_25 (µS/cm)', pad.l + 14, h - 6);
    ctx.fillStyle = '#f2a900';
    ctx.fillRect(pad.l + 115, h - 15, 10, 10);
    ctx.fillStyle = '#1a272d';
    ctx.fillText('TDS (mg/L)', pad.l + 129, h - 6);
  }

  function drawAxes(ctx, pad, pw, ph, maxVal, xLabels, centeredBars = false) {
    ctx.strokeStyle = '#cfd8dc';
    ctx.fillStyle = '#586a73';
    ctx.font = '10px Segoe UI, sans-serif';
    ctx.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ph * i) / 4;
      const val = Math.round(maxVal * (1 - i / 4));
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(pad.l + pw, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(String(val), pad.l - 6, y + 3);
    }

    ctx.strokeStyle = '#455a64';
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, pad.t + ph);
    ctx.lineTo(pad.l + pw, pad.t + ph);
    ctx.stroke();

    ctx.textAlign = 'center';
    xLabels.forEach((lbl, i) => {
      const x = centeredBars
        ? pad.l + (pw / Math.max(1, xLabels.length)) * (i + 0.5)
        : (xLabels.length === 1 ? pad.l + pw / 2 : pad.l + (i / (xLabels.length - 1 || 1)) * pw);
      const short = lbl.length > 10 ? lbl.slice(0, 9) + '…' : lbl;
      ctx.fillText(short, x, pad.t + ph + 14);
    });
  }

  global.VLabCharts = { renderTempChart, renderSampleChart };
})(window);
