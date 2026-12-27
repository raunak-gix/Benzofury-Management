import { MANAGERS_2025, PLAYERS_2025, MANAGERS_2026, PLAYERS_2026 } from '../data/managers.js';

export default function SeasonArchiveView() {
  return (
    <>
          {/* ================= MSL 2025 / 2026 SEASON ARCHIVE VIEW ================= */}
          <section id="archive-view" className="archive-view" aria-label="MSL Season Archive">
            <div className="card archive-hero">
              <div className="archive-hero-left">
                <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
                  <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
                </div>
                <div style={{ flex: '1', minWidth: '0' }}>
                  <div className="archive-season-kicker">Club Season Archive</div>
                  <h2 id="archive-season-title" className="archive-season-title">MSL 2025</h2>
                  <div className="archive-summary-row">
                    <input id="archive-summary-input" className="profile-input" type="text" maxLength={200} placeholder="Season highlight (e.g. Runners-up, Best Attack)..." />
                    <button id="archive-summary-save" className="btn btn-primary" type="button" style={{ height: '34px', padding: '0 12px', flexShrink: '0' }}>Save</button>
                  </div>
                </div>
              </div>
              <div id="archive-stats" className="archive-stats">
                <div className="archive-stat"><div id="stat-p" className="archive-stat-val">0</div><div className="archive-stat-lbl">P</div></div>
                <div className="archive-stat is-win"><div id="stat-w" className="archive-stat-val">0</div><div className="archive-stat-lbl">W</div></div>
                <div className="archive-stat is-draw"><div id="stat-d" className="archive-stat-val">0</div><div className="archive-stat-lbl">D</div></div>
                <div className="archive-stat is-loss"><div id="stat-l" className="archive-stat-val">0</div><div className="archive-stat-lbl">L</div></div>
                <div className="archive-stat"><div id="stat-gf" className="archive-stat-val">0</div><div className="archive-stat-lbl">GF</div></div>
                <div className="archive-stat"><div id="stat-ga" className="archive-stat-val">0</div><div className="archive-stat-lbl">GA</div></div>
                <div className="archive-stat is-gd"><div id="stat-gd" className="archive-stat-val">0</div><div className="archive-stat-lbl">GD</div></div>
              </div>
            </div>

            {/* Photo Gallery */}
            <div className="card archive-card">
              <div className="archive-card-head">
                <div>
                  <h3 className="archive-card-title">Season Photos</h3>
                  <span id="archive-photos-count" style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>0 Photos</span>
                </div>
                <div className="photo-upload-bar">
                  <input id="archive-photo-caption" className="profile-input" type="text" maxLength={120} placeholder="Optional caption..." style={{ width: '190px' }} />
                  <input id="archive-photo-input" type="file" accept="image/*" multiple hidden />
                  <button id="archive-photo-btn" className="btn btn-primary" type="button" style={{ height: '34px' }}>+ Add Photos</button>
                </div>
              </div>
              <div id="archive-photo-grid" className="photo-grid"></div>
            </div>

            {/* Matches & Past Squad */}
            <div className="archive-grid-2">
              {/* Matches / Scorelines */}
              <div className="card archive-card">
                <div className="archive-card-head">
                  <h3 className="archive-card-title">Match Scorelines</h3>
                  <span id="archive-matches-count" className="pill-count">0 Matches</span>
                </div>
                <form id="archive-match-form" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="match-form">
                    <div className="profile-field">
                      <label htmlFor="m-opponent">Opponent</label>
                      <input id="m-opponent" className="profile-input" type="text" maxLength={60} required placeholder="e.g. Titans FC" />
                    </div>
                    <div className="profile-field">
                      <label htmlFor="m-bf-score">BF Score</label>
                      <input id="m-bf-score" className="profile-input" type="number" min="0" max="99" defaultValue="0" required />
                    </div>
                    <div className="profile-field">
                      <label htmlFor="m-opp-score">Opp</label>
                      <input id="m-opp-score" className="profile-input" type="number" min="0" max="99" defaultValue="0" required />
                    </div>
                    <div className="profile-field">
                      <label htmlFor="m-round">Stage / Round</label>
                      <input id="m-round" className="profile-input" type="text" maxLength={40} placeholder="e.g. Final" />
                    </div>
                  </div>
                  <div className="match-form-row2">
                    <div className="profile-field">
                      <label htmlFor="m-date">Date (Optional)</label>
                      <input id="m-date" className="profile-input" type="text" maxLength={30} placeholder="e.g. Mar 2025" />
                    </div>
                    <div className="profile-field">
                      <label htmlFor="m-scorers">Scorers / Notes</label>
                      <input id="m-scorers" className="profile-input" type="text" maxLength={200} placeholder="e.g. Kundan (2), Jishnu (1)" />
                    </div>
                    <button className="btn btn-primary" type="submit" style={{ height: '34px', padding: '0 14px' }}>+ Add</button>
                  </div>
                </form>
                <ul id="archive-match-list" className="match-list"></ul>
              </div>

              {/* Past Squad / Players */}
              <div className="card archive-card">
                <div className="archive-card-head">
                  <h3 className="archive-card-title">Past Squad</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button id="archive-copy-squad-btn" className="tool-btn" type="button" style={{ height: '26px', padding: '0 9px', fontSize: '10.5px' }}>Import 2027 XI+Bench</button>
                    <span id="archive-players-count" className="pill-count">0 Players</span>
                  </div>
                </div>
                <form id="archive-player-form" style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div className="past-player-form">
                    <div className="profile-field">
                      <label htmlFor="ap-name">Player Name</label>
                      <input id="ap-name" className="profile-input" type="text" maxLength={48} required placeholder="Full or past name" />
                    </div>
                    <div className="profile-field">
                      <label htmlFor="ap-pos">Pos</label>
                      <select id="ap-pos" className="profile-select">
                        <option value="GK">GK</option>
                        <option value="DEF">DEF</option>
                        <option value="MID" defaultSelected>MID</option>
                        <option value="FWD">FWD</option>
                      </select>
                    </div>
                    <div className="profile-field">
                      <label htmlFor="ap-num">No.</label>
                      <input id="ap-num" className="profile-input" type="number" min="1" max="99" placeholder="#" />
                    </div>
                    <button className="btn btn-primary" type="submit" style={{ height: '34px', padding: '0 12px' }}>+ Add</button>
                  </div>
                  <input id="ap-note" className="profile-input" type="text" maxLength={60} placeholder="Optional note (e.g. Captain, Top Scorer, Golden Glove)..." />
                </form>
                <ul id="archive-player-list" className="past-player-list"></ul>
              </div>
            </div>

            {/* MSL 2025 Managers */}
            <div id="archive-managers-2025" className="card archive-card">
              <div className="archive-card-head">
                <div>
                  <h3 className="archive-card-title">Managers</h3>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>MSL 2025 Management Team</span>
                </div>
                <span className="pill-count">{MANAGERS_2025.length} Managers</span>
              </div>
              <div className="mgr-grid mgr-grid-square">
                {MANAGERS_2025.map((mgr) => (
                  <article
                    key={mgr.id}
                    className="mgr-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      const overlay = document.getElementById('lightbox-overlay');
                      const img = document.getElementById('lightbox-img');
                      const cap = document.getElementById('lightbox-caption');
                      if (overlay && img) {
                        img.src = mgr.photo;
                        if (cap) cap.textContent = `${mgr.name} — MSL 2025 Manager`;
                        overlay.classList.add('is-open');
                      }
                    }}
                  >
                    <div className="mgr-photo-wrap">
                      <img className="mgr-photo" src={mgr.photo} alt={mgr.name} loading="lazy" />
                    </div>
                    <div className="mgr-card-footer">
                      <div className="mgr-name" title={mgr.name}>{mgr.name}</div>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* MSL 2025 Players */}
            <div id="archive-players-2025" className="card archive-card">
              <div className="archive-card-head">
                <div>
                  <h3 className="archive-card-title">Players</h3>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>MSL 2025 Squad Cards</span>
                </div>
                <span className="pill-count">{PLAYERS_2025.length} Players</span>
              </div>
              <div className="mgr-grid mgr-grid-square">
                {PLAYERS_2025.map((pl) => (
                  <article
                    key={pl.id}
                    className="mgr-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      const overlay = document.getElementById('lightbox-overlay');
                      const img = document.getElementById('lightbox-img');
                      const cap = document.getElementById('lightbox-caption');
                      if (overlay && img) {
                        img.src = pl.photo;
                        if (cap) cap.textContent = `${pl.name} — MSL 2025 Player`;
                        overlay.classList.add('is-open');
                      }
                    }}
                  >
                    <div className="mgr-photo-wrap">
                      <img className="mgr-photo" src={pl.photo} alt={pl.name} loading="lazy" />
                    </div>
                    <div className="mgr-card-footer">
                      <div className="mgr-name" title={pl.name}>{pl.name}</div>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* MSL 2026 Managers */}
            <div id="archive-managers-2026" className="card archive-card">
              <div className="archive-card-head">
                <div>
                  <h3 className="archive-card-title">Managers</h3>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>MSL 2026 Management Team</span>
                </div>
                <span className="pill-count">{MANAGERS_2026.length} Managers</span>
              </div>
              <div className="mgr-grid mgr-grid-2026">
                {MANAGERS_2026.map((mgr) => (
                  <article
                    key={mgr.id}
                    className="mgr-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      const overlay = document.getElementById('lightbox-overlay');
                      const img = document.getElementById('lightbox-img');
                      const cap = document.getElementById('lightbox-caption');
                      if (overlay && img) {
                        img.src = mgr.photo;
                        if (cap) cap.textContent = `${mgr.name} — MSL 2026 Manager`;
                        overlay.classList.add('is-open');
                      }
                    }}
                  >
                    <div className="mgr-photo-wrap">
                      <img className="mgr-photo" src={mgr.photo} alt={mgr.name} loading="lazy" />
                    </div>
                    <div className="mgr-card-footer">
                      <div className="mgr-name" title={mgr.name}>{mgr.name}</div>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* MSL 2026 Players */}
            <div id="archive-players-2026" className="card archive-card">
              <div className="archive-card-head">
                <div>
                  <h3 className="archive-card-title">Players</h3>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>MSL 2026 Squad Cards</span>
                </div>
                <span className="pill-count">{PLAYERS_2026.length} Players</span>
              </div>
              <div className="mgr-grid mgr-grid-square">
                {PLAYERS_2026.map((pl) => (
                  <article
                    key={pl.id}
                    className="mgr-card"
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      const overlay = document.getElementById('lightbox-overlay');
                      const img = document.getElementById('lightbox-img');
                      const cap = document.getElementById('lightbox-caption');
                      if (overlay && img) {
                        img.src = pl.photo;
                        if (cap) cap.textContent = `${pl.name} — MSL 2026 Player`;
                        overlay.classList.add('is-open');
                      }
                    }}
                  >
                    <div className="mgr-photo-wrap">
                      <img className="mgr-photo" src={pl.photo} alt={pl.name} loading="lazy" />
                    </div>
                    <div className="mgr-card-footer">
                      <div className="mgr-name" title={pl.name}>{pl.name}</div>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <div id="archive-updated-meta" style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'right', padding: '0 4px' }}></div>
          </section>
    </>
  );
}
