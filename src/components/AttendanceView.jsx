export default function AttendanceView() {
  return (
    <>
          {/* ================= PLAYER ATTENDANCE VIEW ================= */}
          <section id="attendance-view" className="attendance-view" aria-label="Player Attendance Tracker">
            <div className="card archive-hero">
              <div className="archive-hero-left">
                <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
                  <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
                </div>
                <div style={{ flex: '1', minWidth: '0' }}>
                  <div className="archive-season-kicker">Training &amp; Matchday Roll Call</div>
                  <h2 className="archive-season-title">Player Attendance &mdash; MSL 2027</h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Track Present (<strong>P</strong>), Late (<strong>L</strong>), and Absent (<strong>A</strong>) per session with live attendance % for every player.</p>
                </div>
              </div>
              <div className="archive-stats">
                <div className="archive-stat"><div id="att-stat-sessions" className="archive-stat-val">0</div><div className="archive-stat-lbl">Sessions</div></div>
                <div className="archive-stat is-win"><div id="att-stat-present" className="archive-stat-val">0</div><div className="archive-stat-lbl">Present</div></div>
                <div className="archive-stat is-draw"><div id="att-stat-late" className="archive-stat-val">0</div><div className="archive-stat-lbl">Late</div></div>
                <div className="archive-stat is-loss"><div id="att-stat-absent" className="archive-stat-val">0</div><div className="archive-stat-lbl">Absent</div></div>
                <div className="archive-stat"><div id="att-stat-avg" className="archive-stat-val">0%</div><div className="archive-stat-lbl">Avg %</div></div>
              </div>
            </div>

            <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <form id="att-add-form" className="att-toolbar">
                <input id="att-date-input" className="profile-input" type="date" style={{ width: '155px' }} />
                <input id="att-title-input" className="profile-input" type="text" maxLength={40} placeholder="Optional note (e.g. Training, Fitness)" style={{ flex: '1', minWidth: '190px' }} />
                <button className="btn btn-primary" type="submit" style={{ height: '36px', padding: '0 13px', whiteSpace: 'nowrap' }}>+ Add Session</button>
                <button id="att-copy-btn" className="tool-btn" type="button" style={{ height: '36px', padding: '0 11px' }}>Copy Report</button>
                <button id="att-csv-btn" className="tool-btn" type="button" style={{ height: '36px', padding: '0 11px' }}>Export CSV</button>
              </form>

              <div className="pb-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span id="att-active-heading" className="pb-title">Attendance Sheet</span>
                  <span id="att-count-pill" className="pill-count">20 Players</span>
                </div>
                <div id="att-filters" className="pb-filters">
                  <button className="sp-chip is-active" data-att-pos="ALL" type="button">All (20)</button>
                  <button className="sp-chip" data-att-pos="GK" type="button">GK</button>
                  <button className="sp-chip" data-att-pos="DEF" type="button">DEF</button>
                  <button className="sp-chip" data-att-pos="MID" type="button">MID</button>
                  <button className="sp-chip" data-att-pos="FWD" type="button">FWD</button>
                </div>
              </div>

              <div className="att-sheet-wrap">
                <table id="att-sheet-table" className="att-sheet">
                  <thead id="att-thead"></thead>
                  <tbody id="att-tbody"></tbody>
                </table>
              </div>
            </div>
          </section>
    </>
  );
}
