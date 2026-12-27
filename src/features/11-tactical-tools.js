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
      document.querySelectorAll('.sp-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.sp === spKey));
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

    // -------- #5: Live Matchday Mode --------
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
      const all = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES];
      const fill = (sel, firstLabel) => {
        const prev = sel.value;
        sel.innerHTML = '';
        if (firstLabel) {
          const opt = document.createElement('option');
          opt.value = '';
          opt.textContent = firstLabel;
          sel.appendChild(opt);
        }
        all.forEach((p) => {
          const opt = document.createElement('option');
          opt.value = p.name;
          opt.textContent = `${p.name} (${p.pos})`;
          sel.appendChild(opt);
        });
        if (prev) sel.value = prev;
      };
      fill(pSel, '');
      fill(sSel, '— Assist / Sub On (Optional) —');
    }

    function renderMatchday() {
      const md = state.matchday || createDefaultMatchday();
      const opp = getActiveOpponent();
      const oppNameEl = document.getElementById('md-opp-name');
      if (oppNameEl) oppNameEl.textContent = opp ? opp.name : 'Opponent';
      const bfSc = document.getElementById('md-bf-score');
      const oppSc = document.getElementById('md-opp-score');
      if (bfSc) bfSc.textContent = md.bfScore || 0;
      if (oppSc) oppSc.textContent = md.oppScore || 0;
      const clk = document.getElementById('md-clock');
      if (clk) clk.textContent = formatMatchClock(md.elapsedSec);
      const pill = document.getElementById('md-period-pill');
      if (pill) pill.textContent = MD_PERIODS[md.periodIdx || 0] || 'Pre-Match';
      const feed = document.getElementById('md-feed');
      if (!feed) return;
      feed.innerHTML = '';
      if (!md.events || md.events.length === 0) {
        const li = document.createElement('li');
        li.className = 'md-feed-item';
        li.style.color = 'var(--text-muted)';
        li.textContent = 'No match events logged yet. Start the clock and tap Goal / Assist / YC / RC / Sub.';
        feed.appendChild(li);
        return;
      }
      md.events.forEach((ev, idx) => {
        const li = document.createElement('li');
        li.className = 'md-feed-item';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;';
        const min = document.createElement('span');
        min.className = 'md-feed-min';
        min.textContent = `${ev.minute}'`;
        const desc = document.createElement('span');
        desc.textContent = ev.text;
        left.appendChild(min);
        left.appendChild(desc);
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'tool-btn';
        del.style.cssText = 'height:22px;padding:0 7px;font-size:11px;';
        del.textContent = '\u00d7';
        del.addEventListener('click', () => {
          md.events.splice(idx, 1);
          renderMatchday();
          saveToStorage(false, 'Removed matchday event');
        });
        li.appendChild(left);
        li.appendChild(del);
        feed.appendChild(li);
      });
    }

    function toggleMatchdayClock() {
      const btn = document.getElementById('md-start-btn');
      if (mdClockTimer) {
        clearInterval(mdClockTimer);
        mdClockTimer = null;
        if (btn) btn.innerHTML = '&#9654; Resume';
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
      document.querySelectorAll('.sp-chip').forEach((btn) => {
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
      document.getElementById('md-bf-plus')?.addEventListener('click', () => bumpScore('bfScore', 1));
      document.getElementById('md-bf-minus')?.addEventListener('click', () => bumpScore('bfScore', -1));
      document.getElementById('md-opp-plus')?.addEventListener('click', () => bumpScore('oppScore', 1));
      document.getElementById('md-opp-minus')?.addEventListener('click', () => bumpScore('oppScore', -1));
      document.querySelectorAll('.md-ev-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const evType = btn.dataset.ev;
          const p1 = document.getElementById('md-player-select').value;
          const p2 = document.getElementById('md-sub-select').value;
          const minute = Math.max(1, Math.floor((state.matchday.elapsedSec || 0) / 60) + 1);
          let text = '';
          if (evType === 'GOAL') {
            state.matchday.bfScore = (state.matchday.bfScore || 0) + 1;
            text = `GOAL — ${p1}${p2 ? ` (Assist: ${p2})` : ''}`;
          } else if (evType === 'ASSIST') {
            text = `Assist — ${p1}`;
          } else if (evType === 'YELLOW') {
            text = `Yellow Card — ${p1}`;
          } else if (evType === 'RED') {
            text = `Red Card — ${p1}`;
          } else if (evType === 'SUB') {
            text = `Sub — OFF: ${p1}${p2 ? ` / ON: ${p2}` : ''}`;
          }
          if (!Array.isArray(state.matchday.events)) state.matchday.events = [];
          state.matchday.events.unshift({ minute, type: evType, text });
          renderMatchday();
          saveToStorage(false, `Logged ${evType}: ${p1}`);
          showToast(text);
        });
      });
      document.getElementById('md-save-notes-btn')?.addEventListener('click', () => {
        const opp = getActiveOpponent()?.name || 'Opponent';
        const md = state.matchday || createDefaultMatchday();
        const lines = [
          `LIVE MATCH REPORT: Benzofury FC ${md.bfScore}-${md.oppScore} ${opp} (${MD_PERIODS[md.periodIdx || 0]})`,
          ...(md.events || []).slice().reverse().map((e) => `${e.minute}' ${e.text}`),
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

