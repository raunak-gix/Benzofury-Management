import { useMemo, useState } from 'react';
import { MSL_2027_SQUADS } from '../data/msl2027Squads.js';
import OpponentScouting from './OpponentScouting.jsx';

const RIVAL_TEAMS = MSL_2027_SQUADS.filter((t) => !t.isBenzo);

const FILTERS = [
  { key: 'ALL', label: `All (${RIVAL_TEAMS.length})` },
  { key: 'A', label: 'Group A' },
  { key: 'B', label: 'Group B' },
  { key: 'C', label: 'Group C' },
  { key: 'D', label: 'Group D' },
];

export default function TeamsView() {
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState({});

  const totalPlayers = useMemo(
    () => RIVAL_TEAMS.reduce((sum, t) => sum + t.players.length, 0),
    [],
  );

  const visibleTeams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RIVAL_TEAMS
      .filter((t) => groupFilter === 'ALL' || t.group === groupFilter)
      .map((t) => {
        if (!q) return { ...t, shownPlayers: t.players };
        const teamHit = t.name.toLowerCase().includes(q);
        const matched = teamHit
          ? t.players
          : t.players.filter(
              (p) =>
                p.name.toLowerCase().includes(q) ||
                (p.dept && p.dept.toLowerCase().includes(q)) ||
                (p.year && p.year.toLowerCase().includes(q)) ||
                (p.role && p.role.toLowerCase().includes(q)),
            );
        return { ...t, shownPlayers: matched };
      })
      .filter((t) => t.shownPlayers.length > 0);
  }, [groupFilter, query]);

  const allExpanded = visibleTeams.length > 0 && visibleTeams.every((t) => expanded[t.id]);

  const toggleTeam = (id) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    if (allExpanded) {
      setExpanded({});
    } else {
      const next = {};
      visibleTeams.forEach((t) => { next[t.id] = true; });
      setExpanded(next);
    }
  };

  return (
    <section id="teams-view" className="teams-view" aria-label="MSL 2027 Opponent Teams">
      <div className="card archive-hero">
        <div className="archive-hero-left">
          <div className="crest-wrap" style={{ width: '56px', height: '56px' }}>
            <img src="benzofury-logo.png" alt="Benzofury FC Logo" className="club-logo-img" />
          </div>
          <div style={{ flex: '1', minWidth: '0' }}>
            <div className="archive-season-kicker">MSL 2027 &bull; Opponent Directory</div>
            <h2 className="archive-season-title">Teams &amp; Players</h2>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              All 11 rival MSL 2027 squads with player year, department &amp; role.
            </p>
          </div>
        </div>
        <div className="archive-stats">
          <div className="archive-stat is-loss">
            <div className="archive-stat-val">{RIVAL_TEAMS.length}</div>
            <div className="archive-stat-lbl">Teams</div>
          </div>
          <div className="archive-stat is-gd">
            <div className="archive-stat-val">{totalPlayers}</div>
            <div className="archive-stat-lbl">Players</div>
          </div>
          <div className="archive-stat is-win">
            <div className="archive-stat-val">4</div>
            <div className="archive-stat-lbl">Groups</div>
          </div>
        </div>
      </div>

      <div className="card squads27-section">
        <div className="pb-head">
          <div className="pb-filters">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`sp-chip${groupFilter === f.key ? ' is-active' : ''}`}
                onClick={() => setGroupFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="tool-btn"
            style={{ height: '30px', padding: '0 11px', fontSize: '11.5px', whiteSpace: 'nowrap' }}
            onClick={toggleAll}
          >
            {allExpanded ? 'Collapse All' : 'Expand All'}
          </button>
        </div>

        <div className="squads27-search-row">
          <input
            type="search"
            className="mgr-search"
            placeholder="Search any player, team, dept, year, or role..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search MSL 2027 rival teams"
          />
          <span className="squads27-hint">Tap any team card to view its player list</span>
        </div>

        {visibleTeams.length === 0 ? (
          <div className="mgr-empty">No players or teams match &ldquo;{query}&rdquo;.</div>
        ) : (
          <div className="squads27-grid">
            {visibleTeams.map((team) => {
              const isOpen = Boolean(query.trim()) || Boolean(expanded[team.id]);
              const hasRoles = team.players.some((p) => p.role);
              return (
                <article
                  key={team.id}
                  className={`squad27-card${isOpen ? ' is-open' : ''}`}
                >
                  <button
                    type="button"
                    className="squad27-card-head"
                    onClick={() => toggleTeam(team.id)}
                    aria-expanded={isOpen}
                  >
                    <div className="squad27-head-left">
                      <span className="squad27-grp-badge">Grp {team.group}</span>
                      <span className="squad27-team-name">{team.name}</span>
                    </div>
                    <div className="squad27-head-right">
                      <span className="squad27-meta-pill">{team.shownPlayers.length} Players</span>
                      <span
                        role="button"
                        tabIndex={0}
                        className="squad27-scout-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (typeof window.openOpponentScoutByTeam === 'function') {
                            window.openOpponentScoutByTeam(team.id);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (typeof window.openOpponentScoutByTeam === 'function') {
                              window.openOpponentScoutByTeam(team.id);
                            }
                          }
                        }}
                      >
                        Scout
                      </span>
                      <span className="squad27-chev">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="squad27-table-wrap">
                      <table className="squad27-table">
                        <thead>
                          <tr>
                            <th>Player</th>
                            <th>Year</th>
                            <th>Dept</th>
                            {hasRoles && <th>Role</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {team.shownPlayers.map((p, idx) => (
                            <tr key={`${team.id}-${p.name}-${idx}`}>
                              <td className="squad27-player-name">{p.name}</td>
                              <td>{p.year || '—'}</td>
                              <td>{p.dept || '—'}</td>
                              {hasRoles && (
                                <td>
                                  {p.role ? (
                                    <span className={`pos-badge pos-${p.role}`}>{p.role}</span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Universal Opponent Scouting Board for all 11 rival teams */}
      <OpponentScouting />
    </section>
  );
}
