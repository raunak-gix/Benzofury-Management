export default function StudioPanel() {
  return (
    <>
            {/* Right: Studio Panel */}
            <aside className="card studio-panel">
              <nav className="panel-tabs" role="tablist">
                <button className="panel-tab is-active" data-tab="tactics" role="tab">Tactics</button>
                <button className="panel-tab" data-tab="squad" role="tab">Squad</button>
                <button className="panel-tab" data-tab="profiles" role="tab">Profiles</button>
                <button className="panel-tab" data-tab="coaches" role="tab">Coaches</button>
                <button className="panel-tab" data-tab="log" role="tab">Log</button>
              </nav>

              {/* Tab 1: Tactics */}
              <div id="tab-tactics" className="panel-body is-active">
                <div className="tactic-header">
                  <div>
                    <span id="note-category" className="fc-tag cat-Main">Main / Primary</span>
                    <h2 id="note-title" className="tactic-title">3-2-3-1-1</h2>
                  </div>
                  <div className="shape-split">
                    <div className="shape-split-label">Outfield Split</div>
                    <div id="shape-split-value" className="shape-split-value">
                      <span className="c-def">3</span>&middot;<span className="c-mid">6</span>&middot;<span className="c-fwd">1</span>
                    </div>
                  </div>
                </div>

                <p id="note-summary" className="tactic-summary"></p>

                {/* Live Geometry Metrics calculated from coordinates */}
                <div className="live-metrics">
                  <div className="metric-box">
                    <div id="metric-width" className="metric-val">--</div>
                    <div className="metric-label">Shape Width</div>
                  </div>
                  <div className="metric-box">
                    <div id="metric-depth" className="metric-val">--</div>
                    <div className="metric-label">Line Depth</div>
                  </div>
                  <div className="metric-box">
                    <div id="metric-height" className="metric-val">--</div>
                    <div className="metric-label">Press Height</div>
                  </div>
                </div>

                {/* Tactical Profile Bars */}
                <div className="ratings-card">
                  <div className="rating-row">
                    <span className="rating-name">Possession</span>
                    <div className="rating-track"><div id="bar-possession" className="rating-fill" style={{ background: 'linear-gradient(90deg,#0284c7,#38bdf8)', width: '85%' }}></div></div>
                    <span id="val-possession" className="rating-num">85</span>
                  </div>
                  <div className="rating-row">
                    <span className="rating-name">Attack Threat</span>
                    <div className="rating-track"><div id="bar-attack" className="rating-fill" style={{ background: 'linear-gradient(90deg,#f59e0b,#fb7185)', width: '78%' }}></div></div>
                    <span id="val-attack" className="rating-num">78</span>
                  </div>
                  <div className="rating-row">
                    <span className="rating-name">Def Solidity</span>
                    <div className="rating-track"><div id="bar-defense" className="rating-fill" style={{ background: 'linear-gradient(90deg,#6366f1,#38bdf8)', width: '80%' }}></div></div>
                    <span id="val-defense" className="rating-num">80</span>
                  </div>
                  <div className="rating-row">
                    <span className="rating-name">Width Spread</span>
                    <div className="rating-track"><div id="bar-width" className="rating-fill" style={{ background: 'linear-gradient(90deg,#38bdf8,#818cf8)', width: '72%' }}></div></div>
                    <span id="val-width" className="rating-num">72</span>
                  </div>
                </div>

                {/* Tactical Notes */}
                <div className="insight-list">
                  <div className="insight-box">
                    <div className="insight-label">Best For</div>
                    <div id="note-best" className="insight-text"></div>
                  </div>
                  <div className="insight-box sky">
                    <div className="insight-label">Key Strength</div>
                    <div id="note-strength" className="insight-text"></div>
                  </div>
                  <div className="insight-box amber">
                    <div className="insight-label">Watch Out For</div>
                    <div id="note-watch" className="insight-text"></div>
                  </div>
                </div>
              </div>

              {/* Tab 2: Squad */}
              <div id="tab-squad" className="panel-body">
                <input id="squad-search" className="squad-search" type="search" placeholder="Search player by name or position (GK, DEF, MID, FWD)..." />

                <div id="squad-filter-row" className="squad-filter-row" role="group" aria-label="Filter squad by position">
                  <button className="squad-filter-btn is-active" data-pos="ALL" type="button">All (20)</button>
                  <button className="squad-filter-btn" data-pos="GK" type="button">GK (2)</button>
                  <button className="squad-filter-btn" data-pos="DEF" type="button">DEF (6)</button>
                  <button className="squad-filter-btn" data-pos="MID" type="button">MID (7)</button>
                  <button className="squad-filter-btn" data-pos="FWD" type="button">FWD (5)</button>
                </div>

                <div>
                  <div className="squad-section-header">
                    <span>Starting XI</span>
                    <span id="starters-count" className="pill-count">11 Players</span>
                  </div>
                  <ul id="starters-list" className="roster-list"></ul>
                </div>

                <div>
                  <div className="squad-section-header">
                    <span>Substitutes Bench</span>
                    <span id="bench-count" className="pill-count">9 Players</span>
                  </div>
                  <ul id="bench-list" className="roster-list"></ul>
                </div>

                <div className="squad-actions">
                  <button id="copy-lineup-btn" className="btn" type="button">Copy Lineup Text</button>
                  <button id="squad-reset-btn" className="btn btn-danger" type="button">Reset Default XI</button>
                </div>
              </div>

              {/* Tab 3: Player Profiles (Database-backed + Google Sheet Sync) */}
              <div id="tab-profiles" className="panel-body">
                <div id="profiles-list-view" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="squad-section-header">
                    <span>Player Database</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <button id="sync-sheet-btn" className="tool-btn" type="button" style={{ height: '24px', padding: '0 8px', fontSize: '10px' }} title="Pull latest data from Google Sheet (auto-syncs every 60s)">&#8635; Sync Sheet</button>
                      <span id="profiles-count" className="pill-count">20 Profiles</span>
                    </div>
                  </div>
                  <div id="profiles-filter-row" className="squad-filter-row" role="group" aria-label="Filter profiles by position">
                    <button className="squad-filter-btn is-active" data-ppos="ALL" type="button">All</button>
                    <button className="squad-filter-btn" data-ppos="GK" type="button">GK</button>
                    <button className="squad-filter-btn" data-ppos="DEF" type="button">DEF</button>
                    <button className="squad-filter-btn" data-ppos="MID" type="button">MID</button>
                    <button className="squad-filter-btn" data-ppos="FWD" type="button">FWD</button>
                  </div>
                  <ul id="profiles-list" className="profiles-list"></ul>
                </div>

                <form id="profile-editor" className="profile-editor">
                  <div className="profile-editor-head">
                    <button id="profile-back-btn" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&larr; All Players</button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: '700' }}>OVR</span>
                      <span id="prof-ovr" className="ovr-badge">72</span>
                    </div>
                  </div>

                  <div id="prof-photo-banner" className="prof-photo-banner">
                    <img id="prof-hero-photo" className="prof-hero-photo" src="" alt="Player portrait" />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '0' }}>
                      <span id="prof-hero-name" style={{ fontSize: '14.5px', fontWeight: '800', color: '#f8fafc' }}></span>
                      <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#7dd3fc', letterSpacing: '0.05em', textTransform: 'uppercase' }}>Benzofury FC &bull; MSL 2027</span>
                    </div>
                  </div>

                  <div id="prof-fit-banner" className="profile-fit-banner">
                    <span id="prof-fit-text">On Bench</span>
                    <span id="prof-rec-pill" style={{ fontSize: '10.5px', fontWeight: '800' }}></span>
                  </div>

                  <div className="profile-grid-2">
                    <div className="profile-field">
                      <label htmlFor="prof-full-name">Full Name</label>
                      <input id="prof-full-name" className="profile-input" type="text" maxLength={48} required />
                    </div>
                    <div className="profile-field">
                      <label htmlFor="prof-short-name">Pitch Tag</label>
                      <input id="prof-short-name" className="profile-input" type="text" maxLength={20} required />
                    </div>
                  </div>

                  <div className="profile-grid-2">
                    <div className="profile-field">
                      <label htmlFor="prof-primary-pos">Primary Position</label>
                      <select id="prof-primary-pos" className="profile-select">
                        <option value="GK">GK — Goalkeeper</option>
                        <option value="DEF">DEF — Defender</option>
                        <option value="MID">MID — Midfielder</option>
                        <option value="FWD">FWD — Attacker</option>
                      </select>
                    </div>
                    <div className="profile-field">
                      <label htmlFor="prof-specific-role">Natural Role</label>
                      <select id="prof-specific-role" className="profile-select">
                        <option value="GK">GK</option>
                        <option value="CB">CB</option>
                        <option value="LCB">LCB</option>
                        <option value="RCB">RCB</option>
                        <option value="LB">LB</option>
                        <option value="RB">RB</option>
                        <option value="LWB">LWB</option>
                        <option value="RWB">RWB</option>
                        <option value="CDM">CDM</option>
                        <option value="CM">CM</option>
                        <option value="LCM">LCM</option>
                        <option value="RCM">RCM</option>
                        <option value="CAM">CAM</option>
                        <option value="LAM">LAM</option>
                        <option value="RAM">RAM</option>
                        <option value="LM">LM</option>
                        <option value="RM">RM</option>
                        <option value="LW">LW</option>
                        <option value="RW">RW</option>
                        <option value="CF">CF</option>
                        <option value="ST">ST</option>
                      </select>
                    </div>
                  </div>

                  <div className="profile-grid-2">
                    <div className="profile-field">
                      <label htmlFor="prof-secondary-pos">Secondary Role(s)</label>
                      <input id="prof-secondary-pos" className="profile-input" type="text" maxLength={40} placeholder="e.g. CDM, RB" />
                    </div>
                    <div className="profile-grid-2" style={{ gap: '6px' }}>
                      <div className="profile-field">
                        <label htmlFor="prof-jersey-num">No.</label>
                        <input id="prof-jersey-num" className="profile-input" type="number" min="1" max="99" placeholder="#" />
                      </div>
                      <div className="profile-field">
                        <label htmlFor="prof-foot">Foot</label>
                        <select id="prof-foot" className="profile-select">
                          <option value="Right">Right</option>
                          <option value="Left">Left</option>
                          <option value="Both">Both</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="stat-sliders">
                    <div id="prof-stats-title" className="stat-sliders-title pos-mid">
                      <span id="prof-stats-heading">MID Ratings</span>
                      <span>1 – 99</span>
                    </div>
                    <div className="stat-row">
                      <div className="stat-row-head"><span id="prof-lbl-pace">Pace</span><span id="prof-val-pace" className="stat-row-val">70</span></div>
                      <input id="prof-pace" className="stat-slider" type="range" min="1" max="99" defaultValue="70" />
                    </div>
                    <div className="stat-row">
                      <div className="stat-row-head"><span id="prof-lbl-shooting">Vision</span><span id="prof-val-shooting" className="stat-row-val">65</span></div>
                      <input id="prof-shooting" className="stat-slider" type="range" min="1" max="99" defaultValue="65" />
                    </div>
                    <div className="stat-row">
                      <div className="stat-row-head"><span id="prof-lbl-passing">Passing</span><span id="prof-val-passing" className="stat-row-val">70</span></div>
                      <input id="prof-passing" className="stat-slider" type="range" min="1" max="99" defaultValue="70" />
                    </div>
                    <div className="stat-row">
                      <div className="stat-row-head"><span id="prof-lbl-dribbling">Dribbling</span><span id="prof-val-dribbling" className="stat-row-val">70</span></div>
                      <input id="prof-dribbling" className="stat-slider" type="range" min="1" max="99" defaultValue="70" />
                    </div>
                    <div className="stat-row">
                      <div className="stat-row-head"><span id="prof-lbl-defending">Ball Winning</span><span id="prof-val-defending" className="stat-row-val">65</span></div>
                      <input id="prof-defending" className="stat-slider" type="range" min="1" max="99" defaultValue="65" />
                    </div>
                    <div className="stat-row">
                      <div className="stat-row-head"><span id="prof-lbl-stamina">Stamina</span><span id="prof-val-stamina" className="stat-row-val">75</span></div>
                      <input id="prof-stamina" className="stat-slider" type="range" min="1" max="99" defaultValue="75" />
                    </div>
                  </div>

                  <div className="profile-recommend-box">
                    <span>Stats suggest best fit: <strong id="prof-suggested-role">CM</strong></span>
                    <button id="prof-apply-rec-btn" className="tool-btn" type="button" style={{ height: '24px', padding: '0 8px', fontSize: '10px' }}>Use</button>
                  </div>

                  <div className="profile-grid-2">
                    <div className="profile-field">
                      <label htmlFor="prof-availability">Availability</label>
                      <select id="prof-availability" className="profile-select">
                        <option value="FIT">FIT</option>
                        <option value="DOUBTFUL">DOUBTFUL</option>
                        <option value="INJURED">INJURED</option>
                      </select>
                    </div>
                    <div className="profile-field">
                      <label htmlFor="prof-sheet-positions">Sheet Positions</label>
                      <input id="prof-sheet-positions" className="profile-input" type="text" readOnly placeholder="—" style={{ opacity: '0.75' }} />
                    </div>
                  </div>

                  <div className="contact-info-bar" aria-label="Player contact and Instagram">
                    <a id="prof-call-link" className="contact-phone-link is-disabled" href="#">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
                      <span id="prof-contact-text">No contact</span>
                    </a>
                    <a id="prof-ig-link" className="ig-icon-btn is-disabled" href="#" target="_blank" rel="noopener noreferrer" title="Instagram profile" aria-label="Open Instagram profile">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
                    </a>
                  </div>

                  <div className="profile-field">
                    <label htmlFor="prof-notes">Scouting / Role Details</label>
                    <textarea id="prof-notes" className="coach-textarea" style={{ minHeight: '74px' }} maxLength={400} placeholder="Strengths, pressing role, set-piece duties, injury notes..."></textarea>
                  </div>

                  <button id="prof-save-btn" className="btn btn-primary" type="submit" style={{ width: '100%', height: '38px', justifyContent: 'center' }}>Save Player Profile to Database</button>
                  <div id="prof-updated-meta" style={{ fontSize: '10.5px', color: 'var(--text-muted)', textAlign: 'center' }}></div>
                </form>
              </div>

              {/* Tab 4: Coaching Staff (Static) */}
              <div id="tab-coaches" className="panel-body">
                <div className="squad-section-header">
                  <span>Coaching Staff &bull; MSL 2027</span>
                  <span id="coaches-count-pill" className="pill-count">5 Coaches</span>
                </div>
                <div id="coach-grid" className="coach-grid"></div>
              </div>

              {/* Tab 5: Login Log */}
              <div id="tab-log" className="panel-body">
                <div className="log-summary-card">
                  <div className="log-summary-meta">
                    <span className="log-summary-title">Last Signed In</span>
                    <span id="log-last-editor" className="log-summary-text">No logins recorded yet</span>
                  </div>
                  <button id="refresh-log-btn" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px', flexShrink: '0' }}>Refresh</button>
                </div>
                <div className="squad-section-header">
                  <span>Login History</span>
                  <span id="log-count" className="pill-count">0 Logins</span>
                </div>
                <ul id="log-list" className="log-list"></ul>
              </div>
            </aside>
    </>
  );
}
