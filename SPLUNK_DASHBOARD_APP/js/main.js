/* ============================================================
   main.js — Bootstrap
   Wires every panel to a single DataService poll loop, handles
   the top-bar clock, live/pause control, and last-updated stamp.
   ============================================================ */

(function () {
  "use strict";

  const REFRESH_MS = 5000;

  document.addEventListener("DOMContentLoaded", () => {
    // --- instantiate panels ---
    const kpiBar = new KpiBar(document.getElementById("kpi-bar"));
    const timeSeries = new TimeSeriesPanel(document.getElementById("timeseries"));
    const gauges = new ResourceGauges(document.getElementById("resources"));
    const health = new ServiceHealth(
      document.getElementById("service-health"),
      document.getElementById("health-counts")
    );
    const alerts = new AlertPanel(
      document.getElementById("alerts"),
      document.getElementById("alert-counts")
    );
    const logs = new LogTable(document.getElementById("logs"));

    // --- data service ---
    const svc = new DataService({ intervalMs: REFRESH_MS });

    svc.subscribe((snap) => {
      kpiBar.update(snap);
      timeSeries.update(snap);
      gauges.update(snap);
      health.update(snap);
      alerts.update(snap);
      logs.update(snap);
      stampUpdated(snap.ts);
    });

    svc.start();

    // --- top bar: clock ---
    const clockEl = document.getElementById("clock");
    const tickClock = () => {
      clockEl.textContent = new Date().toLocaleTimeString([], {
        hour: "2-digit", minute: "2-digit", second: "2-digit",
      });
    };
    tickClock();
    setInterval(tickClock, 1000);

    // --- top bar: pause / live control ---
    const liveBtn = document.getElementById("live-toggle");
    liveBtn.addEventListener("click", () => {
      const paused = svc.togglePause();
      liveBtn.innerHTML = paused
        ? `<span class="dot dot--warn"></span> PAUSED`
        : `<span class="dot dot--ok blink"></span> LIVE`;
      liveBtn.classList.toggle("paused", paused);
    });

    function stampUpdated(ts) {
      document.getElementById("last-updated").textContent =
        "updated " + new Date(ts).toLocaleTimeString([], {
          hour: "2-digit", minute: "2-digit", second: "2-digit",
        });
    }
  });
})();
