    /* =========================================================================
       MSL 2025 / MSL 2026 SEASON ARCHIVE
    ========================================================================= */
    const UI_VIEW_KEY = 'bf_ui_view_v1';

    function loadSavedUiView() {
      try {
        const raw = localStorage.getItem(UI_VIEW_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return (parsed && typeof parsed === 'object') ? parsed : {};
      } catch (e) {
        return {};
      }
    }

    function saveUiView(patch = {}) {
      try {
        const prev = loadSavedUiView();
        localStorage.setItem(UI_VIEW_KEY, JSON.stringify({ ...prev, ...patch }));
      } catch (e) { /* ignore storage quota */ }
    }

    function switchPanelTabByName(tabName) {
      const valid = ['tactics', 'squad', 'log'];
      const key = valid.includes(tabName) ? tabName : 'tactics';
      document.querySelectorAll('.panel-tab').forEach((t) => t.classList.toggle('is-active', t.dataset.tab === key));
      document.querySelectorAll('.panel-body').forEach((b) => b.classList.toggle('is-active', b.id === `tab-${key}`));
      if (key === 'log') fetchEditLog();
    }

    function restoreUiView() {
      const v = loadSavedUiView();
      const targetPage = v.page && v.page !== 'studio' ? v.page : 'studio';
      switchPage(targetPage, true);
      if (isAdminUser() && v.tab) {
        switchPanelTabByName(v.tab);
      }
      if (isAdminUser() && (v.page === 'studio' || !v.page)) {
        if (v.tab === 'profiles' && v.profileId) {
          openProfileEditor(v.profileId, true);
        }
      }
      if (activePage === 'practice' && v.practiceSlideId && typeof openPracticeSlideById === 'function') {
        openPracticeSlideById(v.practiceSlideId, true);
      }
      if (typeof v.scrollY === 'number' && v.scrollY > 0) {
        setTimeout(() => { window.scrollTo(0, v.scrollY); }, 80);
      }
    }

    function switchPage(page, skipSave = false) {
      activePage = (page === '2025' || page === '2026' || page === 'fixtures' || page === 'attendance' || page === 'practice' || page === 'calendar' || page === 'managers' || page === 'teams' || page === 'matchday') ? page : 'studio';
      if (authState.user && !isAdminUser() && !VIEWER_ALLOWED_PAGES.has(activePage)) {
        activePage = 'fixtures';
      }
      if (!skipSave) saveUiView({ page: activePage, scrollY: 0 });
      document.body.classList.toggle('page-archive', activePage === '2025' || activePage === '2026');
      document.body.classList.toggle('archive-2025', activePage === '2025');
      document.body.classList.toggle('archive-2026', activePage === '2026');
      document.body.classList.toggle('page-fixtures', activePage === 'fixtures');
      document.body.classList.toggle('page-attendance', activePage === 'attendance');
      document.body.classList.toggle('page-practice', activePage === 'practice');
      document.body.classList.toggle('page-calendar', activePage === 'calendar');
      document.body.classList.toggle('page-managers', activePage === 'managers');
      document.body.classList.toggle('page-teams', activePage === 'teams');
      document.body.classList.toggle('page-matchday', activePage === 'matchday');
      document.querySelectorAll('.page-nav-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.page === activePage);
      });
      if (activePage === 'studio') {
        const f = getFormation();
        document.getElementById('header-category').textContent = CATEGORIES.find((c) => c.key === f.category)?.label || f.category;
        document.getElementById('header-formation').textContent = f.name;
        renderCoachesView();
        requestAnimationFrame(() => resizeCanvas());
      } else if (activePage === 'fixtures') {
        document.getElementById('header-category').textContent = 'MSL 2027 Draw';
        document.getElementById('header-formation').textContent = 'Groups & Fixtures';
        if (typeof renderFixtures2027 === 'function') renderFixtures2027();
      } else if (activePage === 'attendance') {
        document.getElementById('header-category').textContent = 'Squad Roll Call';
        document.getElementById('header-formation').textContent = 'Attendance';
        if (typeof renderAttendance === 'function') renderAttendance();
      } else if (activePage === 'practice') {
        document.getElementById('header-category').textContent = 'Training Deck';
        document.getElementById('header-formation').textContent = 'Practice Sessions';
        if (typeof renderPracticeSessions === 'function') renderPracticeSessions();
      } else if (activePage === 'calendar') {
        document.getElementById('header-category').textContent = 'Team Schedule';
        document.getElementById('header-formation').textContent = 'Calendar';
        if (typeof renderCalendar === 'function') renderCalendar();
      } else if (activePage === 'managers') {
        document.getElementById('header-category').textContent = 'Current Season';
        document.getElementById('header-formation').textContent = 'MSL 2027';
        if (typeof renderProfilesList === 'function') renderProfilesList();
        if (typeof renderCoachesView === 'function') renderCoachesView();
      } else if (activePage === 'teams') {
        document.getElementById('header-category').textContent = 'MSL 2027 Rivals';
        document.getElementById('header-formation').textContent = 'Teams & Scouting';
        if (typeof ensureAllRivalOpponents === 'function') ensureAllRivalOpponents();
        if (typeof renderOpponentBoard === 'function') renderOpponentBoard();
        requestAnimationFrame(() => { if (typeof resizeOppCanvas === 'function') resizeOppCanvas(); });
      } else if (activePage === 'matchday') {
        document.getElementById('header-category').textContent = 'Live Tracker';
        document.getElementById('header-formation').textContent = 'Matchday Center';
        if (typeof populateMatchdayPlayers === 'function') populateMatchdayPlayers();
        if (typeof renderMatchday === 'function') renderMatchday();
      } else {
        document.getElementById('header-category').textContent = 'Club Archive';
        document.getElementById('header-formation').textContent = `MSL ${activePage}`;
        renderArchiveView();
      }
    }

    function getCoachInitials(name) {
      const parts = String(name || 'C').trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      return (parts[0] || 'C').slice(0, 2).toUpperCase();
    }

    const COACH_PHOTOS = {
      'coach-raunak':    'players-photos/coach-raunak.jpg',
      'coach-auvik':     'players-photos/coach-auvik.jpg',
      'coach-tapobrata': 'players-photos/coach-tapobrata.jpg',
      'coach-dhiman':    'players-photos/coach-dhiman.jpg',
      'coach-aftab':     'players-photos/coach-aftab.jpg',
    };

    function getCoachPhoto(coachId) {
      return COACH_PHOTOS[coachId] || '';
    }

    function renderCoachesView() {
      const grid = document.getElementById('coach-grid');
      const countPill = document.getElementById('coaches-count-pill');
      if (countPill) countPill.textContent = `${coachesList.length} Coach${coachesList.length === 1 ? '' : 'es'}`;
      if (!grid) return;
      grid.innerHTML = '';

      coachesList.forEach((coach) => {
        const card = document.createElement('div');
        card.className = 'coach-card';

        const top = document.createElement('div');
        top.className = 'coach-card-top';

        const avatar = document.createElement('div');
        avatar.className = 'coach-avatar';
        const cPhotoUrl = getCoachPhoto(coach.id);
        if (cPhotoUrl) {
          const img = document.createElement('img');
          img.src = cPhotoUrl;
          img.alt = coach.name;
          avatar.appendChild(img);
        } else {
          avatar.textContent = getCoachInitials(coach.name);
        }

        const info = document.createElement('div');
        info.className = 'coach-info';
        const nameEl = document.createElement('div');
        nameEl.className = 'coach-name';
        nameEl.textContent = coach.name;
        const roleEl = document.createElement('span');
        roleEl.className = 'coach-role-pill';
        roleEl.textContent = coach.role || 'Coach';
        info.appendChild(nameEl);
        info.appendChild(roleEl);

        top.appendChild(avatar);
        top.appendChild(info);
        card.appendChild(top);

        if (coach.notes) {
          const notesEl = document.createElement('div');
          notesEl.className = 'coach-notes';
          notesEl.textContent = coach.notes;
          card.appendChild(notesEl);
        }

        grid.appendChild(card);
      });
    }

    function loadArchiveFromLocal() {
      try {
        const raw = localStorage.getItem(ARCHIVE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        ['2025', '2026'].forEach((yr) => {
          if (parsed[yr]) archiveData[yr] = { ...archiveData[yr], ...parsed[yr], season: yr };
        });
      } catch (e) { /* ignore */ }
    }

    function saveArchiveToLocal() {
      try {
        localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(archiveData));
      } catch (e) { /* ignore quota errors */ }
    }

    async function fetchArchive() {
      if (!authState.usingServer || !authState.user) {
        loadArchiveFromLocal();
        if (activePage !== 'studio') renderArchiveView();
        return;
      }
      try {
        const res = await fetch('/api/archive', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const seasons = data && data.seasons;
        if (seasons) {
          ['2025', '2026'].forEach((yr) => {
            if (seasons[yr]) archiveData[yr] = { ...archiveData[yr], ...seasons[yr], season: yr };
          });
        }
        if (activePage !== 'studio') renderArchiveView();
      } catch (e) { /* ignore transient failures */ }
    }

    async function saveArchiveSeason(yr, actionText) {
      const s = archiveData[yr];
      if (!s) return;
      if (!authState.usingServer || !authState.user) {
        saveArchiveToLocal();
        renderArchiveView();
        return;
      }
      if (!isAdminUser()) return;
      try {
        const res = await fetch(`/api/archive/${encodeURIComponent(yr)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            summary: s.summary || '',
            photos: s.photos || [],
            matches: s.matches || [],
            players: s.players || [],
            action: actionText || `Updated MSL ${yr} archive`,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save season archive');
        if (data.season) archiveData[yr] = { ...archiveData[yr], ...data.season };
        renderArchiveView();
        fetchEditLog();
      } catch (err) {
        showToast(err.message || 'Could not save season archive');
      }
    }

    function compressImageFile(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image file'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Invalid image file'));
          img.onload = () => {
            const maxDim = 1200;
            let w = img.naturalWidth;
            let h = img.naturalHeight;
            if (w > maxDim || h > maxDim) {
              const scale = maxDim / Math.max(w, h);
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL('image/jpeg', 0.8));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    function renderArchiveView() {
      const yr = activePage === '2026' ? '2026' : '2025';
      const s = archiveData[yr];
      document.getElementById('archive-season-title').textContent = `MSL ${yr}`;
      document.getElementById('archive-summary-input').value = s.summary || '';

      // Stats
      const matches = s.matches || [];
      let w = 0, d = 0, l = 0, gf = 0, ga = 0;
      matches.forEach((m) => {
        const bf = Number(m.bfScore) || 0;
        const opp = Number(m.oppScore) || 0;
        gf += bf; ga += opp;
        if (bf > opp) w++;
        else if (bf < opp) l++;
        else d++;
      });
      const gd = gf - ga;
      document.getElementById('stat-p').textContent = matches.length;
      document.getElementById('stat-w').textContent = w;
      document.getElementById('stat-d').textContent = d;
      document.getElementById('stat-l').textContent = l;
      document.getElementById('stat-gf').textContent = gf;
      document.getElementById('stat-ga').textContent = ga;
      document.getElementById('stat-gd').textContent = gd > 0 ? `+${gd}` : `${gd}`;

      // Photos
      const photos = s.photos || [];
      document.getElementById('archive-photos-count').textContent = `${photos.length} Photo${photos.length === 1 ? '' : 's'}`;
      const grid = document.getElementById('archive-photo-grid');
      grid.innerHTML = '';
      if (photos.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'archive-empty';
        empty.textContent = `No MSL ${yr} photos yet. Click "+ Add Photos" to upload matchday and team memories.`;
        grid.appendChild(empty);
      } else {
        photos.forEach((ph, idx) => {
          const tile = document.createElement('div');
          tile.className = 'photo-tile';
          const img = document.createElement('img');
          img.src = ph.dataUrl;
          img.alt = ph.caption || `MSL ${yr} photo`;
          tile.appendChild(img);

          if (ph.caption) {
            const cap = document.createElement('div');
            cap.className = 'photo-caption';
            cap.textContent = ph.caption;
            tile.appendChild(cap);
          }

          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'photo-del-btn';
          del.title = 'Remove photo';
          del.textContent = '\u00d7';
          del.addEventListener('click', (e) => {
            e.stopPropagation();
            s.photos.splice(idx, 1);
            saveArchiveSeason(yr, `Removed photo from MSL ${yr}`);
            showToast(`Removed photo from MSL ${yr}`);
          });
          tile.appendChild(del);

          tile.addEventListener('click', () => {
            document.getElementById('lightbox-img').src = ph.dataUrl;
            document.getElementById('lightbox-caption').textContent = ph.caption || `Benzofury FC — MSL ${yr}`;
            document.getElementById('lightbox-overlay').classList.add('is-visible');
          });
          grid.appendChild(tile);
        });
      }

      // Matches
      document.getElementById('archive-matches-count').textContent = `${matches.length} Match${matches.length === 1 ? '' : 'es'}`;
      const mList = document.getElementById('archive-match-list');
      mList.innerHTML = '';
      if (matches.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'archive-empty';
        empty.textContent = `No MSL ${yr} scorelines recorded yet. Add your first match above!`;
        mList.appendChild(empty);
      } else {
        matches.forEach((m, idx) => {
          const bf = Number(m.bfScore) || 0;
          const opp = Number(m.oppScore) || 0;
          const resCode = bf > opp ? 'W' : bf < opp ? 'L' : 'D';
          const resCls = resCode === 'W' ? 'is-win' : resCode === 'L' ? 'is-loss' : 'is-draw';

          const li = document.createElement('li');
          li.className = `match-card ${resCls}`;

          const meta = document.createElement('div');
          meta.className = 'match-top-meta';
          const metaLeft = document.createElement('span');
          const parts = [m.round, m.date].filter(Boolean);
          metaLeft.textContent = parts.length ? parts.join(' \u2022 ') : `MSL ${yr}`;
          const metaRight = document.createElement('div');
          metaRight.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
          const resTag = document.createElement('span');
          resTag.className = `match-result-tag ${resCode}`;
          resTag.textContent = resCode === 'W' ? 'WIN' : resCode === 'L' ? 'LOSS' : 'DRAW';
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'profile-edit-btn';
          delBtn.title = 'Delete match';
          delBtn.textContent = '\u00d7';
          delBtn.addEventListener('click', () => {
            s.matches.splice(idx, 1);
            saveArchiveSeason(yr, `Deleted MSL ${yr} match vs ${m.opponent}`);
            showToast(`Removed match vs ${m.opponent}`);
          });
          metaRight.appendChild(resTag);
          metaRight.appendChild(delBtn);
          meta.appendChild(metaLeft);
          meta.appendChild(metaRight);

          const scoreRow = document.createElement('div');
          scoreRow.className = 'match-score-row';
          const home = document.createElement('span');
          home.className = 'match-team home';
          home.textContent = 'Benzofury FC';
          const pill = document.createElement('span');
          pill.className = 'match-score-pill';
          pill.textContent = `${bf} - ${opp}`;
          const away = document.createElement('span');
          away.className = 'match-team away';
          away.textContent = m.opponent;
          scoreRow.appendChild(home);
          scoreRow.appendChild(pill);
          scoreRow.appendChild(away);

          li.appendChild(meta);
          li.appendChild(scoreRow);
          if (m.scorers) {
            const sc = document.createElement('div');
            sc.className = 'match-scorers';
            sc.textContent = `Scorers / Notes: ${m.scorers}`;
            li.appendChild(sc);
          }
          mList.appendChild(li);
        });
      }

      // Past Players
      const players = (s.players || []).slice().sort(
        (a, b) => (POS_GROUP_ORDER[a.pos] ?? 9) - (POS_GROUP_ORDER[b.pos] ?? 9) || (a.name || '').localeCompare(b.name || '')
      );
      document.getElementById('archive-players-count').textContent = `${players.length} Player${players.length === 1 ? '' : 's'}`;
      const pList = document.getElementById('archive-player-list');
      pList.innerHTML = '';
      if (players.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'archive-empty';
        empty.textContent = `No MSL ${yr} players added yet. Add past names above or click "Import 2027 XI+Bench".`;
        pList.appendChild(empty);
      } else {
        players.forEach((pl) => {
          const li = document.createElement('li');
          li.className = 'roster-item';
          const left = document.createElement('div');
          left.className = 'roster-left';

          const badge = document.createElement('span');
          badge.className = `role-badge ${(pl.pos || 'MID').toLowerCase()}`;
          badge.textContent = pl.pos || 'MID';
          left.appendChild(badge);

          if (pl.jerseyNumber) {
            const num = document.createElement('span');
            num.className = 'jersey-mini';
            num.textContent = `#${pl.jerseyNumber}`;
            left.appendChild(num);
          }

          const main = document.createElement('div');
          main.style.cssText = 'display:flex;flex-direction:column;min-width:0;';
          const nm = document.createElement('span');
          nm.className = 'roster-name';
          nm.textContent = pl.name;
          main.appendChild(nm);
          if (pl.note) {
            const nt = document.createElement('span');
            nt.style.cssText = 'font-size:10px;color:var(--text-muted);font-weight:600;';
            nt.textContent = pl.note;
            main.appendChild(nt);
          }
          left.appendChild(main);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'profile-edit-btn';
          delBtn.title = `Remove ${pl.name}`;
          delBtn.textContent = '\u00d7';
          delBtn.addEventListener('click', () => {
            s.players = s.players.filter((item) => item.id !== pl.id);
            saveArchiveSeason(yr, `Removed ${pl.name} from MSL ${yr} squad`);
            showToast(`Removed ${pl.name}`);
          });

          li.appendChild(left);
          li.appendChild(delBtn);
          pList.appendChild(li);
        });
      }

      const metaEl = document.getElementById('archive-updated-meta');
      if (s.updatedBy) {
        const rel = formatRelativeTime(s.updatedAt);
        metaEl.textContent = `MSL ${yr} archive last updated by ${s.updatedBy}${rel ? ` \u2022 ${rel}` : ''}`;
      } else {
        metaEl.textContent = `MSL ${yr} archive is ready for your photos, scorelines, and past players.`;
      }
    }

    function bindArchiveEvents() {
      document.querySelectorAll('.page-nav-btn').forEach((btn) => {
        btn.addEventListener('click', () => switchPage(btn.dataset.page));
      });

      document.getElementById('archive-summary-save').addEventListener('click', () => {
        const yr = activePage === '2026' ? '2026' : '2025';
        archiveData[yr].summary = document.getElementById('archive-summary-input').value.trim();
        saveArchiveSeason(yr, `Updated MSL ${yr} summary`);
        showToast(`Saved MSL ${yr} summary`);
      });

      document.getElementById('archive-photo-btn').addEventListener('click', () => {
        document.getElementById('archive-photo-input').click();
      });

      document.getElementById('archive-photo-input').addEventListener('change', async (e) => {
        const yr = activePage === '2026' ? '2026' : '2025';
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        const caption = document.getElementById('archive-photo-caption').value.trim();
        showToast(`Compressing ${files.length} photo${files.length === 1 ? '' : 's'}...`);
        let added = 0;
        for (const file of files) {
          if (archiveData[yr].photos.length >= 40) break;
          try {
            const dataUrl = await compressImageFile(file);
            archiveData[yr].photos.unshift({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              caption,
              dataUrl,
              addedBy: (authState.user && authState.user.displayName) || '',
              addedAt: new Date().toISOString(),
            });
            added++;
          } catch (err) { /* skip invalid image */ }
        }
        e.target.value = '';
        document.getElementById('archive-photo-caption').value = '';
        if (added > 0) {
          await saveArchiveSeason(yr, `Added ${added} photo${added === 1 ? '' : 's'} to MSL ${yr}`);
          showToast(`Added ${added} photo${added === 1 ? '' : 's'} to MSL ${yr}`);
        }
      });

      document.getElementById('archive-match-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const yr = activePage === '2026' ? '2026' : '2025';
        const opp = document.getElementById('m-opponent').value.trim();
        if (!opp) return;
        const bfScore = Math.max(0, Math.min(99, Number(document.getElementById('m-bf-score').value) || 0));
        const oppScore = Math.max(0, Math.min(99, Number(document.getElementById('m-opp-score').value) || 0));
        const round = document.getElementById('m-round').value.trim();
        const date = document.getElementById('m-date').value.trim();
        const scorers = document.getElementById('m-scorers').value.trim();

        archiveData[yr].matches.unshift({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          opponent: opp,
          bfScore,
          oppScore,
          round,
          date,
          scorers,
        });
        e.target.reset();
        document.getElementById('m-bf-score').value = '0';
        document.getElementById('m-opp-score').value = '0';
        await saveArchiveSeason(yr, `Added MSL ${yr} result: BF ${bfScore}-${oppScore} ${opp}`);
        showToast(`Saved scoreline: BF ${bfScore} - ${oppScore} ${opp}`);
      });

      document.getElementById('archive-player-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const yr = activePage === '2026' ? '2026' : '2025';
        const name = document.getElementById('ap-name').value.trim();
        if (!name) return;
        const pos = document.getElementById('ap-pos').value;
        const rawNum = document.getElementById('ap-num').value.trim();
        const jerseyNumber = rawNum ? Number(rawNum) : null;
        const note = document.getElementById('ap-note').value.trim();

        archiveData[yr].players.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name,
          pos,
          jerseyNumber,
          note,
        });
        e.target.reset();
        document.getElementById('ap-pos').value = 'MID';
        await saveArchiveSeason(yr, `Added ${name} (${pos}) to MSL ${yr} squad`);
        showToast(`Added ${name} to MSL ${yr}`);
      });

      document.getElementById('archive-copy-squad-btn').addEventListener('click', async () => {
        const yr = activePage === '2026' ? '2026' : '2025';
        const existingNames = new Set((archiveData[yr].players || []).map((p) => (p.name || '').toLowerCase()));
        let added = 0;
        [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES].forEach((base) => {
          const prof = getPlayerProfile(base.id) || base;
          if (!existingNames.has(prof.fullName.toLowerCase())) {
            archiveData[yr].players.push({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${added}`,
              name: prof.fullName,
              pos: prof.pos || 'MID',
              jerseyNumber: prof.jerseyNumber || null,
              note: '',
            });
            added++;
          }
        });
        if (added === 0) {
          showToast(`All 2027 players are already in MSL ${yr}`);
          return;
        }
        await saveArchiveSeason(yr, `Imported ${added} players into MSL ${yr} squad`);
        showToast(`Imported ${added} players into MSL ${yr}`);
      });

      document.getElementById('lightbox-close').addEventListener('click', () => {
        document.getElementById('lightbox-overlay').classList.remove('is-visible');
      });
      document.getElementById('lightbox-overlay').addEventListener('click', (e) => {
        if (e.target.id === 'lightbox-overlay') {
          document.getElementById('lightbox-overlay').classList.remove('is-visible');
        }
      });
    }

