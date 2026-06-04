/* ============================================================
   alert-panel.js — Active alerts
   Renders alerts produced by the data source's rule engine,
   sorted critical-first. Shows a header count summary and an
   empty "all clear" state when nothing is firing.
   ============================================================ */

(function (global) {
  "use strict";

  class AlertPanel {
    constructor(mountEl, countEl) {
      this.el = mountEl;
      this.countEl = countEl;
    }

    update(snap) {
      const alerts = snap.alerts || [];
      const crit = alerts.filter((a) => a.severity === "crit").length;
      const warn = alerts.filter((a) => a.severity === "warn").length;

      if (this.countEl) {
        this.countEl.innerHTML = alerts.length
          ? `<span class="badge badge--crit">${crit}</span><span class="badge badge--warn">${warn}</span>`
          : `<span class="badge badge--ok">all clear</span>`;
      }

      if (!alerts.length) {
        this.el.innerHTML = `<div class="empty-state">✓ No active alerts — all systems nominal</div>`;
        return;
      }

      this.el.innerHTML = `<div class="alert-list">${alerts.map(alertHtml).join("")}</div>`;
    }
  }

  function alertHtml(a) {
    const icon = a.severity === "crit" ? "⛔" : a.severity === "warn" ? "⚠" : "ℹ";
    return `
      <div class="alert alert--${a.severity}">
        <span class="alert__bar"></span>
        <div class="alert__main">
          <div class="alert__title">
            <span class="${sevClass(a.severity)}">${icon} ${a.title}</span>
            <span class="badge badge--${a.severity}">${a.severity}</span>
          </div>
          <div class="alert__desc">${a.desc}</div>
        </div>
        <div class="alert__side">
          <span class="alert__time">${ago(a.since)}</span>
          <span class="alert__src">${a.source}</span>
        </div>
      </div>
    `;
  }

  function sevClass(s) {
    return s === "crit" ? "t-crit" : s === "warn" ? "t-warn" : "t-info";
  }

  function ago(since) {
    const secs = Math.floor((Date.now() - new Date(since).getTime()) / 1000);
    if (secs < 60) return `${secs}s ago`;
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  }

  global.AlertPanel = AlertPanel;
})(window);
