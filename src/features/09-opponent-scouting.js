    /* =========================================================================
       OPPONENT TEAMS SCOUTING BOARD (STATIC RANDOM NAMES + BASIC FORMATIONS)
    ========================================================================= */
    const BASIC_OPP_FORMATIONS = {
      '4-4-2': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'LB', x: 15, y: 75 }, { role: 'CB', x: 38, y: 78 }, { role: 'CB', x: 62, y: 78 }, { role: 'RB', x: 85, y: 75 },
        { role: 'LM', x: 14, y: 49 }, { role: 'CM', x: 38, y: 52 }, { role: 'CM', x: 62, y: 52 }, { role: 'RM', x: 86, y: 49 },
        { role: 'ST', x: 37, y: 17 }, { role: 'ST', x: 63, y: 17 },
      ],
      '4-3-3': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'LB', x: 15, y: 75 }, { role: 'CB', x: 38, y: 78 }, { role: 'CB', x: 62, y: 78 }, { role: 'RB', x: 85, y: 75 },
        { role: 'CDM', x: 50, y: 60 }, { role: 'CM', x: 30, y: 47 }, { role: 'CM', x: 70, y: 47 },
        { role: 'LW', x: 16, y: 20 }, { role: 'ST', x: 50, y: 14 }, { role: 'RW', x: 84, y: 20 },
      ],
      '4-2-3-1': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'LB', x: 15, y: 75 }, { role: 'CB', x: 38, y: 78 }, { role: 'CB', x: 62, y: 78 }, { role: 'RB', x: 85, y: 75 },
        { role: 'CDM', x: 36, y: 60 }, { role: 'CDM', x: 64, y: 60 },
        { role: 'LM', x: 16, y: 36 }, { role: 'CAM', x: 50, y: 34 }, { role: 'RM', x: 84, y: 36 },
        { role: 'ST', x: 50, y: 14 },
      ],
      '3-5-2': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'CB', x: 24, y: 76 }, { role: 'CB', x: 50, y: 79 }, { role: 'CB', x: 76, y: 76 },
        { role: 'LM', x: 12, y: 50 }, { role: 'CDM', x: 34, y: 57 }, { role: 'CM', x: 50, y: 44 }, { role: 'CDM', x: 66, y: 57 }, { role: 'RM', x: 88, y: 50 },
        { role: 'ST', x: 36, y: 16 }, { role: 'ST', x: 64, y: 16 },
      ],
      '5-3-2': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'LB', x: 12, y: 69 }, { role: 'CB', x: 30, y: 77 }, { role: 'CB', x: 50, y: 79 }, { role: 'CB', x: 70, y: 77 }, { role: 'RB', x: 88, y: 69 },
        { role: 'CM', x: 28, y: 51 }, { role: 'CDM', x: 50, y: 56 }, { role: 'CM', x: 72, y: 51 },
        { role: 'ST', x: 36, y: 18 }, { role: 'ST', x: 64, y: 18 },
      ],
      '4-1-4-1': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'LB', x: 15, y: 75 }, { role: 'CB', x: 38, y: 78 }, { role: 'CB', x: 62, y: 78 }, { role: 'RB', x: 85, y: 75 },
        { role: 'CDM', x: 50, y: 61 },
        { role: 'LM', x: 14, y: 42 }, { role: 'CM', x: 36, y: 45 }, { role: 'CM', x: 64, y: 45 }, { role: 'RM', x: 86, y: 42 },
        { role: 'ST', x: 50, y: 15 },
      ],
      '4-5-1': [
        { role: 'GK', x: 50, y: 90 },
        { role: 'LB', x: 15, y: 75 }, { role: 'CB', x: 38, y: 78 }, { role: 'CB', x: 62, y: 78 }, { role: 'RB', x: 85, y: 75 },
        { role: 'LM', x: 12, y: 50 }, { role: 'CM', x: 31, y: 52 }, { role: 'CDM', x: 50, y: 58 }, { role: 'CM', x: 69, y: 52 }, { role: 'RM', x: 88, y: 50 },
        { role: 'ST', x: 50, y: 18 },
      ],
    };

    // Static placeholder opponent names (used only for newly added teams without a preset roster)
    const DEFAULT_OPPONENT_PLAYERS = [
      'Rohan', 'Kabir', 'Vikram', 'Arjun', 'Dev', 'Nikhil', 'Sameer', 'Pranav', 'Aditya', 'Zain', 'Varun',
    ];

    // Official Opponent Squads for ALL 11 rival MSL 2027 teams (from msl2027Squads.js)
    const RIVAL_SQUADS_LIST = (typeof MSL_2027_SQUADS !== 'undefined' ? MSL_2027_SQUADS : []).filter((t) => !t.isBenzo);

    function matchRivalSquad(teamName) {
      const key = String(teamName || '').trim().toLowerCase();
      if (!key) return null;
      return RIVAL_SQUADS_LIST.find((s) => {
        const sn = s.name.toLowerCase();
        return sn === key || sn.includes(key) || key.includes(sn) ||
          (s.id === 'jager' && key.includes('jager')) ||
          (s.id === 'monks' && key.includes('monk')) ||
          (s.id === 'mariners' && key.includes('mariner')) ||
          (s.id === 'drakes' && key.includes('drake')) ||
          (s.id === 'blitz' && key.includes('blitz')) ||
          (s.id === 'timber' && key.includes('timber')) ||
          (s.id === 'intercity' && key.includes('intercity'));
      }) || null;
    }

    function getOfficialOpponentRoster(teamName) {
      const sq = matchRivalSquad(teamName);
      return sq ? sq.players.map((p) => p.name) : null;
    }

    function getOppShortName(fullName) {
      const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
      if (parts[0] && parts[0].toLowerCase() === 'md' && parts[1]) return parts[1];
      return parts[0] || fullName;
    }

    function makeOpponentTeam(id, name, formation = '4-4-2', notes = '') {
      const official = getOfficialOpponentRoster(name);
      return {
        id,
        name,
        formation: BASIC_OPP_FORMATIONS[formation] ? formation : '4-4-2',
        players: official ? official.slice() : DEFAULT_OPPONENT_PLAYERS.slice(),
        customCoords: {},
        notes,
      };
    }

    function createDefaultOpponentsState() {
      const teams = RIVAL_SQUADS_LIST.length > 0
        ? RIVAL_SQUADS_LIST.map((s) => makeOpponentTeam(`opp-${s.id}`, s.name, '4-4-2', ''))
        : [
            makeOpponentTeam('opp-monks', 'Monks', '4-4-2', ''),
            makeOpponentTeam('opp-jager', 'Jager Masters', '4-4-2', ''),
          ];
      return {
        activeTeamId: teams[0]?.id || 'opp-monks',
        teams,
      };
    }

    function ensureAllRivalOpponents() {
      if (!state.opponents || !Array.isArray(state.opponents.teams)) {
        state.opponents = createDefaultOpponentsState();
        return;
      }
      RIVAL_SQUADS_LIST.forEach((sq) => {
        const exists = state.opponents.teams.find((t) => {
          const matched = matchRivalSquad(t.name);
          return t.id === `opp-${sq.id}` || (matched && matched.id === sq.id);
        });
        if (!exists) {
          state.opponents.teams.push(makeOpponentTeam(`opp-${sq.id}`, sq.name, '4-4-2', ''));
        }
      });
    }

    window.openOpponentScoutByTeam = (teamIdOrName) => {
      ensureAllRivalOpponents();
      const target = state.opponents.teams.find((t) => {
        const matched = matchRivalSquad(t.name);
        return t.id === `opp-${teamIdOrName}` ||
          t.name.toLowerCase() === String(teamIdOrName || '').toLowerCase() ||
          (matched && matched.id === teamIdOrName);
      });
      if (target) {
        state.opponents.activeTeamId = target.id;
        oppSelectedIdx = null;
        renderOpponentBoard();
        const section = document.getElementById('opponent-section');
        if (section) {
          setTimeout(() => {
            section.scrollIntoView({ behavior: 'smooth', block: 'start' });
            requestAnimationFrame(() => resizeOppCanvas());
          }, 40);
        }
      }
    };

    state.opponents = createDefaultOpponentsState();
    let oppSelectedIdx = null;
    let oppDrawActive = false;
    let oppStrokes = [];
    let oppCurrentStroke = null;

    function getActiveOpponent() {
      ensureAllRivalOpponents();
      let team = state.opponents.teams.find((t) => t.id === state.opponents.activeTeamId);
      if (!team) {
        team = state.opponents.teams[0];
        state.opponents.activeTeamId = team.id;
      }
      if (!team.customCoords || typeof team.customCoords !== 'object') team.customCoords = {};
      if (!Array.isArray(team.players) || team.players.length < 11) {
        const official = getOfficialOpponentRoster(team.name);
        team.players = official ? official.slice() : DEFAULT_OPPONENT_PLAYERS.slice();
      }
      return team;
    }

    function getOppCoords(team, idx) {
      const form = BASIC_OPP_FORMATIONS[team.formation] || BASIC_OPP_FORMATIONS['4-4-2'];
      const base = form[idx] || { role: 'CM', x: 50, y: 50 };
      const custom = team.customCoords[idx];
      return custom && typeof custom.x === 'number' ? custom : { x: base.x, y: base.y };
    }

    function getOppRole(team, idx) {
      if (idx === 0) return 'GK'; // Keep opponent GK fixed too
      const custom = team.customCoords[idx];
      if (custom && typeof custom.x === 'number') return getZoneRole(custom.x, custom.y);
      const form = BASIC_OPP_FORMATIONS[team.formation] || BASIC_OPP_FORMATIONS['4-4-2'];
      return (form[idx] && form[idx].role) || 'CM';
    }

    function resizeOppCanvas() {
      const c = document.getElementById('opp-draw-canvas');
      if (!c) return;
      const rect = c.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(rect.width * dpr);
      c.height = Math.round(rect.height * dpr);
      const oc = c.getContext('2d');
      oc.setTransform(dpr, 0, 0, dpr, 0, 0);
      redrawOppStrokes();
    }

    function redrawOppStrokes() {
      const c = document.getElementById('opp-draw-canvas');
      if (!c) return;
      const rect = c.getBoundingClientRect();
      const oc = c.getContext('2d');
      oc.clearRect(0, 0, rect.width, rect.height);
      const all = oppCurrentStroke ? [...oppStrokes, oppCurrentStroke] : oppStrokes;
      all.forEach((st) => {
        if (!st.pts || st.pts.length < 2) return;
        const p0 = st.pts[0];
        const p1 = st.pts[st.pts.length - 1];
        oc.strokeStyle = '#fde047';
        oc.lineWidth = 3;
        oc.lineCap = 'round';
        oc.beginPath();
        oc.moveTo(p0.x * rect.width, p0.y * rect.height);
        oc.lineTo(p1.x * rect.width, p1.y * rect.height);
        oc.stroke();
        const ang = Math.atan2((p1.y - p0.y) * rect.height, (p1.x - p0.x) * rect.width);
        const ex = p1.x * rect.width, ey = p1.y * rect.height;
        oc.fillStyle = '#fde047';
        oc.beginPath();
        oc.moveTo(ex, ey);
        oc.lineTo(ex - 12 * Math.cos(ang - 0.45), ey - 12 * Math.sin(ang - 0.45));
        oc.lineTo(ex - 12 * Math.cos(ang + 0.45), ey - 12 * Math.sin(ang + 0.45));
        oc.closePath();
        oc.fill();
      });
    }

    function renderOpponentBoard() {
      const team = getActiveOpponent();
      const pillsWrap = document.getElementById('opp-team-pills');
      const countPill = document.getElementById('opp-count-pill');
      if (!pillsWrap) return;

      countPill.textContent = `${state.opponents.teams.length} Team${state.opponents.teams.length === 1 ? '' : 's'}`;
      pillsWrap.innerHTML = '';
      state.opponents.teams.forEach((t) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `opp-team-pill${t.id === team.id ? ' is-active' : ''}`;
        b.textContent = t.name;
        b.addEventListener('click', () => {
          state.opponents.activeTeamId = t.id;
          oppSelectedIdx = null;
          oppStrokes = [];
          redrawOppStrokes();
          renderOpponentBoard();
          saveToStorage(false, `Switched opponent scout to ${t.name}`);
        });
        pillsWrap.appendChild(b);
      });

      document.getElementById('opp-formation-select').value = team.formation || '4-4-2';
      document.getElementById('opp-team-watermark').textContent = team.name.toUpperCase();
      document.getElementById('opp-notes-heading').textContent = `Scouting Notes — ${team.name}`;
      document.getElementById('opp-notes-input').value = team.notes || '';
      document.getElementById('opp-delete-btn').disabled = state.opponents.teams.length <= 1;

      const layer = document.getElementById('opp-players-layer');
      layer.innerHTML = '';
      team.players.slice(0, 11).forEach((name, idx) => {
        const pos = getOppCoords(team, idx);
        const role = getOppRole(team, idx);
        const tok = document.createElement('div');
        tok.className = `opp-token${oppSelectedIdx === idx ? ' is-selected' : ''}`;
        tok.style.left = `${pos.x}%`;
        tok.style.top = `${pos.y}%`;
        tok.title = `${name} (${role})`;

        const disc = document.createElement('div');
        disc.className = `opp-disc${idx === 0 ? ' is-gk' : ''}`;
        disc.textContent = role;

        const tag = document.createElement('span');
        tag.className = 'opp-tag';
        tag.textContent = getOppShortName(name);

        tok.appendChild(disc);
        tok.appendChild(tag);

        let sx = 0, sy = 0, moved = false, dragging = false, pRect = null;
        tok.addEventListener('pointerdown', (e) => {
          if (oppDrawActive || e.button !== 0) return;
          e.preventDefault();
          tok.setPointerCapture(e.pointerId);
          sx = e.clientX; sy = e.clientY;
          moved = false; dragging = true;
          pRect = document.getElementById('opp-pitch').getBoundingClientRect();
        });
        tok.addEventListener('pointermove', (e) => {
          if (!dragging || !pRect || idx === 0) return;
          if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) > 6) {
            moved = true;
            tok.classList.add('is-dragging');
          }
          if (!moved) return;
          const px = Math.min(94, Math.max(6, ((e.clientX - pRect.left) / pRect.width) * 100));
          const py = Math.min(93, Math.max(7, ((e.clientY - pRect.top) / pRect.height) * 100));
          tok.style.left = `${px}%`;
          tok.style.top = `${py}%`;
          team.customCoords[idx] = { x: px, y: py };
          disc.textContent = getOppRole(team, idx);
          sendLiveMove('opp', idx, px, py, team.id);
        });
        const finish = (e) => {
          if (!dragging) return;
          dragging = false;
          tok.classList.remove('is-dragging');
          if (tok.hasPointerCapture(e.pointerId)) tok.releasePointerCapture(e.pointerId);
          if (moved) {
            renderOpponentRoster();
            saveToStorage(false, `Moved ${team.name}: ${name} to ${getOppRole(team, idx)}`);
          } else {
            if (oppSelectedIdx === null) {
              oppSelectedIdx = idx;
            } else if (oppSelectedIdx === idx) {
              oppSelectedIdx = null;
            } else {
              const tmp = team.players[oppSelectedIdx];
              team.players[oppSelectedIdx] = team.players[idx];
              team.players[idx] = tmp;
              saveToStorage(false, `Swapped ${team.name}: ${tmp} \u2194 ${name}`);
              oppSelectedIdx = null;
            }
            renderOpponentBoard();
          }
        };
        tok.addEventListener('pointerup', finish);
        tok.addEventListener('pointercancel', finish);
        layer.appendChild(tok);
      });

      renderOpponentRoster();
      if (typeof renderMatchupOverlay === 'function') renderMatchupOverlay();
      if (typeof renderMatchday === 'function') renderMatchday();
    }

    function renderOpponentRoster() {
      const team = getActiveOpponent();
      const ul = document.getElementById('opp-roster-list');
      const countEl = document.getElementById('opp-roster-count');
      if (countEl) countEl.textContent = `${team.players.length} Players`;
      if (!ul) return;
      ul.innerHTML = '';
      team.players.forEach((name, idx) => {
        const isStarter = idx < 11;
        const li = document.createElement('li');
        li.className = 'opp-roster-item';
        li.style.cursor = 'pointer';
        if (oppSelectedIdx === idx) {
          li.style.borderColor = 'var(--rose)';
          li.style.background = 'var(--rose-dim)';
        }
        const roleChip = document.createElement('span');
        roleChip.className = `opp-role-chip${idx === 0 ? ' is-gk' : ''}`;
        if (!isStarter) {
          roleChip.style.background = 'rgba(255,255,255,0.06)';
          roleChip.style.borderColor = 'var(--border)';
          roleChip.style.color = 'var(--text-muted)';
          roleChip.textContent = `S${idx - 10}`;
        } else {
          roleChip.textContent = getOppRole(team, idx);
        }
        const nm = document.createElement('span');
        nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        nm.textContent = name;
        li.appendChild(roleChip);
        li.appendChild(nm);
        li.addEventListener('click', () => {
          if (oppSelectedIdx === null) {
            oppSelectedIdx = idx;
          } else if (oppSelectedIdx === idx) {
            oppSelectedIdx = null;
          } else {
            const tmp = team.players[oppSelectedIdx];
            team.players[oppSelectedIdx] = team.players[idx];
            team.players[idx] = tmp;
            saveToStorage(false, `Swapped ${team.name}: ${tmp} \u2194 ${name}`);
            oppSelectedIdx = null;
          }
          renderOpponentBoard();
        });
        ul.appendChild(li);
      });
    }

    function bindOpponentEvents() {
      document.getElementById('opp-add-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('opp-new-name');
        const name = input.value.trim();
        if (!name) return;
        const id = `opp-${Date.now()}`;
        state.opponents.teams.push(makeOpponentTeam(id, name, '4-4-2', ''));
        state.opponents.activeTeamId = id;
        input.value = '';
        oppSelectedIdx = null;
        oppStrokes = [];
        redrawOppStrokes();
        renderOpponentBoard();
        saveToStorage(false, `Added opponent team: ${name}`);
        showToast(`Added opponent team: ${name}`);
      });

      document.getElementById('opp-formation-select').addEventListener('change', (e) => {
        const team = getActiveOpponent();
        team.formation = e.target.value;
        team.customCoords = {};
        renderOpponentBoard();
        saveToStorage(false, `Set ${team.name} formation to ${team.formation}`);
      });

      document.getElementById('opp-snap-btn').addEventListener('click', () => {
        const team = getActiveOpponent();
        team.customCoords = {};
        renderOpponentBoard();
        saveToStorage(false, `Snapped ${team.name} to ${team.formation}`);
      });

      document.getElementById('opp-delete-btn').addEventListener('click', () => {
        if (state.opponents.teams.length <= 1) return;
        const team = getActiveOpponent();
        state.opponents.teams = state.opponents.teams.filter((t) => t.id !== team.id);
        state.opponents.activeTeamId = state.opponents.teams[0].id;
        oppSelectedIdx = null;
        renderOpponentBoard();
        saveToStorage(false, `Removed opponent team: ${team.name}`);
        showToast(`Removed ${team.name}`);
      });

      document.getElementById('opp-notes-input').addEventListener('input', (e) => {
        const team = getActiveOpponent();
        team.notes = e.target.value;
        saveToStorage(false, `Updated scouting notes (${team.name})`);
      });

      document.getElementById('opp-draw-btn').addEventListener('click', (e) => {
        oppDrawActive = !oppDrawActive;
        e.currentTarget.classList.toggle('is-active', oppDrawActive);
        document.getElementById('opp-pitch').classList.toggle('is-drawing', oppDrawActive);
        if (oppDrawActive) resizeOppCanvas();
      });
      document.getElementById('opp-undo-ink-btn').addEventListener('click', () => {
        oppStrokes.pop();
        redrawOppStrokes();
      });
      document.getElementById('opp-clear-ink-btn').addEventListener('click', () => {
        oppStrokes = [];
        redrawOppStrokes();
      });

      const oc = document.getElementById('opp-draw-canvas');
      oc.addEventListener('pointerdown', (e) => {
        if (!oppDrawActive) return;
        e.preventDefault();
        oc.setPointerCapture(e.pointerId);
        const r = oc.getBoundingClientRect();
        oppCurrentStroke = { pts: [{ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }] };
      });
      oc.addEventListener('pointermove', (e) => {
        if (!oppDrawActive || !oppCurrentStroke) return;
        e.preventDefault();
        const r = oc.getBoundingClientRect();
        oppCurrentStroke.pts = [oppCurrentStroke.pts[0], { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }];
        redrawOppStrokes();
      });
      const endOppStroke = (e) => {
        if (!oppCurrentStroke) return;
        if (oc.hasPointerCapture(e.pointerId)) oc.releasePointerCapture(e.pointerId);
        oppStrokes.push(oppCurrentStroke);
        oppCurrentStroke = null;
        redrawOppStrokes();
      };
      oc.addEventListener('pointerup', endOppStroke);
      oc.addEventListener('pointercancel', endOppStroke);
      window.addEventListener('resize', resizeOppCanvas);
    }

