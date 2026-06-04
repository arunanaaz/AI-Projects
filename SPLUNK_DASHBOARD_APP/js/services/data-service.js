/* ============================================================
   data-service.js — Polling engine + pub/sub
   Panels subscribe(); the service polls the data source on an
   interval and broadcasts each snapshot. Swap MockData.snapshot
   for a real fetch() to go live without touching panels.
   ============================================================ */

(function (global) {
  "use strict";

  class DataService {
    constructor(opts = {}) {
      this.intervalMs = opts.intervalMs || 5000;
      this.source = opts.source || (() => global.MockData.snapshot());
      this._subs = [];
      this._timer = null;
      this._paused = false;
      this.lastSnapshot = null;
    }

    subscribe(fn) {
      this._subs.push(fn);
      // immediately hand the latest snapshot to a late subscriber
      if (this.lastSnapshot) fn(this.lastSnapshot);
      return () => {
        this._subs = this._subs.filter((s) => s !== fn);
      };
    }

    _broadcast(snap) {
      this.lastSnapshot = snap;
      this._subs.forEach((fn) => {
        try { fn(snap); } catch (e) { console.error("panel error", e); }
      });
    }

    async _tick() {
      if (this._paused) return;
      try {
        const snap = await this.source();
        this._broadcast(snap);
      } catch (e) {
        console.error("DataService source error", e);
      }
    }

    start() {
      this._tick();                       // immediate first paint
      this._timer = setInterval(() => this._tick(), this.intervalMs);
      return this;
    }

    stop() { clearInterval(this._timer); this._timer = null; }
    pause() { this._paused = true; }
    resume() { this._paused = false; }
    togglePause() { this._paused = !this._paused; return this._paused; }
    get isPaused() { return this._paused; }
  }

  global.DataService = DataService;
})(window);
