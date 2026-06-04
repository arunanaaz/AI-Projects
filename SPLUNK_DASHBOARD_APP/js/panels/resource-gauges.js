/* ============================================================
   resource-gauges.js — CPU & Memory doughnut gauges + log volume
   Two half-doughnut gauges (Chart.js) plus a compact log-volume
   bar chart underneath.
   ============================================================ */

(function (global) {
  "use strict";

  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function gaugeColor(pct) {
    if (pct > 90) return css("--crit");
    if (pct > 80) return css("--warn");
    return css("--ok");
  }

  function makeGauge(canvas) {
    return new Chart(canvas.getContext("2d"), {
      type: "doughnut",
      data: {
        datasets: [{
          data: [0, 100],
          backgroundColor: [css("--ok"), css("--bg-elevated")],
          borderWidth: 0,
          circumference: 270,
          rotation: 225,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "72%",
        animation: { duration: 400 },
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
      },
    });
  }

  function makeLogVolChart(canvas) {
    return new Chart(canvas.getContext("2d"), {
      type: "bar",
      data: {
        labels: [],
        datasets: [{
          data: [],
          backgroundColor: css("--accent"),
          borderRadius: 1,
          barPercentage: 0.9,
          categoryPercentage: 0.95,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        plugins: { legend: { display: false },
          tooltip: {
            backgroundColor: "#13131b", borderColor: css("--border"), borderWidth: 1,
            titleColor: css("--text-muted"), bodyColor: css("--text"),
            bodyFont: { family: "Consolas, monospace", size: 11 },
          },
        },
        scales: {
          x: { display: false, grid: { display: false } },
          y: { beginAtZero: true, grid: { color: css("--grid-line"), drawBorder: false },
               ticks: { color: css("--text-faint"), font: { size: 9, family: "Consolas, monospace" }, maxTicksLimit: 4 } },
        },
      },
    });
  }

  class ResourceGauges {
    constructor(mountEl) {
      this.el = mountEl;
      this._build();
    }

    _build() {
      this.el.innerHTML = `
        <div class="gauge-grid">
          <div class="gauge">
            <div class="gauge__canvas-wrap">
              <canvas data-cpu></canvas>
              <div class="gauge__center">
                <span class="gauge__pct" data-cpu-pct>--</span>
              </div>
            </div>
            <div class="gauge__name">CPU</div>
            <div class="gauge__detail" data-cpu-detail>--</div>
          </div>
          <div class="gauge">
            <div class="gauge__canvas-wrap">
              <canvas data-mem></canvas>
              <div class="gauge__center">
                <span class="gauge__pct" data-mem-pct>--</span>
              </div>
            </div>
            <div class="gauge__name">Memory</div>
            <div class="gauge__detail" data-mem-detail>--</div>
          </div>
        </div>
        <div class="logvol-mini">
          <div class="chart-block__head">
            <span class="chart-block__title">Log Volume</span>
            <span class="chart-block__stat" data-logvol-stat>--</span>
          </div>
          <div class="chart-canvas-wrap"><canvas data-logvol></canvas></div>
        </div>
      `;
      this.cpuGauge = makeGauge(this.el.querySelector("[data-cpu]"));
      this.memGauge = makeGauge(this.el.querySelector("[data-mem]"));
      this.logVol = makeLogVolChart(this.el.querySelector("[data-logvol]"));
    }

    _setGauge(chart, pctEl, detailEl, value, totalLabel) {
      const color = gaugeColor(value);
      chart.data.datasets[0].data = [value, 100 - value];
      chart.data.datasets[0].backgroundColor = [color, css("--bg-elevated")];
      chart.update("none");
      pctEl.textContent = `${value}%`;
      pctEl.style.color = color;
      detailEl.textContent = totalLabel;
    }

    update(snap) {
      const cpu = snap.metrics.cpu.value;
      const mem = snap.metrics.mem.value;
      this._setGauge(this.cpuGauge, this.el.querySelector("[data-cpu-pct]"),
        this.el.querySelector("[data-cpu-detail]"), cpu, `${(cpu * 0.32).toFixed(1)} / 32 cores`);
      this._setGauge(this.memGauge, this.el.querySelector("[data-mem-pct]"),
        this.el.querySelector("[data-mem-detail]"), mem, `${(mem * 0.64).toFixed(1)} / 64 GB`);

      const lv = snap.metrics.logRate;
      const labels = lv.history.map((_, i) => i);
      this.logVol.data.labels = labels;
      this.logVol.data.datasets[0].data = lv.history;
      this.logVol.update("none");
      this.el.querySelector("[data-logvol-stat]").innerHTML =
        `<b class="t-accent">${lv.value}</b>${lv.unit}`;
    }
  }

  global.ResourceGauges = ResourceGauges;
})(window);
