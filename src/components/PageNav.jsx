export default function PageNav() {
  return (
    <>
          {/* ================= PAGE SWITCHER (STUDIO / PAST SEASONS) ================= */}
          <nav className="page-nav" role="navigation" aria-label="Main Sections">
            <button className="page-nav-btn is-active" data-page="studio" type="button">
              <span>Tactical Studio</span>
              <span className="page-nav-badge">MSL 2027</span>
            </button>
            <button className="page-nav-btn" data-page="matchday" type="button">
              <span>Matchday</span>
              <span id="nav-matchday-badge" className="page-nav-badge">Live</span>
            </button>
            <button className="page-nav-btn" data-page="fixtures" type="button">
              <span>Groups &amp; Fixtures</span>
              <span className="page-nav-badge">MSL 2027</span>
            </button>
            <button className="page-nav-btn" data-page="attendance" type="button">
              <span>Attendance</span>
              <span className="page-nav-badge">20 Players</span>
            </button>
            <button className="page-nav-btn" data-page="practice" type="button">
              <span>Practice Sessions</span>
              <span id="nav-practice-badge" className="page-nav-badge">0 Slides</span>
            </button>
            <button className="page-nav-btn" data-page="calendar" type="button">
              <span>Calendar</span>
              <span id="nav-calendar-badge" className="page-nav-badge">Schedule</span>
            </button>
            <button className="page-nav-btn" data-page="managers" type="button">
              <span>MSL 2027</span>
            </button>
            <button className="page-nav-btn" data-page="teams" type="button">
              <span>Teams</span>
              <span className="page-nav-badge">11 Rivals</span>
            </button>
            <button className="page-nav-btn" data-page="2025" type="button">
              <span>MSL 2025</span>
              <span className="page-nav-badge">Archive</span>
            </button>
            <button className="page-nav-btn" data-page="2026" type="button">
              <span>MSL 2026</span>
              <span className="page-nav-badge">Archive</span>
            </button>
          </nav>
    </>
  );
}
