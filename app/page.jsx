'use client';

import { useState } from 'react';

// ── Syntax-highlight a JSON string ────────────────────────────────────────────
function highlightJSON(json) {
  const escaped = json
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      let cls = 'json-number';
      if (/^"/.test(match)) {
        cls = /:$/.test(match) ? 'json-key' : 'json-string';
      } else if (/true|false/.test(match)) {
        cls = 'json-bool';
      } else if (/null/.test(match)) {
        cls = 'json-null';
      }
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

// ── Verdict badge ─────────────────────────────────────────────────────────────
function VerdictBadge({ verdict }) {
  if (!verdict) return null;
  const v = verdict.toUpperCase();
  let cls = 'badge';
  let icon = '●';

  if (v.includes('APPROVED'))      { cls += ' badge-approved'; icon = '✓'; }
  else if (v.includes('DENIED'))   { cls += ' badge-denied';   icon = '✕'; }
  else                             { cls += ' badge-review';   icon = '⚠'; }

  return <span className={cls}>{icon} {verdict}</span>;
}

// ── Urgency tier badge ────────────────────────────────────────────────────────
function TierBadge({ tier }) {
  if (!tier) return null;
  let cls = 'badge tier-badge';
  if (tier.includes('P1'))      cls += ' tier-p1';
  else if (tier.includes('P2')) cls += ' tier-p2';
  else                          cls += ' tier-p3';
  return <span className={cls}>{tier}</span>;
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Home() {
  const [complaint, setComplaint] = useState('');
  const [loading, setLoading]     = useState(false);
  const [result, setResult]       = useState(null);   // parsed JSON
  const [rawText, setRawText]     = useState(null);   // fallback raw string
  const [error, setError]         = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!complaint.trim()) return;

    setLoading(true);
    setResult(null);
    setRawText(null);
    setError(null);

    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaint }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || `Request failed (${res.status})`);
        return;
      }

      if (data.result) {
        setResult(data.result);
      } else if (data.raw) {
        setRawText(data.raw);
      }
    } catch (err) {
      setError(err.message || 'Network error — please try again.');
    } finally {
      setLoading(false);
    }
  }

  const meta    = result?.ticket_metadata;
  const policy  = result?.policy_alignment;
  const jsonStr = result ? JSON.stringify(result, null, 2) : rawText ?? '';

  return (
    <>
      {/* ── Header ── */}
      <header className="header">
        <h1>Compliance <span>Triage</span> Engine</h1>
        <p>
          Submit a customer complaint and get an instant structured verdict
          powered by Gemini&nbsp;2.5&nbsp;Pro.
        </p>
      </header>

      {/* ── Input card ── */}
      <main className="card">
        <form onSubmit={handleSubmit}>
          <label htmlFor="complaint">Customer Complaint</label>
          <textarea
            id="complaint"
            placeholder="e.g. 'Our production server has been down for 3 hours and we're losing clients — no one from your team has responded to our SLA ticket raised 6 hours ago.'"
            value={complaint}
            onChange={(e) => setComplaint(e.target.value)}
            disabled={loading}
            required
          />
          <button type="submit" disabled={loading || !complaint.trim()}>
            {loading && <span className="spinner" />}
            {loading ? 'Analysing…' : 'Submit Complaint'}
          </button>
        </form>

        {/* ── Error ── */}
        {error && (
          <div className="error-banner">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* ── Structured result ── */}
        {(result || rawText) && (
          <div className="result-section">
            <hr className="divider" />
            <h2>Triage Result</h2>

            {/* Badges row */}
            {(policy?.compliance_verdict || meta?.urgency_tier) && (
              <div className="verdict-row">
                <VerdictBadge verdict={policy?.compliance_verdict} />
                <TierBadge    tier={meta?.urgency_tier} />
              </div>
            )}

            {/* Summary cards */}
            {(meta?.isolated_issue || policy?.verdict_rationale) && (
              <div className="summary-grid">
                {meta?.isolated_issue && (
                  <div className="summary-card">
                    <div className="s-label">Isolated Issue</div>
                    <div className="s-value">{meta.isolated_issue}</div>
                  </div>
                )}
                {policy?.verdict_rationale && (
                  <div className="summary-card">
                    <div className="s-label">Rationale</div>
                    <div className="s-value">{policy.verdict_rationale}</div>
                  </div>
                )}
              </div>
            )}

            {/* Raw JSON */}
            <h2 style={{ marginTop: '1rem' }}>Raw JSON Output</h2>
            <div className="json-block">
              <pre
                dangerouslySetInnerHTML={{ __html: highlightJSON(jsonStr) }}
              />
            </div>
          </div>
        )}
      </main>
    </>
  );
}
