export default function StudioPanel() {
  return (
    <>
            {/* Right: Studio Panel */}
            <aside className="card studio-panel">
              <nav className="panel-tabs" role="tablist">
                <button className="panel-tab is-active" data-tab="tactics" role="tab">Tactics</button>
                <button className="panel-tab" data-tab="squad" role="tab">Squad</button>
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

              {/* Tab 3: Login Log */}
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
