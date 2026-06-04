# Monitoring Dashboard

A static, browser-based observability dashboard styled after the **classic Splunk dark theme**.
No backend or build step required — open `index.html` in a browser.

## Requirements (as requested by the user)

Metrics to surface:
- **Error rate**
- **Response time**
- **CPU / memory usage**
- **Log volume**
- **Failed logins**
- **Unhealthy / degraded services**

Visual style:
- Classic **Splunk dark theme** (charcoal/black backgrounds, orange-amber accents, data-dense layout)

Layout:
- **Summary KPIs at the top**
- **Charts below**
- **Log table at the bottom**
- A dedicated **alerting panel**

## Architecture

Static single-page app. Vanilla HTML/CSS/JS, modular panels. Chart.js (CDN) for graphs.
A `DataService` polls a data source on an interval (default 5s) and notifies subscribed panels.
All data currently comes from `js/data/mock-data.js`; swapping in a real API only requires
changing the fetch inside `DataService`.

### Data flow
`mock-data.js` (generators) -> `DataService` (poll + publish) -> panels (subscribe + render)

## File Structure

```
index.html                  # Shell + layout skeleton, loads everything
css/theme.css               # Splunk dark color vars, typography, globals
css/dashboard.css           # Grid layout, panel cards, KPI tiles
js/data/mock-data.js        # Simulated metrics, logs, service states, alerts
js/services/data-service.js # Polling engine, pub/sub
js/panels/kpi-bar.js        # Top KPI tiles
js/panels/time-series.js    # Error rate & response time line charts
js/panels/resource-gauges.js# CPU/memory gauges
js/panels/service-health.js # Service status grid
js/panels/log-table.js      # Log stream table
js/panels/alert-panel.js    # Active alerts panel
js/main.js                  # Bootstraps panels, wires refresh loop
```

## Conventions / defaults chosen
- Refresh interval: 5s (configurable in `main.js` via `DataService` config).
- Alerts panel: always visible (not a drawer).
- Log table: auto-scrolls to newest entries, severity color-coded, filterable.
- Pure front-end mock data (no server).

## Splunk dark palette
| Element | Color |
|---|---|
| App background | `#0d0d14` |
| Panel card | `#1a1a24` |
| Panel header | `#13131b` |
| Accent (orange) | `#f8703c` |
| OK / healthy | `#5fd35f` |
| Warning | `#f5c518` |
| Critical / error | `#dc4e41` |
| Text primary | `#dcdce0` |
| Text muted | `#8a8a99` |
| Grid lines | `#2a2a38` |

## Running
Open `index.html` directly, or serve locally:
`python -m http.server 8000` then visit `http://localhost:8000`.

## Testing
- `npm test` (or `node test/smoke-test.js`) runs a dependency-free data-layer
  smoke test in a `vm` sandbox — no `npm install` needed.
- **Decision (deferred):** regression testing intentionally NOT added — smoke
  test only for now. Known gap if revisited: `ALERT_RULES` in `mock-data.js`
  close over internal `state`, so alert thresholds aren't deterministically
  pinned. Making the rule predicates pure functions of metric values would make
  them regression-testable.
