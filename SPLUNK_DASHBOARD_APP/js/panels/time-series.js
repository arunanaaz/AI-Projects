/* ============================================================
   time-series.js — Error rate & response time line charts
   Uses Chart.js. Two stacked line charts sharing a rolling
   time window driven by snapshot history buffers.
   ============================================================ */

(function (global) {
  "use strict";

  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function baseOptions(yLabel, suggestedMax) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      interaction: { intersect: false, mode: "index" },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#13131b",
          borderColor: css("--border"),
          borderWidth: 1,
          titleColor: css("--text-muted"),
          bodyColor: css("--text"),
          titleFont: { family: "Consolas, monospace", size: 10 },
          bodyFont: { family: "Consolas, monospace", size: 12 },
        },
      },
      scales: {
        x: {
          grid: { color: css("--grid-line"), drawBorder: false },
          ticks: { color: css("--text-faint"), font: { size: 9, family: "Consolas, monospace" }, maxRotation: 0, autoSkipPadding: 16 },
        },
        y: {
          beginAtZero: true,
          suggestedMax,
          grid: { color: css("--grid-line"), drawBorder: false },
          ticks: { color: css("--text-faint"), font: { size: 10, family: "Consolas, monospace" } },
          title: { display: true, text: yLabel, color: css("--text-faint"), font: { size: 10 } },
        },
      },
    };
  }

  function makeChart(canvas, color, yLabel, suggestedMax) {
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 150);
    grad.addColorStop(0, hexToRgba(color, 0.35));
    grad.addColorStop(1, hexToRgba(color, 0.0));

    return new Chart(ctx, {
      type: "line",
      data: {
        labels: [],
        datasets: [{
          data: [],
          borderColor: color,
          backgroundColor: grad,
          borderWidth: 2,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: color,
        }],
      },
      options: baseOptions(yLabel, suggestedMax),
    });
  }

  class TimeSeriesPanel {
    constructor(mountEl) {
      this.el = mountEl;
      this._build();
    }

    _build() {
      this.el.innerHTML = `
        <div class="chart-stack">
          <div class="chart-block">
            <div class="chart-block__head">
              <span class="chart-block__title">Error Rate</span>
              <span class="chart-block__stat" data-err-stat>--</span>
            </div>
            <div class="chart-canvas-wrap"><canvas data-err></canvas></div>
          </div>
          <div class="chart-block">
            <div class="chart-block__head">
              <span class="chart-block__title">Response Time (p95)</span>
              <span class="chart-block__stat" data-rt-stat>--</span>
            </div>
            <div class="chart-canvas-wrap"><canvas data-rt></canvas></div>
          </div>
        </div>
      `;
      this.errChart = makeChart(this.el.querySelector("[data-err]"), css("--crit"), "%", 15);
      this.rtChart = makeChart(this.el.querySelector("[data-rt]"), css("--accent"), "ms", 1000);
    }

    update(snap) {
      const labels = makeTimeLabels(snap.metrics.errorRate.history.length, snap.ts);

      const err = snap.metrics.errorRate;
      this.errChart.data.labels = labels;
      this.errChart.data.datasets[0].data = err.history;
      this.errChart.update("none");
      this.el.querySelector("[data-err-stat]").innerHTML =
        `now <b class="t-crit">${err.value}${err.unit}</b> &nbsp; avg ${avg(err.history).toFixed(1)}%`;

      const rt = snap.metrics.responseTime;
      this.rtChart.data.labels = labels;
      this.rtChart.data.datasets[0].data = rt.history;
      this.rtChart.update("none");
      this.el.querySelector("[data-rt-stat]").innerHTML =
        `now <b class="t-accent">${rt.value}${rt.unit}</b> &nbsp; peak ${Math.round(Math.max(...rt.history))}ms`;
    }
  }

  // build N rolling labels ending at snapshot time, ~ interval spacing
  function makeTimeLabels(n, endTs) {
    const out = [];
    const step = 5000; // matches default poll interval
    for (let i = n - 1; i >= 0; i--) {
      const t = new Date(endTs.getTime() - i * step);
      out.push(t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }
    return out;
  }

  function avg(a) { return a.reduce((s, v) => s + v, 0) / a.length; }
  function hexToRgba(hex, a) {
    hex = hex.replace("#", "");
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }

  global.TimeSeriesPanel = TimeSeriesPanel;
})(window);
