export default function GroupsFixturesView() {
  return (
    <>
          {/* ================= MSL 2027 GROUPS & FIXTURES VIEW ================= */}
          <section id="fixtures-view" className="fixtures-view" aria-label="MSL 2027 Groups and Match Fixtures">
            <div className="card archive-hero">
              <div className="archive-hero-left">
                <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
                  <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
                </div>
                <div style={{ flex: '1', minWidth: '0' }}>
                  <div className="archive-season-kicker">Tournament Draw &bull; Live Standings</div>
                  <h2 className="archive-season-title">MSL 2027 &mdash; Groups &amp; Fixtures</h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>4 Groups &bull; 12 Teams &bull; 12 Group Stage Matches. Enter match scores below to auto-update group tables.</p>
                </div>
              </div>
              <div className="archive-stats">
                <div className="archive-stat"><div className="archive-stat-val">4</div><div className="archive-stat-lbl">Groups</div></div>
                <div className="archive-stat"><div className="archive-stat-val">12</div><div className="archive-stat-lbl">Teams</div></div>
                <div className="archive-stat"><div id="fx-stat-played" className="archive-stat-val">0</div><div className="archive-stat-lbl">Played</div></div>
                <div className="archive-stat is-win"><div id="fx-stat-left" className="archive-stat-val">12</div><div className="archive-stat-lbl">Left</div></div>
              </div>
            </div>

            <div id="fx-groups-grid" className="fx-groups-grid"></div>

            <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="pb-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span className="pb-title">Match Fixtures Schedule</span>
                  <span id="fx-count-pill" className="pill-count">12 Matches</span>
                </div>
                <div id="fx-filters" className="pb-filters">
                  <button className="sp-chip is-active" data-fx-filter="ALL" type="button">All (12)</button>
                  <button className="sp-chip" data-fx-filter="A" type="button">Group A</button>
                  <button className="sp-chip" data-fx-filter="B" type="button">Group B</button>
                  <button className="sp-chip" data-fx-filter="C" type="button">Group C</button>
                  <button className="sp-chip" data-fx-filter="D" type="button">Group D</button>
                  <button className="sp-chip" data-fx-filter="BENZO" type="button">Benzofury (2)</button>
                </div>
              </div>

              <div className="fx-table-wrap">
                <table className="fx-table">
                  <thead>
                    <tr>
                      <th className="num">#</th>
                      <th className="num">Grp</th>
                      <th>Team 1</th>
                      <th style={{ textAlign: 'center' }}>Score</th>
                      <th>Team 2</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody id="fx-tbody"></tbody>
                </table>
              </div>
            </div>

            {/* Knockout Stage Bracket (Auto-seeded from Group Standings) */}
            <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="pb-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span className="pb-title">Knockout Stage &bull; Road to the Final</span>
                  <span className="pill-count">Auto-seeded from Groups</span>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Top 2 from each group qualify &bull; Winners advance automatically</span>
              </div>
              <div id="ko-bracket" className="ko-grid"></div>
            </div>
          </section>
    </>
  );
}
