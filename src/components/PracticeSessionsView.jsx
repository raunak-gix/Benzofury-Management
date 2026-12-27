export default function PracticeSessionsView() {
  return (
    <>
          {/* ================= PRACTICE SESSIONS SLIDE DECK ================= */}
          <section id="practice-view" className="practice-view" aria-label="Practice Session Slides">
            <div className="card archive-hero">
              <div className="archive-hero-left">
                <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
                  <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
                </div>
                <div style={{ flex: '1', minWidth: '0' }}>
                  <div className="archive-season-kicker">Training Slides &amp; Player Notes</div>
                  <h2 className="archive-season-title">Practice Sessions &mdash; MSL 2027</h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Create a slide after each session, dictate or type notes for individual players, attach session pictures, and save them to edit anytime.</p>
                </div>
              </div>
              <div className="archive-stats">
                <div className="archive-stat"><div id="ps-stat-slides" className="archive-stat-val">0</div><div className="archive-stat-lbl">Slides</div></div>
                <div className="archive-stat is-win"><div id="ps-stat-notes" className="archive-stat-val">0</div><div className="archive-stat-lbl">Player Notes</div></div>
                <div className="archive-stat is-gd"><div id="ps-stat-photos" className="archive-stat-val">0</div><div className="archive-stat-lbl">Photos</div></div>
              </div>
            </div>

            <div className="card ps-deck-card">
              <div className="ps-deck-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span className="pb-title">Session Slides</span>
                  <span id="ps-count-pill" className="pill-count">0 Saved</span>
                </div>
                <div className="ps-deck-actions">
                  <input id="ps-search-input" className="profile-input ps-search-input" type="search" placeholder="Search slide or player..." aria-label="Search practice sessions" />
                  <button id="ps-new-slide-btn" className="btn btn-primary" type="button" style={{ height: '36px', padding: '0 14px', whiteSpace: 'nowrap' }}>+ New Session Slide</button>
                </div>
              </div>
              <div id="ps-slide-strip" className="ps-slide-strip" role="tablist" aria-label="Practice session slides"></div>
            </div>

            <div id="ps-voice-banner" className="ps-voice-banner" role="status" aria-live="polite">
              <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: '#fb7185', flexShrink: '0' }}></span>
              <span id="ps-voice-banner-text">Listening... speak your note</span>
              <button id="ps-voice-stop-btn" className="tool-btn" type="button" style={{ marginLeft: 'auto', height: '24px', padding: '0 9px', fontSize: '10.5px' }}>Stop</button>
            </div>

            <div id="ps-slide-host"></div>
          </section>
    </>
  );
}
