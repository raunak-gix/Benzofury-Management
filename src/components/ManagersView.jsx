import { useMemo, useState } from 'react';
import { MANAGERS_2027 } from '../data/managers.js';

export default function ManagersView() {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MANAGERS_2027;
    return MANAGERS_2027.filter((m) => m.name.toLowerCase().includes(q));
  }, [query]);

  return (
    <section id="managers-view" className="managers-view" aria-label="MSL 2027 Hub">
      {/* Hero */}
      <div className="card archive-hero">
        <div className="archive-hero-left">
          <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
            <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
          </div>
          <div style={{ flex: '1', minWidth: '0' }}>
            <div className="archive-season-kicker">Benzofury FC &bull; Current Season</div>
            <h2 className="archive-season-title">MSL 2027</h2>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Player Profiles &bull; Coaching Staff &bull; Managers
            </p>
          </div>
        </div>
        <div className="archive-stats">
          <div className="archive-stat is-gd">
            <div className="archive-stat-val">20</div>
            <div className="archive-stat-lbl">Players</div>
          </div>
          <div className="archive-stat is-draw">
            <div className="archive-stat-val">5</div>
            <div className="archive-stat-lbl">Coaches</div>
          </div>
          <div className="archive-stat is-win">
            <div className="archive-stat-val">{MANAGERS_2027.length}</div>
            <div className="archive-stat-lbl">Managers</div>
          </div>
        </div>
      </div>

      {/* Player Profiles (Database-backed + Google Sheet Sync) */}
      <div className="card archive-card msl27-hub-card">
        <div id="tab-profiles" className="msl27-panel">
          <div id="profiles-list-view" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="archive-card-head">
              <div>
                <h3 className="archive-card-title">Player Profiles</h3>
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>Database-backed ratings, availability, contact &amp; Google Sheet sync</span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button id="sync-sheet-btn" className="tool-btn" type="button" style={{ height: '30px', padding: '0 11px', fontSize: '11px' }} title="Pull latest data from Google Sheet (auto-syncs every 60s)">&#8635; Sync Sheet</button>
                <span id="profiles-count" className="pill-count">20 Profiles</span>
              </div>
            </div>
            <div id="profiles-filter-row" className="squad-filter-row msl27-prof-filters" role="group" aria-label="Filter profiles by position">
              <button className="squad-filter-btn is-active" data-ppos="ALL" type="button">All</button>
              <button className="squad-filter-btn" data-ppos="GK" type="button">GK</button>
              <button className="squad-filter-btn" data-ppos="DEF" type="button">DEF</button>
              <button className="squad-filter-btn" data-ppos="MID" type="button">MID</button>
              <button className="squad-filter-btn" data-ppos="FWD" type="button">FWD</button>
            </div>
            <ul id="profiles-list" className="profiles-list msl27-profiles-grid"></ul>
          </div>

          <form id="profile-editor" className="profile-editor msl27-profile-editor">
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
      </div>

      {/* Coaching Staff (Static) */}
      <div className="card archive-card msl27-hub-card">
        <div id="tab-coaches" className="msl27-panel">
          <div className="archive-card-head">
            <div>
              <h3 className="archive-card-title">Coaching Staff</h3>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>MSL 2027 Coaches</span>
            </div>
            <span id="coaches-count-pill" className="pill-count">5 Coaches</span>
          </div>
          <div id="coach-grid" className="coach-grid msl27-coach-grid"></div>
        </div>
      </div>

      {/* Managers */}
      <div className="card archive-card msl27-hub-card">
        <div className="archive-card-head">
          <div>
            <h3 className="archive-card-title">Managers</h3>
            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>MSL 2027 Management Team</span>
          </div>
          <span className="pill-count">{filtered.length} Manager{filtered.length === 1 ? '' : 's'}</span>
        </div>

        <input
          type="search"
          className="mgr-search"
          placeholder="Search manager name..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search managers"
        />

        {filtered.length === 0 ? (
          <div className="mgr-empty">No managers match &ldquo;{query}&rdquo;.</div>
        ) : (
          <div className="mgr-grid">
            {filtered.map((mgr) => (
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
                    if (cap) cap.textContent = `${mgr.name} — MSL 2027 Manager`;
                    overlay.classList.add('is-open');
                  }
                }}
              >
                <div className="mgr-photo-wrap">
                  <img
                    className="mgr-photo"
                    src={mgr.photo}
                    alt={mgr.name}
                    loading="lazy"
                  />
                </div>
                <div className="mgr-card-footer">
                  <div className="mgr-name" title={mgr.name}>{mgr.name}</div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
