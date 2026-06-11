import { useState } from "react";

const RISK = {
  high:   { border: "#DC2626", bg: "rgba(220,38,38,0.045)", badgeBg: "#FEF2F2", badgeTxt: "#991B1B", bar: "#EF4444" },
  medium: { border: "#D97706", bg: "rgba(217,119,6,0.045)",  badgeBg: "#FFFBEB", badgeTxt: "#92400E", bar: "#F59E0B" },
  low:    { border: "#059669", bg: "rgba(5,150,105,0.045)",  badgeBg: "#ECFDF5", badgeTxt: "#065F46", bar: "#10B981" },
};

const SAMPLE = {
  contract_name: "Vendor Services Agreement — Acme Corp / Vendor Inc",
  contract_id: "CTR-2025-047",
  analyzed_on: "June 10, 2025",
  risks: [
    {
      clause_text: "In no event shall either party's liability exceed the fees paid in the three (3) months preceding the claim.",
      risk_level: "high",
      reason: "A 90-day liability cap limits recovery to roughly 25% of an annual contract's value — it may not cover actual damages from data loss, outages, or missed deliverables.",
      recommendation: "Negotiate to 12 months of fees. Carve out data breaches, IP infringement, and gross negligence from the cap entirely."
    },
    {
      clause_text: "Vendor shall indemnify and hold harmless Client from third-party claims arising from Vendor's gross negligence or willful misconduct only.",
      risk_level: "high",
      reason: "Limiting indemnification to gross negligence excludes ordinary negligence — the most common basis for third-party claims. This shifts significant legal exposure to the client.",
      recommendation: "Standard market position covers ordinary negligence. Request: 'arising from Vendor's negligence, misconduct, or breach of this Agreement.'"
    },
    {
      clause_text: "All work product, deliverables, and intellectual property created by Vendor under this Agreement shall remain the sole property of Vendor.",
      risk_level: "high",
      reason: "Client pays for deliverables but receives no IP ownership. Without an assignment clause, work-for-hire doctrine may not apply and the client cannot freely reuse outputs.",
      recommendation: "Require a full IP assignment clause: 'All work product shall be work-for-hire and assigned to Client upon full payment, including all derivative rights.'"
    },
    {
      clause_text: "This Agreement shall automatically renew for successive one-year terms unless either party provides sixty (60) days written notice of non-renewal.",
      risk_level: "medium",
      reason: "A 60-day notice window creates operational risk — teams frequently miss this deadline, triggering an unwanted renewal and locking in costs for another year.",
      recommendation: "Negotiate to 30-day notice or add a reminder obligation. Consider capping automatic renewals at two consecutive terms."
    },
    {
      clause_text: "Payment is due within net-60 days of invoice receipt. Late payments accrue interest at 1.5% per month.",
      risk_level: "medium",
      reason: "Net-60 is longer than the standard Net-30. The 1.5%/month late fee (18% annually) is above typical market rates and may create cash-flow strain.",
      recommendation: "Request Net-30 terms. If Net-60 is non-negotiable, cap late fees at 1% per month or prime rate + 3%."
    },
    {
      clause_text: "Disputes shall be resolved exclusively by binding arbitration in Wilmington, Delaware, waiving all rights to jury trial and class action.",
      risk_level: "medium",
      reason: "Binding arbitration waives jury trial and class-action rights. Mandatory Wilmington venue may be costly for remote teams and limits available legal remedies.",
      recommendation: "Add a virtual arbitration option and carve out injunctive relief in local courts. Include a small-claims court exception."
    },
    {
      clause_text: "Either party may terminate this Agreement without cause upon ninety (90) days written notice to the other party.",
      risk_level: "low",
      reason: "90-day termination for convenience is reasonable and industry-standard. Provides adequate transition time for both parties.",
      recommendation: "Acceptable as written. Confirm notice delivery requirements (certified mail, email with read receipt) are operationally feasible."
    },
    {
      clause_text: "Each party shall maintain the confidentiality of the other party's Confidential Information for three (3) years following the date of disclosure.",
      risk_level: "low",
      reason: "A 3-year confidentiality period is market-standard. The scope of Confidential Information is appropriately defined and limited in Section 1.",
      recommendation: "Acceptable for general confidential information. Mark trade secrets separately as 'perpetually confidential' where applicable."
    },
  ]
};

export default function ContractHeatmap() {
  const [filter, setFilter] = useState("all");
  const [expanded, setExpanded] = useState(null);
  const [showPaste, setShowPaste] = useState(false);
  const [jsonInput, setJsonInput] = useState("");
  const [data, setData] = useState(SAMPLE);
  const [parseError, setParseError] = useState(null);

  const normalize = level => (level || "low").toLowerCase();

  const counts = {
    high:   data.risks.filter(r => normalize(r.risk_level) === "high").length,
    medium: data.risks.filter(r => normalize(r.risk_level) === "medium").length,
    low:    data.risks.filter(r => normalize(r.risk_level) === "low").length,
  };
  const total = data.risks.length;
  const overall = counts.high > 0 ? "high" : counts.medium > 0 ? "medium" : "low";

  const indexed = data.risks.map((r, i) => ({ ...r, risk_level: normalize(r.risk_level), _i: i }));
  const visible = filter === "all" ? indexed : indexed.filter(r => r.risk_level === filter);

  function loadJson() {
    try {
      const p = JSON.parse(jsonInput);
      const risks = Array.isArray(p) ? p : (p.risks || []);
      if (!risks.length) { setParseError("No risks array found — make sure your n8n output has { \"risks\": [...] }."); return; }
      setData({
        contract_name: p.contract_name || data.contract_name,
        contract_id: p.contract_id || data.contract_id,
        analyzed_on: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
        risks
      });
      setParseError(null);
      setShowPaste(false);
      setFilter("all");
      setExpanded(null);
    } catch {
      setParseError("Invalid JSON — check your n8n GPT-4 node output.");
    }
  }

  const PAGE = "#F7F5F0";
  const TXT  = "#1C1917";
  const MUTE = "#78716C";
  const BDR  = "#E7E5E0";
  const FONT = "'Inter', system-ui, -apple-system, sans-serif";
  const SERIF = "Georgia, 'Times New Roman', serif";

  return (
    <div style={{ fontFamily: FONT, background: PAGE, minHeight: "100vh", padding: "24px 20px", boxSizing: "border-box" }}>

      {/* ── Header ── */}
      <div style={{ marginBottom: 20 }}>
        <p style={{ fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: MUTE, margin: "0 0 5px", fontWeight: 600 }}>
          Contract risk analysis
        </p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 4 }}>
          <h1 style={{ fontFamily: SERIF, fontSize: 18, fontWeight: 400, color: TXT, margin: 0, lineHeight: 1.35, flex: 1 }}>
            {data.contract_name}
          </h1>
          <span style={{
            flexShrink: 0, fontSize: 10, fontWeight: 700, letterSpacing: "0.09em", textTransform: "uppercase",
            background: RISK[overall].badgeBg, color: RISK[overall].badgeTxt,
            border: `1px solid ${RISK[overall].border}`, borderRadius: 4, padding: "4px 10px", marginTop: 4
          }}>
            {overall} risk overall
          </span>
        </div>
        <p style={{ fontSize: 11, color: MUTE, margin: "0 0 16px" }}>
          {data.contract_id} · Analyzed {data.analyzed_on}
        </p>

        {/* Risk bar */}
        <div style={{ display: "flex", height: 5, borderRadius: 999, overflow: "hidden", background: BDR, marginBottom: 8 }}>
          {counts.high   > 0 && <div style={{ width: `${(counts.high/total)*100}%`,   background: RISK.high.bar   }} />}
          {counts.medium > 0 && <div style={{ width: `${(counts.medium/total)*100}%`, background: RISK.medium.bar }} />}
          {counts.low    > 0 && <div style={{ width: `${(counts.low/total)*100}%`,    background: RISK.low.bar    }} />}
        </div>
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          {["high","medium","low"].map(lvl => counts[lvl] > 0 && (
            <span key={lvl} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: MUTE }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: RISK[lvl].bar, flexShrink: 0 }} />
              {counts[lvl]} {lvl}
            </span>
          ))}
          <span style={{ marginLeft: "auto", fontSize: 11, color: "#A8A29E" }}>{total} clauses reviewed</span>
        </div>
      </div>

      {/* ── Filters ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 3, background: "#ECEAE5", borderRadius: 8, padding: 3 }}>
          {[["all","All",total],["high","High",counts.high],["medium","Medium",counts.medium],["low","Low",counts.low]].map(([val,lbl,cnt]) => (
            <button key={val} onClick={() => setFilter(val)} style={{
              padding: "5px 11px", borderRadius: 5, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 500,
              fontFamily: FONT,
              background: filter === val ? "#FFFFFF" : "transparent",
              color: filter === val ? TXT : MUTE,
              boxShadow: filter === val ? "0 1px 2px rgba(0,0,0,0.07)" : "none",
              transition: "all 0.1s"
            }}>
              {lbl} <span style={{ fontWeight: 400, color: "#A8A29E" }}>({cnt})</span>
            </button>
          ))}
        </div>
        <button onClick={() => { setShowPaste(s => !s); setParseError(null); }} style={{
          fontSize: 11, color: MUTE, fontFamily: FONT,
          background: "#FFFFFF", border: `0.5px solid ${BDR}`, borderRadius: 6, padding: "5px 11px", cursor: "pointer"
        }}>
          {showPaste ? "Close" : "Paste n8n JSON"}
        </button>
      </div>

      {/* ── JSON paste panel ── */}
      {showPaste && (
        <div style={{ marginBottom: 14, padding: 14, background: "#FFFFFF", border: `0.5px solid ${BDR}`, borderRadius: 10 }}>
          <p style={{ fontSize: 12, color: MUTE, margin: "0 0 8px" }}>
            Paste the <code style={{ fontSize: 11, background: "#F3F2EE", padding: "1px 5px", borderRadius: 3 }}>response_format: json_object</code> output from your n8n GPT-4 node:
          </p>
          <textarea
            value={jsonInput}
            onChange={e => setJsonInput(e.target.value)}
            rows={5}
            placeholder={'{"risks":[{"clause_text":"...","risk_level":"high","reason":"...","recommendation":"..."}]}'}
            style={{
              width: "100%", boxSizing: "border-box", fontFamily: "monospace", fontSize: 11,
              border: `0.5px solid ${BDR}`, borderRadius: 6, padding: "8px 10px",
              color: TXT, background: PAGE, resize: "vertical", outline: "none", lineHeight: 1.5
            }}
          />
          {parseError && <p style={{ fontSize: 11, color: RISK.high.badgeTxt, margin: "6px 0 0" }}>{parseError}</p>}
          <button onClick={loadJson} style={{
            marginTop: 10, padding: "7px 18px", fontSize: 12, fontWeight: 500, fontFamily: FONT,
            background: TXT, color: "#FFFFFF", border: "none", borderRadius: 6, cursor: "pointer"
          }}>
            Load analysis
          </button>
        </div>
      )}

      {/* ── Clause cards ── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {visible.length === 0 && (
          <p style={{ textAlign: "center", color: MUTE, fontSize: 13, padding: "40px 0" }}>
            No {filter !== "all" ? filter + " risk " : ""}clauses found.
          </p>
        )}

        {visible.map(risk => {
          const cfg = RISK[risk.risk_level] || RISK.low;
          const open = expanded === risk._i;

          return (
            <div key={risk._i} onClick={() => setExpanded(open ? null : risk._i)} style={{
              background: open ? "#FFFFFF" : cfg.bg,
              borderRadius: 10,
              cursor: "pointer",
              border: `0.5px solid ${open ? cfg.border + "55" : BDR}`,
              borderLeftWidth: "4px",
              borderLeftColor: cfg.border,
              padding: "13px 16px",
              transition: "background 0.15s"
            }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{
                  flexShrink: 0, marginTop: 3, fontSize: 10, fontWeight: 700, letterSpacing: "0.08em",
                  textTransform: "uppercase", background: cfg.badgeBg, color: cfg.badgeTxt,
                  border: `0.5px solid ${cfg.border}`, borderRadius: 3, padding: "2px 7px"
                }}>
                  {risk.risk_level}
                </span>
                <p style={{ margin: 0, fontSize: 13, color: "#292524", lineHeight: 1.65, fontFamily: SERIF, flex: 1 }}>
                  "{risk.clause_text}"
                </p>
                <span style={{ color: "#C4C0BB", fontSize: 10, flexShrink: 0, marginTop: 5 }}>
                  {open ? "▲" : "▼"}
                </span>
              </div>

              {open && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: `0.5px solid ${cfg.border}33` }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div style={{ background: PAGE, borderRadius: 8, padding: "10px 12px" }}>
                      <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: MUTE, margin: "0 0 5px" }}>
                        Why it's flagged
                      </p>
                      <p style={{ fontSize: 12, color: "#3D3935", margin: 0, lineHeight: 1.6 }}>{risk.reason}</p>
                    </div>
                    <div style={{
                      background: cfg.badgeBg, borderRadius: 8, padding: "10px 12px",
                      border: `0.5px solid ${cfg.border}44`
                    }}>
                      <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: cfg.badgeTxt, margin: "0 0 5px" }}>
                        Recommendation
                      </p>
                      <p style={{ fontSize: 12, color: "#3D3935", margin: 0, lineHeight: 1.6 }}>{risk.recommendation}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p style={{ textAlign: "center", fontSize: 11, color: "#C4C0BB", margin: "24px 0 4px" }}>
        ChromaDB + OpenAI · n8n RAG pipeline
      </p>
    </div>
  );
}
