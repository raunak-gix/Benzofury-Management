    /* =========================================================================
       FEATURES #2, #3, #4, #5, #7:
       SET-PIECES + BALL | PLAY REPLAY | MATCHUP OVERLAY | LIVE MATCHDAY | WA CARD
    ========================================================================= */
    state.ballPos = state.ballPos || { x: 50, y: 50 };
    state.showBall = !!state.showBall;
    state.replayFrames = Array.isArray(state.replayFrames) ? state.replayFrames : [];

    const MD_PERIODS = ['Pre-Match', '1st Half', 'Half-Time', '2nd Half', 'Full-Time'];
    function createDefaultMatchday() {
      return {
        bfScore: 0,
        oppScore: 0,
        elapsedSec: 0,
        periodIdx: 0,
        events: [],
      };
    }
    state.matchday = state.matchday || createDefaultMatchday();

    let showMatchupOverlay = false;
    let replayTimer = null;
    let replayIdx = 0;
    let replayLoop = true;
    let mdClockTimer = null;
    let activeSetPiece = 'open';

    // -------- #3: Draggable Football & Set-Piece Designer --------
    function renderBallPosition() {
      const pitch = document.getElementById('pitch');
      const ball = document.getElementById('ball-token');
      const btn = document.getElementById('toggle-ball-btn');
      if (!pitch || !ball) return;
      pitch.classList.toggle('show-ball', !!state.showBall);
      if (btn) btn.classList.toggle('is-active', !!state.showBall);
      const bx = state.ballPos ? state.ballPos.x : 50;
      const by = state.ballPos ? state.ballPos.y : 50;
      const bd = isLandscapePitch() ? mapCoordForView(bx, by) : { x: bx, y: by };
      ball.style.left = `${bd.x}%`;
      ball.style.top = `${bd.y}%`;
    }

    function captureCurrentCoordsMap() {
      const coords = {};
      const f = getFormation();
      DEFAULT_STARTING_XI.forEach((slot) => {
        const c = state.customCoords[slot.id] || f.positions[slot.id] || { x: 50, y: 50 };
        coords[slot.id] = { x: Number(c.x.toFixed(2)), y: Number(c.y.toFixed(2)) };
      });
      return coords;
    }

    const HALF_PITCH_SET_PIECES = new Set(['atk-corner', 'def-corner', 'free-kick']);
    const HALF_PITCH_BADGES = {
      'atk-corner': 'HALF-PITCH (90\u00b0) \u2022 ATTACKING CORNER',
      'def-corner': 'HALF-PITCH (90\u00b0) \u2022 DEFENDING CORNER',
      'free-kick':  'HALF-PITCH (90\u00b0) \u2022 FREE KICK',
    };

    function syncHalfPitchView() {
      const pitch = document.getElementById('pitch');
      const badge = document.getElementById('half-pitch-badge');
      if (!pitch) return;
      const mode = state.halfPitchMode || null;
      pitch.classList.toggle('is-half-pitch', !!mode);
      pitch.classList.toggle('is-def-half', mode === 'def-corner');
      if (badge && mode) {
        badge.textContent = HALF_PITCH_BADGES[mode] || 'HALF-PITCH (90\u00b0)';
      }
      setTimeout(() => { if (typeof resizeCanvas === 'function') resizeCanvas(); }, 40);
    }

    const SET_PIECE_LAYOUTS = {
      // 90°-tilted horizontal half-pitch: x=3 centre line (left) -> x=97 attacking goal (right)
      'atk-corner': {
        halfPitch: true,
        ball: { x: 96, y: 5 },
        spots: [
          { x: 11, y: 50 }, // GK holding deep
          { x: 26, y: 30 }, { x: 26, y: 70 }, { x: 40, y: 50 }, // Rest defence
          { x: 93, y: 8 },  // Corner taker (top-right)
          { x: 86, y: 30 }, { x: 86, y: 68 }, // Near & far post runners
          { x: 75, y: 40 }, { x: 75, y: 60 }, // Penalty spot pair
          { x: 60, y: 48 }, { x: 82, y: 18 }, // Edge of D / Short option
        ],
      },
      // 90°-tilted horizontal half-pitch mirrored: x=3 OUR goal (left) -> x=97 centre line (right)
      'def-corner': {
        halfPitch: true,
        ball: { x: 4, y: 95 },
        spots: [
          { x: 7, y: 50 },  // GK on line
          { x: 12, y: 30 }, { x: 12, y: 70 }, { x: 18, y: 50 }, // Posts & 6-yard core
          { x: 25, y: 24 }, { x: 25, y: 76 }, { x: 26, y: 46 }, // Box zonal markers
          { x: 35, y: 34 }, { x: 35, y: 64 }, // Edge blockers
          { x: 52, y: 48 }, { x: 78, y: 50 }, // Counter outlets near centre line
        ],
      },
      // 90°-tilted horizontal half-pitch: x=3 centre line (left) -> x=97 attacking goal (right)
      'free-kick': {
        halfPitch: true,
        ball: { x: 58, y: 48 },
        spots: [
          { x: 11, y: 50 }, // GK deep
          { x: 24, y: 26 }, { x: 24, y: 74 }, { x: 36, y: 50 }, // Rest defence
          { x: 54, y: 41 }, { x: 54, y: 56 }, // Two takers over ball
          { x: 76, y: 18 }, { x: 76, y: 82 }, // Wide runners
          { x: 85, y: 34 }, { x: 85, y: 66 }, { x: 88, y: 50 }, // Box attackers
        ],
      },
      'penalty': {
        halfPitch: false,
        ball: { x: 50, y: 13 },
        spots: [
          { x: 50, y: 90 },
          { x: 28, y: 60 }, { x: 50, y: 60 }, { x: 72, y: 60 },
          { x: 22, y: 30 }, { x: 36, y: 24 }, { x: 44, y: 22 },
          { x: 56, y: 22 }, { x: 64, y: 24 }, { x: 78, y: 30 },
          { x: 50, y: 18 },
        ],
      },
      'throw-in': {
        halfPitch: false,
        ball: { x: 96, y: 38 },
        spots: [
          { x: 50, y: 88 },
          { x: 26, y: 68 }, { x: 50, y: 66 }, { x: 72, y: 62 },
          { x: 48, y: 50 }, { x: 74, y: 46 },
          { x: 94, y: 38 }, { x: 84, y: 32 }, { x: 80, y: 46 },
          { x: 60, y: 26 }, { x: 44, y: 18 },
        ],
      },
    };

    function applySetPiece(spKey) {
      activeSetPiece = spKey;
      document.querySelectorAll('.sp-chip[data-sp]').forEach((b) => b.classList.toggle('is-active', b.dataset.sp === spKey));
      if (spKey === 'open') {
        state.halfPitchMode = null;
        state.customCoords = {};
        state.ballPos = { x: 50, y: 50 };
        syncHalfPitchView();
        renderAllBoardUI();
        renderBallPosition();
        saveToStorage(false, 'Returned to Open Play shape');
        return;
      }
      const layout = SET_PIECE_LAYOUTS[spKey];
      if (!layout) return;
      state.halfPitchMode = HALF_PITCH_SET_PIECES.has(spKey) ? spKey : null;
      state.showBall = true;
      state.ballPos = { ...layout.ball };
      state.customCoords = {};
      DEFAULT_STARTING_XI.forEach((slot, idx) => {
        const pt = layout.spots[idx] || { x: 50, y: 50 };
        state.customCoords[slot.id] = { x: pt.x, y: pt.y };
      });
      syncHalfPitchView();
      renderAllBoardUI();
      renderBallPosition();
      saveToStorage(false, `Applied set-piece: ${spKey}`);
      showToast(state.halfPitchMode ? `Half-Pitch (90\u00b0): ${spKey.replace('-', ' ').toUpperCase()}` : `Set-piece layout: ${spKey.replace('-', ' ').toUpperCase()}`);
    }

    function bindBallDrag() {
      const ball = document.getElementById('ball-token');
      const pitch = document.getElementById('pitch');
      if (!ball || !pitch) return;
      let dragging = false;
      let rect = null;
      ball.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        rect = pitch.getBoundingClientRect();
        ball.setPointerCapture(e.pointerId);
      });
      ball.addEventListener('pointermove', (e) => {
        if (!dragging || !rect) return;
        e.preventDefault();
        const x = Math.min(97, Math.max(3, ((e.clientX - rect.left) / rect.width) * 100));
        const y = Math.min(97, Math.max(3, ((e.clientY - rect.top) / rect.height) * 100));
        const canon = isLandscapePitch() ? unmapCoordForView(x, y) : { x, y };
        state.ballPos = canon;
        ball.style.left = `${x}%`;
        ball.style.top = `${y}%`;
        sendLiveMove('ball', 'ball', canon.x, canon.y);
      });
      const finishBall = (e) => {
        if (!dragging) return;
        dragging = false;
        if (ball.hasPointerCapture(e.pointerId)) ball.releasePointerCapture(e.pointerId);
        saveToStorage(false, 'Moved football position');
      };
      ball.addEventListener('pointerup', finishBall);
      ball.addEventListener('pointercancel', finishBall);
    }

    // -------- #2: Animated Play / Tactical Replay --------
    function renderReplayFrames() {
      const list = document.getElementById('rf-frames-list');
      const loopBtn = document.getElementById('rf-loop-btn');
      if (loopBtn) loopBtn.classList.toggle('is-active', replayLoop);
      if (!list) return;
      list.innerHTML = '';
      (state.replayFrames || []).forEach((fr, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `rf-chip${replayIdx === idx ? ' is-active' : ''}`;
        chip.title = fr.label || `Frame ${idx + 1}`;
        const lbl = document.createElement('span');
        lbl.textContent = `F${idx + 1}`;
        const del = document.createElement('span');
        del.className = 'rf-del';
        del.textContent = '\u00d7';
        del.title = 'Delete frame';
        del.addEventListener('click', (ev) => {
          ev.stopPropagation();
          stopReplay();
          state.replayFrames.splice(idx, 1);
          replayIdx = Math.max(0, Math.min(replayIdx, state.replayFrames.length - 1));
          renderReplayFrames();
          saveToStorage(false, `Deleted replay frame F${idx + 1}`);
        });
        chip.addEventListener('click', () => {
          stopReplay();
          jumpToReplayFrame(idx);
        });
        chip.appendChild(lbl);
        chip.appendChild(del);
        list.appendChild(chip);
      });
    }

    function jumpToReplayFrame(idx) {
      const fr = (state.replayFrames || [])[idx];
      if (!fr) return;
      replayIdx = idx;
      const pitch = document.getElementById('pitch');
      if (pitch) pitch.classList.add('is-replaying');
      if (fr.coords) state.customCoords = JSON.parse(JSON.stringify(fr.coords));
      if (fr.ballPos) {
        state.ballPos = { ...fr.ballPos };
        state.showBall = true;
      }
      renderPitch();
      renderBallPosition();
      renderReplayFrames();
    }

    function stopReplay() {
      if (replayTimer) {
        clearInterval(replayTimer);
        replayTimer = null;
      }
      const playBtn = document.getElementById('rf-play-btn');
      const pitch = document.getElementById('pitch');
      if (playBtn) {
        playBtn.classList.remove('is-playing');
        playBtn.innerHTML = '&#9654; Play';
      }
      setTimeout(() => { if (!replayTimer && pitch) pitch.classList.remove('is-replaying'); }, 750);
    }

    function toggleReplay() {
      if (replayTimer) {
        stopReplay();
        return;
      }
      if (!state.replayFrames || state.replayFrames.length < 2) {
        showToast('Save at least 2 frames to play a tactical animation!');
        return;
      }
      const playBtn = document.getElementById('rf-play-btn');
      const speed = Number(document.getElementById('rf-speed-select').value) || 950;
      playBtn.classList.add('is-playing');
      playBtn.innerHTML = '&#10074;&#10074; Pause';
      jumpToReplayFrame(0);
      replayTimer = setInterval(() => {
        const next = replayIdx + 1;
        if (next >= state.replayFrames.length) {
          if (replayLoop) {
            jumpToReplayFrame(0);
          } else {
            stopReplay();
          }
        } else {
          jumpToReplayFrame(next);
        }
      }, speed);
    }

    // -------- #4: Side-by-Side Opponent Matchup Overlay --------
    function renderMatchupOverlay() {
      const pitch = document.getElementById('pitch');
      const layer = document.getElementById('matchup-layer');
      const btn = document.getElementById('toggle-matchup-btn');
      if (!pitch || !layer) return;
      pitch.classList.toggle('show-matchup', showMatchupOverlay);
      if (btn) btn.classList.toggle('is-active', showMatchupOverlay);
      layer.innerHTML = '';
      if (!showMatchupOverlay) return;
      const oppTeam = getActiveOpponent();
      if (!oppTeam) return;
      (oppTeam.players || []).slice(0, 11).forEach((name, idx) => {
        const pos = getOppCoords(oppTeam, idx);
        // Mirror opponent coordinates onto our pitch so both teams face each other head-to-head
        const mx = 100 - pos.x;
        const my = 100 - pos.y;
        const md = isLandscapePitch() ? mapCoordForView(mx, my) : { x: mx, y: my };
        const tok = document.createElement('div');
        tok.className = 'mu-token';
        tok.style.left = `${md.x}%`;
        tok.style.top = `${md.y}%`;
        tok.title = `${oppTeam.name}: ${name}`;
        const disc = document.createElement('div');
        disc.className = 'mu-disc';
        disc.textContent = idx === 0 ? 'GK' : getZoneRole(pos.x, pos.y);
        const tag = document.createElement('span');
        tag.className = 'mu-tag';
        tag.textContent = getOppShortName(name);
        tok.appendChild(disc);
        tok.appendChild(tag);
        layer.appendChild(tok);
      });
    }

    // -------- #5: Live Matchday Center --------
    let mdEventSide = 'bf';

    function getMatchdayOpponentName() {
      const md = state.matchday || {};
      if (md.opponentName) return md.opponentName;
      const opp = typeof getActiveOpponent === 'function' ? getActiveOpponent() : null;
      return opp ? opp.name : 'Opponent';
    }

    function formatMatchClock(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return `${mm}:${ss}`;
    }

    function populateMatchdayPlayers() {
      const pSel = document.getElementById('md-player-select');
      const sSel = document.getElementById('md-sub-select');
      if (!pSel || !sSel) return;
      const oppName = getMatchdayOpponentName();
      let primaryList;
      if (mdEventSide === 'opp') {
        const oppObj = (typeof MSL_2027_SQUADS !== 'undefined' ? MSL_2027_SQUADS : []).find(
          (t) => t.name.toLowerCase() === oppName.toLowerCase(),
        );
        primaryList = oppObj
          ? oppObj.players.map((p) => ({ name: p.name, label: `${p.name}${p.role ? ' (' + p.role + ')' : ''}` }))
          : [{ name: `${oppName} Player`, label: `${oppName} Player` }];
      } else {
        primaryList = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES].map((p) => ({
          name: p.name,
          label: `${p.name} (${p.pos})`,
        }));
      }
      const p1Label = document.getElementById('md-p1-label');
      if (p1Label) p1Label.textContent = mdEventSide === 'opp' ? `${oppName} Player` : 'Player / Scorer / Off';

      const fill = (sel, items, firstLabel) => {
        const prev = sel.value;
        sel.innerHTML = '';
        if (firstLabel) {
          const opt = document.createElement('option');
          opt.value = '';
          opt.textContent = firstLabel;
          sel.appendChild(opt);
        }
        items.forEach((p) => {
          const opt = document.createElement('option');
          opt.value = p.name;
          opt.textContent = p.label;
          sel.appendChild(opt);
        });
        if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
      };
      fill(pSel, primaryList, mdEventSide === 'opp' ? `— ${oppName} (Any) —` : '');
      fill(sSel, primaryList, '— Assist / Sub On (Optional) —');
    }

    function renderMatchday() {
      const md = state.matchday || createDefaultMatchday();
      const oppName = getMatchdayOpponentName();
      const oppNameEl = document.getElementById('md-opp-name');
      if (oppNameEl) oppNameEl.textContent = oppName;
      const oppSel = document.getElementById('md-opp-select');
      if (oppSel && [...oppSel.options].some((o) => o.value === oppName)) oppSel.value = oppName;
      const venueInp = document.getElementById('md-venue-input');
      if (venueInp && document.activeElement !== venueInp) venueInp.value = md.venue || '';
      const notesInp = document.getElementById('md-notes-input');
      if (notesInp && document.activeElement !== notesInp) notesInp.value = md.notes || '';

      const bfSc = document.getElementById('md-bf-score');
      const oppSc = document.getElementById('md-opp-score');
      if (bfSc) bfSc.textContent = md.bfScore || 0;
      if (oppSc) oppSc.textContent = md.oppScore || 0;
      const clk = document.getElementById('md-clock');
      if (clk) clk.textContent = formatMatchClock(md.elapsedSec);
      const pill = document.getElementById('md-period-pill');
      const pIdx = md.periodIdx || 0;
      if (pill) pill.textContent = MD_PERIODS[pIdx] || 'Pre-Match';
      document.querySelectorAll('#md-period-pills .mdv-ppill').forEach((b) => {
        b.classList.toggle('is-active', Number(b.dataset.periodIdx) === pIdx);
      });
      document.getElementById('md-live-dot')?.classList.toggle('is-live', Boolean(mdClockTimer));
      document.getElementById('md-side-bf')?.classList.toggle('is-active', mdEventSide === 'bf');
      document.getElementById('md-side-opp')?.classList.toggle('is-active', mdEventSide === 'opp');

      const navBadge = document.getElementById('nav-matchday-badge');
      if (navBadge) {
        navBadge.textContent = mdClockTimer ? `${md.bfScore || 0}-${md.oppScore || 0} LIVE` : 'Live';
      }

      const evs = Array.isArray(md.events) ? md.events : [];
      const bfEvs = evs.filter((e) => e.side !== 'opp');
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
      setTxt('md-stat-goals', md.bfScore || 0);
      setTxt('md-stat-saves', bfEvs.filter((e) => e.type === 'SAVE').length);
      setTxt('md-stat-yc', evs.filter((e) => e.type === 'YELLOW').length);
      setTxt('md-stat-rc', evs.filter((e) => e.type === 'RED').length);
      setTxt('md-stat-subs', evs.filter((e) => e.type === 'SUB').length);
      setTxt('md-events-count', `${evs.length} Event${evs.length === 1 ? '' : 's'}`);

      const feed = document.getElementById('md-feed');
      if (!feed) return;
      feed.innerHTML = '';
      if (evs.length === 0) {
        const li = document.createElement('li');
        li.className = 'mdv-feed-item';
        li.style.color = 'var(--text-muted)';
        li.style.fontSize = '12px';
        li.textContent = 'No match events logged yet. Start the clock and tap Goal / Save / Card / Sub / Corner.';
        feed.appendChild(li);
        return;
      }
      evs.forEach((ev, idx) => {
        const li = document.createElement('li');
        li.className = `mdv-feed-item ev-${ev.type || 'EVENT'}${ev.side === 'opp' ? ' is-opp' : ''}`;
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:10px;min-width:0;';
        const min = document.createElement('span');
        min.className = 'mdv-feed-min';
        min.textContent = `${ev.minute}'`;
        const col = document.createElement('div');
        col.style.minWidth = '0';
        const desc = document.createElement('div');
        desc.className = 'mdv-feed-text';
        desc.textContent = ev.text;
        const sub = document.createElement('div');
        sub.className = 'mdv-feed-sub';
        sub.textContent = ev.side === 'opp' ? oppName : 'Benzofury FC';
        col.appendChild(desc);
        col.appendChild(sub);
        left.appendChild(min);
        left.appendChild(col);
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'tool-btn';
        del.style.cssText = 'height:24px;padding:0 8px;font-size:11px;';
        del.textContent = '\u00d7';
        del.title = 'Remove event';
        del.addEventListener('click', () => {
          if (ev.type === 'GOAL') {
            if (ev.side === 'opp') md.oppScore = Math.max(0, (md.oppScore || 0) - 1);
            else md.bfScore = Math.max(0, (md.bfScore || 0) - 1);
          }
          md.events.splice(idx, 1);
          renderMatchday();
          saveToStorage(false, 'Removed matchday event');
        });
        li.appendChild(left);
        li.appendChild(del);
        feed.appendChild(li);
      });
      if (typeof renderMatchdayHistory === 'function') renderMatchdayHistory();
    }

    function ensureMatchHistory() {
      if (!Array.isArray(state.matchHistory)) state.matchHistory = [];
      return state.matchHistory;
    }

    function buildMatchReportText(rec) {
      const lines = [
        `\u26BD *BENZOFURY FC ${rec.bfScore || 0} - ${rec.oppScore || 0} ${rec.opponent || 'Opponent'}* (${rec.result || 'FT'})`,
        `${rec.date || ''}${rec.venue ? ' \u2022 ' + rec.venue : ''} \u2022 ${formatMatchClock(rec.elapsedSec || 0)}`,
      ];
      const evs = (rec.events || []).slice().reverse();
      if (evs.length > 0) {
        lines.push('', ...evs.map((e) => `${e.minute}' ${e.text}`));
      }
      if (rec.notes) lines.push('', `Notes: ${rec.notes}`);
      return lines.join('\n');
    }

    const mdHistExpanded = {};

    function renderMatchdayHistory() {
      const list = document.getElementById('md-history-list');
      if (!list) return;
      const hist = ensureMatchHistory();

      let w = 0, d = 0, l = 0, gf = 0, ga = 0;
      hist.forEach((m) => {
        const bf = Number(m.bfScore) || 0;
        const op = Number(m.oppScore) || 0;
        gf += bf; ga += op;
        if (bf > op) w++;
        else if (bf < op) l++;
        else d++;
      });
      const gd = gf - ga;
      const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
      setT('md-history-count', `${hist.length} Match${hist.length === 1 ? '' : 'es'}`);
      setT('md-hist-p', hist.length);
      setT('md-hist-w', w);
      setT('md-hist-d', d);
      setT('md-hist-l', l);
      setT('md-hist-gf', gf);
      setT('md-hist-ga', ga);
      setT('md-hist-gd', gd > 0 ? `+${gd}` : gd);

      list.innerHTML = '';
      if (hist.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ps-note-read is-empty';
        empty.style.padding = '10px 4px';
        empty.textContent = 'No logged matches yet. Track a match above and tap "Finish & Log Match (Start Fresh)" when done!';
        list.appendChild(empty);
        return;
      }

      hist.forEach((rec, idx) => {
        const bf = Number(rec.bfScore) || 0;
        const op = Number(rec.oppScore) || 0;
        const resLabel = bf > op ? 'WIN' : bf < op ? 'LOSS' : 'DRAW';
        const isOpen = Boolean(mdHistExpanded[rec.id]);

        const card = document.createElement('div');
        card.className = `mdv-hist-item res-${resLabel}`;

        const top = document.createElement('div');
        top.className = 'mdv-hist-top';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:9px;flex-wrap:wrap;';
        const badge = document.createElement('span');
        badge.className = `mdv-res-badge res-${resLabel}`;
        badge.textContent = resLabel;
        const score = document.createElement('span');
        score.className = 'mdv-hist-score';
        score.textContent = `Benzofury FC ${bf} – ${op} ${rec.opponent || 'Opponent'}`;
        left.appendChild(badge);
        left.appendChild(score);

        const acts = document.createElement('div');
        acts.className = 'mdv-hist-actions';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'tool-btn';
        toggleBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        toggleBtn.textContent = isOpen ? 'Hide Timeline' : 'View Timeline';
        toggleBtn.addEventListener('click', () => {
          mdHistExpanded[rec.id] = !mdHistExpanded[rec.id];
          renderMatchdayHistory();
        });

        const waBtn = document.createElement('button');
        waBtn.type = 'button';
        waBtn.className = 'tool-btn wa-remind-trigger';
        waBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        waBtn.textContent = 'Copy WA';
        waBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(buildMatchReportText({ ...rec, result: resLabel }));
            showToast('Match report copied for WhatsApp!');
          } catch (e) {
            showToast('Could not copy automatically.');
          }
        });

        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'tool-btn';
        loadBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        loadBtn.textContent = 'Load Back';
        loadBtn.addEventListener('click', () => {
          if (!window.confirm(`Load "${rec.opponent}" (${bf}-${op}) back into the live board?`)) return;
          if (mdClockTimer) { clearInterval(mdClockTimer); mdClockTimer = null; }
          state.matchday = {
            bfScore: bf,
            oppScore: op,
            elapsedSec: rec.elapsedSec || 0,
            periodIdx: rec.periodIdx != null ? rec.periodIdx : 4,
            opponentName: rec.opponent || '',
            venue: rec.venue || '',
            notes: rec.notes || '',
            events: Array.isArray(rec.events) ? rec.events.map((e) => ({ ...e })) : [],
          };
          const sb = document.getElementById('md-start-btn');
          if (sb) sb.innerHTML = '&#9654; Start';
          populateMatchdayPlayers();
          renderMatchday();
          saveToStorage(false, `Loaded match vs ${rec.opponent}`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          showToast(`Loaded match vs ${rec.opponent}`);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'tool-btn ps-danger-btn';
        delBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          if (!window.confirm(`Delete logged match vs ${rec.opponent || 'Opponent'} (${bf}-${op})?`)) return;
          hist.splice(idx, 1);
          renderMatchdayHistory();
          saveToStorage(false, `Deleted logged match vs ${rec.opponent || 'Opponent'}`);
          showToast('Deleted logged match');
        });

        acts.appendChild(toggleBtn);
        acts.appendChild(waBtn);
        acts.appendChild(loadBtn);
        acts.appendChild(delBtn);
        top.appendChild(left);
        top.appendChild(acts);

        const meta = document.createElement('div');
        meta.className = 'mdv-hist-meta';
        const bits = [rec.date || 'Logged'];
        if (rec.venue) bits.push(rec.venue);
        bits.push(`Clock: ${formatMatchClock(rec.elapsedSec || 0)}`);
        bits.push(`${(rec.events || []).length} events`);
        meta.textContent = bits.join(' \u2022 ');

        card.appendChild(top);
        card.appendChild(meta);

        if (isOpen) {
          const det = document.createElement('div');
          det.className = 'mdv-hist-details';
          const evs = (rec.events || []).slice().reverse();
          if (evs.length === 0) {
            const emptyEv = document.createElement('div');
            emptyEv.style.color = 'var(--text-muted)';
            emptyEv.textContent = 'No events recorded for this match.';
            det.appendChild(emptyEv);
          } else {
            evs.forEach((e) => {
              const row = document.createElement('div');
              row.innerHTML = `<strong style="color:#38bdf8;margin-right:6px;">${e.minute}'</strong>`;
              const txt = document.createElement('span');
              txt.textContent = e.text;
              row.appendChild(txt);
              det.appendChild(row);
            });
          }
          if (rec.notes) {
            const nt = document.createElement('div');
            nt.style.cssText = 'margin-top:4px;padding-top:6px;border-top:1px dashed rgba(148,163,184,0.2);color:#e2e8f0;white-space:pre-wrap;';
            nt.textContent = `Notes: ${rec.notes}`;
            det.appendChild(nt);
          }
          card.appendChild(det);
        }

        list.appendChild(card);
      });
    }

    function toggleMatchdayClock() {
      const btn = document.getElementById('md-start-btn');
      if (mdClockTimer) {
        clearInterval(mdClockTimer);
        mdClockTimer = null;
        if (btn) btn.innerHTML = '&#9654; Resume';
        renderMatchday();
        saveToStorage(false, 'Paused match clock');
        return;
      }
      if ((state.matchday.periodIdx || 0) === 0) state.matchday.periodIdx = 1;
      if (btn) btn.innerHTML = '&#10074;&#10074; Pause';
      mdClockTimer = setInterval(() => {
        state.matchday.elapsedSec = (state.matchday.elapsedSec || 0) + 1;
        const clk = document.getElementById('md-clock');
        if (clk) clk.textContent = formatMatchClock(state.matchday.elapsedSec);
      }, 1000);
      renderMatchday();
    }

    // -------- #7: WhatsApp-Ready Matchday Graphic (1080×1350 PNG) --------
    async function exportWhatsAppMatchdayCard() {
      const opp = (document.getElementById('wa-opponent').value || '').trim() || (getActiveOpponent()?.name || 'Opponent');
      const kickoff = (document.getElementById('wa-kickoff').value || '').trim() || 'Matchday Kickoff';
      const round = (document.getElementById('wa-round').value || '').trim() || 'MSL 2027';
      const venue = (document.getElementById('wa-venue').value || '').trim();
      const form = getFormation();

      const W = 1080, H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d');

      // Deep sky-dark broadcast background
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#040a14');
      bg.addColorStop(0.45, '#071b30');
      bg.addColorStop(1, '#040912');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Accent top bar
      const topGrad = ctx.createLinearGradient(0, 0, W, 0);
      topGrad.addColorStop(0, '#0284c7');
      topGrad.addColorStop(0.5, '#38bdf8');
      topGrad.addColorStop(1, '#10d48e');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, W, 10);

      // Load logo cleanly
      try {
        const logoImg = new Image();
        logoImg.crossOrigin = 'anonymous';
        await new Promise((res) => {
          logoImg.onload = res;
          logoImg.onerror = res;
          logoImg.src = 'benzofury-logo.png';
        });
        if (logoImg.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(110, 104, 58, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(logoImg, 52, 46, 116, 116);
          ctx.restore();
        }
      } catch (e) { /* skip logo if missing */ }

      // Header text
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 22px Inter, system-ui, sans-serif';
      ctx.fillText(round.toUpperCase(), 192, 74);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 44px Inter, system-ui, sans-serif';
      ctx.fillText(`BENZOFURY FC  vs  ${opp.toUpperCase()}`, 192, 124);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      ctx.fillText([kickoff, venue].filter(Boolean).join('  •  '), 192, 158);

      // Formation pill
      ctx.fillStyle = 'rgba(56,189,248,0.18)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(W - 220, 48, 170, 50, 25);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '800 26px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(form.name, W - 135, 82);
      ctx.textAlign = 'left';

      // Pitch rectangle
      const px = 60, py = 200, pw = W - 120, ph = 780;
      const pGrad = ctx.createLinearGradient(px, py, px, py + ph);
      pGrad.addColorStop(0, '#0f5c34');
      pGrad.addColorStop(0.5, '#137241');
      pGrad.addColorStop(1, '#0e5230');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 24, py + 24, pw - 48, ph - 48);
      ctx.beginPath();
      ctx.moveTo(px + 24, py + ph / 2);
      ctx.lineTo(px + pw - 24, py + ph / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + pw / 2, py + ph / 2, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(px + pw * 0.24, py + 24, pw * 0.52, 118);
      ctx.strokeRect(px + pw * 0.24, py + ph - 142, pw * 0.52, 118);

      // Draw starting XI (with player portraits when available)
      const posColors = { GK: '#f59e0b', DEF: '#3b82f6', MID: '#0ea5e9', FWD: '#f43f5e' };
      const loadedPhotos = {};
      await Promise.all(
        DEFAULT_STARTING_XI.map(async (slot) => {
          const p = state.startingSlots[slot.id];
          const url = p ? getPlayerPhoto(p.id) : '';
          if (!url) return;
          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise((res) => { img.onload = res; img.onerror = res; img.src = url; });
          if (img.naturalWidth > 0) loadedPhotos[p.id] = img;
        })
      );
      DEFAULT_STARTING_XI.forEach((slot) => {
        const p = state.startingSlots[slot.id];
        if (!p) return;
        const coords = getDisplayCoords(slot.id);
        const cx = px + (coords.x / 100) * pw;
        const cy = py + (coords.y / 100) * ph;
        const role = getEffectiveRole(slot.id);
        const pPos = slot.id === 'gurpreet' ? 'GK' : getZoneRoleLine(coords.x, coords.y);
        ctx.fillStyle = posColors[pPos] || '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx, cy, 33, 0, Math.PI * 2);
        ctx.fill();
        if (loadedPhotos[p.id]) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 31, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(loadedPhotos[p.id], cx - 31, cy - 31, 62, 62);
          ctx.restore();
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 33, 0, Math.PI * 2);
        ctx.stroke();

        if (!loadedPhotos[p.id]) {
          ctx.fillStyle = '#07131e';
          ctx.font = '900 18px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(role, cx, cy + 6);
        }

        // Name tag
        ctx.fillStyle = 'rgba(4,10,18,0.88)';
        ctx.beginPath();
        ctx.roundRect(cx - 58, cy + 38, 116, 28, 7);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 18px Inter, system-ui, sans-serif';
        ctx.fillText(p.name, cx, cy + 58);
      });
      ctx.textAlign = 'left';

      // Bottom info card: Bench + Coaches
      ctx.fillStyle = 'rgba(10, 22, 38, 0.92)';
      ctx.strokeStyle = 'rgba(56,189,248,0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(60, 1006, W - 120, 260, 18);
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 20px Inter, system-ui, sans-serif';
      ctx.fillText('SUBSTITUTES BENCH', 92, 1048);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 22px Inter, system-ui, sans-serif';
      const benchStr = state.substitutes.map((p) => p.name).join('  •  ');
      ctx.fillText(benchStr.slice(0, 68), 92, 1084);
      if (benchStr.length > 68) ctx.fillText(benchStr.slice(68, 140), 92, 1116);

      ctx.fillStyle = '#6ee7b7';
      ctx.font = '800 20px Inter, system-ui, sans-serif';
      ctx.fillText('COACHING STAFF', 92, 1168);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 20px Inter, system-ui, sans-serif';
      const coachLine1 = DEFAULT_COACHES_LIST.slice(0, 3).map((c) => `${c.name} (${c.role.replace(' Coach', '')})`).join('  •  ');
      const coachLine2 = DEFAULT_COACHES_LIST.slice(3).map((c) => `${c.name} (${c.role.replace(' Coach', '')})`).join('  •  ');
      ctx.fillText(coachLine1, 92, 1202);
      ctx.fillText(coachLine2, 92, 1232);

      // Footer
      ctx.fillStyle = '#64748b';
      ctx.font = '700 18px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BENZOFURY FC TACTICAL STUDIO  •  #MSL2027', W / 2, 1312);

      document.getElementById('wa-modal').classList.remove('is-open');
      await saveCanvasAsPng(canvas, `benzofury-matchday-${opp.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`);
    }

    function getZoneRoleLine(x, y) {
      const r = getZoneRole(x, y);
      if (r === 'GK') return 'GK';
      if (['CB', 'LB', 'RB'].includes(r)) return 'DEF';
      if (['LW', 'RW', 'ST'].includes(r)) return 'FWD';
      return 'MID';
    }

    function bindAllNewTacticalTools() {
      // #3 Ball toggle + drag + Set-Piece chips
      const ballBtn = document.getElementById('toggle-ball-btn');
      if (ballBtn) {
        ballBtn.addEventListener('click', () => {
          state.showBall = !state.showBall;
          renderBallPosition();
          saveToStorage(false, state.showBall ? 'Showed football on pitch' : 'Hid football on pitch');
        });
      }
      bindBallDrag();
      renderBallPosition();
      document.querySelectorAll('.sp-chip[data-sp]').forEach((btn) => {
        btn.addEventListener('click', () => applySetPiece(btn.dataset.sp));
      });

      // #2 Replay
      document.getElementById('rf-save-btn')?.addEventListener('click', () => {
        if (!Array.isArray(state.replayFrames)) state.replayFrames = [];
        if (state.replayFrames.length >= 8) {
          showToast('Maximum 8 replay frames — delete one first.');
          return;
        }
        state.replayFrames.push({
          label: `Frame ${state.replayFrames.length + 1}`,
          formationId: state.activeFormationId,
          coords: captureCurrentCoordsMap(),
          ballPos: { ...(state.ballPos || { x: 50, y: 50 }) },
        });
        replayIdx = state.replayFrames.length - 1;
        renderReplayFrames();
        saveToStorage(false, `Saved replay frame F${state.replayFrames.length}`);
        showToast(`Saved Replay Frame F${state.replayFrames.length}`);
      });
      document.getElementById('rf-play-btn')?.addEventListener('click', toggleReplay);
      document.getElementById('rf-loop-btn')?.addEventListener('click', () => {
        replayLoop = !replayLoop;
        renderReplayFrames();
      });
      renderReplayFrames();

      // #4 Matchup overlay
      document.getElementById('toggle-matchup-btn')?.addEventListener('click', () => {
        showMatchupOverlay = !showMatchupOverlay;
        renderMatchupOverlay();
        showToast(showMatchupOverlay ? `Matchup overlay ON (${getActiveOpponent()?.name || 'Opponent'})` : 'Matchup overlay OFF');
      });

      // #5 Live Matchday
      populateMatchdayPlayers();
      renderMatchday();
      document.getElementById('md-start-btn')?.addEventListener('click', toggleMatchdayClock);
      document.getElementById('md-period-btn')?.addEventListener('click', () => {
        state.matchday.periodIdx = ((state.matchday.periodIdx || 0) + 1) % MD_PERIODS.length;
        renderMatchday();
        saveToStorage(false, `Match period: ${MD_PERIODS[state.matchday.periodIdx]}`);
      });
      document.getElementById('md-reset-btn')?.addEventListener('click', () => {
        if (mdClockTimer) { clearInterval(mdClockTimer); mdClockTimer = null; }
        state.matchday = createDefaultMatchday();
        document.getElementById('md-start-btn').innerHTML = '&#9654; Start';
        renderMatchday();
        saveToStorage(false, 'Reset Live Matchday tracker');
      });
      const bumpScore = (field, delta) => {
        state.matchday[field] = Math.max(0, (state.matchday[field] || 0) + delta);
        renderMatchday();
        saveToStorage(false, 'Updated live match score');
      };
      document.getElementById('md-opp-select')?.addEventListener('change', (e) => {
        state.matchday.opponentName = e.target.value;
        populateMatchdayPlayers();
        renderMatchday();
        saveToStorage(false, `Set matchday opponent: ${e.target.value}`);
      });
      let mdMetaTimer = null;
      document.getElementById('md-venue-input')?.addEventListener('input', (e) => {
        state.matchday.venue = e.target.value;
        clearTimeout(mdMetaTimer);
        mdMetaTimer = setTimeout(() => saveToStorage(true, 'Updated matchday venue'), 500);
      });
      document.getElementById('md-notes-input')?.addEventListener('input', (e) => {
        state.matchday.notes = e.target.value;
        clearTimeout(mdMetaTimer);
        mdMetaTimer = setTimeout(() => saveToStorage(true, 'Updated touchline notes'), 500);
      });
      document.getElementById('md-plus1-btn')?.addEventListener('click', () => {
        state.matchday.elapsedSec = (state.matchday.elapsedSec || 0) + 60;
        renderMatchday();
        saveToStorage(false, 'Adjusted match clock +1m');
      });
      document.getElementById('md-plus5-btn')?.addEventListener('click', () => {
        state.matchday.elapsedSec = (state.matchday.elapsedSec || 0) + 300;
        renderMatchday();
        saveToStorage(false, 'Adjusted match clock +5m');
      });
      document.querySelectorAll('#md-period-pills .mdv-ppill').forEach((b) => {
        b.addEventListener('click', () => {
          state.matchday.periodIdx = Number(b.dataset.periodIdx) || 0;
          renderMatchday();
          saveToStorage(false, `Match period: ${MD_PERIODS[state.matchday.periodIdx]}`);
        });
      });
      document.getElementById('md-side-bf')?.addEventListener('click', () => {
        mdEventSide = 'bf';
        populateMatchdayPlayers();
        renderMatchday();
      });
      document.getElementById('md-side-opp')?.addEventListener('click', () => {
        mdEventSide = 'opp';
        populateMatchdayPlayers();
        renderMatchday();
      });
      document.getElementById('md-bf-plus')?.addEventListener('click', () => bumpScore('bfScore', 1));
      document.getElementById('md-bf-minus')?.addEventListener('click', () => bumpScore('bfScore', -1));
      document.getElementById('md-opp-plus')?.addEventListener('click', () => bumpScore('oppScore', 1));
      document.getElementById('md-opp-minus')?.addEventListener('click', () => bumpScore('oppScore', -1));
      document.querySelectorAll('.md-ev-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const evType = btn.dataset.ev;
          const oppName = getMatchdayOpponentName();
          const p1 = document.getElementById('md-player-select').value || (mdEventSide === 'opp' ? oppName : 'Player');
          const p2 = document.getElementById('md-sub-select').value;
          const minute = Math.max(1, Math.floor((state.matchday.elapsedSec || 0) / 60) + 1);
          let text = '';
          if (evType === 'GOAL') {
            if (mdEventSide === 'opp') {
              state.matchday.oppScore = (state.matchday.oppScore || 0) + 1;
              text = `\u26BD GOAL — ${p1}${p2 ? ` (Assist: ${p2})` : ''}`;
            } else {
              state.matchday.bfScore = (state.matchday.bfScore || 0) + 1;
              text = `\u26BD GOAL — ${p1}${p2 ? ` (Assist: ${p2})` : ''}`;
            }
          } else if (evType === 'SAVE') {
            text = `Save — ${p1}`;
          } else if (evType === 'CORNER') {
            text = `Corner — ${mdEventSide === 'opp' ? oppName : 'Benzofury FC'}`;
          } else if (evType === 'YELLOW') {
            text = `Yellow Card — ${p1}`;
          } else if (evType === 'RED') {
            text = `Red Card — ${p1}`;
          } else if (evType === 'SUB') {
            text = `Sub — OFF: ${p1}${p2 ? ` / ON: ${p2}` : ''}`;
          }
          if (!Array.isArray(state.matchday.events)) state.matchday.events = [];
          state.matchday.events.unshift({ minute, type: evType, side: mdEventSide, text });
          renderMatchday();
          saveToStorage(false, `Logged ${evType}: ${p1}`);
          showToast(text);
        });
      });
      document.getElementById('md-finish-log-btn')?.addEventListener('click', () => {
        const md = state.matchday || createDefaultMatchday();
        const opp = getMatchdayOpponentName();
        const bf = Number(md.bfScore) || 0;
        const op = Number(md.oppScore) || 0;
        const evs = Array.isArray(md.events) ? md.events : [];
        const hasActivity = bf > 0 || op > 0 || evs.length > 0 || (md.elapsedSec || 0) > 0 || (md.notes || '').trim();
        if (!hasActivity) {
          showToast('Track a score, clock, or event before logging a match.');
          return;
        }
        const resLabel = bf > op ? 'WIN' : bf < op ? 'LOSS' : 'DRAW';
        const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        const rec = {
          id: `mh-${Date.now()}`,
          date: todayStr,
          savedAt: new Date().toISOString(),
          opponent: opp,
          venue: (md.venue || '').trim(),
          bfScore: bf,
          oppScore: op,
          result: resLabel,
          elapsedSec: md.elapsedSec || 0,
          periodIdx: md.periodIdx != null ? md.periodIdx : 4,
          notes: (md.notes || '').trim(),
          events: evs.map((e) => ({ ...e })),
        };
        const hist = ensureMatchHistory();
        hist.unshift(rec);
        mdHistExpanded[rec.id] = true;

        if (mdClockTimer) { clearInterval(mdClockTimer); mdClockTimer = null; }
        state.matchday = createDefaultMatchday();
        state.matchday.opponentName = opp;
        state.matchday.venue = '';
        state.matchday.notes = '';
        const sb = document.getElementById('md-start-btn');
        if (sb) sb.innerHTML = '&#9654; Start';
        renderMatchday();
        saveToStorage(false, `Logged match vs ${opp} (${bf}-${op})`);
        showToast(`Logged vs ${opp} (${bf}-${op}) — ready for next match!`);
      });
      document.getElementById('md-copy-wa-btn')?.addEventListener('click', async () => {
        const opp = getMatchdayOpponentName();
        const md = state.matchday || createDefaultMatchday();
        const lines = [
          `\u26BD *BENZOFURY FC ${md.bfScore || 0} - ${md.oppScore || 0} ${opp}*`,
          `Status: ${MD_PERIODS[md.periodIdx || 0]}${md.venue ? ' \u2022 ' + md.venue : ''} (${formatMatchClock(md.elapsedSec)})`,
        ];
        const keyEvs = (md.events || []).slice().reverse();
        if (keyEvs.length > 0) {
          lines.push('', ...keyEvs.map((e) => `${e.minute}' ${e.text}`));
        }
        if (md.notes) lines.push('', `Notes: ${md.notes}`);
        try {
          await navigator.clipboard.writeText(lines.join('\n'));
          showToast('Live Matchday report copied for WhatsApp!');
        } catch (e) {
          showToast('Could not copy automatically.');
        }
      });
      document.getElementById('md-save-notes-btn')?.addEventListener('click', () => {
        const opp = getMatchdayOpponentName();
        const md = state.matchday || createDefaultMatchday();
        const lines = [
          `LIVE MATCH REPORT: Benzofury FC ${md.bfScore}-${md.oppScore} ${opp} (${MD_PERIODS[md.periodIdx || 0]}${md.venue ? ' • ' + md.venue : ''})`,
          ...(md.events || []).slice().reverse().map((e) => `${e.minute}' ${e.text}`),
          ...(md.notes ? [`Notes: ${md.notes}`] : []),
        ].join('\n');
        const prev = (state.notesByFormation[state.activeFormationId] || '').trim();
        state.notesByFormation[state.activeFormationId] = prev ? `${prev}\n\n${lines}` : lines;
        const ta = document.getElementById('coach-note-input');
        if (ta) ta.value = state.notesByFormation[state.activeFormationId];
        saveToStorage(false, `Saved live match report vs ${opp}`);
        showToast('Saved Matchday Report to Matchday Notes!');
      });

      // #7 WhatsApp Matchday Card
      const waModal = document.getElementById('wa-modal');
      document.getElementById('wa-card-btn')?.addEventListener('click', () => {
        const oppInput = document.getElementById('wa-opponent');
        if (oppInput && !oppInput.value) oppInput.value = getActiveOpponent()?.name || '';
        waModal.classList.add('is-open');
      });
      document.getElementById('wa-close-btn')?.addEventListener('click', () => waModal.classList.remove('is-open'));
      waModal?.addEventListener('click', (e) => { if (e.target === waModal) waModal.classList.remove('is-open'); });
      document.getElementById('wa-download-btn')?.addEventListener('click', exportWhatsAppMatchdayCard);

      // Fullscreen Pitch Mode (laptop = auto horizontal, mobile = vertical + dedicated Rotate button)
      const refreshPitchOrientationUI = () => {
        if (typeof renderPitch === 'function') renderPitch();
        if (typeof renderBallPosition === 'function') renderBallPosition();
        if (typeof renderMatchupOverlay === 'function') renderMatchupOverlay();
        const atk = document.getElementById('attack-pill');
        if (atk) {
          if (isLandscapePitch()) {
            atk.innerHTML = state.flipped ? '&#9664; Attacking Left' : 'Attacking Right &#9654;';
          } else {
            atk.innerHTML = state.flipped ? '&#9660; Attacking Direction' : '&#9650; Attacking Direction';
          }
        }
        const rotBtn = document.getElementById('rotate-fullscreen-btn');
        if (rotBtn) {
          rotBtn.innerHTML = document.body.classList.contains('fs-landscape') ? '&#8635; Vertical' : '&#8635; Horizontal';
        }
        setTimeout(() => { if (typeof resizeCanvas === 'function') resizeCanvas(); }, 100);
        setTimeout(() => { if (typeof resizeCanvas === 'function') resizeCanvas(); }, 280);
      };

      const setPitchFullscreen = (on) => {
        document.body.classList.toggle('pitch-fullscreen', on);
        if (on) {
          // Auto-horizontal on laptops/desktops/wide screens; vertical on portrait phones
          const isWide = window.innerWidth > window.innerHeight && window.innerWidth >= 700;
          document.body.classList.toggle('fs-landscape', isWide);
          if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        } else {
          document.body.classList.remove('fs-landscape');
          if (document.exitFullscreen && document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        }
        refreshPitchOrientationUI();
      };

      const togglePitchRotation = () => {
        if (!document.body.classList.contains('pitch-fullscreen')) return;
        document.body.classList.toggle('fs-landscape');
        refreshPitchOrientationUI();
      };

      window.renderFsSubsDropdown = () => {
        const list = document.getElementById('fs-subs-list');
        if (!list) return;
        list.innerHTML = '';
        const sorted = state.substitutes
          .map((sub, idx) => ({ sub, idx }))
          .sort((a, b) => (POS_GROUP_ORDER[getPlayerPos(a.sub)] ?? 9) - (POS_GROUP_ORDER[getPlayerPos(b.sub)] ?? 9));
        sorted.forEach(({ sub, idx }) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `fs-sub-item${selectedSubIdx === idx ? ' is-selected' : ''}`;
          const pos = getPlayerPos(sub);
          const photoUrl = getPlayerPhoto(sub.id);
          const prof = getPlayerProfile(sub.id);
          const availBadge = prof && prof.availability && prof.availability !== 'FIT'
            ? `<span class="avail-pill ${prof.availability}" style="margin-left:auto;">${prof.availability === 'INJURED' ? 'INJ' : prof.availability}</span>`
            : '';
          btn.innerHTML = `
            <span class="role-badge ${pos.toLowerCase()}" style="font-size:9px;min-width:30px;padding:2px 4px;">${pos}</span>
            ${photoUrl ? `<img src="${photoUrl}" alt="${sub.name}" class="player-avatar-mini" style="width:24px;height:24px;" />` : ''}
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${sub.fullName}</span>
            ${availBadge}
          `;
          btn.addEventListener('click', () => {
            handleBenchClick(idx);
            renderFsSubsDropdown();
          });
          list.appendChild(btn);
        });
      };

      const fsSubsPanel = document.getElementById('fs-subs-dropdown');
      const fsSubsBtn = document.getElementById('fs-subs-toggle-btn');
      const toggleFsSubs = (open) => {
        const next = typeof open === 'boolean' ? open : !fsSubsPanel.classList.contains('is-open');
        fsSubsPanel.classList.toggle('is-open', next);
        fsSubsBtn.classList.toggle('is-active', next);
        if (next) renderFsSubsDropdown();
      };
      fsSubsBtn?.addEventListener('click', () => toggleFsSubs());
      document.getElementById('fs-subs-close-btn')?.addEventListener('click', () => toggleFsSubs(false));

      document.getElementById('toggle-fullscreen-btn')?.addEventListener('click', () => setPitchFullscreen(true));
      document.getElementById('exit-fullscreen-btn')?.addEventListener('click', () => {
        toggleFsSubs(false);
        setPitchFullscreen(false);
      });
      document.getElementById('rotate-fullscreen-btn')?.addEventListener('click', togglePitchRotation);
      document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && document.body.classList.contains('pitch-fullscreen')) {
          refreshPitchOrientationUI();
        }
      });
      document.addEventListener('keydown', (ev) => {
        const tag = (ev.target && ev.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (ev.key === 'f' || ev.key === 'F') {
          if (activePage === 'studio') setPitchFullscreen(!document.body.classList.contains('pitch-fullscreen'));
        } else if ((ev.key === 'r' || ev.key === 'R') && document.body.classList.contains('pitch-fullscreen')) {
          togglePitchRotation();
        } else if (ev.key === 'Escape' && document.body.classList.contains('pitch-fullscreen')) {
          setPitchFullscreen(false);
        }
      });
    }

