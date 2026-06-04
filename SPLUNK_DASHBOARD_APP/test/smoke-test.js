/* ============================================================
   smoke-test.js — dependency-free smoke test (Node, no deps)

   Exercises the data layer, which is the testable core of the
   dashboard: metric generation + bounds, per-service health,
   the alert rule engine, and the DataService pub/sub loop.

   The panel modules are DOM/Chart.js bound and are verified
   separately by loading index.html in a browser (see README).

   Run:  node test/smoke-test.js   (or: npm test)
   Exit: 0 = all passed, 1 = one or more failures
   ============================================================ */

"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

// ---- load the browser IIFE modules into a sandbox ----------
// Each file ends with `})(window);`, so we provide a `window`
// that doubles as the global object, plus the few browser
// globals the data layer touches (timers, console).
const root = path.join(__dirname, "..");
const sandbox = {};
sandbox.window = sandbox;
sandbox.setInterval = setInterval;
sandbox.clearInterval = clearInterval;
sandbox.setTimeout = setTimeout;
sandbox.console = console;
// Share host Date so `instanceof Date` works across the vm realm
// boundary (and mirrors a browser, where there's a single realm).
sandbox.Date = Date;
vm.createContext(sandbox);

function load(rel) {
  const code = fs.readFileSync(path.join(root, rel), "utf8");
  vm.runInContext(code, sandbox, { filename: rel });
}

load("js/data/mock-data.js");
load("js/services/data-service.js");

const { MockData, DataService } = sandbox;

// ---- tiny test harness -------------------------------------
let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, name) {
  if (cond) {
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  \x1b[31m✗ ${name}\x1b[0m`);
  }
}

function section(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const between = (v, lo, hi) => isNum(v) && v >= lo && v <= hi;

// ============================================================
// 1. Module surface
// ============================================================
section("Module surface");
ok(MockData && typeof MockData.snapshot === "function", "MockData.snapshot is a function");
ok(Array.isArray(MockData.SERVICES) && MockData.SERVICES.length > 0, "MockData.SERVICES is a non-empty array");
ok(typeof DataService === "function", "DataService is a constructor");

// ============================================================
// 2. Snapshot shape
// ============================================================
section("Snapshot shape");
const snap = MockData.snapshot();

ok(snap.ts instanceof Date, "snapshot.ts is a Date");

const REQUIRED_METRICS = ["errorRate", "responseTime", "cpu", "mem", "logRate", "failedLogins", "unhealthy"];
ok(snap.metrics && typeof snap.metrics === "object", "snapshot.metrics exists");
REQUIRED_METRICS.forEach((k) => {
  const m = snap.metrics[k];
  ok(m && isNum(m.value) && typeof m.unit === "string", `metric "${k}" has numeric value + unit`);
});

ok(Array.isArray(snap.metrics.errorRate.history) && snap.metrics.errorRate.history.length === 30,
  "errorRate.history has 30 points");
ok(Array.isArray(snap.metrics.responseTime.history) && snap.metrics.responseTime.history.length === 30,
  "responseTime.history has 30 points");
ok(Array.isArray(snap.metrics.logRate.history) && snap.metrics.logRate.history.length === 30,
  "logRate.history has 30 points");

ok(Array.isArray(snap.services) && snap.services.length === MockData.SERVICES.length,
  `services array has ${MockData.SERVICES.length} entries`);
ok(Array.isArray(snap.logBatch), "logBatch is an array");
ok(Array.isArray(snap.alerts), "alerts is an array");

// ============================================================
// 3. Service entries are well-formed
// ============================================================
section("Service entries");
const VALID_STATUS = new Set(["ok", "warn", "crit"]);
const svcOk = snap.services.every(
  (s) => s.name && VALID_STATUS.has(s.status) && isNum(s.errorRate) && isNum(s.latency) && s.uptime != null
);
ok(svcOk, "every service has name, valid status, errorRate, latency, uptime");

const unhealthyCount = snap.services.filter((s) => s.status !== "ok").length;
ok(snap.metrics.unhealthy.value === unhealthyCount,
  `unhealthy KPI (${snap.metrics.unhealthy.value}) matches service grid (${unhealthyCount})`);

// ============================================================
// 4. Log entries are well-formed
// ============================================================
section("Log entries");
const VALID_LEVELS = new Set(["INFO", "WARN", "ERROR", "DEBUG"]);
const logsOk = snap.logBatch.every(
  (l) => isNum(l.id) && l.ts instanceof Date && VALID_LEVELS.has(l.level) && l.service && l.host && l.message
);
ok(logsOk, "every log has id, ts, valid level, service, host, message");
ok(between(snap.logBatch.length, 1, 30), "log batch size is reasonable");

// ============================================================
// 5. Invariants hold + alerts fire across many ticks
// ============================================================
section("Stability over 500 ticks");
const BOUNDS = {
  errorRate:    [0, 25],
  responseTime: [80, 1900],
  cpu:          [5, 99],
  mem:          [20, 97],
  logRate:      [80, 1500],
  failedLogins: [0, 200],
  unhealthy:    [0, MockData.SERVICES.length],
};

let boundsHeld = true;
let idsMonotonic = true;
let historyStable = true;
let alertsEverFired = false;
let alertsValid = true;
let lastMaxId = 0;

for (let i = 0; i < 500; i++) {
  const s = MockData.snapshot();

  for (const [k, [lo, hi]] of Object.entries(BOUNDS)) {
    if (!between(s.metrics[k].value, lo, hi)) {
      boundsHeld = false;
    }
  }

  if (s.metrics.errorRate.history.length !== 30 ||
      s.metrics.responseTime.history.length !== 30 ||
      s.metrics.logRate.history.length !== 30) {
    historyStable = false;
  }

  // log ids should strictly increase across the run
  for (const l of s.logBatch) {
    if (l.id <= lastMaxId) idsMonotonic = false;
    lastMaxId = Math.max(lastMaxId, l.id);
  }

  if (s.alerts.length) {
    alertsEverFired = true;
    for (const a of s.alerts) {
      if (!VALID_STATUS.has(a.severity) || !a.title || !a.desc || !a.source || !(a.since instanceof Date)) {
        alertsValid = false;
      }
    }
  }
}

ok(boundsHeld, "all metric values stayed within documented bounds");
ok(historyStable, "history buffers stayed at 30 points");
ok(idsMonotonic, "log ids are strictly increasing (no dupes)");
ok(alertsEverFired, "alert engine fired at least once during incidents");
ok(alertsValid, "every emitted alert was well-formed");

// ============================================================
// 6. DataService pub/sub
// ============================================================
section("DataService pub/sub");

(async () => {
  let counter = 0;
  const ds = new DataService({ source: () => ({ tick: ++counter }) });

  let received = null;
  const unsub = ds.subscribe((s) => { received = s; });

  await ds._tick();
  ok(received && received.tick === 1, "subscriber receives broadcast snapshot");
  ok(ds.lastSnapshot && ds.lastSnapshot.tick === 1, "lastSnapshot is cached");

  // late subscriber gets the cached snapshot immediately
  let lateGot = null;
  ds.subscribe((s) => { lateGot = s; });
  ok(lateGot && lateGot.tick === 1, "late subscriber gets cached snapshot on subscribe");

  // pause suppresses broadcasts
  ds.pause();
  const before = received.tick;
  await ds._tick();
  ok(received.tick === before, "paused service does not broadcast");
  ok(ds.isPaused === true, "isPaused reflects paused state");

  ds.resume();
  await ds._tick();
  ok(received.tick > before, "resumed service broadcasts again");

  // togglePause returns the new state
  const nowPaused = ds.togglePause();
  ok(nowPaused === true, "togglePause returns new paused state");

  // unsubscribe stops delivery
  ds.resume();
  unsub();
  const stale = received.tick;
  await ds._tick();
  ok(received.tick === stale, "unsubscribed callback stops receiving");

  // source errors must not throw out of _tick
  let threw = false;
  const bad = new DataService({ source: () => { throw new Error("boom"); } });
  try { await bad._tick(); } catch { threw = true; }
  ok(threw === false, "source errors are swallowed (no crash)");

  // ---- summary ----
  console.log(`\n\x1b[1mResults:\x1b[0m ${passed} passed, ${failed} failed`);
  if (failed) {
    console.log(`\x1b[31mFAILED:\x1b[0m\n  - ${failures.join("\n  - ")}`);
    process.exit(1);
  } else {
    console.log("\x1b[32mAll smoke tests passed.\x1b[0m");
    process.exit(0);
  }
})();
