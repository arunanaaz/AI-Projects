/* ============================================================
   mock-data.js — Simulated observability data source
   Produces a coherent "snapshot" of the system on each tick:
   metrics, per-service health, recent logs, and alerts.

   To wire a real backend later: replace MockData.snapshot()
   with a fetch() to your metrics API returning the same shape.
   ============================================================ */

(function (global) {
  "use strict";

  // ---- helpers ----------------------------------------------
  const rand = (min, max) => Math.random() * (max - min) + min;
  const randInt = (min, max) => Math.floor(rand(min, max + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ---- catalog ----------------------------------------------
  const SERVICES = [
    { id: "api-gateway",    name: "api-gateway",     host: "edge-01" },
    { id: "auth-service",   name: "auth-service",    host: "auth-03" },
    { id: "order-service",  name: "order-service",   host: "ord-02" },
    { id: "payment-svc",    name: "payment-service", host: "pay-01" },
    { id: "search-svc",     name: "search-service",  host: "srch-04" },
    { id: "user-service",   name: "user-service",    host: "usr-02" },
    { id: "notify-worker",  name: "notify-worker",   host: "wkr-07" },
    { id: "db-primary",     name: "db-primary",      host: "pg-01" },
  ];

  const LOG_MESSAGES = {
    INFO: [
      "Request completed",
      "Health check OK",
      "Cache hit for key=user:{n}",
      "Scheduled job finished in {n}ms",
      "Connection pool resized to {n}",
      "Published event order.created id={n}",
    ],
    WARN: [
      "Slow query detected ({n}ms)",
      "Retrying upstream call attempt {n}",
      "Connection pool near capacity ({n}%)",
      "Deprecated endpoint used by client",
      "Latency above SLO threshold ({n}ms)",
      "Rate limit approaching for client {n}",
    ],
    ERROR: [
      "Upstream timeout after {n}ms",
      "Unhandled exception: NullReferenceException",
      "Failed to connect to db-primary",
      "5xx returned to client (status 503)",
      "Payment authorization declined code={n}",
      "Circuit breaker OPEN for payment-service",
      "Failed login: invalid credentials user={n}",
    ],
    DEBUG: [
      "Entering handler with ctx={n}",
      "Token validated exp in {n}s",
      "Serialized payload {n} bytes",
    ],
  };

  // ---- evolving state (so values drift smoothly) ------------
  const state = {
    errorRate: 1.8,        // %
    responseTime: 220,     // ms (p95)
    cpu: 42,               // %
    mem: 58,               // %
    logRate: 340,          // logs/min
    failedLogins: 12,      // in window
    logVolHistory: [],     // sparkline buffers
    errHistory: [],
    rtHistory: [],
    alerts: [],
    services: [],
    seq: 1000,
  };

  // seed history buffers
  for (let i = 0; i < 30; i++) {
    state.errHistory.push(clamp(state.errorRate + rand(-0.6, 0.6), 0, 100));
    state.rtHistory.push(clamp(state.responseTime + rand(-30, 30), 50, 2000));
    state.logVolHistory.push(state.logRate + randInt(-40, 40));
  }

  // occasionally trigger an "incident" that pushes metrics up
  let incidentTicks = 0;
  function maybeIncident() {
    if (incidentTicks > 0) { incidentTicks--; return; }
    if (Math.random() < 0.12) incidentTicks = randInt(4, 9);
  }

  function drift() {
    maybeIncident();
    const stress = incidentTicks > 0 ? 1 : 0;

    state.errorRate = clamp(
      state.errorRate + rand(-0.5, 0.5) + stress * rand(0.4, 1.6),
      0.1, 22
    );
    state.responseTime = clamp(
      state.responseTime + rand(-25, 25) + stress * rand(30, 160),
      80, 1900
    );
    state.cpu = clamp(state.cpu + rand(-4, 4) + stress * rand(2, 10), 5, 99);
    state.mem = clamp(state.mem + rand(-2, 2) + stress * rand(1, 5), 20, 97);
    state.logRate = clamp(
      state.logRate + randInt(-30, 30) + stress * randInt(40, 180),
      80, 1500
    );
    state.failedLogins = clamp(
      state.failedLogins + randInt(-3, 3) + stress * randInt(2, 14),
      0, 200
    );

    // roll history buffers (keep last 30)
    const push = (buf, v) => { buf.push(v); if (buf.length > 30) buf.shift(); };
    push(state.errHistory, state.errorRate);
    push(state.rtHistory, state.responseTime);
    push(state.logVolHistory, state.logRate);
  }

  // ---- derive per-service health ----------------------------
  function buildServices() {
    return SERVICES.map((s) => {
      // payment + db skew toward trouble during incidents
      const fragile = (s.id === "payment-svc" || s.id === "db-primary");
      const trouble = incidentTicks > 0 && fragile ? 0.6 : 0.06;
      // calm baseline is low; a service only spikes when "trouble" hits
      const err = clamp(rand(0, 2.5) + (Math.random() < trouble ? rand(4, 14) : 0), 0, 30);
      const latency = randInt(40, 320) + (Math.random() < trouble ? randInt(250, 900) : 0);

      let status = "ok";
      if (err > 10 || latency > 850) status = "crit";
      else if (err > 5 || latency > 550) status = "warn";

      return {
        ...s,
        status,
        errorRate: +err.toFixed(1),
        latency,
        uptime: status === "crit" ? rand(95, 99).toFixed(2) : rand(99.5, 99.99).toFixed(2),
      };
    });
  }

  // ---- generate a batch of fresh logs -----------------------
  function buildLogs(count) {
    // weight levels by current error rate
    const errWeight = state.errorRate / 10; // higher error rate -> more ERROR
    const out = [];
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      let level;
      if (r < 0.04 + errWeight * 0.05) level = "ERROR";
      else if (r < 0.20) level = "WARN";
      else if (r < 0.30) level = "DEBUG";
      else level = "INFO";

      const svc = pick(SERVICES);
      const tmpl = pick(LOG_MESSAGES[level]);
      const msg = tmpl.replace("{n}", randInt(1, 9999));

      out.push({
        id: ++state.seq,
        ts: new Date(),
        level,
        service: svc.name,
        host: svc.host,
        message: msg,
      });
    }
    return out;
  }

  // ---- alerts (rule evaluation against current metrics) -----
  const ALERT_RULES = [
    {
      id: "err-rate",
      test: () => state.errorRate > 8,
      severity: () => (state.errorRate > 14 ? "crit" : "warn"),
      title: "Elevated error rate",
      desc: () => `Global error rate ${state.errorRate.toFixed(1)}% exceeds threshold (8%)`,
      source: "metrics/error_rate",
    },
    {
      id: "latency",
      test: () => state.responseTime > 800,
      severity: () => (state.responseTime > 1200 ? "crit" : "warn"),
      title: "Response time SLO breach",
      desc: () => `p95 latency ${Math.round(state.responseTime)}ms over 800ms SLO`,
      source: "metrics/latency_p95",
    },
    {
      id: "cpu",
      test: () => state.cpu > 85,
      severity: () => (state.cpu > 93 ? "crit" : "warn"),
      title: "High CPU utilization",
      desc: () => `CPU at ${Math.round(state.cpu)}% across fleet`,
      source: "host/cpu",
    },
    {
      id: "mem",
      test: () => state.mem > 88,
      severity: () => (state.mem > 94 ? "crit" : "warn"),
      title: "Memory pressure",
      desc: () => `Memory at ${Math.round(state.mem)}% — risk of OOM`,
      source: "host/memory",
    },
    {
      id: "logins",
      test: () => state.failedLogins > 30,
      severity: () => (state.failedLogins > 60 ? "crit" : "warn"),
      title: "Failed login spike",
      desc: () => `${state.failedLogins} failed logins in window — possible brute force`,
      source: "auth/failed_logins",
    },
    {
      id: "logvol",
      test: () => state.logRate > 1000,
      severity: () => "warn",
      title: "Log volume surge",
      desc: () => `Ingest at ${state.logRate}/min — above baseline`,
      source: "ingest/volume",
    },
    {
      id: "svc-down",
      test: () => state.services.some((s) => s.status === "crit"),
      severity: () => "crit",
      title: "Service(s) unhealthy",
      desc: () => {
        const bad = state.services.filter((s) => s.status === "crit").map((s) => s.name);
        return `${bad.join(", ")} in critical state`;
      },
      source: "health/services",
    },
  ];

  function evaluateAlerts() {
    const now = new Date();
    const active = new Map(state.alerts.map((a) => [a.ruleId, a]));

    ALERT_RULES.forEach((rule) => {
      if (rule.test()) {
        const existing = active.get(rule.id);
        if (existing) {
          existing.severity = rule.severity();
          existing.desc = rule.desc();
        } else {
          active.set(rule.id, {
            id: ++state.seq,
            ruleId: rule.id,
            severity: rule.severity(),
            title: rule.title,
            desc: rule.desc(),
            source: rule.source,
            since: now,
          });
        }
      } else {
        active.delete(rule.id); // auto-resolve when condition clears
      }
    });

    state.alerts = Array.from(active.values()).sort((a, b) => {
      const order = { crit: 0, warn: 1, info: 2 };
      return order[a.severity] - order[b.severity] || b.since - a.since;
    });
    return state.alerts;
  }

  // ---- public snapshot --------------------------------------
  function snapshot() {
    drift();
    const services = buildServices();
    state.services = services;            // expose to alert rule engine
    const logBatch = buildLogs(randInt(5, 12));
    const alerts = evaluateAlerts();

    const unhealthy = services.filter((s) => s.status !== "ok").length;

    return {
      ts: new Date(),
      metrics: {
        errorRate:    { value: +state.errorRate.toFixed(2), unit: "%",  history: [...state.errHistory] },
        responseTime: { value: Math.round(state.responseTime), unit: "ms", history: [...state.rtHistory] },
        cpu:          { value: Math.round(state.cpu), unit: "%" },
        mem:          { value: Math.round(state.mem), unit: "%" },
        logRate:      { value: state.logRate, unit: "/min", history: [...state.logVolHistory] },
        failedLogins: { value: state.failedLogins, unit: "" },
        unhealthy:    { value: unhealthy, unit: `/${services.length}` },
      },
      services,
      logBatch,
      alerts,
    };
  }

  global.MockData = { snapshot, SERVICES };
})(window);
