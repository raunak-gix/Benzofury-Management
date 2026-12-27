    /* =========================================================================
       FORMATION SWITCHING, UNDO, RESET & PRESETS
    ========================================================================= */
    function applyFormation(formationId, recordHistory = false, reason = null) {
      if (!FORMATIONS.some((f) => f.id === formationId)) return;
      if (recordHistory && formationId !== state.activeFormationId) {
        pushHistory();
      }
      state.halfPitchMode = null;
      document.querySelectorAll('.sp-chip[data-sp]').forEach((b) => b.classList.toggle('is-active', b.dataset.sp === 'open'));
      state.activeFormationId = formationId;
      state.customCoords = {};
      renderFormationRail();
      renderPhaseBar();
      renderPitch();
      renderTacticsPanel();
      renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
      saveToStorage(false, reason || `Switched formation to ${getFormation(formationId).name}`);
    }

    function undoLast() {
      if (historyStack.length === 0) return;
      const prev = historyStack.pop();
      state.activeFormationId = prev.activeFormationId;
      state.startingSlots = prev.startingSlots;
      state.substitutes = prev.substitutes;
      state.customCoords = prev.customCoords;
      state.captainSlotId = prev.captainSlotId;
      selectedSlotId = null;
      selectedSubIdx = null;
      document.getElementById('undo-btn').disabled = historyStack.length === 0;
      renderFormationRail();
      renderPhaseBar();
      renderPitch();
      renderTacticsPanel();
      saveToStorage(false, 'Undid last change');
      showToast('Undid last change');
    }

    function resetAll() {
      pushHistory();
      loadDefaults();
      state.activeFormationId = FORMATIONS[0].id;
      selectedSlotId = null;
      selectedSubIdx = null;
      renderFormationRail();
      renderPhaseBar();
      renderPitch();
      renderTacticsPanel();
      saveToStorage(false, 'Reset lineup to default');
      showToast('Lineup reset to Benzofury FC default');
    }

    function renderPresets() {
      const wrap = document.getElementById('preset-list');
      document.getElementById('presets-count').textContent = `${state.presets.length} Saved`;
      if (state.presets.length === 0) {
        wrap.innerHTML = `<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:14px 8px;border:1px dashed var(--border);border-radius:10px;">No saved lineup presets yet. Save your current XI &amp; positions above.</div>`;
        return;
      }
      wrap.innerHTML = '';
      state.presets.forEach((p, idx) => {
        const div = document.createElement('div');
        div.className = 'preset-item';
        div.innerHTML = `
          <div class="preset-info">
            <div class="preset-title"></div>
            <div class="preset-meta"></div>
          </div>
          <div class="tool-group">
            <button class="tool-btn" data-load="${idx}" type="button" style="height:26px;padding:0 9px;">Load</button>
            <button class="tool-btn btn-danger" data-del="${idx}" type="button" style="height:26px;padding:0 8px;">&times;</button>
          </div>
        `;
        div.querySelector('.preset-title').textContent = p.name;
        div.querySelector('.preset-meta').textContent = `${p.formationId} \u2022 ${p.savedAt}`;
        div.querySelector(`[data-load="${idx}"]`).addEventListener('click', () => {
          pushHistory();
          state.activeFormationId = p.formationId;
          state.startingSlots = deepClone(p.startingSlots);
          state.substitutes = deepClone(p.substitutes);
          state.customCoords = deepClone(p.customCoords || {});
          state.captainSlotId = p.captainSlotId || 'argha';
          renderFormationRail();
          renderPhaseBar();
          renderPitch();
          renderTacticsPanel();
          saveToStorage(false, `Loaded preset "${p.name}"`);
          showToast(`Loaded preset "${p.name}"`);
        });
        div.querySelector(`[data-del="${idx}"]`).addEventListener('click', () => {
          const removedName = p.name;
          state.presets.splice(idx, 1);
          renderPresets();
          saveToStorage(false, `Deleted preset "${removedName}"`);
        });
        wrap.appendChild(div);
      });
    }

    function copyLineupText() {
      const f = getFormation();
      const lines = [
        `BENZOFURY FC — MSL 2027`,
        `Formation: ${f.name} (${f.category})`,
        ``,
        `STARTING XI:`,
        ...DEFAULT_STARTING_XI.map((s) => {
          const p = state.startingSlots[s.id];
          const role = getEffectiveRole(s.id);
          const cap = state.captainSlotId === s.id ? ' (C)' : '';
          return `• ${role.padEnd(4)} ${p.fullName}${cap}`;
        }),
        ``,
        `SUBSTITUTES:`,
        ...state.substitutes.map((s, i) => `${i + 1}. [${getPlayerPos(s)}] ${s.fullName}`),
        ...(coachesList.length > 0 ? [``, `COACHING STAFF:`, coachesList.map((c) => c.name).join(', ')] : []),
      ];
      navigator.clipboard.writeText(lines.join('\n'))
        .then(() => showToast('Matchday lineup copied to clipboard!'))
        .catch(() => showToast('Could not access clipboard'));
    }

    /* =========================================================================
       TELESTRATOR DRAWING CANVAS
    ========================================================================= */
    const canvas = document.getElementById('draw-canvas');
    const ctx = canvas.getContext('2d');

    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redrawStrokes();
    }

    function drawArrowHead(x1, y1, x2, y2, color) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const len = 11;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - len * Math.cos(angle - Math.PI / 6), y2 - len * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - len * Math.cos(angle + Math.PI / 6), y2 - len * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }

    function redrawStrokes() {
      const w = canvas.getBoundingClientRect().width;
      const h = canvas.getBoundingClientRect().height;
      ctx.clearRect(0, 0, w, h);

      const all = currentStroke ? [...strokes, currentStroke] : strokes;
      all.forEach((s) => {
        if (!s.pts.length) return;
        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 4;

        if (s.tool === 'arrow' && s.pts.length >= 2) {
          const p1 = s.pts[0];
          const p2 = s.pts[s.pts.length - 1];
          const x1 = p1.x * w, y1 = p1.y * h;
          const x2 = p2.x * w, y2 = p2.y * h;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (Math.hypot(x2 - x1, y2 - y1) > 10) drawArrowHead(x1, y1, x2, y2, s.color);
        } else {
          ctx.beginPath();
          ctx.moveTo(s.pts[0].x * w, s.pts[0].y * h);
          for (let i = 1; i < s.pts.length; i++) {
            ctx.lineTo(s.pts[i].x * w, s.pts[i].y * h);
          }
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (!drawActive) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const r = canvas.getBoundingClientRect();
      currentStroke = {
        tool: drawTool,
        color: drawColor,
        pts: [{ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }],
      };
      redrawStrokes();
    });

    let laserActive = false;
    let liveDrawLastSent = 0;
    const remoteLasers = {};

    function sendLiveDraw(payload, force = false) {
      if (!authState.usingServer || !authState.user) return;
      const now = performance.now();
      if (!force && now - liveDrawLastSent < 36) return;
      liveDrawLastSent = now;
      if (IS_LOCAL_HOST) {
        fetch('/api/live-draw', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, clientId: CLIENT_ID }),
          keepalive: true,
        }).catch(() => {});
      } else {
        rtBroadcast('live_draw', { ...payload, clientId: CLIENT_ID });
      }
    }

    function showLaserDot(key, x, y, label, color = '#ff2e5b') {
      const layer = document.getElementById('laser-layer');
      if (!layer) return;
      let rec = remoteLasers[key];
      if (!rec) {
        const dot = document.createElement('div');
        dot.className = 'laser-dot';
        const tag = document.createElement('span');
        tag.className = 'laser-label';
        tag.textContent = label || 'Coach';
        dot.appendChild(tag);
        layer.appendChild(dot);
        rec = { dot, tag, timer: null };
        remoteLasers[key] = rec;
      }
      rec.tag.textContent = label || 'Coach';
      rec.dot.style.left = `${x}%`;
      rec.dot.style.top = `${y}%`;
      rec.dot.style.background = color;
      rec.dot.style.opacity = '1';

      // Fading comet trail dot
      const trail = document.createElement('div');
      trail.className = 'laser-trail';
      trail.style.left = `${x}%`;
      trail.style.top = `${y}%`;
      trail.style.background = color;
      layer.appendChild(trail);
      setTimeout(() => trail.remove(), 440);

      clearTimeout(rec.timer);
      rec.timer = setTimeout(() => {
        if (rec.dot) rec.dot.style.opacity = '0';
      }, 1200);
    }

    function hideLaserDot(key) {
      const rec = remoteLasers[key];
      if (!rec) return;
      clearTimeout(rec.timer);
      rec.dot.style.opacity = '0';
    }

    function applyLiveDraw(msg) {
      if (!msg || (msg.clientId && msg.clientId === CLIENT_ID)) return;
      if (msg.action === 'laser') {
        showLaserDot(msg.clientId || 'remote', msg.x, msg.y, msg.by || 'Teammate', msg.color || '#ff2e5b');
      } else if (msg.action === 'laser_off') {
        hideLaserDot(msg.clientId || 'remote');
      } else if (msg.action === 'stroke_sync' && Array.isArray(msg.strokes)) {
        strokes = msg.strokes;
        redrawStrokes();
      } else if (msg.action === 'undo') {
        strokes.pop();
        redrawStrokes();
      } else if (msg.action === 'clear') {
        strokes = [];
        redrawStrokes();
      }
    }

    canvas.addEventListener('pointermove', (e) => {
      if (!drawActive || !currentStroke) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const pt = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
      if (currentStroke.tool === 'arrow') {
        currentStroke.pts = [currentStroke.pts[0], pt];
      } else {
        currentStroke.pts.push(pt);
      }
      redrawStrokes();
      sendLiveDraw({ action: 'stroke_sync', strokes: [...strokes, currentStroke] });
    });

    const endStroke = (e) => {
      if (!currentStroke) return;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      strokes.push(currentStroke);
      currentStroke = null;
      redrawStrokes();
      sendLiveDraw({ action: 'stroke_sync', strokes }, true);
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);

