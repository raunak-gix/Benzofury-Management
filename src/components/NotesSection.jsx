export default function NotesSection() {
  return (
    <>
          {/* ================= MATCHDAY NOTES & SAVED PRESETS (MSL 2027) ================= */}
          <section id="notes-section" className="notes-section" aria-label="Matchday Notes and Presets">
            <div className="card archive-card">
              <div className="notes-grid-2">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="squad-section-header">
                    <span id="coach-note-heading">Matchday Note (3-2-3-1-1)</span>
                    <span className="pill-count">Auto-saved</span>
                  </div>
                  <textarea id="coach-note-input" className="coach-textarea" style={{ minHeight: '140px' }} placeholder="Add set-piece roles, pressing triggers, marking assignments, or halftime tweaks..."></textarea>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="squad-section-header">
                    <span>Saved Lineup Presets</span>
                    <span id="presets-count" className="pill-count">0 Saved</span>
                  </div>
                  <form id="preset-form" className="preset-form">
                    <input id="preset-name-input" className="squad-search" type="text" maxLength={40} placeholder="e.g. vs Titans Away..." />
                    <button className="btn btn-primary" type="submit">Save</button>
                  </form>
                  <div id="preset-list" className="preset-list" style={{ marginTop: '4px' }}></div>
                </div>
              </div>
            </div>
          </section>
    </>
  );
}
