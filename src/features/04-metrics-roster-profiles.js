    /* =========================================================================
       LIVE GEOMETRY METRICS & TACTICS PANEL
    ========================================================================= */
    function updateLiveMetrics() {
      const outfield = DEFAULT_STARTING_XI.filter((s) => s.id !== 'gurpreet');
      const coords = outfield.map((s) => state.customCoords[s.id] || getFormation().positions[s.id]);
      const xs = coords.map((c) => c.x);
      const ys = coords.map((c) => c.y);

      const widthSpan = Math.round(Math.max(...xs) - Math.min(...xs));
      const depthSpan = Math.round(Math.max(...ys) - Math.min(...ys));
      const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const pressHeight = Math.round(Math.max(10, Math.min(99, (100 - avgY) * 1.15)));

      document.getElementById('metric-width').textContent = `${widthSpan}%`;
      document.getElementById('metric-depth').textContent = `${depthSpan}%`;
      document.getElementById('metric-height').textContent = `${pressHeight}`;
    }

    function updateOutfieldSplit() {
      let defs = 0, mids = 0, fwds = 0;
      DEFAULT_STARTING_XI.forEach((slot) => {
        const l = getLineFromRole(getEffectiveRole(slot.id));
        if (l === 'def') defs++;
        else if (l === 'mid') mids++;
        else if (l === 'fwd') fwds++;
      });
      const el = document.getElementById('shape-split-value');
      if (el) {
        el.innerHTML = `<span class="c-def">${defs}</span>&middot;<span class="c-mid">${mids}</span>&middot;<span class="c-fwd">${fwds}</span>`;
      }
    }

    function renderTacticsPanel() {
      const f = getFormation();
      const catLabel = (CATEGORIES.find((c) => c.key === f.category) || {}).label || f.category;

      document.getElementById('header-category').textContent = catLabel;
      document.getElementById('header-formation').textContent = f.name;

      const noteCat = document.getElementById('note-category');
      noteCat.textContent = catLabel;
      noteCat.className = `fc-tag cat-${f.category}`;
      document.getElementById('note-title').textContent = f.name;
      document.getElementById('note-summary').textContent = f.summary;
      document.getElementById('note-best').textContent = f.best;
      document.getElementById('note-strength').textContent = f.strength;
      document.getElementById('note-watch').textContent = f.watch;

      // Outfield line split (respects zone-assigned roles)
      updateOutfieldSplit();

      // Ratings bars
      const r = f.ratings;
      ['possession', 'attack', 'defense', 'width'].forEach((k) => {
        document.getElementById(`bar-${k}`).style.width = `${r[k]}%`;
        document.getElementById(`val-${k}`).textContent = r[k];
      });

      // Coach note sync
      document.getElementById('coach-note-heading').textContent = `Matchday Note (${f.name})`;
      document.getElementById('coach-note-input').value = state.notesByFormation[f.id] || '';
    }

    /* =========================================================================
       SQUAD ROSTER & SWAPPING
    ========================================================================= */
    const POS_GROUP_ORDER = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
    const POS_KEYWORDS = {
      GK: 'goalkeeper keeper gk',
      DEF: 'defender defense def',
      MID: 'midfielder midfield mid',
      FWD: 'attacker forward striker fwd',
    };
    const STAT_KEYS = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'stamina'];

    // Official player portraits (drop new images into players-photos/<id>.jpg and add here)
    const BLANK_PLAYER_PHOTO = 'players-photos/blank.png';
    const PLAYER_PHOTOS = {
      // Goalkeepers
      gurpreet:  'players-photos/gurpreet.jpg',
      'sub-2':   'players-photos/kumarjeet.jpg',
      // Defenders
      ayush:     'players-photos/ayush.jpg',
      argha:     'players-photos/argha.jpg',
      'sub-3':   'players-photos/rishav.jpg',
      'sub-9':   'players-photos/ritav.jpg',
      // Midfielders
      diptiman:  'players-photos/diptiman.jpg',
      tomojit:   'players-photos/tomojit.jpg',
      sujoy:     'players-photos/sujoy.jpg',
      souvnil:   'players-photos/souvnil.jpg',
      aryan:     'players-photos/aryan.jpg',
      jishnu:    'players-photos/jishnu.jpg',
      'sub-8':   'players-photos/sloke.jpg',
      // Forwards
      kundan:    'players-photos/kundan.jpg',
      'sub-4':   'players-photos/rittik.jpg',
      'sub-5':   'players-photos/sourin.jpg',
      'sub-6':   'players-photos/asifur.jpg',
    };

    function getPlayerPhoto(playerId) {
      return PLAYER_PHOTOS[playerId] || BLANK_PLAYER_PHOTO;
    }

    // Position-specific labels & OVR weights mapped cleanly onto the 6 DB stat slots.
    const POSITION_STAT_SCHEMA = {
      GK: {
        title: 'GK Ratings',
        cls: 'pos-gk',
        labels: {
          pace: 'Diving',
          shooting: 'Handling',
          passing: 'Kicking',
          dribbling: 'Reflexes',
          defending: 'Positioning',
          stamina: 'Speed',
        },
        weights: { pace: 0.21, shooting: 0.20, passing: 0.10, dribbling: 0.24, defending: 0.18, stamina: 0.07 },
      },
      DEF: {
        title: 'DEF Ratings',
        cls: 'pos-def',
        labels: {
          pace: 'Pace',
          shooting: 'Tackling',
          passing: 'Passing',
          dribbling: 'Marking',
          defending: 'Interceptions',
          stamina: 'Physical',
        },
        weights: { pace: 0.12, shooting: 0.22, passing: 0.10, dribbling: 0.20, defending: 0.20, stamina: 0.16 },
      },
      MID: {
        title: 'MID Ratings',
        cls: 'pos-mid',
        labels: {
          pace: 'Pace',
          shooting: 'Vision',
          passing: 'Passing',
          dribbling: 'Dribbling',
          defending: 'Ball Winning',
          stamina: 'Stamina',
        },
        weights: { pace: 0.10, shooting: 0.20, passing: 0.24, dribbling: 0.20, defending: 0.12, stamina: 0.14 },
      },
      FWD: {
        title: 'ATK Ratings',
        cls: 'pos-fwd',
        labels: {
          pace: 'Pace',
          shooting: 'Finishing',
          passing: 'Link-Up',
          dribbling: 'Dribbling',
          defending: 'Shot Power',
          stamina: 'Positioning',
        },
        weights: { pace: 0.18, shooting: 0.28, passing: 0.08, dribbling: 0.18, defending: 0.12, stamina: 0.16 },
      },
    };

    function getStatSchema(pos) {
      const key = String(pos || 'MID').toUpperCase();
      return POSITION_STAT_SCHEMA[key] || POSITION_STAT_SCHEMA.MID;
    }

    function applyStatLabelsForPos(pos) {
      const schema = getStatSchema(pos);
      const titleEl = document.getElementById('prof-stats-title');
      const headingEl = document.getElementById('prof-stats-heading');
      if (titleEl) {
        titleEl.className = `stat-sliders-title ${schema.cls}`;
      }
      if (headingEl) {
        headingEl.textContent = schema.title;
      }
      STAT_KEYS.forEach((k) => {
        const lbl = document.getElementById(`prof-lbl-${k}`);
        if (lbl) lbl.textContent = schema.labels[k];
      });
    }

    function getPlayerProfile(playerId) {
      if (playerProfiles[playerId]) return playerProfiles[playerId];
      const base = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES].find((p) => p.id === playerId);
      if (!base) return null;
      return {
        id: base.id,
        name: base.name,
        fullName: base.fullName,
        pos: base.pos || 'MID',
        specificRole: base.pos === 'GK' ? 'GK' : base.pos === 'DEF' ? 'CB' : base.pos === 'FWD' ? 'ST' : 'CM',
        secondaryPos: '',
        jerseyNumber: null,
        preferredFoot: 'Right',
        pace: 72,
        shooting: 65,
        passing: 70,
        dribbling: 70,
        defending: 65,
        stamina: 75,
        notes: '',
      };
    }

    function getPlayerPos(p) {
      if (!p) return 'MID';
      const prof = playerProfiles[p.id];
      return (prof && prof.pos) || p.pos || 'MID';
    }

    function roleToLineKey(role) {
      const r = (role || '').toUpperCase();
      if (r === 'GK') return 'GK';
      if (['CB', 'LCB', 'RCB', 'LB', 'RB'].includes(r)) return 'DEF';
      if (['ST', 'CF', 'LW', 'RW', 'LF', 'RF'].includes(r)) return 'FWD';
      return 'MID';
    }

    function computeOverall(prof) {
      if (!prof) return 70;
      const schema = getStatSchema(prof.pos);
      const defaults = { pace: 70, shooting: 65, passing: 70, dribbling: 70, defending: 65, stamina: 75 };
      let total = 0;
      STAT_KEYS.forEach((k) => {
        const val = Number(prof[k]);
        total += (Number.isFinite(val) ? val : defaults[k]) * schema.weights[k];
      });
      return Math.round(total);
    }

    function suggestRoleFromStats(prof) {
      if (!prof) return { pos: 'MID', role: 'CM' };
      const pos = String(prof.pos || 'MID').toUpperCase();
      if (pos === 'GK') return { pos: 'GK', role: 'GK' };

      const p = Number(prof.pace) || 70;
      const s = Number(prof.shooting) || 65;
      const pa = Number(prof.passing) || 70;
      const d = Number(prof.dribbling) || 70;
      const df = Number(prof.defending) || 65;
      const st = Number(prof.stamina) || 75;
      const foot = prof.preferredFoot || 'Right';

      let scores;
      if (pos === 'DEF') {
        // s=Tackling, d=Marking, df=Interceptions, st=Physical, p=Pace, pa=Passing
        scores = [
          { pos: 'DEF', role: 'CB', score: s * 0.28 + d * 0.28 + df * 0.24 + st * 0.20 },
          { pos: 'DEF', role: foot === 'Left' ? 'LB' : 'RB', score: p * 0.34 + pa * 0.26 + s * 0.20 + st * 0.20 },
        ];
      } else if (pos === 'FWD') {
        // s=Finishing, pa=Link-Up, d=Dribbling, df=Shot Power, st=Positioning, p=Pace
        scores = [
          { pos: 'FWD', role: 'ST', score: s * 0.36 + df * 0.24 + st * 0.26 + p * 0.14 },
          { pos: 'FWD', role: foot === 'Left' ? 'LW' : 'RW', score: p * 0.34 + d * 0.34 + pa * 0.16 + s * 0.16 },
        ];
      } else {
        // MID: s=Vision, pa=Passing, d=Dribbling, df=Ball Winning, st=Stamina, p=Pace
        scores = [
          { pos: 'MID', role: 'CDM', score: df * 0.42 + pa * 0.24 + st * 0.22 + s * 0.12 },
          { pos: 'MID', role: 'CM', score: pa * 0.32 + st * 0.24 + s * 0.20 + df * 0.12 + d * 0.12 },
          { pos: 'MID', role: 'CAM', score: s * 0.34 + d * 0.32 + pa * 0.22 + p * 0.12 },
          { pos: 'MID', role: foot === 'Left' ? 'LM' : 'RM', score: p * 0.32 + d * 0.26 + st * 0.24 + pa * 0.18 },
        ];
      }
      scores.sort((a, b) => b.score - a.score);
      return scores[0];
    }

    function computeRoleFit(prof, slotRole) {
      if (!prof) return { cls: 'fit-natural', label: 'Natural Fit' };
      const role = (slotRole || '').toUpperCase();
      const natRole = (prof.specificRole || '').toUpperCase();
      const secTokens = (prof.secondaryPos || '')
        .toUpperCase()
        .split(/[,/\s]+/)
        .filter(Boolean);
      const slotLine = roleToLineKey(role);

      if (natRole && (natRole === role || (['CB', 'LCB', 'RCB'].includes(natRole) && ['CB', 'LCB', 'RCB'].includes(role)) || (['CM', 'LCM', 'RCM'].includes(natRole) && ['CM', 'LCM', 'RCM'].includes(role)))) {
        return { cls: 'fit-natural', label: 'Exact Natural Role' };
      }
      if (prof.pos === slotLine) {
        return { cls: 'fit-natural', label: 'Natural Line Fit' };
      }
      if (secTokens.includes(role) || secTokens.includes(slotLine)) {
        return { cls: 'fit-secondary', label: 'Secondary Role Fit' };
      }
      return { cls: 'fit-out', label: `Out of Position (Natural: ${natRole || prof.pos})` };
    }

    function findPlayerPitchStatus(playerId) {
      const f = getFormation();
      for (const slot of DEFAULT_STARTING_XI) {
        const p = state.startingSlots[slot.id];
        if (p && p.id === playerId) {
          return { starter: true, slotId: slot.id, slotRole: getEffectiveRole(slot.id) };
        }
      }
      return { starter: false, slotId: null, slotRole: null };
    }

    async function fetchPlayerProfiles() {
      if (!authState.usingServer || !authState.user) {
        renderProfilesList();
        return;
      }
      try {
        const res = await fetch('/api/players', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data.players) ? data.players : [];
        playerProfiles = {};
        list.forEach((p) => { playerProfiles[p.id] = p; });
        applyPlayerNameSync();
        renderPitch();
        renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
        renderProfilesList();
        if (editingPlayerId) openProfileEditor(editingPlayerId);
      } catch (e) { /* ignore transient failures */ }
    }

    function openProfileTabAndEdit(playerId) {
      document.querySelectorAll('.panel-tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === 'profiles'));
      document.querySelectorAll('.panel-body').forEach((b) => b.classList.toggle('is-active', b.id === 'tab-profiles'));
      saveUiView({ page: 'studio', tab: 'profiles', profileId: playerId });
      openProfileEditor(playerId, true);
    }

    function updateProfileEditorLiveMetrics() {
      const draft = {
        pos: document.getElementById('prof-primary-pos').value,
        specificRole: document.getElementById('prof-specific-role').value,
        secondaryPos: document.getElementById('prof-secondary-pos').value,
        preferredFoot: document.getElementById('prof-foot').value,
        pace: Number(document.getElementById('prof-pace').value),
        shooting: Number(document.getElementById('prof-shooting').value),
        passing: Number(document.getElementById('prof-passing').value),
        dribbling: Number(document.getElementById('prof-dribbling').value),
        defending: Number(document.getElementById('prof-defending').value),
        stamina: Number(document.getElementById('prof-stamina').value),
      };
      applyStatLabelsForPos(draft.pos);
      STAT_KEYS.forEach((k) => {
        document.getElementById(`prof-val-${k}`).textContent = draft[k];
      });
      const ovr = computeOverall(draft);
      document.getElementById('prof-ovr').textContent = ovr;
      const rec = suggestRoleFromStats(draft);
      document.getElementById('prof-suggested-role').textContent = `${rec.role} (${rec.pos})`;
      document.getElementById('prof-apply-rec-btn').dataset.recPos = rec.pos;
      document.getElementById('prof-apply-rec-btn').dataset.recRole = rec.role;

      const banner = document.getElementById('prof-fit-banner');
      const fitText = document.getElementById('prof-fit-text');
      const recPill = document.getElementById('prof-rec-pill');
      banner.classList.remove('fit-natural', 'fit-secondary', 'fit-out');
      if (editingPlayerId) {
        const pitchInfo = findPlayerPitchStatus(editingPlayerId);
        if (pitchInfo.starter) {
          const fit = computeRoleFit(draft, pitchInfo.slotRole);
          banner.classList.add(fit.cls);
          fitText.textContent = `Pitch: ${pitchInfo.slotRole} \u2022 ${fit.label}`;
          recPill.textContent = `Nat: ${draft.specificRole || draft.pos}`;
        } else {
          fitText.textContent = `Currently on Bench`;
          recPill.textContent = `Nat: ${draft.specificRole || draft.pos}`;
        }
      }
    }

    function updateProfileExternalLinks(contact, igUrl) {
      const callEl = document.getElementById('prof-call-link');
      const phoneText = document.getElementById('prof-contact-text');
      const igEl = document.getElementById('prof-ig-link');
      const rawPhone = String(contact || '').trim();
      const cleanPhone = rawPhone.replace(/[^\d+]/g, '');
      if (callEl && phoneText) {
        if (cleanPhone) {
          phoneText.textContent = rawPhone;
          callEl.href = `tel:${cleanPhone}`;
          callEl.classList.remove('is-disabled');
        } else {
          phoneText.textContent = 'No contact';
          callEl.href = '#';
          callEl.classList.add('is-disabled');
        }
      }
      if (igEl) {
        const validIg = /^https:\/\/(www\.)?instagram\.com\/[^\s]+$/i.test(String(igUrl || '').trim());
        if (validIg) {
          igEl.href = igUrl.trim();
          igEl.classList.remove('is-disabled');
          igEl.title = 'Open Instagram profile';
        } else {
          igEl.href = '#';
          igEl.classList.add('is-disabled');
          igEl.title = 'No Instagram link';
        }
      }
    }

    function openProfileEditor(playerId, skipSave = false) {
      const prof = getPlayerProfile(playerId);
      if (!prof) return;
      editingPlayerId = playerId;
      if (!skipSave) saveUiView({ page: 'studio', tab: 'profiles', profileId: playerId });
      document.getElementById('profiles-list-view').style.display = 'none';
      document.getElementById('profile-editor').classList.add('is-visible');

      document.getElementById('prof-full-name').value = prof.fullName || '';
      document.getElementById('prof-short-name').value = prof.name || '';
      const photoBanner = document.getElementById('prof-photo-banner');
      const heroImg = document.getElementById('prof-hero-photo');
      const heroName = document.getElementById('prof-hero-name');
      const pUrl = getPlayerPhoto(playerId);
      if (photoBanner && heroImg) {
        photoBanner.classList.toggle('has-photo', !!pUrl);
        if (pUrl) {
          heroImg.src = pUrl;
          heroImg.alt = prof.fullName || prof.name || '';
          if (heroName) heroName.textContent = prof.fullName || prof.name || '';
        } else {
          heroImg.removeAttribute('src');
        }
      }
      document.getElementById('prof-primary-pos').value = prof.pos || 'MID';
      document.getElementById('prof-specific-role').value = prof.specificRole || (prof.pos === 'GK' ? 'GK' : 'CM');
      document.getElementById('prof-secondary-pos').value = prof.secondaryPos || '';
      document.getElementById('prof-jersey-num').value = prof.jerseyNumber ?? '';
      document.getElementById('prof-foot').value = prof.preferredFoot || 'Right';
      document.getElementById('prof-availability').value = prof.availability || 'FIT';
      document.getElementById('prof-sheet-positions').value = prof.sheetPositions || '';
      updateProfileExternalLinks(prof.contact, prof.instagramUrl);
      STAT_KEYS.forEach((k) => {
        document.getElementById(`prof-${k}`).value = prof[k] ?? 70;
      });
      document.getElementById('prof-notes').value = prof.notes || '';
      const metaEl = document.getElementById('prof-updated-meta');
      if (prof.updatedBy) {
        const rel = formatRelativeTime(prof.updatedAt);
        metaEl.textContent = `Last updated by ${prof.updatedBy}${rel ? ` \u2022 ${rel}` : ''}`;
      } else {
        metaEl.textContent = 'Default squad profile — click Save to store updates in database';
      }
      updateProfileEditorLiveMetrics();
    }

    function closeProfileEditor() {
      editingPlayerId = null;
      saveUiView({ profileId: null });
      document.getElementById('profile-editor').classList.remove('is-visible');
      document.getElementById('profiles-list-view').style.display = 'flex';
      renderProfilesList();
    }

    function renderProfilesList() {
      const listEl = document.getElementById('profiles-list');
      const countEl = document.getElementById('profiles-count');
      if (!listEl || !countEl) return;

      const allIds = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES].map((p) => p.id);
      const profiles = allIds
        .map((id) => getPlayerProfile(id))
        .filter(Boolean)
        .filter((p) => profilePosFilter === 'ALL' || p.pos === profilePosFilter)
        .sort((a, b) => (POS_GROUP_ORDER[a.pos] ?? 9) - (POS_GROUP_ORDER[b.pos] ?? 9) || a.fullName.localeCompare(b.fullName));

      countEl.textContent = `${profiles.length} Profile${profiles.length === 1 ? '' : 's'}`;
      listEl.innerHTML = '';

      profiles.forEach((prof) => {
        const li = document.createElement('li');
        li.className = 'profile-card';
        const left = document.createElement('div');
        left.className = 'roster-left';

        const badge = document.createElement('span');
        badge.className = `role-badge ${prof.pos.toLowerCase()}`;
        badge.textContent = prof.pos;

        const main = document.createElement('div');
        main.className = 'profile-card-main';

        const nameRow = document.createElement('div');
        nameRow.className = 'profile-card-name-row';
        const pPhotoUrl = getPlayerPhoto(prof.id);
        if (pPhotoUrl) {
          const av = document.createElement('img');
          av.className = 'player-avatar-mini';
          av.src = pPhotoUrl;
          av.alt = prof.name;
          left.appendChild(av);
        }
        if (prof.jerseyNumber) {
          const jnum = document.createElement('span');
          jnum.className = 'jersey-mini';
          jnum.textContent = `#${prof.jerseyNumber}`;
          nameRow.appendChild(jnum);
        }
        const nameSpan = document.createElement('span');
        nameSpan.className = 'roster-name';
        nameSpan.textContent = prof.fullName;
        nameRow.appendChild(nameSpan);

        const avail = (prof.availability || 'FIT').toUpperCase();
        const availPill = document.createElement('span');
        availPill.className = `avail-pill ${avail}`;
        availPill.textContent = avail;
        nameRow.appendChild(availPill);

        const sub = document.createElement('span');
        const pitchInfo = findPlayerPitchStatus(prof.id);
        if (pitchInfo.starter) {
          const fit = computeRoleFit(prof, pitchInfo.slotRole);
          sub.className = `profile-card-sub ${fit.cls}`;
          sub.textContent = `Pitch: ${pitchInfo.slotRole} \u2022 ${fit.label}`;
        } else {
          sub.className = 'profile-card-sub';
          const contactExtra = prof.contact ? ` \u2022 ${prof.contact}` : '';
          sub.textContent = `Bench${contactExtra}`;
        }

        main.appendChild(nameRow);
        main.appendChild(sub);
        left.appendChild(badge);
        left.appendChild(main);

        const ovr = document.createElement('span');
        ovr.className = 'ovr-badge';
        ovr.textContent = computeOverall(prof);
        ovr.title = 'Calculated overall rating';

        li.appendChild(left);
        li.appendChild(ovr);
        li.addEventListener('click', () => openProfileEditor(prof.id));
        listEl.appendChild(li);
      });
    }

    async function saveProfileToDatabase(e) {
      e.preventDefault();
      if (!editingPlayerId) return;
      const numRaw = document.getElementById('prof-jersey-num').value.trim();
      const payload = {
        fullName: document.getElementById('prof-full-name').value.trim(),
        name: document.getElementById('prof-short-name').value.trim(),
        pos: document.getElementById('prof-primary-pos').value,
        specificRole: document.getElementById('prof-specific-role').value,
        secondaryPos: document.getElementById('prof-secondary-pos').value.trim(),
        jerseyNumber: numRaw ? Number(numRaw) : null,
        preferredFoot: document.getElementById('prof-foot').value,
        pace: Number(document.getElementById('prof-pace').value),
        shooting: Number(document.getElementById('prof-shooting').value),
        passing: Number(document.getElementById('prof-passing').value),
        dribbling: Number(document.getElementById('prof-dribbling').value),
        defending: Number(document.getElementById('prof-defending').value),
        stamina: Number(document.getElementById('prof-stamina').value),
        availability: document.getElementById('prof-availability').value,
        notes: document.getElementById('prof-notes').value.trim(),
      };

      const btn = document.getElementById('prof-save-btn');
      btn.disabled = true;
      const prevAvail = String(playerProfiles[editingPlayerId]?.availability || 'FIT').toUpperCase();
      const nextAvail = String(payload.availability || 'FIT').toUpperCase();
      try {
        if (authState.usingServer && authState.user) {
          const pushHdr = typeof getOwnPushEndpoint === 'function' ? getOwnPushEndpoint() : '';
          const res = await fetch(`/api/players/${encodeURIComponent(editingPlayerId)}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(pushHdr ? { 'X-Push-Endpoint': pushHdr } : {}),
            },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Could not save player profile.');
          playerProfiles[editingPlayerId] = data.player;
          const actor = (authState.user && authState.user.displayName) || 'A coach';
          const dispName = data.player?.fullName || payload.fullName || payload.name;
          rtBroadcast('players', {
            playerId: editingPlayerId,
            clientId: CLIENT_ID,
            title: prevAvail !== nextAvail ? `${dispName} is now ${nextAvail}` : `${dispName} Profile Updated`,
            body: prevAvail !== nextAvail
              ? `${actor} changed ${dispName} from ${prevAvail} to ${nextAvail}.`
              : `${actor} updated ${dispName}'s profile (${payload.specificRole || payload.pos}).`,
          });
        } else {
          playerProfiles[editingPlayerId] = { id: editingPlayerId, ...payload };
        }
        applyPlayerNameSync();
        renderPitch();
        renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
        renderProfilesList();
        updateProfileEditorLiveMetrics();
        await fetchEditLog();
        const metaEl = document.getElementById('prof-updated-meta');
        const savedBy = (playerProfiles[editingPlayerId] && playerProfiles[editingPlayerId].updatedBy) || (authState.user && authState.user.displayName);
        if (savedBy) metaEl.textContent = `Saved by ${savedBy} \u2022 just now`;
        showToast(`Saved ${payload.name}'s profile (${payload.specificRole || payload.pos}) to database`);
      } catch (err) {
        showToast(err.message || 'Failed to save player profile');
      } finally {
        btn.disabled = false;
      }
    }

    function createProfileEditIconBtn(playerId, fullName) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'profile-edit-btn';
      btn.title = `Edit ${fullName}'s profile`;
      btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openProfileTabAndEdit(playerId);
      });
      return btn;
    }

    function renderSquadLists() {
      const f = getFormation();
      const query = document.getElementById('squad-search').value.trim().toLowerCase();

      const startersEl = document.getElementById('starters-list');
      startersEl.innerHTML = '';
      let starterCount = 0;
      DEFAULT_STARTING_XI.forEach((slot) => {
        const p = state.startingSlots[slot.id];
        const prof = getPlayerProfile(p.id);
        const role = getEffectiveRole(slot.id);
        const line = getLineFromRole(role);
        const natPos = getPlayerPos(p);
        const natLine = natPos.toLowerCase();
        if (squadPosFilter !== 'ALL' && natPos !== squadPosFilter) return;
        const hay = `${p.fullName} ${role} ${(prof && prof.specificRole) || ''} ${POS_KEYWORDS[natPos] || ''}`.toLowerCase();
        if (query && !hay.includes(query)) return;
        starterCount++;

        const li = document.createElement('li');
        li.className = `roster-item${selectedSlotId === slot.id ? ' is-selected' : ''}`;
        const left = document.createElement('div');
        left.className = 'roster-left';

        const badge = document.createElement('span');
        badge.className = `role-badge ${line}`;
        badge.textContent = role;

        left.appendChild(badge);
        const sPhotoUrl = getPlayerPhoto(p.id);
        if (sPhotoUrl) {
          const av = document.createElement('img');
          av.className = 'player-avatar-mini';
          av.style.width = '24px';
          av.style.height = '24px';
          av.src = sPhotoUrl;
          av.alt = p.name;
          left.appendChild(av);
        }
        if (prof && prof.jerseyNumber) {
          const jnum = document.createElement('span');
          jnum.className = 'jersey-mini';
          jnum.textContent = `#${prof.jerseyNumber}`;
          left.appendChild(jnum);
        }

        const nameSpan = document.createElement('span');
        nameSpan.className = 'roster-name';
        nameSpan.textContent = p.fullName;
        left.appendChild(nameSpan);

        if (prof && prof.availability && prof.availability !== 'FIT') {
          const inj = document.createElement('span');
          inj.className = `avail-pill ${prof.availability}`;
          inj.textContent = prof.availability === 'INJURED' ? 'INJ' : prof.availability;
          left.appendChild(inj);
        }

        const posPill = document.createElement('span');
        posPill.className = `pos-pill ${natLine}`;
        posPill.textContent = natPos;
        posPill.title = `Natural position: ${natPos}`;
        if (natLine !== line) left.appendChild(posPill);

        const actions = document.createElement('div');
        actions.className = 'roster-actions';
        actions.appendChild(createProfileEditIconBtn(p.id, p.fullName));

        const capBtn = document.createElement('button');
        capBtn.type = 'button';
        capBtn.className = `captain-toggle${state.captainSlotId === slot.id ? ' is-captain' : ''}`;
        capBtn.title = 'Assign Captain';
        capBtn.textContent = 'C';
        capBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          pushHistory();
          state.captainSlotId = slot.id;
          renderPitch();
          renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
          saveToStorage(false, `Named ${p.name} as Captain`);
          showToast(`${p.name} named Captain`);
        });
        actions.appendChild(capBtn);

        li.appendChild(left);
        li.appendChild(actions);
        li.addEventListener('click', () => handleStarterClick(slot.id));
        startersEl.appendChild(li);
      });
      const startersCountEl = document.getElementById('starters-count');
      if (startersCountEl) startersCountEl.textContent = `${starterCount} Player${starterCount === 1 ? '' : 's'}`;

      const benchEl = document.getElementById('bench-list');
      benchEl.innerHTML = '';
      const sortedBench = state.substitutes
        .map((sub, idx) => ({ sub, idx }))
        .sort((a, b) => (POS_GROUP_ORDER[getPlayerPos(a.sub)] ?? 9) - (POS_GROUP_ORDER[getPlayerPos(b.sub)] ?? 9));

      let benchCount = 0;
      sortedBench.forEach(({ sub, idx }) => {
        const prof = getPlayerProfile(sub.id);
        const natPos = getPlayerPos(sub);
        const natLine = natPos.toLowerCase();
        if (squadPosFilter !== 'ALL' && natPos !== squadPosFilter) return;
        const hay = `${sub.fullName} ${(prof && prof.specificRole) || ''} sub ${idx + 1} ${POS_KEYWORDS[natPos] || ''}`.toLowerCase();
        if (query && !hay.includes(query)) return;
        benchCount++;

        const li = document.createElement('li');
        li.className = `roster-item${selectedSubIdx === idx ? ' is-selected' : ''}`;

        const left = document.createElement('div');
        left.className = 'roster-left';

        const badge = document.createElement('span');
        badge.className = `role-badge ${natLine}`;
        badge.textContent = natPos;

        left.appendChild(badge);
        const bPhotoUrl = getPlayerPhoto(sub.id);
        if (bPhotoUrl) {
          const av = document.createElement('img');
          av.className = 'player-avatar-mini';
          av.style.width = '24px';
          av.style.height = '24px';
          av.src = bPhotoUrl;
          av.alt = sub.name;
          left.appendChild(av);
        }
        if (prof && prof.jerseyNumber) {
          const jnum = document.createElement('span');
          jnum.className = 'jersey-mini';
          jnum.textContent = `#${prof.jerseyNumber}`;
          left.appendChild(jnum);
        }

        const nameSpan = document.createElement('span');
        nameSpan.className = 'roster-name';
        nameSpan.textContent = sub.fullName;
        left.appendChild(nameSpan);

        if (prof && prof.availability && prof.availability !== 'FIT') {
          const inj = document.createElement('span');
          inj.className = `avail-pill ${prof.availability}`;
          inj.textContent = prof.availability === 'INJURED' ? 'INJ' : prof.availability;
          left.appendChild(inj);
        }

        const actions = document.createElement('div');
        actions.className = 'roster-actions';
        actions.appendChild(createProfileEditIconBtn(sub.id, sub.fullName));

        const swapTag = document.createElement('span');
        swapTag.style.cssText = 'font-size:10px;color:var(--text-muted);font-weight:700;';
        swapTag.textContent = 'SWAP';
        actions.appendChild(swapTag);

        li.appendChild(left);
        li.appendChild(actions);
        li.addEventListener('click', () => handleBenchClick(idx));
        benchEl.appendChild(li);
      });
      const benchCountEl = document.getElementById('bench-count');
      if (benchCountEl) benchCountEl.textContent = `${benchCount} Player${benchCount === 1 ? '' : 's'}`;
    }

    function updateSelectionUI() {
      const hasAny = selectedSlotId !== null || selectedSubIdx !== null;
      const banner = document.getElementById('selection-banner');
      const text = document.getElementById('selection-text');

      banner.classList.toggle('is-visible', hasAny);
      if (selectedSlotId !== null) {
        const p = state.startingSlots[selectedSlotId];
        text.textContent = `Selected ${p.fullName} — tap another player or substitute to swap.`;
      } else if (selectedSubIdx !== null) {
        const s = state.substitutes[selectedSubIdx];
        text.textContent = `Selected ${s.fullName} — tap any starter on the pitch to sub in.`;
      }

      DEFAULT_STARTING_XI.forEach((slot) => {
        const el = tokenEls[slot.id];
        if (!el) return;
        const isSel = slot.id === selectedSlotId;
        el.classList.toggle('is-selected', isSel);
        el.classList.toggle('is-swap-target', hasAny && !isSel);
      });

      renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
    }

    function handleStarterClick(slotId) {
      const target = state.startingSlots[slotId];
      if (!target) return;

      // Sub in selected bench player
      if (selectedSubIdx !== null) {
        pushHistory();
        const incoming = state.substitutes[selectedSubIdx];
        state.startingSlots[slotId] = incoming;
        state.substitutes[selectedSubIdx] = target;
        selectedSubIdx = null;
        selectedSlotId = null;
        renderPitch();
        saveToStorage(false, `Subbed ${incoming.name} on for ${target.name}`);
        showToast(`Substitution: ${incoming.name} on for ${target.name}`);
        return;
      }

      // Deselect same starter
      if (selectedSlotId === slotId) {
        selectedSlotId = null;
        updateSelectionUI();
        return;
      }

      // Swap two starters
      if (selectedSlotId !== null) {
        pushHistory();
        const first = state.startingSlots[selectedSlotId];
        state.startingSlots[selectedSlotId] = target;
        state.startingSlots[slotId] = first;
        selectedSlotId = null;
        renderPitch();
        saveToStorage(false, `Swapped ${first.name} \u2194 ${target.name}`);
        showToast(`Swapped ${first.name} \u2194 ${target.name}`);
        return;
      }

      selectedSlotId = slotId;
      updateSelectionUI();
    }

    function handleBenchClick(idx) {
      if (selectedSlotId !== null) {
        pushHistory();
        const outgoing = state.startingSlots[selectedSlotId];
        const incoming = state.substitutes[idx];
        state.startingSlots[selectedSlotId] = incoming;
        state.substitutes[idx] = outgoing;
        selectedSlotId = null;
        selectedSubIdx = null;
        renderPitch();
        saveToStorage(false, `Subbed ${incoming.name} on for ${outgoing.name}`);
        showToast(`Substitution: ${incoming.name} on for ${outgoing.name}`);
        return;
      }

      selectedSubIdx = selectedSubIdx === idx ? null : idx;
      updateSelectionUI();
    }

