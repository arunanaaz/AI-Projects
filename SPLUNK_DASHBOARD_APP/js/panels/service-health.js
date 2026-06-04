/* ============================================================
   service-health.js — Per-service status grid
   Lists each service with a status dot, error rate, latency,
   and uptime. Sorted so unhealthy services float to the top.
   ============================================================ */

(function (global) {
  "use strict";

  const STATUS_RANK = { crit: 0, warn: 1, ok: 2 };

  class ServiceHealth {
    constructor(mountEl, countEl) {
      this.el = mountEl;
      this.countEl = countEl;
    }

    update(snap) {
      const services = [...snap.services].sort(
        (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.errorRate - a.errorRate
      );

      const crit = services.filter((s) => s.status === "crit").length;
      const warn = services.filter((s) => s.status === "warn").length;
      const ok = services.filter((s) => s.status === "ok").length;

      if (this.countEl) {
        this.countEl.innerHTML =
          `<span class="badge badge--crit">${crit} crit</span>` +
          `<span class="badge badge--warn">${warn} warn</span>` +
          `<span class="badge badge--ok">${ok} ok</span>`;
      }

      this.el.innerHTML = `<div class="svc-list">${services.map(rowHtml).join("")}</div>`;
    }
  }

  function rowHtml(s) {
    const cls = s.status === "ok" ? "" : `svc--${s.status}`;
    return `
      <div class="svc ${cls}">
        <span class="dot dot--${s.status}"></span>
        <div class="svc__name">${s.name}<small>${s.host}</small></div>
        <div class="svc__metric">err <b class="${errClass(s.status)}">${s.errorRate}%</b></div>
        <div class="svc__metric">p95 <b>${s.latency}ms</b></div>
        <div class="svc__metric">up <b>${s.uptime}%</b></div>
      </div>
    `;
  }

  function errClass(status) {
    return status === "crit" ? "t-crit" : status === "warn" ? "t-warn" : "t-ok";
  }

  global.ServiceHealth = ServiceHealth;
})(window);
