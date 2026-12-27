    /* =========================================================================
       HELPERS
    ========================================================================= */
    function getFormation(id = state.activeFormationId) {
      return FORMATIONS.find((f) => f.id === id) || FORMATIONS[0];
    }

    function getLineFromRole(role) {
      if (role === 'GK') return 'gk';
      if (['CB','LCB','RCB','LB','RB','LWB','RWB'].includes(role)) return 'def';
      if (['ST','LW','RW','LF','RF','CF'].includes(role)) return 'fwd';
      return 'mid';
    }

    // Tactical Zone Map (unflipped pitch coords x:0..100 left->right, y:0..100 top->bottom):
    // - Wingers (light purple): LW / RW   (y < 29, sides)
    // - Striker (black):        ST        (y < 29, center)
    // - Side Mid (violet):      LM / RM   (29 <= y < 65, sides)
    // - Att Mid (yellow):       CAM       (29 <= y < 44, center)
    // - Central Mid (sky):      CM        (44 <= y < 56, center)
    // - Def Mid (green):        CDM       (56 <= y < 68, center)
    // - Full Backs (orange):    LB / RB   (y >= 65, sides)
    // - Defense (red):          CB        (y >= 68, center)
    // - GK: fixed!
    const PITCH_ZONES = [
      { label: 'LW',  x: 0,  y: 0,  w: 28, h: 29, fill: 'rgba(240, 171, 252, 0.22)', stroke: '#f0abfc' },
      { label: 'ST',  x: 28, y: 0,  w: 44, h: 29, fill: 'rgba(0, 0, 0, 0.36)',       stroke: '#111827' },
      { label: 'RW',  x: 72, y: 0,  w: 28, h: 29, fill: 'rgba(240, 171, 252, 0.22)', stroke: '#f0abfc' },
      { label: 'LM',  x: 0,  y: 29, w: 28, h: 36, fill: 'rgba(139, 92, 246, 0.22)',  stroke: '#8b5cf6' },
      { label: 'CAM', x: 28, y: 29, w: 44, h: 15, fill: 'rgba(250, 204, 21, 0.22)',  stroke: '#facc15' },
      { label: 'CM',  x: 28, y: 44, w: 44, h: 12, fill: 'rgba(56, 189, 248, 0.22)',  stroke: '#38bdf8' },
      { label: 'CDM', x: 28, y: 56, w: 44, h: 12, fill: 'rgba(34, 197, 94, 0.22)',   stroke: '#22c55e' },
      { label: 'RM',  x: 72, y: 29, w: 28, h: 36, fill: 'rgba(139, 92, 246, 0.22)',  stroke: '#8b5cf6' },
      { label: 'LB',  x: 0,  y: 65, w: 28, h: 35, fill: 'rgba(249, 115, 22, 0.22)',  stroke: '#f97316' },
      { label: 'CB',  x: 28, y: 68, w: 44, h: 17, fill: 'rgba(239, 68, 68, 0.22)',   stroke: '#ef4444' },
      { label: 'RB',  x: 72, y: 65, w: 28, h: 35, fill: 'rgba(249, 115, 22, 0.22)',  stroke: '#f97316' },
      { label: 'GK',  x: 28, y: 85, w: 44, h: 15, fill: 'rgba(251, 191, 36, 0.16)',  stroke: '#fbbf24' },
    ];

    function getZoneRole(x, y) {
      if (x < 28) {
        if (y < 29) return 'LW';
        if (y < 65) return 'LM';
        return 'LB';
      }
      if (x > 72) {
        if (y < 29) return 'RW';
        if (y < 65) return 'RM';
        return 'RB';
      }
      if (y < 29) return 'ST';
      if (y < 44) return 'CAM';
      if (y < 56) return 'CM';
      if (y < 68) return 'CDM';
      return 'CB';
    }

    function getEffectiveRole(slotId) {
      const f = getFormation();
      const baseRole = (f.positions[slotId] && f.positions[slotId].role) || 'CM';
      if (baseRole === 'GK') return 'GK'; // Keep GK fixed
      if (state.halfPitchMode) return baseRole; // Preserve roles on 90°-tilted half-pitch set-pieces
      const c = state.customCoords[slotId];
      if (c && typeof c.x === 'number' && typeof c.y === 'number') {
        return getZoneRole(c.x, c.y);
      }
      return baseRole;
    }

    function renderZonesOverlay() {
      const container = document.getElementById('zones-layer');
      if (!container) return;
      const flip = state.flipped;
      const rects = PITCH_ZONES.map((z) => {
        const rx = flip ? 100 - z.x - z.w : z.x;
        const ry = flip ? 100 - z.y - z.h : z.y;
        const cx = rx + z.w / 2;
        const cy = ry + z.h / 2;
        return `
          <rect x="${rx}" y="${ry}" width="${z.w}" height="${z.h}" fill="${z.fill}" stroke="${z.stroke}" stroke-width="0.7" />
          <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central"
                font-size="3.1" font-weight="800" fill="rgba(255,255,255,0.72)" letter-spacing="0.2">${z.label}</text>
        `;
      }).join('');
      container.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${rects}</svg>`;
    }

    function isLandscapePitch() {
      return document.body.classList.contains('pitch-fullscreen')
        && document.body.classList.contains('fs-landscape')
        && !state.halfPitchMode;
    }

    function mapCoordForView(x, y) {
      if (isLandscapePitch()) {
        return state.flipped ? { x: y, y: 100 - x } : { x: 100 - y, y: x };
      }
      return state.flipped ? { x: 100 - x, y: 100 - y } : { x, y };
    }

    function unmapCoordForView(px, py) {
      if (isLandscapePitch()) {
        return state.flipped ? { x: 100 - py, y: px } : { x: py, y: 100 - px };
      }
      return state.flipped ? { x: 100 - px, y: 100 - py } : { x: px, y: py };
    }

    function getDisplayCoords(slotId) {
      const f = getFormation();
      const base = state.customCoords[slotId] || f.positions[slotId];
      if (!base) return { x: 50, y: 50 };
      return mapCoordForView(base.x, base.y);
    }

    function deepClone(obj) {
      return JSON.parse(JSON.stringify(obj));
    }

    function pushHistory() {
      historyStack.push(deepClone({
        activeFormationId: state.activeFormationId,
        startingSlots: state.startingSlots,
        substitutes: state.substitutes,
        customCoords: state.customCoords,
        captainSlotId: state.captainSlotId,
      }));
      if (historyStack.length > 25) historyStack.shift();
      document.getElementById('undo-btn').disabled = historyStack.length === 0;
    }

    function serializeBoardState() {
      return {
        activeFormationId: state.activeFormationId,
        startingSlots: state.startingSlots,
        substitutes: state.substitutes,
        customCoords: state.customCoords,
        captainSlotId: state.captainSlotId,
        flipped: state.flipped,
        showLinks: state.showLinks,
        showZones: state.showZones,
        phaseFormations: state.phaseFormations,
        notesByFormation: state.notesByFormation,
        presets: state.presets,
        opponents: state.opponents,
        ballPos: state.ballPos || { x: 50, y: 50 },
        showBall: !!state.showBall,
        replayFrames: Array.isArray(state.replayFrames) ? state.replayFrames : [],
        customPlays: Array.isArray(state.customPlays) ? state.customPlays : [],
        halfPitchMode: state.halfPitchMode || null,
        tournament2027: state.tournament2027 || null,
        attendance: state.attendance || null,
        matchday: state.matchday || null,
        matchHistory: Array.isArray(state.matchHistory) ? state.matchHistory : [],
        calendar: state.calendar || null,
      };
    }

    function applyPlayerNameSync() {
      const nameMap = new Map(
        [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES].map((p) => [p.id, p])
      );
      let namesUpdated = false;
      const syncPlayer = (p) => {
        if (!p) return p;
        const dbProf = playerProfiles[p.id];
        const latest = dbProf || nameMap.get(p.id);
        if (latest && (p.name !== latest.name || p.fullName !== latest.fullName || p.pos !== latest.pos)) {
          namesUpdated = true;
          return { ...p, name: latest.name, fullName: latest.fullName, pos: latest.pos };
        }
        return p;
      };
      Object.keys(state.startingSlots).forEach((slotId) => {
        state.startingSlots[slotId] = syncPlayer(state.startingSlots[slotId]);
      });
      state.substitutes = state.substitutes.map(syncPlayer);
      state.presets.forEach((preset) => {
        if (preset.startingSlots) {
          Object.keys(preset.startingSlots).forEach((slotId) => {
            preset.startingSlots[slotId] = syncPlayer(preset.startingSlots[slotId]);
          });
        }
        if (Array.isArray(preset.substitutes)) {
          preset.substitutes = preset.substitutes.map(syncPlayer);
        }
      });
      return namesUpdated;
    }

    function applySerializedState(parsed) {
      loadDefaults();
      if (!parsed || typeof parsed !== 'object') return false;
      if (parsed.activeFormationId && FORMATIONS.some((f) => f.id === parsed.activeFormationId)) {
        state.activeFormationId = parsed.activeFormationId;
      }
      if (parsed.startingSlots && Object.keys(parsed.startingSlots).length === 11) {
        state.startingSlots = parsed.startingSlots;
      }
      if (Array.isArray(parsed.substitutes) && parsed.substitutes.length === 9) {
        state.substitutes = parsed.substitutes;
      }
      if (parsed.customCoords && typeof parsed.customCoords === 'object') {
        state.customCoords = parsed.customCoords;
      }
      if (parsed.captainSlotId) state.captainSlotId = parsed.captainSlotId;
      if (typeof parsed.flipped === 'boolean') state.flipped = parsed.flipped;
      if (typeof parsed.showLinks === 'boolean') state.showLinks = parsed.showLinks;
      if (typeof parsed.showZones === 'boolean') state.showZones = parsed.showZones;
      if (parsed.phaseFormations && typeof parsed.phaseFormations === 'object') {
        ['attacking', 'normal', 'defensive'].forEach((key) => {
          const fid = parsed.phaseFormations[key];
          if (fid && FORMATIONS.some((f) => f.id === fid)) {
            state.phaseFormations[key] = fid;
          }
        });
      }
      if (parsed.notesByFormation && typeof parsed.notesByFormation === 'object') {
        state.notesByFormation = parsed.notesByFormation;
      }
      if (Array.isArray(parsed.presets)) state.presets = parsed.presets;
      if (parsed.opponents && Array.isArray(parsed.opponents.teams) && parsed.opponents.teams.length > 0) {
        state.opponents = parsed.opponents;
        // Replace placeholder names on Jager & Monks with their official rosters automatically.
        state.opponents.teams.forEach((t) => {
          const official = getOfficialOpponentRoster(t.name);
          if (official) {
            const isPlaceholder = !Array.isArray(t.players) ||
              t.players.length < official.length ||
              t.players.every((n) => DEFAULT_OPPONENT_PLAYERS.includes(n));
            if (isPlaceholder) {
              t.players = official.slice();
            }
          }
        });
      } else {
        state.opponents = createDefaultOpponentsState();
      }
      if (parsed.ballPos && typeof parsed.ballPos.x === 'number' && typeof parsed.ballPos.y === 'number') {
        state.ballPos = parsed.ballPos;
      }
      if (typeof parsed.showBall === 'boolean') state.showBall = parsed.showBall;
      if (Array.isArray(parsed.replayFrames)) state.replayFrames = parsed.replayFrames;
      if (Array.isArray(parsed.customPlays)) state.customPlays = parsed.customPlays;
      state.halfPitchMode = parsed.halfPitchMode || null;
      if (parsed.tournament2027 && typeof parsed.tournament2027 === 'object') {
        state.tournament2027 = parsed.tournament2027;
      }
      if (parsed.attendance && typeof parsed.attendance === 'object') {
        state.attendance = parsed.attendance;
      }
      if (parsed.matchday && typeof parsed.matchday === 'object') {
        state.matchday = { ...createDefaultMatchday(), ...parsed.matchday };
      }
      if (Array.isArray(parsed.matchHistory)) {
        state.matchHistory = parsed.matchHistory;
      }
      if (parsed.calendar && typeof parsed.calendar === 'object') {
        state.calendar = {
          events: Array.isArray(parsed.calendar.events) ? parsed.calendar.events : [],
          fixtureSchedule: (parsed.calendar.fixtureSchedule && typeof parsed.calendar.fixtureSchedule === 'object')
            ? parsed.calendar.fixtureSchedule
            : {},
        };
      }
      return applyPlayerNameSync();
    }

    function formatShortTime(iso) {
      if (!iso) return '';
      try {
        const d = new Date(iso);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (e) {
        return '';
      }
    }

    function formatRelativeTime(iso) {
      if (!iso) return '';
      try {
        const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
        if (diffSec < 15) return 'just now';
        if (diffSec < 60) return `${diffSec}s ago`;
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return `${diffHr}h ago`;
        return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      } catch (e) {
        return '';
      }
    }

    function updateSyncPill(status = 'idle') {
      const pill = document.getElementById('sync-pill');
      const text = document.getElementById('sync-text');
      if (!pill || !text) return;
      if (!authState.usingServer || !authState.user) {
        pill.classList.remove('is-visible');
        return;
      }
      pill.classList.add('is-visible');
      pill.classList.remove('is-saving', 'is-error');
      if (status === 'saving') {
        pill.classList.add('is-saving');
        text.textContent = 'Saving...';
      } else if (status === 'error') {
        pill.classList.add('is-error');
        text.textContent = 'Save failed';
      } else if (authState.updatedBy) {
        const t = formatShortTime(authState.updatedAt);
        text.textContent = t ? `Last: ${authState.updatedBy} · ${t}` : `Last: ${authState.updatedBy}`;
        pill.title = authState.lastAction
          ? `Last edit by ${authState.updatedBy}: ${authState.lastAction}`
          : `Last edit by ${authState.updatedBy}`;
      } else {
        text.textContent = 'Shared board ready';
        pill.title = 'Shared stage status';
      }
      const lastEditorEl = document.getElementById('log-last-editor');
      if (lastEditorEl) {
        if (logEntries.length > 0) {
          const latest = logEntries[0];
          const rel = formatRelativeTime(latest.createdAt);
          lastEditorEl.textContent = `${latest.username || 'User'}${rel ? ` (${rel})` : ''} — ${latest.action || 'Signed in'}`;
        } else {
          lastEditorEl.textContent = 'No logins recorded yet';
        }
      }
    }

    function renderLogEntries() {
      const wrap = document.getElementById('log-list');
      const countEl = document.getElementById('log-count');
      if (!wrap || !countEl) return;
      countEl.textContent = `${logEntries.length} ${logEntries.length === 1 ? 'Entry' : 'Entries'}`;
      const lastEditorEl = document.getElementById('log-last-editor');
      if (lastEditorEl) {
        if (logEntries.length > 0) {
          const latest = logEntries[0];
          const rel = formatRelativeTime(latest.createdAt);
          lastEditorEl.textContent = `${latest.username || 'User'}${rel ? ` (${rel})` : ''} — ${latest.action || 'Signed in'}`;
        } else {
          lastEditorEl.textContent = 'No logins recorded yet';
        }
      }
      wrap.innerHTML = '';
      if (logEntries.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'log-empty';
        empty.textContent = 'No login history yet. User sign-ins and sign-outs will appear here.';
        wrap.appendChild(empty);
        return;
      }
      logEntries.forEach((entry, idx) => {
        const li = document.createElement('li');
        li.className = `log-item${idx === 0 ? ' is-latest' : ''}`;

        const avatar = document.createElement('div');
        avatar.className = 'log-avatar';
        avatar.textContent = (entry.username || 'U').trim().charAt(0).toUpperCase() || 'U';

        const body = document.createElement('div');
        body.className = 'log-body';

        const head = document.createElement('div');
        head.className = 'log-head';

        const user = document.createElement('span');
        user.className = 'log-user';
        user.textContent = entry.username || 'Unknown';

        const rev = document.createElement('span');
        rev.className = 'log-rev';
        rev.textContent = (entry.action || '').toLowerCase().includes('out') ? 'OUT' : 'IN';

        head.appendChild(user);
        head.appendChild(rev);

        const action = document.createElement('div');
        action.className = 'log-action';
        action.textContent = entry.action || 'Updated tactical board';

        const time = document.createElement('div');
        time.className = 'log-time';
        const shortTime = formatShortTime(entry.createdAt);
        const rel = formatRelativeTime(entry.createdAt);
        time.textContent = rel && shortTime ? `${rel} \u2022 ${shortTime}` : (shortTime || rel);

        body.appendChild(head);
        body.appendChild(action);
        body.appendChild(time);

        li.appendChild(avatar);
        li.appendChild(body);
        wrap.appendChild(li);
      });
    }

    async function fetchEditLog() {
      if (!authState.usingServer || !authState.user) {
        logEntries = [];
        renderLogEntries();
        return;
      }
      try {
        const res = await fetch('/api/log', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        logEntries = Array.isArray(data.entries) ? data.entries : [];
        if (logEntries[0]) {
          authState.lastAction = logEntries[0].action;
          authState.updatedBy = logEntries[0].username;
          authState.updatedAt = logEntries[0].createdAt;
          updateSyncPill(authState.saving ? 'saving' : 'idle');
        }
        renderLogEntries();
      } catch (e) { /* ignore transient fetch failures */ }
    }

    function saveToLocalStorageOnly() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeBoardState()));
      } catch (e) { /* ignore quota errors */ }
    }

    async function persistToServerNow(explicitAction = null) {
      if (!authState.usingServer || !authState.user || !isAdminUser()) return;
      clearTimeout(saveTimer);
      saveTimer = null;
      const actionText = explicitAction || authState.pendingAction || 'Updated tactical board';
      authState.pendingAction = null;
      authState.saving = true;
      updateSyncPill('saving');
      try {
        const boardSnapshot = serializeBoardState();
        const pushHdr = typeof getOwnPushEndpoint === 'function' ? getOwnPushEndpoint() : '';
        const res = await fetch('/api/state', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': CLIENT_ID,
            ...(pushHdr ? { 'X-Push-Endpoint': pushHdr } : {}),
          },
          body: JSON.stringify({ state: boardSnapshot, action: actionText }),
        });
        if (res.status === 401) {
          authState.user = null;
          stopMetaPolling();
          updateUserHeader();
          showAuthOverlay('Session expired — please sign in again.');
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save state');
        if (data.meta) {
          authState.revision = data.meta.revision;
          authState.updatedBy = data.meta.updatedBy;
          authState.updatedAt = data.meta.updatedAt;
          authState.lastAction = data.meta.lastAction || actionText;
          rtBroadcast('board', { meta: data.meta, state: boardSnapshot, clientId: CLIENT_ID });
        }
        authState.dirty = false;
        document.getElementById('remote-update-banner').classList.remove('is-visible');
        updateSyncPill('idle');
        fetchEditLog();
      } catch (err) {
        updateSyncPill('error');
      } finally {
        authState.saving = false;
      }
    }

    function saveToStorage(immediate = false, action = null) {
      if (!authState.usingServer) {
        saveToLocalStorageOnly();
        return;
      }
      if (!authState.user || !isAdminUser()) return;
      if (action) authState.pendingAction = action;
      authState.dirty = true;
      updateSyncPill('saving');
      clearTimeout(saveTimer);
      if (immediate) {
        persistToServerNow(action);
      } else {
        saveTimer = setTimeout(() => {
          persistToServerNow();
        }, 90);
      }
    }

    function loadDefaults() {
      state.startingSlots = {};
      DEFAULT_STARTING_XI.forEach((p) => {
        state.startingSlots[p.id] = { ...p };
      });
      state.substitutes = DEFAULT_SUBSTITUTES.map((p) => ({ ...p }));
      state.customCoords = {};
      state.captainSlotId = 'argha';
      state.flipped = false;
      state.showLinks = true;
      state.showZones = false;
      state.phaseFormations = { ...DEFAULT_PHASE_FORMATIONS };
    }

    function loadFromStorage() {
      loadDefaults();
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        const namesUpdated = applySerializedState(parsed);
        if (namesUpdated && !authState.usingServer) saveToLocalStorageOnly();
        return true;
      } catch (e) {
        return false;
      }
    }

    let liveMoveLastSent = 0;
    function sendLiveMove(kind, id, x, y, teamId = '') {
      if (!authState.usingServer || !authState.user || !isAdminUser()) return;
      const now = performance.now();
      if (now - liveMoveLastSent < 33) return; // ~30 fps lightweight relay
      liveMoveLastSent = now;
      if (IS_LOCAL_HOST) {
        fetch('/api/live-move', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, id, x, y, teamId, clientId: CLIENT_ID }),
          keepalive: true,
        }).catch(() => {});
      } else {
        rtBroadcast('live_move', { kind, id, x, y, teamId, clientId: CLIENT_ID });
      }
    }

    function applyLiveMove(msg) {
      if (!msg || (msg.clientId && msg.clientId === CLIENT_ID)) return;
      if (msg.kind === 'player' && msg.id && tokenEls[msg.id]) {
        const el = tokenEls[msg.id];
        if (el.classList.contains('is-dragging')) return;
        const disp = mapCoordForView(msg.x, msg.y);
        el.classList.add('is-remote-moving');
        el.style.left = `${disp.x}%`;
        el.style.top = `${disp.y}%`;
        state.customCoords[msg.id] = { x: msg.x, y: msg.y };
        const effRole = getEffectiveRole(msg.id);
        const effLine = getLineFromRole(effRole);
        const disc = el.querySelector('.jersey-disc');
        const hasPhoto = disc && disc.classList.contains('has-photo');
        if (disc) disc.className = `jersey-disc line-${effLine}${hasPhoto ? ' has-photo' : ''}`;
        const rt = el.querySelector('.role-text');
        if (rt) rt.textContent = effRole;
        if (typeof renderLinks === 'function') renderLinks();
        clearTimeout(el._remoteTimer);
        el._remoteTimer = setTimeout(() => el.classList.remove('is-remote-moving'), 250);
      } else if (msg.kind === 'ball') {
        const ball = document.getElementById('ball-token');
        if (!ball) return;
        state.showBall = true;
        state.ballPos = { x: msg.x, y: msg.y };
        document.getElementById('pitch')?.classList.add('show-ball');
        ball.classList.add('is-remote-moving');
        const bd = isLandscapePitch() ? mapCoordForView(msg.x, msg.y) : { x: msg.x, y: msg.y };
        ball.style.left = `${bd.x}%`;
        ball.style.top = `${bd.y}%`;
        clearTimeout(ball._remoteTimer);
        ball._remoteTimer = setTimeout(() => ball.classList.remove('is-remote-moving'), 250);
      } else if (msg.kind === 'opp') {
        const team = getActiveOpponent();
        if (!team || (msg.teamId && team.id !== msg.teamId)) return;
        const idx = Number(msg.id);
        if (!Number.isInteger(idx) || idx < 0 || idx >= 11) return;
        team.customCoords[idx] = { x: msg.x, y: msg.y };
        const oppLayer = document.getElementById('opp-players-layer');
        const tok = oppLayer && oppLayer.children[idx];
        if (tok && !tok.classList.contains('is-dragging')) {
          tok.classList.add('is-remote-moving');
          tok.style.left = `${msg.x}%`;
          tok.style.top = `${msg.y}%`;
          const disc = tok.querySelector('.opp-disc');
          if (disc) disc.textContent = getOppRole(team, idx);
          clearTimeout(tok._remoteTimer);
          tok._remoteTimer = setTimeout(() => tok.classList.remove('is-remote-moving'), 250);
        }
        if (typeof renderMatchupOverlay === 'function' && showMatchupOverlay) renderMatchupOverlay();
      }
    }

    function applyLiveRemoteBoard(payload) {
      if (!payload || !payload.state || !payload.meta) return;
      if (payload.clientId && payload.clientId === CLIENT_ID) return;
      if (payload.meta.revision <= authState.revision) return;

      // Never yank a player token mid-drag — queue and apply right after pointerup
      if (document.querySelector('.is-dragging') || authState.saving || authState.dirty) {
        pendingRemoteBoard = payload;
        return;
      }

      // Preserve active text input value while updating the live board
      const ae = document.activeElement;
      const isTyping = ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && ae.type !== 'checkbox' && ae.type !== 'range'));
      const savedActiveId = isTyping ? ae.id : null;
      const savedActiveVal = isTyping ? ae.value : null;

      applySerializedState(payload.state);
      authState.revision = payload.meta.revision;
      authState.updatedBy = payload.meta.updatedBy;
      authState.updatedAt = payload.meta.updatedAt;
      authState.lastAction = payload.meta.lastAction || 'Updated board';
      renderAllBoardUI();

      // Re-restore in-progress typing if user was typing inside a note/box
      if (savedActiveId) {
        const el = document.getElementById(savedActiveId);
        if (el) {
          el.value = savedActiveVal;
          el.focus();
        }
      }

      document.getElementById('remote-update-banner').classList.remove('is-visible');
      updateSyncPill('idle');
      fetchEditLog();
      if (payload.meta.updatedBy) {
        const msg = `${payload.meta.updatedBy}${payload.meta.lastAction ? ` \u2022 ${payload.meta.lastAction}` : ''}`;
        showToast(`Live update: ${msg}`);
        if (typeof pushClubNotification === 'function') {
          const isCal = /calendar|fixture|scheduled/i.test(payload.meta.lastAction || '');
          pushClubNotification(
            isCal ? 'calendar' : 'board',
            isCal ? 'Calendar Updated' : 'Lineup Updated',
            msg,
            isCal ? 'calendar' : 'studio',
          );
        }
      }
    }

    function stopMetaPolling() {
      if (metaPollTimer) {
        clearInterval(metaPollTimer);
        metaPollTimer = null;
      }
      if (liveStream) {
        try { liveStream.close(); } catch (e) {}
        liveStream = null;
      }
      if (rtHeartbeatTimer) {
        clearInterval(rtHeartbeatTimer);
        rtHeartbeatTimer = null;
      }
      if (rtReconnectTimer) {
        clearTimeout(rtReconnectTimer);
        rtReconnectTimer = null;
      }
      if (rtSocket) {
        try { rtSocket.close(); } catch (e) {}
        rtSocket = null;
        rtJoined = false;
      }
    }

    function startMetaPolling() {
      stopMetaPolling();
      if (!authState.usingServer || !authState.user) return;

      // Flush queued remote update right after any drag ends
      if (!window._bfDragFlushBound) {
        window._bfDragFlushBound = true;
        window.addEventListener('pointerup', () => {
          setTimeout(() => {
            if (pendingRemoteBoard && !document.querySelector('.is-dragging') && !authState.saving && !authState.dirty) {
              const next = pendingRemoteBoard;
              pendingRemoteBoard = null;
              applyLiveRemoteBoard(next);
            }
          }, 180);
        });
      }

      // 1a. Localhost: Instant Real-Time Push via Server-Sent Events (/api/stream)
      if (IS_LOCAL_HOST && typeof EventSource !== 'undefined') {
        try {
          const es = new EventSource('/api/stream');
          liveStream = es;
          es.addEventListener('board', (ev) => {
            try { applyLiveRemoteBoard(JSON.parse(ev.data)); } catch (e) {}
          });
          es.addEventListener('live_move', (ev) => {
            try { applyLiveMove(JSON.parse(ev.data)); } catch (e) {}
          });
          es.addEventListener('live_draw', (ev) => {
            try { applyLiveDraw(JSON.parse(ev.data)); } catch (e) {}
          });
          es.addEventListener('players', (ev) => {
            if (!editingPlayerId) fetchPlayerProfiles();
            fetchEditLog();
            try {
              const body = ev && ev.data ? JSON.parse(ev.data) : {};
              if (body?.clientId !== CLIENT_ID && typeof pushClubNotification === 'function') {
                pushClubNotification(
                  'players',
                  body?.title || 'Squad Updated',
                  body?.body || 'A teammate updated a player profile or availability.',
                  'studio',
                );
              }
            } catch (e) {}
          });
          es.addEventListener('archive', () => { fetchArchive(); });
          es.addEventListener('practice', () => {
            if (typeof fetchPracticeSessions === 'function') fetchPracticeSessions({ preserveDraft: true });
          });
          es.addEventListener('log', () => { fetchEditLog(); });
          es.onerror = () => {};
        } catch (e) {}
      }

      // 1b. Production (Vercel + Android APK + iOS IPA): Instant Supabase Realtime Broadcast WS
      if (!IS_LOCAL_HOST && typeof WebSocket !== 'undefined') {
        const connectRt = () => {
          if (!authState.user) return;
          try {
            const ws = new WebSocket(SUPABASE_RT_WS_URL);
            rtSocket = ws;
            rtJoined = false;
            ws.onopen = () => {
              ws.send(JSON.stringify({
                topic: SUPABASE_RT_TOPIC,
                event: 'phx_join',
                payload: {
                  config: {
                    broadcast: { ack: false, self: false },
                    presence: { enabled: false },
                    private: false,
                  },
                },
                ref: String(++rtRefCounter),
                join_ref: '1',
              }));
              rtJoined = true;
              if (rtHeartbeatTimer) clearInterval(rtHeartbeatTimer);
              rtHeartbeatTimer = setInterval(() => {
                if (ws.readyState === 1) {
                  ws.send(JSON.stringify({
                    topic: 'phoenix',
                    event: 'heartbeat',
                    payload: {},
                    ref: String(++rtRefCounter),
                    join_ref: null,
                  }));
                }
              }, 25000);
            };
            ws.onmessage = (ev) => {
              try {
                const msg = JSON.parse(ev.data);
                if (msg.event !== 'broadcast' || !msg.payload) return;
                const evType = msg.payload.event;
                const body = msg.payload.payload;
                if (evType === 'board') applyLiveRemoteBoard(body);
                else if (evType === 'live_move') applyLiveMove(body);
                else if (evType === 'live_draw') applyLiveDraw(body);
                else if (evType === 'players') {
                  if (!editingPlayerId) fetchPlayerProfiles();
                  fetchEditLog();
                  if (body?.clientId !== CLIENT_ID && typeof pushClubNotification === 'function') {
                    pushClubNotification(
                      'players',
                      body?.title || 'Squad Updated',
                      body?.body || 'A teammate updated a player profile or availability.',
                      'studio',
                    );
                  }
                } else if (evType === 'archive') fetchArchive();
                else if (evType === 'practice') {
                  if (typeof fetchPracticeSessions === 'function') fetchPracticeSessions({ preserveDraft: true });
                  if (typeof pushClubNotification === 'function') {
                    pushClubNotification('practice', 'Practice Session Updated', body?.action === 'delete' ? 'A practice slide was removed.' : 'A teammate updated Practice Sessions.', 'practice');
                  }
                } else if (evType === 'log') fetchEditLog();
              } catch (e) {}
            };
            ws.onclose = () => {
              rtJoined = false;
              if (rtHeartbeatTimer) { clearInterval(rtHeartbeatTimer); rtHeartbeatTimer = null; }
              if (authState.user && !IS_LOCAL_HOST) {
                rtReconnectTimer = setTimeout(connectRt, 3500);
              }
            };
            ws.onerror = () => {};
          } catch (e) {}
        };
        connectRt();
      }

      // 2. Lightweight safety-net fallback poll (auto-loads silently if socket misses)
      metaPollTimer = setInterval(async () => {
        if (!authState.user || authState.saving || authState.dirty || document.querySelector('.is-dragging')) return;
        try {
          const res = await fetch('/api/state/meta', { cache: 'no-store' });
          if (!res.ok) return;
          const data = await res.json();
          const meta = data && data.meta;
          if (meta && meta.revision > authState.revision) {
            await loadSharedStateFromServer(true);
            showToast(`Live update: ${meta.updatedBy || 'Teammate'}`);
          }
        } catch (e) { /* ignore transient poll failures */ }
      }, IS_LOCAL_HOST ? 10000 : 6000);
    }

    function syncToolbarToggles() {
      document.getElementById('toggle-links-btn').classList.toggle('is-active', state.showLinks);
      document.getElementById('toggle-zones-btn').classList.toggle('is-active', state.showZones);
      document.getElementById('toggle-flip-btn').classList.toggle('is-active', state.flipped);
    }

    function populatePhaseSelects() {
      ['attacking', 'normal', 'defensive'].forEach((phase) => {
        const sel = document.getElementById(`phase-select-${phase}`);
        if (!sel) return;
        sel.innerHTML = '';
        FORMATIONS.forEach((f) => {
          const opt = document.createElement('option');
          opt.value = f.id;
          opt.textContent = `${f.name} (${f.category})`;
          sel.appendChild(opt);
        });
        sel.value = state.phaseFormations[phase];
      });
    }

    function renderPhaseBar() {
      ['attacking', 'normal', 'defensive'].forEach((phase) => {
        const fid = state.phaseFormations[phase];
        const f = getFormation(fid);
        const btn = document.getElementById(`phase-btn-${phase}`);
        const tag = document.getElementById(`phase-tag-${phase}`);
        const sel = document.getElementById(`phase-select-${phase}`);
        if (btn) btn.classList.toggle('is-active', state.activeFormationId === fid);
        if (tag) tag.textContent = f.name;
        if (sel && sel.value !== fid) sel.value = fid;
      });
    }

    function switchToPhase(phase) {
      const fid = state.phaseFormations[phase];
      if (!fid || !FORMATIONS.some((f) => f.id === fid)) return;
      const fname = getFormation(fid).name;
      applyFormation(fid, true, `${PHASE_LABELS[phase]} \u2192 ${fname}`);
      showToast(`${PHASE_LABELS[phase]} \u2192 ${fname}`);
    }

    function renderAllBoardUI() {
      syncToolbarToggles();
      populatePhaseSelects();
      renderPhaseBar();
      renderCategoryTabs();
      renderFormationRail();
      initTokens();
      renderPitch();
      renderTacticsPanel();
      renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
      renderPresets();
      renderOpponentBoard();
      if (typeof renderBallPosition === 'function') renderBallPosition();
      if (typeof renderReplayFrames === 'function') renderReplayFrames();
      if (typeof renderMatchupOverlay === 'function') renderMatchupOverlay();
      if (typeof renderMatchday === 'function') renderMatchday();
      if (typeof renderPlaybook === 'function') renderPlaybook();
      if (typeof syncHalfPitchView === 'function') syncHalfPitchView();
      if (typeof renderFixtures2027 === 'function') renderFixtures2027();
      if (typeof renderAttendance === 'function') renderAttendance();
      if (typeof renderCalendar === 'function') renderCalendar();
      resizeCanvas();
    }

    async function loadSharedStateFromServer(isReload = false) {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error('Unable to load shared board state.');
      const data = await res.json();
      const meta = data.meta || {};
      authState.revision = meta.revision || 0;
      authState.updatedBy = meta.updatedBy || null;
      authState.updatedAt = meta.updatedAt || null;
      authState.lastAction = meta.lastAction || null;
      authState.dirty = false;

      if (data.state) {
        const namesUpdated = applySerializedState(data.state);
        renderAllBoardUI();
        updateSyncPill('idle');
        if (namesUpdated) await persistToServerNow('Synced updated player names');
        if (!isReload && authState.updatedBy) {
          showToast(`Loaded last stage saved by ${authState.updatedBy}`);
        } else if (isReload) {
          showToast(`Loaded latest stage from ${authState.updatedBy || 'server'}`);
        }
      } else {
        // First time server board is initialized: migrate legacy localStorage if present.
        const hadLegacy = loadFromStorage();
        renderAllBoardUI();
        await persistToServerNow(hadLegacy ? 'Imported initial lineup' : 'Initialized tactical board');
        if (hadLegacy) {
          showToast('Saved existing lineup as shared starting stage');
        }
      }
      document.getElementById('remote-update-banner').classList.remove('is-visible');
      await fetchPlayerProfiles();
      renderCoachesView();
      await fetchArchive();
      if (typeof fetchPracticeSessions === 'function') await fetchPracticeSessions();
      await fetchEditLog();
    }

    const VIEWER_ALLOWED_PAGES = new Set(['fixtures', 'managers', '2026', '2025', 'teams', 'calendar', 'practice']);

    function isAdminUser() {
      return Boolean(authState.user && authState.user.role === 'admin');
    }

    function applyRoleUI() {
      const hasUser = Boolean(authState.user);
      const admin = isAdminUser();
      document.body.classList.toggle('role-admin', hasUser && admin);
      document.body.classList.toggle('role-viewer', hasUser && !admin);

      const badge = document.getElementById('user-role-badge');
      if (badge) {
        badge.textContent = admin ? 'ADMIN' : 'VIEWER';
        badge.classList.toggle('is-admin', admin);
        badge.classList.toggle('is-viewer', !admin);
      }

      if (hasUser && !admin && !VIEWER_ALLOWED_PAGES.has(activePage)) {
        if (typeof switchPage === 'function') switchPage('fixtures', true);
      }
    }

    function updateUserHeader() {
      const chip = document.getElementById('user-chip');
      const avatar = document.getElementById('user-avatar');
      const nameEl = document.getElementById('user-name');
      if (authState.user) {
        const name = authState.user.displayName || authState.user.username || 'User';
        avatar.textContent = name.trim().charAt(0).toUpperCase() || 'U';
        nameEl.textContent = name;
        chip.classList.add('is-visible');
      } else {
        chip.classList.remove('is-visible');
      }
      applyRoleUI();
      updateSyncPill('idle');
    }

    function setUsersModalError(msg = '') {
      const el = document.getElementById('users-modal-error');
      if (!el) return;
      el.textContent = msg;
      el.classList.toggle('is-visible', Boolean(msg));
    }

    function renderUsersModalList(users = []) {
      const list = document.getElementById('users-modal-list');
      if (!list) return;
      list.innerHTML = '';
      if (!users.length) {
        const empty = document.createElement('div');
        empty.className = 'users-modal-empty';
        empty.textContent = 'No registered accounts found.';
        list.appendChild(empty);
        return;
      }
      const adminCount = users.filter((u) => u.role === 'admin').length;
      users.forEach((u) => {
        const row = document.createElement('div');
        row.className = 'user-role-row';

        const meta = document.createElement('div');
        meta.className = 'user-role-meta';
        const av = document.createElement('div');
        av.className = 'user-role-avatar';
        av.textContent = (u.displayName || u.username || 'U').trim().charAt(0).toUpperCase() || 'U';
        const info = document.createElement('div');
        info.className = 'user-role-info';
        const nm = document.createElement('div');
        nm.className = 'user-role-name';
        const isMe = authState.user && authState.user.id === u.id;
        nm.textContent = `${u.displayName || u.username}${isMe ? ' (You)' : ''}`;
        const sub = document.createElement('div');
        sub.className = 'user-role-sub';
        sub.textContent = u.role === 'admin' ? 'Full editing access' : 'Read-only (7 public sections)';
        info.appendChild(nm);
        info.appendChild(sub);
        meta.appendChild(av);
        meta.appendChild(info);

        const acts = document.createElement('div');
        acts.className = 'user-role-actions';
        const pill = document.createElement('span');
        pill.className = `role-pill ${u.role === 'admin' ? 'is-admin' : 'is-viewer'}`;
        pill.textContent = u.role === 'admin' ? 'ADMIN' : 'VIEWER';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tool-btn';
        btn.style.cssText = 'height:28px;padding:0 10px;font-size:11px;white-space:nowrap;';
        const nextRole = u.role === 'admin' ? 'viewer' : 'admin';
        btn.textContent = nextRole === 'admin' ? 'Make Admin' : 'Set Viewer';
        if (u.role === 'admin' && adminCount <= 1) {
          btn.disabled = true;
          btn.title = 'At least one admin must remain';
        }
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          setUsersModalError('');
          try {
            const res = await fetch(`/api/users/${u.id}/role`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ role: nextRole }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Could not update role.');
            if (isMe && data.user) {
              authState.user = data.user;
              updateUserHeader();
              if (nextRole !== 'admin') {
                document.getElementById('users-modal')?.classList.remove('is-open');
                showToast('You switched to Viewer mode (read-only).');
                return;
              }
            }
            showToast(`${u.displayName || u.username} is now ${nextRole.toUpperCase()}.`);
            await openUsersModal();
          } catch (err) {
            setUsersModalError(err.message || 'Could not update role.');
            btn.disabled = false;
          }
        });

        acts.appendChild(pill);
        acts.appendChild(btn);
        row.appendChild(meta);
        row.appendChild(acts);
        list.appendChild(row);
      });
    }

    async function openUsersModal() {
      if (!isAdminUser()) return;
      const modal = document.getElementById('users-modal');
      if (!modal) return;
      modal.classList.add('is-open');
      setUsersModalError('');
      const list = document.getElementById('users-modal-list');
      if (list) list.innerHTML = '<div class="users-modal-empty">Loading accounts...</div>';
      try {
        const res = await fetch('/api/users', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load accounts.');
        renderUsersModalList(Array.isArray(data.users) ? data.users : []);
      } catch (err) {
        setUsersModalError(err.message || 'Could not load accounts.');
        if (list) list.innerHTML = '';
      }
    }

    function bindUsersModal() {
      const openBtn = document.getElementById('manage-users-btn');
      const modal = document.getElementById('users-modal');
      const closeBtn = document.getElementById('users-modal-close');
      if (openBtn) openBtn.addEventListener('click', openUsersModal);
      if (closeBtn && modal) closeBtn.addEventListener('click', () => modal.classList.remove('is-open'));
      if (modal) {
        modal.addEventListener('click', (e) => {
          if (e.target === modal) modal.classList.remove('is-open');
        });
      }
    }

    function setAuthError(msg = '') {
      const el = document.getElementById('auth-error');
      el.textContent = msg;
      el.classList.toggle('is-visible', Boolean(msg));
    }

    function setAuthMode(mode) {
      authState.mode = mode === 'register' ? 'register' : 'login';
      const isReg = authState.mode === 'register';
      document.getElementById('auth-tab-register').classList.toggle('is-active', isReg);
      document.getElementById('auth-tab-login').classList.toggle('is-active', !isReg);
      document.getElementById('auth-confirm-wrap').style.display = isReg ? 'flex' : 'none';
      document.getElementById('auth-confirm').required = isReg;
      document.getElementById('auth-password').autocomplete = isReg ? 'new-password' : 'current-password';
      document.getElementById('auth-submit').textContent = isReg
        ? 'Create Account & Open Board'
        : 'Sign In & Resume Last Stage';
      const sub = document.getElementById('auth-sub');
      if (!authState.hasUsers) {
        sub.textContent = 'First-time setup — register the first user to unlock the tactical board.';
      } else if (isReg) {
        sub.textContent = 'Create a new account to join and continue from the last saved stage.';
      } else {
        sub.textContent = 'Sign in to pick up right where the previous user left off.';
      }
      setAuthError('');
    }

    function showAuthOverlay(notice = '') {
      document.body.classList.add('auth-locked');
      document.getElementById('auth-overlay').classList.remove('is-hidden');
      if (notice) setAuthError(notice);
      setTimeout(() => {
        const input = document.getElementById('auth-username');
        if (input) input.focus();
      }, 60);
    }

    function hideAuthOverlay() {
      document.body.classList.remove('auth-locked');
      document.getElementById('auth-overlay').classList.add('is-hidden');
      setAuthError('');
      requestAnimationFrame(() => resizeCanvas());
    }

    async function handleAuthSubmit(e) {
      e.preventDefault();
      if (!authState.usingServer) {
        setAuthError('Please open this app via http://127.0.0.1:8000 (server.py) to register or sign in.');
        return;
      }
      const username = document.getElementById('auth-username').value.trim();
      const password = document.getElementById('auth-password').value;
      const confirm = document.getElementById('auth-confirm').value;
      const remember = document.getElementById('auth-remember').checked;

      if (authState.mode === 'register' && password !== confirm) {
        setAuthError('Passwords do not match.');
        return;
      }

      const btn = document.getElementById('auth-submit');
      btn.disabled = true;
      setAuthError('');
      try {
        const endpoint = authState.mode === 'register' ? '/api/auth/register' : '/api/auth/login';
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, remember }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Authentication failed.');

        authState.user = data.user;
        authState.hasUsers = true;
        historyStack = [];
        document.getElementById('undo-btn').disabled = true;
        selectedSlotId = null;
        selectedSubIdx = null;
        document.getElementById('auth-password').value = '';
        document.getElementById('auth-confirm').value = '';

        updateUserHeader();
        hideAuthOverlay();
        await loadSharedStateFromServer(false);
        restoreUiView();
        applyRoleUI();
        startMetaPolling();
      } catch (err) {
        setAuthError(err.message || 'Authentication failed.');
      } finally {
        btn.disabled = false;
      }
    }

    async function handleLogout() {
      if (authState.dirty || saveTimer) {
        await persistToServerNow();
      }
      stopMetaPolling();
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
      } catch (e) { /* proceed to lock UI */ }
      authState.user = null;
      authState.dirty = false;
      historyStack = [];
      selectedSlotId = null;
      selectedSubIdx = null;
      updateSelectionUI();
      document.getElementById('undo-btn').disabled = true;
      document.getElementById('remote-update-banner').classList.remove('is-visible');
      updateUserHeader();
      setAuthMode('login');
      showAuthOverlay();
      showToast('Signed out — last stage saved for the next user');
    }

    function bindAuthEvents() {
      document.getElementById('auth-tab-register').addEventListener('click', () => setAuthMode('register'));
      document.getElementById('auth-tab-login').addEventListener('click', () => setAuthMode('login'));
      document.getElementById('auth-form').addEventListener('submit', handleAuthSubmit);
      document.getElementById('logout-btn').addEventListener('click', handleLogout);
      document.getElementById('load-remote-btn').addEventListener('click', () => {
        loadSharedStateFromServer(true);
      });
      bindUsersModal();
    }

    let googleGsiLoaded = false;
    let googleGsiInitializedFor = '';

    function isEmbeddedWebView() {
      const ua = navigator.userAgent || '';
      return /; wv\)|\bWebView\b|FBAN|FBAV|Instagram/i.test(ua);
    }

    async function handleGoogleCredential(response) {
      if (!response || !response.credential) {
        setAuthError('Google sign-in did not return a credential.');
        return;
      }
      setAuthError('');
      const remember = Boolean(document.getElementById('auth-remember')?.checked);
      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential: response.credential, remember }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Google sign-in failed.');

        authState.user = data.user;
        authState.hasUsers = true;
        historyStack = [];
        document.getElementById('undo-btn').disabled = true;
        selectedSlotId = null;
        selectedSubIdx = null;
        updateUserHeader();
        hideAuthOverlay();
        await loadSharedStateFromServer(false);
        restoreUiView();
        applyRoleUI();
        startMetaPolling();
      } catch (err) {
        setAuthError(err.message || 'Google sign-in failed.');
      }
    }

    function hasNativeGoogleBridge() {
      return Boolean(window.BenzofuryNative && typeof window.BenzofuryNative.openExternalAuth === 'function');
    }

    async function exchangeAppAuthCode(code) {
      if (!code) return;
      setAuthError('');
      try {
        const res = await fetch('/api/auth/google/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Google sign-in failed.');

        authState.user = data.user;
        authState.hasUsers = true;
        historyStack = [];
        document.getElementById('undo-btn').disabled = true;
        selectedSlotId = null;
        selectedSubIdx = null;
        updateUserHeader();
        hideAuthOverlay();
        await loadSharedStateFromServer(false);
        restoreUiView();
        applyRoleUI();
        startMetaPolling();
        showToast(`Signed in as ${data.user.displayName || data.user.username}`);
      } catch (err) {
        setAuthError(err.message || 'Google sign-in failed.');
      }
    }

    window.__bfHandleAppAuthCode = (code) => {
      if (code) exchangeAppAuthCode(String(code));
    };

    function renderGoogleSignInButton(clientId) {
      const wrap = document.getElementById('auth-google-wrap');
      const btnHost = document.getElementById('auth-google-btn');
      const appBtn = document.getElementById('auth-google-app-btn');
      const note = document.getElementById('auth-google-note');
      if (!wrap || !btnHost || !clientId) return;
      wrap.classList.add('is-visible');
      wrap.setAttribute('aria-hidden', 'false');

      if (hasNativeGoogleBridge()) {
        btnHost.style.display = 'none';
        if (note) note.classList.remove('is-visible');
        if (appBtn) {
          appBtn.classList.add('is-visible');
          if (!appBtn.dataset.bound) {
            appBtn.dataset.bound = '1';
            appBtn.addEventListener('click', () => {
              const startUrl = `${window.location.origin}/google-app-start.html`;
              window.BenzofuryNative.openExternalAuth(startUrl);
            });
          }
        }
        return;
      }

      if (isEmbeddedWebView()) {
        btnHost.style.display = 'none';
        if (appBtn) appBtn.classList.remove('is-visible');
        if (note) {
          note.textContent = 'Update the Android app to enable Google Sign-In, or use username & password.';
          note.classList.add('is-visible');
        }
        return;
      }

      const mountGsi = () => {
        if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
        if (googleGsiInitializedFor !== clientId) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: handleGoogleCredential,
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          googleGsiInitializedFor = clientId;
        }
        btnHost.innerHTML = '';
        window.google.accounts.id.renderButton(btnHost, {
          theme: 'filled_black',
          size: 'large',
          type: 'standard',
          shape: 'pill',
          text: 'continue_with',
          width: 320,
        });
      };

      if (googleGsiLoaded && window.google?.accounts?.id) {
        mountGsi();
        return;
      }
      const existing = document.querySelector('script[data-gsi="1"]');
      if (existing) {
        existing.addEventListener('load', mountGsi, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.gsi = '1';
      script.addEventListener('load', () => {
        googleGsiLoaded = true;
        mountGsi();
      });
      document.head.appendChild(script);
    }

    async function initAuthAndApp() {
      if (!boardEventsBound) {
        bindEvents();
        bindAuthEvents();
        boardEventsBound = true;
      }

      if (!authState.usingServer) {
        document.getElementById('auth-file-notice').classList.add('is-visible');
        document.getElementById('auth-submit').disabled = true;
        setAuthMode('register');
        showAuthOverlay();
        return;
      }

      try {
        if (window.BenzofuryNative && typeof window.BenzofuryNative.consumePendingAuthCode === 'function') {
          const pendingCode = window.BenzofuryNative.consumePendingAuthCode();
          if (pendingCode) {
            await exchangeAppAuthCode(String(pendingCode));
            if (authState.user) return;
          }
        }
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        const data = await res.json();
        authState.hasUsers = Boolean(data.hasUsers);
        if (data.googleClientId) renderGoogleSignInButton(data.googleClientId);
        if (data.user) {
          authState.user = data.user;
          updateUserHeader();
          hideAuthOverlay();
          await loadSharedStateFromServer(false);
          restoreUiView();
          applyRoleUI();
          startMetaPolling();
        } else {
          setAuthMode(authState.hasUsers ? 'login' : 'register');
          showAuthOverlay();
        }
      } catch (err) {
        setAuthMode('login');
        showAuthOverlay('Cannot reach local server. Make sure server.py is running.');
      }
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2500);
    }

