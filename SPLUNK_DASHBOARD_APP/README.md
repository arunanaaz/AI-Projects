# Ops Monitor — System Observability Dashboard

A static, browser-based observability dashboard styled after the **classic Splunk
dark theme**. Charcoal backgrounds, orange-amber accents, data-dense layout.
No backend and no build step — open `index.html` and it runs.

All telemetry is **simulated** by an in-browser mock data source that produces a
coherent system snapshot every 5 seconds, including occasional "incidents" that
spike metrics and trip alerts. Pointing it at a real metrics API is a one-line
change (see [Going live](#going-live)).

---

## Metrics covered

| Metric | Where it appears |
|---|---|
| **Error rate** | KPI tile + time-series chart |
| **Response time (p95)** | KPI tile + time-series chart |
| **CPU usage** | KPI tile + gauge |
| **Memory usage** | KPI tile + gauge |
| **Log volume** | Gauge-zone bar chart |
| **Failed logins** | KPI tile (brute-force alert rule) |
| **Unhealthy services** | KPI tile + service-health grid |

Plus a dedicated **alerting panel** driven by a threshold rule engine, and a
live-tailing **log stream** table.

---

## Layout

```
┌──────────────────────────────────────────────────────────────────┐
│  Top bar: brand · last-updated · LIVE/PAUSE · clock                │
├──────────────────────────────────────────────────────────────────┤
│  KPI BAR  (error rate · response time · CPU · mem · logins · svc)  │
├────────────────────────────────────┬─────────────────────────────┤
│  Error Rate (line)                 │  CPU gauge   Memory gauge    │
│  Response Time p95 (line)          │  Log Volume (bar)            │
├────────────────────────────────────┴─────────────────────────────┤
│  Service Health (status grid)      │  Active Alerts (rule engine) │
├──────────────────────────────────────────────────────────────────┤
│  Log Stream  (filter · level tabs · auto-scroll)                  │
└──────────────────────────────────────────────────────────────────┘
```

- **Summary KPIs at the top** — each tile carries a status color, a trend arrow
  vs. the previous tick, and (for error rate / response time) a sparkline.
- **Charts below** — error-rate and response-time line charts; CPU/memory gauges
  and a log-volume bar chart.
- **Service health + alerts** side by side — health is sorted worst-first; alerts
  fire and **auto-resolve** as conditions cross/clear thresholds.
- **Log table at the bottom** — severity color-coded, with a text filter, level
  tabs (All/Error/Warn/Info/Debug), and auto-scroll that pauses when you scroll up.

---

## Running

It's a static site. Either:

**Open directly** — double-click `index.html` (Chart.js loads from CDN, so you
need an internet connection the first time).

**Or serve locally** (recommended):

```bash
python -m http.server 8000      # or: npm run serve
# then visit http://localhost:8000
```

---

## Testing

A dependency-free Node smoke test exercises the data layer — the testable core:
metric generation and bounds, per-service health, the alert rule engine, and the
`DataService` pub/sub loop. It loads the browser modules into a `vm` sandbox, so
**no `npm install` is required**.

```bash
npm test          # or: node test/smoke-test.js
```

Expected tail:

```
Results: 36 passed, 0 failed
All smoke tests passed.
```

> Note: the test intentionally drives the error-handling path, so you'll see one
> `DataService source error Error: boom` line printed by `console.error` — that's
> the swallowed error being verified, not a failure. The final `Results:` line is
> the source of truth, and `node test/smoke-test.js` exits non-zero on any failure.

Run it with `npm test` or `node test/smoke-test.js`. Exit code is non-zero on any
failure, so it's CI-ready.

The panel modules render with the DOM and Chart.js; they're verified by loading
`index.html` in a browser (the screenshot path is the manual check).

---

## File structure

```
index.html                    Shell + layout skeleton, loads everything
package.json                  npm test / npm run serve scripts (no deps)
CLAUDE.md                     Requirements + architecture notes

css/
  theme.css                   Splunk dark color tokens, typography, primitives
  dashboard.css               Grid layout, KPI tiles, panel internals

js/
  data/mock-data.js           Simulated metrics, services, logs, alert rules
  services/data-service.js    Polling engine + pub/sub
  panels/
    kpi-bar.js                Top KPI tiles + sparklines
    time-series.js            Error-rate & response-time line charts
    resource-gauges.js        CPU/memory gauges + log-volume bar
    service-health.js         Per-service status grid
    alert-panel.js            Active alerts
    log-table.js              Live log stream
  main.js                     Bootstraps panels, wires the refresh loop

test/
  smoke-test.js               Dependency-free data-layer smoke test
```

---

## Architecture

```
mock-data.js          data-service.js              panels
┌────────────┐  poll  ┌──────────────┐  broadcast  ┌──────────────┐
│ snapshot() │ ─────▶ │ DataService  │ ──────────▶ │ kpi-bar      │
│ metrics    │  5s    │  subscribe() │   snapshot  │ time-series  │
│ services   │        │  pause()     │             │ gauges       │
│ logs       │        │  pub/sub     │             │ service-...  │
│ alerts     │        └──────────────┘             │ alert-panel  │
└────────────┘                                     │ log-table    │
                                                   └──────────────┘
```

`DataService` polls a **source** function on an interval and broadcasts each
snapshot to subscribed panels. Panels are dumb renderers — they take a snapshot
and paint. Adding a panel = subscribe and render; it never touches the data
source.

### Snapshot shape

```js
{
  ts: Date,
  metrics: {
    errorRate:    { value, unit: "%",   history: [30] },
    responseTime: { value, unit: "ms",  history: [30] },
    cpu:          { value, unit: "%" },
    mem:          { value, unit: "%" },
    logRate:      { value, unit: "/min", history: [30] },
    failedLogins: { value, unit: "" },
    unhealthy:    { value, unit: "/N" },
  },
  services: [ { id, name, host, status, errorRate, latency, uptime } ],
  logBatch: [ { id, ts, level, service, host, message } ],
  alerts:   [ { id, severity, title, desc, source, since } ],
}
```

---

## Going live

Replace the mock source with a real fetch — that's the only change needed. In
`js/main.js`:

```js
const svc = new DataService({
  intervalMs: 5000,
  source: async () => {
    const res = await fetch("/api/metrics");
    return res.json();   // must return the snapshot shape above
  },
});
```

Map your backend response into the snapshot shape (or do the mapping inside
`source`) and every panel updates with no further changes.

---

## Customization

- **Refresh interval** — `REFRESH_MS` in `js/main.js`.
- **Alert thresholds & rules** — `ALERT_RULES` in `js/data/mock-data.js`.
- **Service catalog** — `SERVICES` in `js/data/mock-data.js`.
- **Theme colors** — CSS variables at the top of `css/theme.css`.

---

## Tech

- Vanilla HTML / CSS / JS (ES2017+), no framework.
- [Chart.js 4](https://www.chartjs.org/) via CDN for line/bar/doughnut charts.
- Node (any recent LTS) only for the smoke test — no production dependency.

## Browser support

Modern evergreen browsers (Chrome, Edge, Firefox, Safari). Uses CSS Grid,
`requestAnimationFrame`, and ES2017 syntax.
