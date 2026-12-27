import { MSL_2027_SQUADS } from '../data/msl2027Squads.js';

const RIVAL_TEAMS = MSL_2027_SQUADS.filter((t) => !t.isBenzo);

export default function LiveMatchday() {
  return (
    <section id="matchday-section" className="matchday-view" aria-label="Live Matchday Center">
      {/* Top Broadcast Hero & Controls */}
      <div className="card mdv-hero">
        <div className="mdv-topbar">
          <div className="mdv-title-group">
            <span id="md-live-dot" className="mdv-live-dot" aria-hidden="true" />
            <div>
              <div className="archive-season-kicker">MSL 2027 &bull; Touchline Tracker</div>
              <h2 className="mdv-heading">Live Matchday Center</h2>
            </div>
            <span id="md-period-pill" className="md-period">Pre-Match</span>
          </div>

          <div className="mdv-top-actions">
            <select id="md-opp-select" className="profile-select mdv-opp-select" aria-label="Select opponent team">
              {RIVAL_TEAMS.map((t) => (
                <option key={t.id} value={t.name}>{t.name} (Grp {t.group})</option>
              ))}
            </select>
            <input id="md-venue-input" className="profile-input mdv-venue-input" type="text" maxLength={60} placeholder="Venue / Stage (e.g. Group C)" />
          </div>
        </div>

        {/* Big Broadcast Scoreboard */}
        <div className="mdv-scoreboard">
          <div className="mdv-team is-bf">
            <div className="mdv-team-badge">
              <img src="benzofury-logo.png" alt="Benzofury FC" className="club-logo-img" />
            </div>
            <span className="mdv-team-name">Benzofury FC</span>
            <div className="mdv-score-box">
              <button id="md-bf-minus" className="md-score-btn" type="button" aria-label="Subtract Benzofury goal">&minus;</button>
              <span id="md-bf-score" className="mdv-score">0</span>
              <button id="md-bf-plus" className="md-score-btn" type="button" aria-label="Add Benzofury goal">+</button>
            </div>
          </div>

          <div className="mdv-center">
            <div id="md-clock" className="mdv-clock">00:00</div>
            <div className="mdv-clock-btns">
              <button id="md-start-btn" className="btn btn-primary mdv-clock-primary" type="button">&#9654; Start</button>
              <button id="md-plus1-btn" className="tool-btn mdv-mini-btn" type="button">+1m</button>
              <button id="md-plus5-btn" className="tool-btn mdv-mini-btn" type="button">+5m</button>
              <button id="md-period-btn" className="tool-btn mdv-mini-btn" type="button">Next Half</button>
              <button id="md-reset-btn" className="tool-btn ps-danger-btn mdv-mini-btn" type="button">Reset</button>
            </div>
            <div id="md-period-pills" className="mdv-period-pills">
              <button type="button" className="mdv-ppill" data-period-idx="0">Pre</button>
              <button type="button" className="mdv-ppill" data-period-idx="1">1H</button>
              <button type="button" className="mdv-ppill" data-period-idx="2">HT</button>
              <button type="button" className="mdv-ppill" data-period-idx="3">2H</button>
              <button type="button" className="mdv-ppill" data-period-idx="4">FT</button>
            </div>
          </div>

          <div className="mdv-team is-opp">
            <div className="mdv-team-badge is-opp">OPP</div>
            <span id="md-opp-name" className="mdv-team-name">Opponent</span>
            <div className="mdv-score-box">
              <button id="md-opp-minus" className="md-score-btn" type="button" aria-label="Subtract opponent goal">&minus;</button>
              <span id="md-opp-score" className="mdv-score">0</span>
              <button id="md-opp-plus" className="md-score-btn" type="button" aria-label="Add opponent goal">+</button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Stats Counters */}
      <div className="mdv-stats-grid">
        <div className="card mdv-stat is-goal"><span id="md-stat-goals" className="mdv-stat-val">0</span><span className="mdv-stat-lbl">Goals</span></div>
        <div className="card mdv-stat is-save"><span id="md-stat-saves" className="mdv-stat-val">0</span><span className="mdv-stat-lbl">Saves</span></div>
        <div className="card mdv-stat is-yellow"><span id="md-stat-yc" className="mdv-stat-val">0</span><span className="mdv-stat-lbl">Yellow</span></div>
        <div className="card mdv-stat is-red"><span id="md-stat-rc" className="mdv-stat-val">0</span><span className="mdv-stat-lbl">Red</span></div>
        <div className="card mdv-stat is-sub"><span id="md-stat-subs" className="mdv-stat-val">0</span><span className="mdv-stat-lbl">Subs</span></div>
      </div>

      {/* Event Logger + Timeline Split */}
      <div className="mdv-body-grid">
        <div className="card mdv-panel">
          <div className="pb-head">
            <span className="pb-title">Log Match Event</span>
            <div className="mdv-side-switch" role="group" aria-label="Event team side">
              <button id="md-side-bf" type="button" className="mdv-side-btn is-active">Benzofury FC</button>
              <button id="md-side-opp" type="button" className="mdv-side-btn">Opponent</button>
            </div>
          </div>

          <div className="mdv-selects">
            <label className="ps-field-label">
              <span id="md-p1-label">Player / Scorer / Off</span>
              <select id="md-player-select" className="profile-select" aria-label="Primary player"></select>
            </label>
            <label className="ps-field-label">
              <span>Assist / Sub On (Optional)</span>
              <select id="md-sub-select" className="profile-select" aria-label="Secondary player"></select>
            </label>
          </div>

          <div className="mdv-event-grid">
            <button className="md-ev-btn goal" data-ev="GOAL" type="button">&#9917; Goal</button>
            <button className="md-ev-btn save" data-ev="SAVE" type="button">&#129508; Save</button>
            <button className="md-ev-btn yellow" data-ev="YELLOW" type="button">&#128993; Yellow Card</button>
            <button className="md-ev-btn red" data-ev="RED" type="button">&#128308; Red Card</button>
            <button className="md-ev-btn sub" data-ev="SUB" type="button">&#8644; Substitution</button>
            <button className="md-ev-btn corner" data-ev="CORNER" type="button">&#128681; Corner</button>
          </div>

          <label className="ps-field-label" style={{ marginTop: '6px' }}>
            Quick Touchline Notes
            <textarea id="md-notes-input" className="ps-textarea" style={{ minHeight: '78px' }} placeholder="Tactical shifts, opponent threats, half-time reminders..."></textarea>
          </label>

          <div className="mdv-export-row">
            <button id="md-finish-log-btn" className="btn mdv-finish-btn" type="button" style={{ height: '38px', padding: '0 14px', width: '100%' }}>&#9989; Finish &amp; Log Match (Start Fresh)</button>
            <button id="md-copy-wa-btn" className="btn wa-green-btn" type="button" style={{ height: '36px', padding: '0 14px', flex: '1' }}>Copy WhatsApp Report</button>
            <button id="md-save-notes-btn" className="btn btn-primary" type="button" style={{ height: '36px', padding: '0 14px', flex: '1' }}>Save Report to Notes</button>
          </div>
        </div>

        <div className="card mdv-panel">
          <div className="pb-head">
            <span className="pb-title">Live Match Timeline</span>
            <span id="md-events-count" className="pill-count">0 Events</span>
          </div>
          <ul id="md-feed" className="mdv-feed"></ul>
        </div>
      </div>

      {/* Logged Matches History */}
      <div className="card mdv-panel mdv-history-card">
        <div className="pb-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span className="pb-title">Logged Matches History</span>
            <span id="md-history-count" className="pill-count">0 Matches</span>
          </div>
          <div className="mdv-history-stats">
            <span className="mdv-hstat">P <strong id="md-hist-p">0</strong></span>
            <span className="mdv-hstat is-win">W <strong id="md-hist-w">0</strong></span>
            <span className="mdv-hstat is-draw">D <strong id="md-hist-d">0</strong></span>
            <span className="mdv-hstat is-loss">L <strong id="md-hist-l">0</strong></span>
            <span className="mdv-hstat">GF <strong id="md-hist-gf">0</strong></span>
            <span className="mdv-hstat">GA <strong id="md-hist-ga">0</strong></span>
            <span className="mdv-hstat is-gd">GD <strong id="md-hist-gd">0</strong></span>
          </div>
        </div>
        <div id="md-history-list" className="mdv-history-list"></div>
      </div>
    </section>
  );
}
