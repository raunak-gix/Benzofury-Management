export default function Header() {
  return (
    <>
          {/* ================= BROADCAST HEADER ================= */}
          <header className="card topbar">
            <div className="brand">
              <div className="crest-wrap">
                <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
              </div>
              <div>
                <div className="brand-title-row">
                  <h1 className="brand-title">Benzofury FC</h1>
                  <span className="season-pill">MSL 2027</span>
                </div>
                <p className="brand-sub">11-a-Side Interactive Tactical Studio &bull; Drag, Swap &amp; Draw</p>
              </div>
            </div>

            <div className="topbar-right">
              <div id="sync-pill" className="sync-pill" title="Shared stage status">
                <span className="sync-dot"></span>
                <span id="sync-text">Synced</span>
              </div>
              <button id="undo-btn" className="btn" type="button" disabled title="Undo last change (Ctrl+Z)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></svg>
                Undo
              </button>
              <button id="export-png-btn" className="btn btn-primary" type="button" title="Download high-res matchday graphic as PNG">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                Export PNG
              </button>
              <button id="wa-card-btn" className="btn wa-btn-green" type="button" title="Export WhatsApp-ready Matchday graphic (1080×1350)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
                Matchday Card
              </button>
              <button id="reset-btn" className="btn btn-danger" type="button" title="Restore default Starting XI, Bench & Positions">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
                Reset
              </button>
              <button id="notif-bell-btn" className="notif-bell-btn" type="button" title="Notifications & Match Reminders" aria-label="Notifications">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
                <span id="notif-badge" className="notif-badge">0</span>
              </button>
              <div id="user-chip" className="user-chip">
                <span id="user-avatar" className="user-avatar">U</span>
                <span id="user-name" className="user-name">User</span>
                <span id="user-role-badge" className="role-pill is-viewer">VIEWER</span>
                <button id="manage-users-btn" className="manage-users-btn" type="button" title="Manage Admin & Viewer access">Users</button>
                <button id="logout-btn" className="logout-btn" type="button" title="Save & sign out so another user can continue">Sign out</button>
              </div>
              <div className="active-formation-badge">
                <div className="afb-meta">
                  <div id="header-category" className="afb-cat">Main / Primary</div>
                  <div id="header-formation" className="afb-name">3-2-3-1-1</div>
                </div>
              </div>
            </div>
          </header>

          <div id="remote-update-banner" className="remote-update-banner" role="status">
            <span id="remote-update-text">Another user saved a newer stage.</span>
            <button id="load-remote-btn" className="btn btn-primary" type="button" style={{ height: '28px', padding: '0 12px', fontSize: '11.5px' }}>Load Latest</button>
          </div>
    </>
  );
}
