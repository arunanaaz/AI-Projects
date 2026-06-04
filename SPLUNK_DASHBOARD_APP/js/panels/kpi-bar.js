/* ============================================================
   kpi-bar.js — Top summary KPI tiles
   Renders six metrics: error rate, response time, CPU, memory,
   failed logins, unhealthy services. Each tile carries a status
   color, a trend arrow vs. previous tick, and a tiny sparkline.
   ============================================================ */

(function (global) {
  "use strict";

  // tile definitions: key -> how to read & threshold it
  const TILES = [
    {
      key: "errorRate", label: "Error Rate", spark: true,
      thresh: (v) => (v > 14 ? "crit" : v > 8 ? "warn" : "ok"),
      higherBad: true,
    },
    {
      key: "responseTime", label: "Response Time (p95)", spark: true,
      thresh: (v) => (v > 1200 ? "crit" : v > 800 ? "warn" : "ok"),
      higherBad: true,
    },
    {
      key: "cpu", label: "CPU Usage", spark: false,
      thresh: (v) => (v > 93 ? "crit" : v > 85 ? "warn" : "ok"),
      higherBad: true,
    },
    {
      key: "mem", label: "Memory Usage", spark: false,
      thresh: (v) => (v > 94 ? "crit" : v > 88 ? "warn" : "ok"),
      higherBad: true,
    },
    {
      key: "failedLogins", label: "Failed Logins", spark: false,
      thresh: (v) => (v > 60 ? "crit" : v > 30 ? "warn" : "ok"),
      higherBad: true,
    },
    {
      key: "unhealthy", label: "Unhealthy Services", spark: false,
      thresh: (v) => (v > 2 ? "crit" : v > 0 ? "warn" : "ok"),
      higherBad: true,
    },
  ];

  class KpiBar {
    constructor(mountEl) {
      this.el = mountEl;
      this.prev = {};
      this.sparks = {};
      this._build();
    }

    _build() {
      this.el.innerHTML = "";
      const grid = document.createElement("div");
      grid.className = "kpi-grid";
      this.tiles = {};

      TILES.forEach((t) => {
        const tile = document.createElement("div");
        tile.className = "kpi";
        tile.innerHTML = `
          <div class="kpi__label">${t.label}</div>
          <div class="kpi__value" data-val>--</div>
          <div class="kpi__foot">
            <span class="kpi__trend" data-trend></span>
            <span data-sub class="t-muted"></span>
          </div>
          ${t.spark ? '<canvas class="kpi__spark" width="128" height="52"></canvas>' : ""}
        `;
        grid.appendChild(tile);
        this.tiles[t.key] = tile;
        if (t.spark) this.sparks[t.key] = tile.querySelector("canvas");
      });

      this.el.appendChild(grid);
    }

    update(snap) {
      const m = snap.metrics;
      TILES.forEach((t) => {
        const metric = m[t.key];
        if (!metric) return;
        const tile = this.tiles[t.key];
        const status = t.thresh(metric.value);

        tile.className = `kpi kpi--${status}`;

        const valEl = tile.querySelector("[data-val]");
        valEl.innerHTML = `${formatVal(metric.value)}<span class="unit">${metric.unit}</span>`;

        // trend vs previous tick
        const prev = this.prev[t.key];
        const trendEl = tile.querySelector("[data-trend]");
        if (prev != null && metric.value !== prev) {
          const up = metric.value > prev;
          const delta = Math.abs(metric.value - prev);
          const goodBad = t.higherBad ? (up ? "bad" : "good") : (up ? "good" : "bad");
          trendEl.className = `kpi__trend ${up ? "up" : "down"} ${goodBad}`;
          trendEl.textContent = `${up ? "▲" : "▼"} ${formatVal(delta)}`;
        } else {
          trendEl.className = "kpi__trend";
          trendEl.textContent = "—";
        }
        this.prev[t.key] = metric.value;

        // sub label
        const subEl = tile.querySelector("[data-sub]");
        subEl.textContent = subLabel(t.key, status);

        // sparkline
        if (this.sparks[t.key] && metric.history) {
          drawSparkline(this.sparks[t.key], metric.history, statusColor(status));
        }
      });
    }
  }

  function formatVal(v) {
    if (v >= 1000) return v.toLocaleString();
    if (Number.isInteger(v)) return String(v);
    return v.toFixed(1);
  }

  function subLabel(key, status) {
    if (status === "ok") return "within range";
    if (status === "warn") return "approaching limit";
    return "threshold breached";
  }

  function statusColor(status) {
    return getComputedStyle(document.documentElement)
      .getPropertyValue(status === "crit" ? "--crit" : status === "warn" ? "--warn" : "--ok")
      .trim();
  }

  function drawSparkline(canvas, data, color) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height, pad = 3;
    ctx.clearRect(0, 0, w, h);
    const min = Math.min(...data), max = Math.max(...data);
    const range = max - min || 1;
    const x = (i) => pad + (i / (data.length - 1)) * (w - pad * 2);
    const y = (v) => h - pad - ((v - min) / range) * (h - pad * 2);

    // area fill
    ctx.beginPath();
    ctx.moveTo(x(0), h);
    data.forEach((v, i) => ctx.lineTo(x(i), y(v)));
    ctx.lineTo(x(data.length - 1), h);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(color, 0.12);
    ctx.fill();

    // line
    ctx.beginPath();
    data.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function hexToRgba(hex, a) {
    hex = hex.replace("#", "");
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }

  global.KpiBar = KpiBar;
})(window);
