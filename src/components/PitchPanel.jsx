export default function PitchPanel() {
  return (
    <>
            {/* Left: Pitch Stage */}
            <section className="card pitch-stage">
              <div className="pitch-toolbar">
                <div className="tool-group">
                  <button id="toggle-links-btn" className="tool-btn is-active" type="button">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="5" cy="18" r="2.5" /><circle cx="19" cy="6" r="2.5" /><circle cx="12" cy="12" r="2.5" /><path d="M7 16.5 10.2 13.8M13.8 10.2 17 7.5" /></svg>
                    Links
                  </button>
                  <button id="toggle-zones-btn" className="tool-btn" type="button">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="3" width="18" height="18" rx="2" /><line x1="9" y1="3" x2="9" y2="21" /><line x1="15" y1="3" x2="15" y2="21" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="15" x2="21" y2="15" /></svg>
                    Zones
                  </button>
                  <button id="toggle-flip-btn" className="tool-btn" type="button">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m7 15 5 5 5-5" /><path d="m7 9 5-5 5 5" /></svg>
                    Flip View
                  </button>
                  <button id="toggle-draw-btn" className="tool-btn is-draw" type="button">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                    Telestrator
                  </button>
                  <button id="toggle-laser-btn" className="tool-btn is-laser" type="button" title="Live laser pointer visible to everyone watching in real time">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="4" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
                    Laser
                  </button>
                  <button id="toggle-matchup-btn" className="tool-btn" type="button" title="Overlay active opponent XI on the pitch to study matchups">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="9" cy="12" r="5" /><circle cx="15" cy="12" r="5" /></svg>
                    Matchup
                  </button>
                  <button id="toggle-ball-btn" className="tool-btn" type="button" title="Show/hide draggable football on the pitch">
                    &#9917; Ball
                  </button>
                </div>
                <button id="snap-btn" className="tool-btn" type="button" title="Snap dragged players back to active formation coordinates">
                  Snap Shape
                </button>
                <button id="toggle-fullscreen-btn" className="tool-btn is-fullscreen-btn" type="button" title="Fullscreen tactical pitch (Key: F)">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" /></svg>
                  Fullscreen
                </button>
                <button id="rotate-fullscreen-btn" className="fs-rotate-btn" type="button" title="Rotate pitch between horizontal & vertical (Key: R)">
                  &#8635; Rotate
                </button>
                <button id="fs-subs-toggle-btn" className="fs-subs-btn" type="button" title="Show substitute players to swap in fullscreen">
                  Subs &#9662;
                </button>
                <button id="exit-fullscreen-btn" className="fs-exit-btn" type="button" title="Exit fullscreen (Key: Esc)">
                  &times; Exit
                </button>
              </div>

              {/* Instant 3-Phase Match Switcher */}
              <div className="phase-bar" aria-label="Match Phase Formation Switcher">
                <div className="phase-row">
                  <button id="phase-btn-attacking" className="phase-btn" data-phase="attacking" type="button" title="In Possession — Ball on Us (Key: 1)">
                    <span className="phase-btn-left">
                      <span className="phase-dot"></span>
                      <span className="phase-meta">
                        <span className="phase-label">Attacking</span>
                        <span className="phase-sub">Ball on Us</span>
                      </span>
                    </span>
                    <span id="phase-tag-attacking" className="phase-form-tag">3-2-1-4</span>
                  </button>
                  <button id="phase-btn-normal" className="phase-btn" data-phase="normal" type="button" title="Match Start / Balanced Shape (Key: 2)">
                    <span className="phase-btn-left">
                      <span className="phase-dot"></span>
                      <span className="phase-meta">
                        <span className="phase-label">Normal</span>
                        <span className="phase-sub">Kickoff</span>
                      </span>
                    </span>
                    <span id="phase-tag-normal" className="phase-form-tag">3-2-3-1-1</span>
                  </button>
                  <button id="phase-btn-defensive" className="phase-btn" data-phase="defensive" type="button" title="Out of Possession — Opponent Ball (Key: 3)">
                    <span className="phase-btn-left">
                      <span className="phase-dot"></span>
                      <span className="phase-meta">
                        <span className="phase-label">Defensive</span>
                        <span className="phase-sub">Opp. Ball</span>
                      </span>
                    </span>
                    <span id="phase-tag-defensive" className="phase-form-tag">5-2-2-1</span>
                  </button>
                  <button id="phase-config-btn" className="phase-config-btn" type="button" title="Assign formations to Attacking / Normal / Defensive">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z" /></svg>
                  </button>
                </div>
                <div id="phase-config-panel" className="phase-config-panel">
                  <div className="phase-select-wrap">
                    <label htmlFor="phase-select-attacking" style={{ color: '#fda4af' }}>Attacking (Ball on Us)</label>
                    <select id="phase-select-attacking" className="phase-select" data-phase="attacking"></select>
                  </div>
                  <div className="phase-select-wrap">
                    <label htmlFor="phase-select-normal" style={{ color: '#6ee7b7' }}>Normal (Kickoff)</label>
                    <select id="phase-select-normal" className="phase-select" data-phase="normal"></select>
                  </div>
                  <div className="phase-select-wrap">
                    <label htmlFor="phase-select-defensive" style={{ color: '#a5b4fc' }}>Defensive (Opp. Ball)</label>
                    <select id="phase-select-defensive" className="phase-select" data-phase="defensive"></select>
                  </div>
                </div>
              </div>

              {/* Drawing Telestrator Controls */}
              <div id="draw-bar" className="draw-bar">
                <div className="tool-group">
                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#fde68a', marginRight: '4px' }}>INK</span>
                  <button className="swatch is-active" data-color="#fde047" style={{ background: '#fde047', color: '#fde047' }} type="button" aria-label="Yellow"></button>
                  <button className="swatch" data-color="#38bdf8" style={{ background: '#38bdf8', color: '#38bdf8' }} type="button" aria-label="Cyan"></button>
                  <button className="swatch" data-color="#fb7185" style={{ background: '#fb7185', color: '#fb7185' }} type="button" aria-label="Coral"></button>
                  <button className="swatch" data-color="#ffffff" style={{ background: '#ffffff', color: '#ffffff' }} type="button" aria-label="White"></button>
                  <button id="draw-mode-arrow" className="tool-btn is-active" type="button" style={{ height: '28px', marginLeft: '6px' }}>Arrow</button>
                  <button id="draw-mode-pen" className="tool-btn" type="button" style={{ height: '28px' }}>Freehand</button>
                </div>
                <div className="tool-group">
                  <button id="draw-undo-btn" className="tool-btn" type="button" style={{ height: '28px' }}>Undo Line</button>
                  <button id="draw-clear-btn" className="tool-btn btn-danger" type="button" style={{ height: '28px' }}>Clear Ink</button>
                </div>
              </div>

              {/* Set-Piece Designer (#3) & Animated Play Replay (#2) */}
              <div className="tactical-mini-bar" aria-label="Set-Pieces and Play Replay">
                <div className="mini-bar-row">
                  <span className="mini-bar-label">Set-Pieces</span>
                  <button className="sp-chip is-active" data-sp="open" type="button">Open Play</button>
                  <button className="sp-chip" data-sp="atk-corner" type="button">Atk Corner</button>
                  <button className="sp-chip" data-sp="def-corner" type="button">Def Corner</button>
                  <button className="sp-chip" data-sp="free-kick" type="button">Free Kick</button>
                  <button className="sp-chip" data-sp="penalty" type="button">Penalty</button>
                  <button className="sp-chip" data-sp="throw-in" type="button">Throw-In</button>
                </div>
                <div className="mini-bar-row">
                  <span className="mini-bar-label">Play Replay</span>
                  <button id="rf-save-btn" className="replay-btn" type="button" title="Save current player & ball positions as a replay frame">+ Save Frame</button>
                  <div id="rf-frames-list" style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}></div>
                  <button id="rf-play-btn" className="replay-btn" type="button">&#9654; Play</button>
                  <button id="rf-loop-btn" className="replay-btn" type="button" title="Toggle loop">Loop</button>
                  <select id="rf-speed-select" className="replay-speed" title="Playback speed">
                    <option value="1300">0.7x</option>
                    <option value="950" defaultSelected>1x</option>
                    <option value="650">1.5x</option>
                  </select>
                </div>
              </div>

              {/* Active Selection Swap Helper */}
              <div id="selection-banner" className="selection-banner">
                <span id="selection-text"></span>
                <button id="cancel-select-btn" className="tool-btn" type="button" style={{ height: '26px', padding: '0 9px' }}>Cancel</button>
              </div>

              {/* Fullscreen Substitutes Dropdown Panel */}
              <div id="fs-subs-dropdown" className="fs-subs-dropdown" aria-label="Substitute Players">
                <div className="fs-subs-head">
                  <span>Substitutes Bench</span>
                  <button id="fs-subs-close-btn" type="button" className="tool-btn" style={{ height: '22px', padding: '0 7px', fontSize: '11px' }}>&times;</button>
                </div>
                <div id="fs-subs-list" style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}></div>
              </div>

              {/* Realistic Football Pitch */}
              <div className="pitch-outer">
                <div id="pitch" className="pitch show-links">
                  {/* Color-coded Tactical Zones Overlay */}
                  <div id="zones-layer" className="zones-layer" aria-hidden="true"></div>

                  {/* Official Pitch Markings SVG */}
                  <svg className="pitch-markings" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true">
                    {/* Outer Touchlines */}
                    <rect x="3" y="3" width="94" height="124" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    {/* Halfway Line */}
                    <line x1="3" y1="65" x2="97" y2="65" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    {/* Center Circle & Spot */}
                    <circle cx="50" cy="65" r="12" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    <circle cx="50" cy="65" r="0.9" fill="rgba(255,255,255,0.9)" />

                    {/* Top Goal Net */}
                    <rect x="43" y="0.9" width="14" height="2.1" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.65)" strokeWidth="0.45" />
                    {/* Top Penalty Box & 6-Yard Box */}
                    <rect x="21" y="3" width="58" height="20" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    <rect x="35" y="3" width="30" height="7" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    <circle cx="50" cy="17" r="0.8" fill="rgba(255,255,255,0.9)" />
                    <path d="M 40.2 23 A 11 11 0 0 0 59.8 23" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />

                    {/* Bottom Goal Net */}
                    <rect x="43" y="127" width="14" height="2.1" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.65)" strokeWidth="0.45" />
                    {/* Bottom Penalty Box & 6-Yard Box */}
                    <rect x="21" y="107" width="58" height="20" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    <rect x="35" y="120" width="30" height="7" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />
                    <circle cx="50" cy="113" r="0.8" fill="rgba(255,255,255,0.9)" />
                    <path d="M 40.2 107 A 11 11 0 0 1 59.8 107" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="0.55" />

                    {/* Corner Arcs */}
                    <path d="M 3 6 A 3 3 0 0 0 6 3" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.45" />
                    <path d="M 94 3 A 3 3 0 0 0 97 6" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.45" />
                    <path d="M 3 124 A 3 3 0 0 1 6 127" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.45" />
                    <path d="M 94 127 A 3 3 0 0 1 97 124" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.45" />
                  </svg>

                  {/* 90°-Tilted Half-Pitch SVG (Centre Line on Left -> Goal on Right; flipped for Def Corner) */}
                  <svg className="half-pitch-markings" viewBox="0 0 130 100" preserveAspectRatio="none" aria-hidden="true">
                    {/* Outer Touchlines (Left edge = Centre Line) */}
                    <rect x="3" y="3" width="124" height="94" fill="none" stroke="rgba(255,255,255,0.78)" strokeWidth="0.8" />
                    {/* Centre Line (thick left boundary) & Half Centre Circle */}
                    <line x1="3" y1="3" x2="3" y2="97" stroke="rgba(255,255,255,0.9)" strokeWidth="1.2" />
                    <path d="M 3 34 A 16 16 0 0 1 3 66" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="0.75" />
                    <circle cx="3" cy="50" r="1.2" fill="rgba(255,255,255,0.92)" />
                    {/* Goal Net on Right */}
                    <rect x="127" y="42" width="2.4" height="16" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.8)" strokeWidth="0.6" />
                    {/* Penalty Area & 6-Yard Box */}
                    <rect x="91" y="18" width="36" height="64" fill="none" stroke="rgba(255,255,255,0.78)" strokeWidth="0.8" />
                    <rect x="114" y="33" width="13" height="34" fill="none" stroke="rgba(255,255,255,0.78)" strokeWidth="0.8" />
                    {/* Penalty Spot & D-Arc */}
                    <circle cx="104" cy="50" r="1.15" fill="rgba(255,255,255,0.95)" />
                    <path d="M 91 37 A 15 15 0 0 0 91 63" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="0.75" />
                    {/* Corner Arcs (Top-Right & Bottom-Right) */}
                    <path d="M 123 3 A 4 4 0 0 0 127 7" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="0.65" />
                    <path d="M 123 97 A 4 4 0 0 1 127 93" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="0.65" />
                  </svg>
                  <div id="half-pitch-badge" className="half-pitch-badge">HALF-PITCH</div>

                  {/* Horizontal Full-Pitch SVG (for Landscape Fullscreen on laptop or rotated mobile) */}
                  <svg className="landscape-markings" viewBox="0 0 130 100" preserveAspectRatio="none" aria-hidden="true">
                    {/* Outer Touchlines */}
                    <rect x="3" y="3" width="124" height="94" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    {/* Halfway Line (vertical center) */}
                    <line x1="65" y1="3" x2="65" y2="97" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    {/* Center Circle & Spot */}
                    <circle cx="65" cy="50" r="13" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    <circle cx="65" cy="50" r="1" fill="rgba(255,255,255,0.92)" />
                    {/* Left Goal, Penalty Box, 6-Yard Box, Spot & D-Arc */}
                    <rect x="0.8" y="42" width="2.2" height="16" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.75)" strokeWidth="0.55" />
                    <rect x="3" y="21" width="21" height="58" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    <rect x="3" y="35" width="7.5" height="30" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    <circle cx="16.5" cy="50" r="0.9" fill="rgba(255,255,255,0.92)" />
                    <path d="M 24 39 A 12 12 0 0 1 24 61" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="0.65" />
                    {/* Right Goal, Penalty Box, 6-Yard Box, Spot & D-Arc */}
                    <rect x="127" y="42" width="2.2" height="16" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.75)" strokeWidth="0.55" />
                    <rect x="106" y="21" width="21" height="58" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    <rect x="119.5" y="35" width="7.5" height="30" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.7" />
                    <circle cx="113.5" cy="50" r="0.9" fill="rgba(255,255,255,0.92)" />
                    <path d="M 106 39 A 12 12 0 0 0 106 61" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="0.65" />
                    {/* 4 Corner Arcs */}
                    <path d="M 3 7 A 4 4 0 0 0 7 3" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                    <path d="M 123 3 A 4 4 0 0 0 127 7" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                    <path d="M 3 93 A 4 4 0 0 1 7 97" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                    <path d="M 123 97 A 4 4 0 0 1 127 93" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="0.55" />
                  </svg>

                  {/* Dynamic Tactical Passing Links */}
                  <svg id="links-svg" className="links-layer" viewBox="0 0 100 100" preserveAspectRatio="none"></svg>

                  {/* Attacking Direction Indicator */}
                  <div id="attack-pill" className="attack-pill top">&#9650; Attacking Direction</div>

                  {/* Opponent Matchup Overlay (#4) */}
                  <div id="matchup-layer" className="matchup-layer" aria-hidden="true"></div>

                  {/* Player Tokens */}
                  <div id="players-layer" className="players-layer"></div>

                  {/* Draggable Football (#3) */}
                  <div id="ball-token" className="ball-token" title="Drag football" style={{ left: '50%', top: '50%' }}>
                    <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
                      <circle cx="16" cy="16" r="14.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.6" />
                      <polygon points="16,9 21.5,13 19.4,19.5 12.6,19.5 10.5,13" fill="#0f172a" />
                      <line x1="16" y1="9" x2="16" y2="2" stroke="#0f172a" strokeWidth="1.4" />
                      <line x1="21.5" y1="13" x2="29" y2="11" stroke="#0f172a" strokeWidth="1.4" />
                      <line x1="19.4" y1="19.5" x2="24.5" y2="26.5" stroke="#0f172a" strokeWidth="1.4" />
                      <line x1="12.6" y1="19.5" x2="7.5" y2="26.5" stroke="#0f172a" strokeWidth="1.4" />
                      <line x1="10.5" y1="13" x2="3" y2="11" stroke="#0f172a" strokeWidth="1.4" />
                    </svg>
                  </div>

                  {/* Telestrator Canvas */}
                  <canvas id="draw-canvas" className="draw-canvas"></canvas>

                  {/* Live Multiplayer Laser Pointer Layer */}
                  <div id="laser-layer" className="laser-layer" aria-hidden="true"></div>
                </div>
              </div>

              <div className="pitch-footer">
                <div className="legend">
                  <span className="legend-item"><span className="dot gk"></span>GK</span>
                  <span className="legend-item"><span className="dot def"></span>DEF</span>
                  <span className="legend-item"><span className="dot mid"></span>MID</span>
                  <span className="legend-item"><span className="dot fwd"></span>FWD</span>
                  <span className="legend-item" style={{ color: 'var(--amber)', fontWeight: '600' }}>C = Captain</span>
                  <span className="legend-item" title="Position fit dot from Player Profiles DB">
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10d48e', display: 'inline-block' }}></span>Fit
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#fbbf24', display: 'inline-block', marginLeft: '3px' }}></span>Alt
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#fb7185', display: 'inline-block', marginLeft: '3px' }}></span>OOP
                  </span>
                </div>
                <span className="pitch-tip">Drag to adjust position &bull; Tap 2 players to swap</span>
              </div>
            </section>
    </>
  );
}
