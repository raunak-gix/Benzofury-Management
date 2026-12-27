    /* =========================================================================
       RENDERING: CATEGORY TABS & MINI-MAP FORMATION RAIL
    ========================================================================= */
    function renderCategoryTabs() {
      const wrap = document.getElementById('cat-tabs');
      wrap.innerHTML = '';
      CATEGORIES.forEach((cat) => {
        const count = cat.key === 'All'
          ? FORMATIONS.length
          : FORMATIONS.filter((f) => f.category === cat.key).length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.cat = cat.key;
        btn.className = `cat-tab${state.activeCategory === cat.key ? ' is-active' : ''}`;
        btn.innerHTML = `${cat.label} <span class="count">${count}</span>`;
        btn.addEventListener('click', () => {
          state.activeCategory = cat.key;
          renderCategoryTabs();
          renderFormationRail();
        });
        wrap.appendChild(btn);
      });
    }

    function createMiniPitchSVG(formation) {
      const dots = Object.values(formation.positions).map((pos) => {
        const cx = (pos.x * 0.88 + 6).toFixed(1);
        const cy = (pos.y * 0.88 + 6).toFixed(1);
        const line = getLineFromRole(pos.role);
        const fill = line === 'gk' ? '#fbbf24' : line === 'def' ? '#3b82f6' : line === 'fwd' ? '#fb7185' : '#38bdf8';
        return `<circle cx="${cx}" cy="${cy}" r="4.1" fill="${fill}" stroke="#061f12" stroke-width="0.9"/>`;
      }).join('');
      return `
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <rect x="4" y="4" width="92" height="92" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>
          <line x1="4" y1="50" x2="96" y2="50" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
          <circle cx="50" cy="50" r="11" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
          ${dots}
        </svg>
      `;
    }

    function renderFormationRail() {
      const rail = document.getElementById('formation-rail');
      rail.innerHTML = '';
      const list = state.activeCategory === 'All'
        ? FORMATIONS
        : FORMATIONS.filter((f) => f.category === state.activeCategory);

      list.forEach((f) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.formationId = f.id;
        btn.className = `formation-card${f.id === state.activeFormationId ? ' is-active' : ''}`;
        btn.innerHTML = `
          <div class="mini-pitch">${createMiniPitchSVG(f)}</div>
          <span class="fc-name">${f.name}</span>
          <span class="fc-tag cat-${f.category}">${f.category}</span>
        `;
        btn.addEventListener('click', () => applyFormation(f.id, true));
        rail.appendChild(btn);
      });
    }

    /* =========================================================================
       RENDERING: PITCH TOKENS, LINKS & DRAG-TO-REPOSITION
    ========================================================================= */
    function initTokens() {
      const layer = document.getElementById('players-layer');
      layer.innerHTML = '';

      DEFAULT_STARTING_XI.forEach((slot) => {
        const slotId = slot.id;
        const el = document.createElement('div');
        el.className = 'player-token';
        el.dataset.slotId = slotId;

        el.innerHTML = `
          <div class="token-shadow"></div>
          <div class="jersey-disc line-mid">
            <img class="token-photo" alt="" />
            <span class="role-text"></span>
            <span class="jersey-num-band"></span>
            <span class="captain-band" title="Captain">C</span>
            <span class="fit-dot"></span>
          </div>
          <span class="player-tag"></span>
        `;

        // Unified Pointer Drag + Click-to-Swap
        let startX = 0, startY = 0;
        let moved = false;
        let dragging = false;
        let pitchRect = null;

        el.addEventListener('pointerdown', (e) => {
          if (drawActive || e.button !== 0) return;
          e.preventDefault();
          el.setPointerCapture(e.pointerId);
          startX = e.clientX;
          startY = e.clientY;
          moved = false;
          dragging = true;
          pitchRect = document.getElementById('pitch').getBoundingClientRect();
        });

        el.addEventListener('pointermove', (e) => {
          if (!dragging || !pitchRect) return;
          const baseRole = (getFormation().positions[slotId] && getFormation().positions[slotId].role) || 'CM';
          if (baseRole === 'GK') return; // Keep GK fixed in goal

          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          if (!moved && Math.hypot(dx, dy) > 6) {
            moved = true;
            pushHistory();
            el.classList.add('is-dragging');
          }
          if (!moved) return;

          const px = Math.min(94, Math.max(6, ((e.clientX - pitchRect.left) / pitchRect.width) * 100));
          const py = Math.min(93, Math.max(7, ((e.clientY - pitchRect.top) / pitchRect.height) * 100));
          el.style.left = `${px}%`;
          el.style.top = `${py}%`;

          state.customCoords[slotId] = unmapCoordForView(px, py);
          sendLiveMove('player', slotId, state.customCoords[slotId].x, state.customCoords[slotId].y);

          // Immediately adopt the zone's role & jersey color as player enters it
          const effRole = getEffectiveRole(slotId);
          const effLine = getLineFromRole(effRole);
          el.querySelector('.jersey-disc').className = `jersey-disc line-${effLine}`;
          el.querySelector('.role-text').textContent = effRole;
          const prof = getPlayerProfile(state.startingSlots[slotId].id);
          const fit = computeRoleFit(prof, effRole);
          const fitDot = el.querySelector('.fit-dot');
          fitDot.className = `fit-dot ${fit.cls}`;
          fitDot.title = fit.label;

          renderLinks();
          updateLiveMetrics();
          updateOutfieldSplit();
        });

        const endDrag = (e) => {
          if (!dragging) return;
          dragging = false;
          el.classList.remove('is-dragging');
          if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);

          if (moved) {
            const effRole = getEffectiveRole(slotId);
            const pName = state.startingSlots[slotId].name;
            renderPitch();
            renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
            saveToStorage(false, `Moved ${pName} to ${effRole} zone`);
            showToast(`${pName} \u2192 ${effRole}`);
          } else {
            handleStarterClick(slotId);
          }
        };

        el.addEventListener('pointerup', endDrag);
        el.addEventListener('pointercancel', endDrag);

        layer.appendChild(el);
        tokenEls[slotId] = el;
      });
    }

    function renderPitch() {
      const f = getFormation();
      const pitchEl = document.getElementById('pitch');
      pitchEl.classList.toggle('show-links', state.showLinks);
      pitchEl.classList.toggle('show-zones', state.showZones);
      renderZonesOverlay();

      const attackPill = document.getElementById('attack-pill');
      if (state.flipped) {
        attackPill.className = 'attack-pill bottom';
        attackPill.innerHTML = '&#9660; Attacking Direction';
      } else {
        attackPill.className = 'attack-pill top';
        attackPill.innerHTML = '&#9650; Attacking Direction';
      }

      DEFAULT_STARTING_XI.forEach((slot) => {
        const slotId = slot.id;
        const player = state.startingSlots[slotId];
        const pos = f.positions[slotId];
        const display = getDisplayCoords(slotId);
        const effRole = getEffectiveRole(slotId);
        const line = getLineFromRole(effRole);
        const el = tokenEls[slotId];

        el.style.left = `${display.x}%`;
        el.style.top = `${display.y}%`;

        const disc = el.querySelector('.jersey-disc');
        const photoUrl = getPlayerPhoto(player.id);
        disc.className = `jersey-disc line-${line}${photoUrl ? ' has-photo' : ''}`;
        const photoImg = el.querySelector('.token-photo');
        if (photoImg) {
          if (photoUrl) {
            if (photoImg.getAttribute('src') !== photoUrl) photoImg.src = photoUrl;
            photoImg.alt = player.name;
          } else {
            photoImg.removeAttribute('src');
            photoImg.alt = '';
          }
        }
        el.querySelector('.role-text').textContent = effRole;
        el.querySelector('.player-tag').textContent = player.name;
        el.classList.toggle('is-captain', state.captainSlotId === slotId);

        // Apply database profile depiction (jersey number, fit indicator dot, hover tooltip)
        const prof = getPlayerProfile(player.id);
        const numBand = el.querySelector('.jersey-num-band');
        if (prof && prof.jerseyNumber) {
          numBand.textContent = prof.jerseyNumber;
          el.classList.add('has-number');
        } else {
          numBand.textContent = '';
          el.classList.remove('has-number');
        }
        const fit = computeRoleFit(prof, effRole);
        const fitDot = el.querySelector('.fit-dot');
        fitDot.className = `fit-dot ${fit.cls}`;
        fitDot.title = fit.label;

        const ovr = computeOverall(prof);
        const numPrefix = prof && prof.jerseyNumber ? `#${prof.jerseyNumber} ` : '';
        const rolePart = prof ? `${prof.specificRole || prof.pos} (${prof.pos})` : getPlayerPos(player);
        const footPart = prof && prof.preferredFoot ? ` \u2022 ${prof.preferredFoot} foot` : '';
        const availPart = prof && prof.availability ? ` \u2022 ${prof.availability}` : '';
        const contactPart = prof && prof.contact ? `\nPhone: ${prof.contact}` : '';
        const notePart = prof && prof.notes ? `\nNote: ${prof.notes}` : '';
        el.title = `${numPrefix}${player.fullName} — ${rolePart}${footPart}${availPart} \u2022 OVR ${ovr}\nSlot: ${effRole} (${fit.label})${contactPart}${notePart}`;
      });

      renderLinks();
      updateLiveMetrics();
      updateOutfieldSplit();
      updateSelectionUI();
    }

    function renderLinks() {
      const svg = document.getElementById('links-svg');
      const f = getFormation();
      const lines = (f.links || []).map(([a, b]) => {
        const p1 = getDisplayCoords(a);
        const p2 = getDisplayCoords(b);
        return `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="rgba(255,255,255,0.22)" stroke-width="0.48" stroke-dasharray="1.4 1.2" />`;
      }).join('');
      svg.innerHTML = lines;
    }

