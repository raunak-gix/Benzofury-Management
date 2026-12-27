export default function CalendarView() {
  return (
    <>
          {/* ================= TEAM CALENDAR & SCHEDULE VIEW ================= */}
          <section id="calendar-view" className="calendar-view" aria-label="Team Calendar and Match Schedule">
            <div className="card archive-hero">
              <div className="archive-hero-left">
                <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
                  <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
                </div>
                <div style={{ flex: '1', minWidth: '0' }}>
                  <div className="archive-season-kicker">Matches &bull; Practices &bull; Club Events</div>
                  <h2 className="archive-season-title">Team Calendar &mdash; MSL 2027</h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>Schedule matches, MSL 2027 fixtures, practice sessions, and meetings &mdash; synced live across web, Android &amp; iOS.</p>
                </div>
              </div>
              <div className="archive-stats">
                <div className="archive-stat is-loss"><div id="cal-stat-matches" className="archive-stat-val">0</div><div className="archive-stat-lbl">Matches</div></div>
                <div className="archive-stat is-gd"><div id="cal-stat-practices" className="archive-stat-val">0</div><div className="archive-stat-lbl">Practices</div></div>
                <div className="archive-stat is-draw"><div id="cal-stat-events" className="archive-stat-val">0</div><div className="archive-stat-lbl">Events</div></div>
                <div className="archive-stat is-win"><div id="cal-stat-upcoming" className="archive-stat-val">0</div><div className="archive-stat-lbl">Upcoming</div></div>
              </div>
            </div>

            <div className="card cal-toolbar-card">
              <div className="cal-toolbar-row">
                <div className="cal-month-nav">
                  <button id="cal-prev-btn" className="tool-btn" type="button" style={{ height: '34px', padding: '0 11px' }}>&larr;</button>
                  <div id="cal-month-title" className="cal-month-title">December 2026</div>
                  <button id="cal-next-btn" className="tool-btn" type="button" style={{ height: '34px', padding: '0 11px' }}>&rarr;</button>
                  <button id="cal-today-btn" className="tool-btn" type="button" style={{ height: '34px', padding: '0 11px' }}>Today</button>
                </div>
                <div className="cal-actions">
                  <button id="cal-add-btn" className="btn btn-primary" type="button" style={{ height: '35px', padding: '0 14px', whiteSpace: 'nowrap' }}>+ Add Event</button>
                  <button id="cal-fx-sched-btn" className="tool-btn" type="button" style={{ height: '35px', padding: '0 12px', whiteSpace: 'nowrap' }}>Schedule MSL Fixtures</button>
                  <button id="cal-remind-next-btn" className="tool-btn wa-remind-trigger" type="button" style={{ height: '35px', padding: '0 12px', whiteSpace: 'nowrap' }}>Send to Group</button>
                  <button id="cal-copy-btn" className="tool-btn" type="button" style={{ height: '35px', padding: '0 11px', whiteSpace: 'nowrap' }}>Copy WhatsApp</button>
                  <button id="cal-ics-btn" className="tool-btn" type="button" style={{ height: '35px', padding: '0 11px', whiteSpace: 'nowrap' }}>Export .ics</button>
                </div>
              </div>

              <div className="cal-toolbar-row">
                <div id="cal-filters" className="pb-filters">
                  <button className="sp-chip is-active" data-cal-filter="ALL" type="button">All</button>
                  <button className="sp-chip" data-cal-filter="match" type="button">Matches</button>
                  <button className="sp-chip" data-cal-filter="practice" type="button">Practices</button>
                  <button className="sp-chip" data-cal-filter="event" type="button">Events</button>
                </div>
                <div className="cal-legend">
                  <span><i className="cal-dot type-match"></i>Match / Fixture</span>
                  <span><i className="cal-dot type-practice"></i>Practice Session</span>
                  <span><i className="cal-dot type-event"></i>Team Event</span>
                </div>
              </div>

              <div className="cal-grid-wrap">
                <div className="cal-weekdays">
                  <div className="cal-weekday">Sun</div>
                  <div className="cal-weekday">Mon</div>
                  <div className="cal-weekday">Tue</div>
                  <div className="cal-weekday">Wed</div>
                  <div className="cal-weekday">Thu</div>
                  <div className="cal-weekday">Fri</div>
                  <div className="cal-weekday">Sat</div>
                </div>
                <div id="cal-days-grid" className="cal-days-grid"></div>
              </div>
            </div>

            <div className="cal-panels-grid">
              <div className="card cal-panel-card">
                <div className="pb-head">
                  <span id="cal-day-heading" className="pb-title">Selected Day</span>
                  <button id="cal-add-day-btn" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px', fontSize: '11px' }}>+ Add Here</button>
                </div>
                <div id="cal-day-list" className="cal-item-list"></div>
              </div>

              <div className="card cal-panel-card">
                <div className="pb-head">
                  <span className="pb-title">Upcoming Schedule</span>
                  <span id="cal-upcoming-pill" className="pill-count">0 Items</span>
                </div>
                <div id="cal-upcoming-list" className="cal-item-list"></div>
              </div>
            </div>
          </section>

          {/* Calendar Add / Edit Event Modal */}
          <div id="cal-event-modal" className="cal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cal-modal-title">
            <form id="cal-event-form" className="cal-modal">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <h3 id="cal-modal-title" style={{ fontSize: '16px', fontWeight: '900', color: '#f8fafc' }}>Add Calendar Item</h3>
                <button id="cal-modal-close" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&times;</button>
              </div>
              <div className="cal-form-grid">
                <label className="ps-field-label">
                  Type
                  <select id="cal-inp-type" className="profile-input">
                    <option value="match">Match / Friendly</option>
                    <option value="practice">Practice Session</option>
                    <option value="event">Team Event / Meeting</option>
                  </select>
                </label>
                <label className="ps-field-label">
                  Date
                  <input id="cal-inp-date" className="profile-input" type="date" required />
                </label>
              </div>
              <label className="ps-field-label">
                Title
                <input id="cal-inp-title" className="profile-input" type="text" maxLength={90} placeholder="e.g. vs Jager FC, Shooting Drill, Team Meeting" required />
              </label>
              <div className="cal-form-grid">
                <label className="ps-field-label">
                  Time (Optional)
                  <input id="cal-inp-time" className="profile-input" type="time" />
                </label>
                <label className="ps-field-label">
                  Venue / Ground (Optional)
                  <input id="cal-inp-venue" className="profile-input" type="text" maxLength={80} placeholder="e.g. Main Ground" />
                </label>
              </div>
              <label className="ps-field-label">
                Notes (Optional)
                <textarea id="cal-inp-notes" className="ps-textarea" style={{ minHeight: '70px' }} maxLength={600} placeholder="Kit color, reporting time, agenda..."></textarea>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                <button id="cal-modal-delete" className="tool-btn ps-danger-btn" type="button" style={{ display: 'none', height: '35px', padding: '0 12px' }}>Delete</button>
                <div style={{ display: 'flex', gap: '8px', marginLeft: 'auto' }}>
                  <button id="cal-modal-cancel" className="tool-btn" type="button" style={{ height: '35px', padding: '0 13px' }}>Cancel</button>
                  <button className="btn btn-primary" type="submit" style={{ height: '35px', padding: '0 16px' }}>Save</button>
                </div>
              </div>
            </form>
          </div>

          {/* Schedule Official MSL 2027 Fixtures Modal */}
          <div id="cal-fx-modal" className="cal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cal-fx-modal-title">
            <div className="cal-modal is-wide">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <h3 id="cal-fx-modal-title" style={{ fontSize: '16px', fontWeight: '900', color: '#f8fafc' }}>Schedule MSL 2027 Group Fixtures</h3>
                  <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>Set dates, kickoff times &amp; venues — every scheduled match appears automatically on the Calendar.</p>
                </div>
                <button id="cal-fx-modal-close" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&times;</button>
              </div>
              <div id="cal-fx-sched-list" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}></div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button id="cal-fx-modal-cancel" className="tool-btn" type="button" style={{ height: '35px', padding: '0 13px' }}>Close</button>
                <button id="cal-fx-modal-save" className="btn btn-primary" type="button" style={{ height: '35px', padding: '0 16px' }}>Save Fixture Dates</button>
              </div>
            </div>
          </div>

          {/* WhatsApp Group Reminder Modal */}
          <div id="cal-remind-modal" className="cal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cal-remind-title">
            <div className="cal-modal">
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <h3 id="cal-remind-title" style={{ fontSize: '16px', fontWeight: '900', color: '#f8fafc' }}>Send to WhatsApp Group</h3>
                  <p id="cal-remind-sub" style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>Share the match or practice reminder straight to your team WhatsApp group.</p>
                </div>
                <button id="cal-remind-close" className="tool-btn" type="button" style={{ height: '28px', padding: '0 10px' }}>&times;</button>
              </div>

              <div className="cal-form-grid">
                <label className="ps-field-label">
                  Reporting Time
                  <select id="cal-remind-report" className="profile-input" style={{ height: '34px' }} defaultValue="60 min before">
                    <option value="">None</option>
                    <option value="30 min before">30 min before kickoff</option>
                    <option value="45 min before">45 min before kickoff</option>
                    <option value="60 min before">60 min before kickoff</option>
                    <option value="90 min before">90 min before kickoff</option>
                  </select>
                </label>
                <label className="ps-field-label">
                  WhatsApp Group Link (optional)
                  <input id="cal-remind-grp-link" className="profile-input" style={{ height: '34px' }} type="url" placeholder="https://chat.whatsapp.com/..." />
                </label>
              </div>

              <div className="cal-remind-toggles">
                <label className="cal-remind-check">
                  <input id="cal-remind-inc-squad" type="checkbox" />
                  <span>Include FIT squad list</span>
                </label>
                <label className="cal-remind-check">
                  <input id="cal-remind-inc-unavail" type="checkbox" />
                  <span>Include injured/doubtful note</span>
                </label>
              </div>

              <label className="ps-field-label">
                Group Message (editable before sending)
                <textarea id="cal-remind-msg" className="ps-textarea" style={{ minHeight: '150px', fontSize: '12.5px', lineHeight: '1.45' }}></textarea>
              </label>

              <div className="cal-remind-grp-actions">
                <button id="cal-remind-share-btn" className="btn wa-green-btn" type="button" style={{ height: '38px', padding: '0 16px', flex: '1' }}>Share to WhatsApp</button>
                <button id="cal-remind-copy-group" className="tool-btn" type="button" style={{ height: '38px', padding: '0 14px' }}>Copy Message</button>
                <button id="cal-remind-open-grp" className="tool-btn" type="button" style={{ display: 'none', height: '38px', padding: '0 14px' }}>Copy &amp; Open Group</button>
              </div>
              <p style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                Tip: <strong>Share to WhatsApp</strong> opens WhatsApp so you can tap your Benzofury group once and hit Send. If you paste your group invite link above, it saves for all coaches automatically.
              </p>
            </div>
          </div>
    </>
  );
}
