export default function LiveMatchday() {
  return (
    <>
          {/* ================= LIVE MATCHDAY MODE (#5) ================= */}
          <section id="matchday-section" className="matchday-section" aria-label="Live Matchday Tracker">
            <div className="card matchday-card">
              <div className="md-header">
                <div className="md-title-wrap">
                  <span className="md-title">Live Matchday Mode &bull; MSL 2027</span>
                  <span id="md-period-pill" className="md-period">Pre-Match</span>
                </div>
                <div className="md-controls">
                  <button id="md-start-btn" className="replay-btn" type="button">&#9654; Start</button>
                  <button id="md-period-btn" className="replay-btn" type="button">Next Half</button>
                  <button id="md-reset-btn" className="replay-btn" type="button">Reset Match</button>
                  <button id="md-save-notes-btn" className="btn btn-primary" type="button" style={{ height: '29px', padding: '0 11px', fontSize: '11px' }}>Save Report to Notes</button>
                </div>
              </div>

              <div className="md-scoreboard">
                <div className="md-team">
                  <span className="md-team-name">Benzofury FC</span>
                  <div className="md-score-row">
                    <button id="md-bf-minus" className="md-score-btn" type="button">&minus;</button>
                    <span id="md-bf-score" className="md-score">0</span>
                    <button id="md-bf-plus" className="md-score-btn" type="button">+</button>
                  </div>
                </div>
                <div className="md-clock-box">
                  <div id="md-clock" className="md-clock">00:00</div>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: '700', letterSpacing: '0.06em' }}>MATCH CLOCK</span>
                </div>
                <div className="md-team right">
                  <span id="md-opp-name" className="md-team-name">Opponent</span>
                  <div className="md-score-row">
                    <button id="md-opp-minus" className="md-score-btn" type="button">&minus;</button>
                    <span id="md-opp-score" className="md-score">0</span>
                    <button id="md-opp-plus" className="md-score-btn" type="button">+</button>
                  </div>
                </div>
              </div>

              <div className="md-event-bar">
                <select id="md-player-select" className="profile-select" aria-label="Primary player"></select>
                <select id="md-sub-select" className="profile-select" aria-label="Secondary player (Assist / Sub On)"></select>
                <div className="md-event-btns">
                  <button className="md-ev-btn goal" data-ev="GOAL" type="button">&#9917; Goal</button>
                  <button className="md-ev-btn assist" data-ev="ASSIST" type="button">Assist</button>
                  <button className="md-ev-btn yellow" data-ev="YELLOW" type="button">&#128993; YC</button>
                  <button className="md-ev-btn red" data-ev="RED" type="button">&#128308; RC</button>
                  <button className="md-ev-btn sub" data-ev="SUB" type="button">&#8644; Sub</button>
                </div>
              </div>

              <ul id="md-feed" className="md-feed"></ul>
            </div>
          </section>
    </>
  );
}
