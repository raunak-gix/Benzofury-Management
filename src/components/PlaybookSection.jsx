export default function PlaybookSection() {
  return (
    <>
          {/* ================= TACTICAL PLAYBOOK / AI-SUGGESTED PLAYS ================= */}
          <section id="playbook-section" className="playbook-section" aria-label="Tactical Playbook and AI Suggested Plays">
            <div className="card playbook-card">
              <div className="pb-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span className="pb-title">Tactical Playbook &bull; Popular &amp; AI Plays</span>
                  <span id="pb-count-pill" className="pill-count">8 Plays</span>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Click <strong>Load &amp; Play</strong> to animate any move on the main pitch</span>
              </div>

              <form id="pb-gen-form" className="pb-gen-form">
                <input id="pb-prompt-input" className="profile-input" type="text" maxLength={220} placeholder="Ask AI to invent a play (e.g. Break down a 5-back low block, counter vs Jager, short corner)..." />
                <button id="pb-gen-btn" className="btn btn-primary" type="submit" style={{ height: '36px', padding: '0 14px', whiteSpace: 'nowrap' }}>&#10024; Generate AI Play</button>
              </form>

              <div id="pb-filters" className="pb-filters">
                <button className="sp-chip is-active" data-pb-cat="ALL" type="button">All</button>
                <button className="sp-chip" data-pb-cat="Build-Up" type="button">Build-Up</button>
                <button className="sp-chip" data-pb-cat="Attacking" type="button">Attacking</button>
                <button className="sp-chip" data-pb-cat="Pressing" type="button">Pressing</button>
                <button className="sp-chip" data-pb-cat="Set-Piece" type="button">Set-Piece</button>
                <button className="sp-chip" data-pb-cat="CUSTOM" type="button">Custom AI</button>
              </div>

              <div id="pb-grid" className="pb-grid"></div>
            </div>
          </section>
    </>
  );
}
