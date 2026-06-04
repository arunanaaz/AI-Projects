/* ============================================================
   log-table.js — Live log stream
   Accumulates log batches into a rolling buffer (cap 500),
   color-codes by severity, supports text filter + level filter,
   and auto-scrolls to newest unless the user opts out.
   ============================================================ */

(function (global) {
  "use strict";

  const MAX_ROWS = 500;

  class LogTable {
    constructor(mountEl, opts = {}) {
      this.el = mountEl;
      this.countEl = opts.countEl;
      this.buffer = [];
      this.levelFilter = "ALL";
      this.textFilter = "";
      this.autoScroll = true;
      this._build();
    }

    _build() {
      this.el.innerHTML = `
        <div class="log-toolbar">
          <input type="text" data-search placeholder="filter message / service / host…" />
          <div class="seg" data-levels>
            <button data-lvl="ALL" class="active">All</button>
            <button data-lvl="ERROR">Error</button>
            <button data-lvl="WARN">Warn</button>
            <button data-lvl="INFO">Info</button>
            <button data-lvl="DEBUG">Debug</button>
          </div>
          <button class="toggle-btn active" data-autoscroll>● Auto-scroll</button>
          <span class="log-count" data-count></span>
        </div>
        <div class="log-table-wrap" data-scroll>
          <table class="logs">
            <thead>
              <tr>
                <th style="width:90px">Time</th>
                <th style="width:64px">Level</th>
                <th style="width:130px">Service</th>
                <th style="width:80px">Host</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody data-body></tbody>
          </table>
        </div>
      `;

      this.body = this.el.querySelector("[data-body]");
      this.scrollWrap = this.el.querySelector("[data-scroll]");
      this.countLabel = this.el.querySelector("[data-count]");

      // text filter
      this.el.querySelector("[data-search]").addEventListener("input", (e) => {
        this.textFilter = e.target.value.toLowerCase();
        this._render();
      });

      // level segmented control
      this.el.querySelector("[data-levels]").addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        this.el.querySelectorAll("[data-levels] button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.levelFilter = btn.dataset.lvl;
        this._render();
      });

      // auto-scroll toggle
      const asBtn = this.el.querySelector("[data-autoscroll]");
      asBtn.addEventListener("click", () => {
        this.autoScroll = !this.autoScroll;
        asBtn.classList.toggle("active", this.autoScroll);
        asBtn.textContent = `${this.autoScroll ? "●" : "○"} Auto-scroll`;
        if (this.autoScroll) this._scrollToBottom();
      });

      // turn auto-scroll off if the *user* scrolls up manually.
      // ignore scroll events we trigger ourselves (programmatic pin-to-bottom).
      this.scrollWrap.addEventListener("scroll", () => {
        if (this._programmaticScroll) return;
        const atBottom = this.scrollWrap.scrollHeight - this.scrollWrap.scrollTop - this.scrollWrap.clientHeight < 30;
        if (!atBottom && this.autoScroll) {
          this.autoScroll = false;
          asBtn.classList.remove("active");
          asBtn.textContent = "○ Auto-scroll";
        }
      });
    }

    update(snap) {
      if (snap.logBatch && snap.logBatch.length) {
        // newest first internally; we render chronologically
        this.buffer.push(...snap.logBatch);
        if (this.buffer.length > MAX_ROWS) {
          this.buffer.splice(0, this.buffer.length - MAX_ROWS);
        }
        this._lastBatchIds = new Set(snap.logBatch.map((l) => l.id));
      }
      this._render();
    }

    _filtered() {
      return this.buffer.filter((l) => {
        if (this.levelFilter !== "ALL" && l.level !== this.levelFilter) return false;
        if (this.textFilter) {
          const hay = `${l.message} ${l.service} ${l.host} ${l.level}`.toLowerCase();
          if (!hay.includes(this.textFilter)) return false;
        }
        return true;
      });
    }

    _render() {
      const rows = this._filtered();
      const errors = this.buffer.filter((l) => l.level === "ERROR").length;
      this.countLabel.innerHTML =
        `${rows.length} shown · ${this.buffer.length} buffered · <span class="t-crit">${errors} errors</span>`;

      this.body.innerHTML = rows.map((l) => this._rowHtml(l)).join("");
      if (this.autoScroll) this._scrollToBottom();
    }

    _rowHtml(l) {
      const isNew = this._lastBatchIds && this._lastBatchIds.has(l.id);
      const ts = new Date(l.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      return `
        <tr class="${isNew ? "row-new" : ""}">
          <td class="log-ts">${ts}</td>
          <td><span class="lvl lvl--${l.level}">${l.level}</span></td>
          <td class="log-src">${l.service}</td>
          <td class="t-muted">${l.host}</td>
          <td class="msg">${escapeHtml(l.message)}</td>
        </tr>
      `;
    }

    _scrollToBottom() {
      // defer so DOM has painted; flag the resulting scroll event as ours
      this._programmaticScroll = true;
      requestAnimationFrame(() => {
        this.scrollWrap.scrollTop = this.scrollWrap.scrollHeight;
        requestAnimationFrame(() => { this._programmaticScroll = false; });
      });
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  global.LogTable = LogTable;
})(window);
