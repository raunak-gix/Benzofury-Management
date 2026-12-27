export default function OpponentScouting() {
  return (
    <>
          {/* ================= OPPONENT SCOUTING BOARD (MSL 2027) ================= */}
          <section id="opponent-section" className="opponent-section" aria-label="Opponent Teams Scouting Board">
            <div className="card archive-card">
              <div className="archive-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h3 className="archive-card-title" style={{ color: '#fecdd3' }}>Opponent Scouting &bull; MSL 2027</h3>
                  <span id="opp-count-pill" className="pill-count">3 Teams</span>
                </div>
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>Drag players to study moves &bull; Tap 2 to swap</span>
              </div>

              <div className="opp-team-strip">
                <div id="opp-team-pills" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '7px' }}></div>
                <form id="opp-add-form" className="opp-add-form">
                  <input id="opp-new-name" className="profile-input" type="text" maxLength={40} required placeholder="Add opponent team..." style={{ width: '185px', height: '32px' }} />
                  <button className="btn" type="submit" style={{ height: '32px', padding: '0 12px', borderColor: 'var(--rose-border)', color: '#fecdd3' }}>+ Add Team</button>
                </form>
              </div>

              <div className="opp-workspace">
                <div className="opp-pitch-wrap">
                  <div className="opp-toolbar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                      <label htmlFor="opp-formation-select" style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Shape</label>
                      <select id="opp-formation-select" className="phase-select" style={{ width: '120px', height: '30px' }}>
                        <option value="4-4-2">4-4-2</option>
                        <option value="4-3-3">4-3-3</option>
                        <option value="4-2-3-1">4-2-3-1</option>
                        <option value="3-5-2">3-5-2</option>
                        <option value="5-3-2">5-3-2</option>
                        <option value="4-1-4-1">4-1-4-1</option>
                        <option value="4-5-1">4-5-1</option>
                      </select>
                      <button id="opp-snap-btn" className="tool-btn" type="button" style={{ height: '30px' }}>Snap</button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <button id="opp-draw-btn" className="tool-btn is-draw" type="button" style={{ height: '30px' }}>Draw Moves</button>
                      <button id="opp-undo-ink-btn" className="tool-btn" type="button" style={{ height: '30px' }}>Undo</button>
                      <button id="opp-clear-ink-btn" className="tool-btn btn-danger" type="button" style={{ height: '30px' }}>Clear</button>
                      <button id="opp-delete-btn" className="tool-btn btn-danger" type="button" style={{ height: '30px' }} title="Delete selected opponent team">Delete Team</button>
                    </div>
                  </div>

                  <div className="opp-pitch-outer">
                    <div id="opp-pitch" className="opp-pitch">
                      <svg className="pitch-markings" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true">
                        <rect x="3" y="3" width="94" height="124" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                        <line x1="3" y1="65" x2="97" y2="65" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                        <circle cx="50" cy="65" r="12" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                        <circle cx="50" cy="65" r="0.9" fill="rgba(255,255,255,0.85)" />
                        <rect x="21" y="3" width="58" height="20" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                        <rect x="35" y="3" width="30" height="7" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                        <rect x="21" y="107" width="58" height="20" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                        <rect x="35" y="120" width="30" height="7" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                      </svg>
                      <div id="opp-team-watermark" className="attack-pill top" style={{ borderColor: 'rgba(251,113,133,0.45)', color: '#ffe4e6' }}>TITANS FC</div>
                      <div id="opp-players-layer" className="players-layer"></div>
                      <canvas id="opp-draw-canvas" className="opp-draw-canvas"></canvas>
                    </div>
                  </div>
                </div>

                <div className="opp-side">
                  <div>
                    <div className="squad-section-header">
                      <span id="opp-notes-heading">Scouting Notes — Titans FC</span>
                      <span className="pill-count">Auto-saved</span>
                    </div>
                    <textarea id="opp-notes-input" className="coach-textarea" style={{ minHeight: '130px', marginTop: '6px' }} placeholder="Key threats, preferred build-up side, pressing weakness, set-piece setups..."></textarea>
                  </div>

                  <div>
                    <div className="squad-section-header" style={{ marginBottom: '8px' }}>
                      <span>Opponent Squad (Tap 2 to Swap / Sub)</span>
                      <span id="opp-roster-count" className="pill-count">11 Players</span>
                    </div>
                    <ul id="opp-roster-list" className="opp-roster-grid"></ul>
                  </div>
                </div>
              </div>
            </div>
          </section>
    </>
  );
}
