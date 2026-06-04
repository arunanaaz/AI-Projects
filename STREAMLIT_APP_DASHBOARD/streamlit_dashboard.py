import streamlit as st
import pandas as pd
import plotly.graph_objects as go
import plotly.express as px
from datetime import datetime

# ── Page config ──────────────────────────────────────────────
st.set_page_config(
    page_title="App Health Dashboard",
    page_icon="🖥️",
    layout="wide",
)

# ── Dark Splunk-style CSS ─────────────────────────────────────
st.markdown("""
<style>
  [data-testid="stAppViewContainer"] { background: #1a1d2e; color: #c9d1d9; }
  [data-testid="stHeader"] { background: #1a1d2e; }
  [data-testid="stSidebar"] { background: #20233a; }
  .metric-card {
    background: #20233a; border: 1px solid #2e3245;
    border-radius: 6px; padding: 14px 16px; text-align: center;
  }
  .metric-label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.6px; }
  .metric-val   { font-size: 26px; font-weight: 600; margin: 4px 0 2px; }
  .metric-sub   { font-size: 11px; }
  .red   { color: #f87171; }
  .yellow{ color: #fbbf24; }
  .green { color: #34d399; }
  .blue  { color: #60a5fa; }
  .section-title {
    font-size: 11px; color: #9ca3af; text-transform: uppercase;
    letter-spacing: 0.5px; border-bottom: 1px solid #2e3245;
    padding-bottom: 6px; margin-bottom: 10px;
  }
  .alert-crit { background:#1e0f0f; border-left:3px solid #f87171; border-radius:4px; padding:8px 12px; margin-bottom:6px; }
  .alert-high { background:#1e160a; border-left:3px solid #fbbf24; border-radius:4px; padding:8px 12px; margin-bottom:6px; }
  .alert-med  { background:#0d1829; border-left:3px solid #60a5fa; border-radius:4px; padding:8px 12px; margin-bottom:6px; }
  .alert-low  { background:#061710; border-left:3px solid #34d399; border-radius:4px; padding:8px 12px; margin-bottom:6px; }
  .badge { display:inline-block; padding:2px 8px; border-radius:3px; font-size:10px; font-weight:600; }
  .badge-ok   { background:#052e16; color:#34d399; border:1px solid #065f46; }
  .badge-warn { background:#2d1f00; color:#fbbf24; border:1px solid #78350f; }
  .badge-err  { background:#2d0f0f; color:#f87171; border:1px solid #7f1d1d; }
</style>
""", unsafe_allow_html=True)

# ── Mock data ─────────────────────────────────────────────────
hours = [f"{h:02d}:00" for h in range(12)]
err_data  = [1.2,1.5,1.1,0.9,2.1,3.8,2.4,1.8,2.9,3.2,3.6,3.2]
rt_data   = [210,225,198,205,310,490,380,290,420,450,480,412]
cpu_data  = [42,45,38,40,58,78,65,55,69,73,76,71]
mem_data  = [50,52,49,51,54,62,60,57,60,61,59,58]
log_err   = [80,90,75,60,180,320,220,150,250,270,300,280]
log_warn  = [200,210,190,200,250,310,270,230,280,290,300,295]
log_info  = [1200,1300,1150,1100,1500,1800,1600,1400,1700,1750,1800,1780]

services = pd.DataFrame([
    ("auth-service",     "Healthy",  "98ms",  "0.2%", 1240, "—"),
    ("api-gateway",      "Healthy",  "142ms", "0.8%", 5820, "2h ago"),
    ("user-service",     "Degraded", "620ms", "4.1%", 980,  "18m ago"),
    ("payment-service",  "Healthy",  "210ms", "0.4%", 320,  "6h ago"),
    ("notification-svc", "Down",     "—",     "100%", 0,    "4m ago"),
    ("search-service",   "Degraded", "890ms", "6.7%", 450,  "32m ago"),
    ("file-storage",     "Healthy",  "55ms",  "0.1%", 720,  "—"),
    ("analytics-svc",    "Degraded", "1.2s",  "3.2%", 210,  "1h ago"),
], columns=["Service","Status","Response","Error %","Req/min","Last Incident"])

alerts = [
    {"sev":"CRITICAL","cls":"alert-crit","scls":"red",  "time":"11:54:01","title":"notification-svc completely down",        "svc":"notification-svc","assignee":"@jsmith","age":"8m"},
    {"sev":"CRITICAL","cls":"alert-crit","scls":"red",  "time":"11:49:22","title":"Redis connection refused on primary",      "svc":"user-service",    "assignee":"@alee",  "age":"13m"},
    {"sev":"HIGH",    "cls":"alert-high","scls":"yellow","time":"11:45:10","title":"Response time > 800ms (SLA breach)",       "svc":"search-service",  "assignee":"@mchen", "age":"17m"},
    {"sev":"HIGH",    "cls":"alert-high","scls":"yellow","time":"11:40:55","title":"Failed login spike: 187 attempts / 15m",   "svc":"auth-service",    "assignee":"@jsmith","age":"21m"},
    {"sev":"HIGH",    "cls":"alert-high","scls":"yellow","time":"11:38:30","title":"Elasticsearch cluster health RED",         "svc":"search-service",  "assignee":"@alee",  "age":"24m"},
    {"sev":"MEDIUM",  "cls":"alert-med", "scls":"blue",  "time":"11:30:14","title":"CPU usage > 70% sustained 10m",           "svc":"api-gateway",     "assignee":"@mchen", "age":"32m"},
    {"sev":"MEDIUM",  "cls":"alert-med", "scls":"blue",  "time":"11:22:08","title":"Event processing lag > 2s",               "svc":"analytics-svc",   "assignee":"unassigned","age":"40m"},
    {"sev":"LOW",     "cls":"alert-low", "scls":"green", "time":"10:55:00","title":"3rd-party payment gateway latency",        "svc":"payment-service", "assignee":"@bwong", "age":"67m"},
]

logs = pd.DataFrame([
    ("11:58:02.341","ERROR","notification-svc","Connection refused: redis://redis-primary:6379 — service unreachable"),
    ("11:57:44.120","ERROR","user-service",    "DB query timeout after 5000ms — SELECT * FROM sessions"),
    ("11:57:31.008","WARN", "api-gateway",     "Rate limit threshold at 90% for client 192.168.1.45"),
    ("11:57:12.774","ERROR","search-service",  "Elasticsearch cluster health: RED — 3 shards unassigned"),
    ("11:56:58.500","WARN", "auth-service",    "Failed login attempts: 187 in last 15m — possible brute force"),
    ("11:56:45.003","INFO", "api-gateway",     "Deployment rollout complete — version 2.14.1"),
    ("11:56:22.891","ERROR","analytics-svc",   "Event processing lag: 2400ms (SLA: 500ms)"),
    ("11:55:30.100","ERROR","notification-svc","Worker pool exhausted — dropping 47 queued notifications"),
], columns=["Timestamp","Level","Service","Message"])

# ── Chart helper ──────────────────────────────────────────────
PLOT_BG  = "#20233a"
GRID_COL = "rgba(255,255,255,0.06)"
TICK_COL = "#6b7280"

def base_layout(title=""):
    return dict(
        title=dict(text=title, font=dict(color="#9ca3af", size=11), x=0),
        plot_bgcolor=PLOT_BG, paper_bgcolor=PLOT_BG,
        font=dict(color=TICK_COL, size=10),
        margin=dict(l=40, r=10, t=30, b=30),
        xaxis=dict(gridcolor=GRID_COL, tickfont=dict(size=9)),
        yaxis=dict(gridcolor=GRID_COL, tickfont=dict(size=9)),
        legend=dict(font=dict(color="#9ca3af", size=10), bgcolor="rgba(0,0,0,0)"),
    )

# ── Header ────────────────────────────────────────────────────
c1, c2 = st.columns([4,1])
with c1:
    st.markdown("## 🖥️ Application Health — Production")
with c2:
    st.markdown(f"<div style='text-align:right;color:#6b7280;font-size:12px;padding-top:20px'>Live · {datetime.now().strftime('%H:%M:%S')}</div>", unsafe_allow_html=True)

st.divider()

# ── KPI tiles ─────────────────────────────────────────────────
kpis = [
    ("Error Rate",    "3.2%",  "red",    "▲ +0.4% vs 1h ago"),
    ("Avg Response",  "412ms", "yellow", "▲ above 400ms SLA"),
    ("CPU Usage",     "71%",   "yellow", "▲ high load"),
    ("Memory",        "58%",   "green",  "▼ normal"),
    ("Log Volume",    "24.7K", "blue",   "events / hr"),
    ("Failed Logins", "187",   "red",    "▲ spike detected"),
]
cols = st.columns(6)
for col, (label, val, color, sub) in zip(cols, kpis):
    with col:
        st.markdown(f"""
        <div class="metric-card">
          <div class="metric-label">{label}</div>
          <div class="metric-val {color}">{val}</div>
          <div class="metric-sub {color}">{sub}</div>
        </div>""", unsafe_allow_html=True)

st.markdown("<br>", unsafe_allow_html=True)

# ── Charts row 1 ──────────────────────────────────────────────
c1, c2 = st.columns(2)
with c1:
    fig = go.Figure(go.Scatter(x=hours, y=err_data, fill="tozeroy",
        line=dict(color="#f87171", width=1.5), fillcolor="rgba(248,113,113,0.12)"))
    fig.update_layout(**base_layout("ERROR RATE OVER TIME"))
    fig.update_yaxes(ticksuffix="%")
    st.plotly_chart(fig, use_container_width=True)

with c2:
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=hours, y=rt_data, name="Response ms", fill="tozeroy",
        line=dict(color="#fbbf24", width=1.5), fillcolor="rgba(251,191,36,0.10)"))
    fig.add_trace(go.Scatter(x=hours, y=[400]*12, name="SLA 400ms",
        line=dict(color="rgba(248,113,113,0.5)", width=1, dash="dash"), mode="lines"))
    fig.update_layout(**base_layout("RESPONSE TIME (ms)"))
    fig.update_yaxes(ticksuffix="ms")
    st.plotly_chart(fig, use_container_width=True)

# ── Charts row 2 ──────────────────────────────────────────────
c1, c2 = st.columns(2)
with c1:
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=hours, y=cpu_data, name="CPU", mode="lines",
        line=dict(color="#f87171", width=1.5)))
    fig.add_trace(go.Scatter(x=hours, y=mem_data, name="Memory", mode="lines",
        line=dict(color="#60a5fa", width=1.5, dash="dash")))
    fig.update_layout(**base_layout("CPU & MEMORY USAGE"))
    fig.update_yaxes(ticksuffix="%", range=[0,100])
    st.plotly_chart(fig, use_container_width=True)

with c2:
    fig = go.Figure()
    fig.add_trace(go.Bar(x=hours, y=log_err,  name="ERROR", marker_color="rgba(248,113,113,0.85)"))
    fig.add_trace(go.Bar(x=hours, y=log_warn, name="WARN",  marker_color="rgba(251,191,36,0.75)"))
    fig.add_trace(go.Bar(x=hours, y=log_info, name="INFO",  marker_color="rgba(96,165,250,0.6)"))
    fig.update_layout(**base_layout("LOG VOLUME BY SEVERITY"), barmode="stack")
    st.plotly_chart(fig, use_container_width=True)

# ── Alerting panel ────────────────────────────────────────────
st.markdown('<div class="section-title">🔔 ACTIVE ALERTS</div>', unsafe_allow_html=True)

# Summary counts
ac1, ac2, ac3, ac4 = st.columns(4)
for col, label, count, color in zip(
    [ac1,ac2,ac3,ac4],
    ["Critical","High","Medium","Low"],
    [2, 3, 2, 1],
    ["red","yellow","blue","green"]
):
    with col:
        st.markdown(f"""
        <div class="metric-card">
          <div class="metric-val {color}">{count}</div>
          <div class="metric-label">{label}</div>
        </div>""", unsafe_allow_html=True)

st.markdown("<br>", unsafe_allow_html=True)

# Filter
sev_filter = st.radio("Filter by severity", ["All","CRITICAL","HIGH","MEDIUM","LOW"],
                       horizontal=True, label_visibility="collapsed")

filtered = alerts if sev_filter == "All" else [a for a in alerts if a["sev"] == sev_filter]
for a in filtered:
    st.markdown(f"""
    <div class="{a['cls']}">
      <span class="{a['scls']}" style="font-weight:600;font-size:11px">{a['sev']}</span>
      <span style="color:#e2e8f0;margin-left:10px;font-size:12px">{a['title']}</span>
      <span style="color:#9ca3af;font-size:10px;margin-left:8px">· {a['svc']}</span>
      <span style="float:right;color:#6b7280;font-size:10px">{a['time']} · {a['age']} ago · {a['assignee']}</span>
    </div>""", unsafe_allow_html=True)

st.markdown("<br>", unsafe_allow_html=True)

# ── Service health ────────────────────────────────────────────
st.markdown('<div class="section-title">⚙️ SERVICE HEALTH</div>', unsafe_allow_html=True)

def style_status(val):
    colors = {"Healthy":"#34d399","Degraded":"#fbbf24","Down":"#f87171"}
    return f"color: {colors.get(val,'white')}; font-weight: 600"

st.dataframe(services, use_container_width=True, hide_index=True)

# ── Recent logs ───────────────────────────────────────────────
st.markdown('<div class="section-title">📋 RECENT LOG EVENTS</div>', unsafe_allow_html=True)

def color_level(val):
    c = {"ERROR":"#f87171","WARN":"#fbbf24","INFO":"#60a5fa"}
    return f"color: {c.get(val,'white')}; font-weight: 600"

st.dataframe(
    logs.style.map(color_level, subset=["Level"]),
    use_container_width=True, hide_index=True
)
