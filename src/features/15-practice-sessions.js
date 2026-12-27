    // ================= PRACTICE SESSIONS SLIDE DECK =================
    const PS_TAGS = ['', 'Great', 'Improved', 'Focus', 'Fitness', 'Injury'];
    const psState = {
      sessions: [],
      activeId: null,     // saved session id or '__new__'
      editing: false,
      dirty: false,
      saving: false,
      search: '',
      draft: null,        // working copy when editing or creating a slide
      voice: {
        recognition: null,
        targetKey: null,  // 'general' or playerId
        baseText: '',
        finalText: '',
      },
    };

    function getPsSquadList() {
      return [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES]
        .sort((a, b) => (POS_GROUP_ORDER[getPlayerPos(a)] ?? 9) - (POS_GROUP_ORDER[getPlayerPos(b)] ?? 9) || a.fullName.localeCompare(b.fullName));
    }

    function getPsPlayerById(pid) {
      const base = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES].find((p) => p.id === pid);
      const prof = getPlayerProfile(pid);
      if (prof) return { id: pid, name: prof.name, fullName: prof.fullName, pos: prof.pos };
      if (base) return { id: pid, name: base.name, fullName: base.fullName, pos: getPlayerPos(base) };
      return { id: pid, name: pid, fullName: pid, pos: 'MID' };
    }

    function clonePsSession(s) {
      return {
        id: s.id || '__new__',
        title: s.title || '',
        sessionDate: s.sessionDate || '',
        focus: s.focus || '',
        generalNotes: s.generalNotes || '',
        playerNotes: Array.isArray(s.playerNotes) ? s.playerNotes.map((n) => ({
          playerId: n.playerId,
          tag: n.tag || '',
          note: n.note || '',
        })) : [],
        photos: Array.isArray(s.photos) ? s.photos.map((p) => ({
          id: p.id,
          url: p.url || '',
          dataUrl: p.dataUrl || '',
          caption: p.caption || '',
          uploadedBy: p.uploadedBy || '',
          uploadedAt: p.uploadedAt || '',
        })) : [],
        updatedBy: s.updatedBy || '',
        updatedAt: s.updatedAt || '',
        createdBy: s.createdBy || '',
        createdAt: s.createdAt || '',
      };
    }

    function formatPsDate(isoDate) {
      if (!isoDate) return '';
      const parts = isoDate.split('-');
      if (parts.length !== 3) return isoDate;
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (isNaN(d.getTime())) return isoDate;
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function getTodayIsoDate() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function stopPracticeVoice() {
      const rec = psState.voice.recognition;
      psState.voice.recognition = null;
      psState.voice.targetKey = null;
      if (rec) {
        try { rec.stop(); } catch (e) { /* ignore */ }
      }
      const banner = document.getElementById('ps-voice-banner');
      if (banner) banner.classList.remove('is-visible');
      document.querySelectorAll('.ps-mic-btn.is-listening').forEach((btn) => {
        btn.classList.remove('is-listening');
        btn.innerHTML = '&#127908; Voice';
      });
    }

    function togglePracticeVoiceInput(targetKey, textareaEl, btnEl) {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showToast('Voice input requires Chrome, Edge, or Safari.');
        return;
      }
      if (psState.voice.recognition && psState.voice.targetKey === targetKey) {
        stopPracticeVoice();
        return;
      }
      stopPracticeVoice();

      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = true;

      const existingVal = textareaEl.value.trim();
      psState.voice.recognition = rec;
      psState.voice.targetKey = targetKey;
      psState.voice.baseText = existingVal ? `${existingVal} ` : '';
      psState.voice.finalText = '';

      const banner = document.getElementById('ps-voice-banner');
      const bannerText = document.getElementById('ps-voice-banner-text');
      const label = targetKey === 'general' ? 'General Notes' : getPsPlayerById(targetKey).name;

      rec.onstart = () => {
        if (btnEl) {
          btnEl.classList.add('is-listening');
          btnEl.innerHTML = '&#9209; Stop';
        }
        if (bannerText) bannerText.textContent = `Listening for ${label}... speak clearly`;
        if (banner) banner.classList.add('is-visible');
      };

      rec.onresult = (e) => {
        let interim = '';
        let finalChunk = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const transcript = e.results[i][0].transcript;
          if (e.results[i].isFinal) finalChunk += transcript;
          else interim += transcript;
        }
        if (finalChunk) psState.voice.finalText += finalChunk;
        const combined = (psState.voice.baseText + psState.voice.finalText + interim).replace(/\s+/g, ' ').trimStart();
        textareaEl.value = combined;
        if (psState.draft) {
          if (targetKey === 'general') {
            psState.draft.generalNotes = combined;
          } else {
            const item = psState.draft.playerNotes.find((n) => n.playerId === targetKey);
            if (item) item.note = combined;
          }
          markPracticeDraftDirty();
        }
      };

      rec.onerror = (e) => {
        if (e.error !== 'aborted') {
          showToast(e.error === 'not-allowed' ? 'Microphone permission blocked.' : `Voice error: ${e.error}`);
        }
        stopPracticeVoice();
      };

      rec.onend = () => {
        if (psState.voice.recognition === rec) {
          stopPracticeVoice();
        }
      };

      try {
        rec.start();
      } catch (err) {
        showToast('Could not start microphone.');
        stopPracticeVoice();
      }
    }

    function markPracticeDraftDirty() {
      psState.dirty = true;
      const pill = document.getElementById('ps-status-pill');
      if (pill) {
        pill.className = 'ps-status-pill is-dirty';
        pill.textContent = 'Unsaved Changes';
      }
    }

    function updatePracticeStatsAndBadge() {
      const slidesCount = psState.sessions.length;
      const totalNotes = psState.sessions.reduce((acc, s) => acc + (Array.isArray(s.playerNotes) ? s.playerNotes.length : 0), 0);
      const totalPhotos = psState.sessions.reduce((acc, s) => acc + (Array.isArray(s.photos) ? s.photos.length : 0), 0);
      const elS = document.getElementById('ps-stat-slides');
      const elN = document.getElementById('ps-stat-notes');
      const elP = document.getElementById('ps-stat-photos');
      const elCount = document.getElementById('ps-count-pill');
      const navBadge = document.getElementById('nav-practice-badge');
      if (elS) elS.textContent = String(slidesCount);
      if (elN) elN.textContent = String(totalNotes);
      if (elP) elP.textContent = String(totalPhotos);
      if (elCount) elCount.textContent = `${slidesCount} Saved`;
      if (navBadge) navBadge.textContent = `${slidesCount} Slide${slidesCount === 1 ? '' : 's'}`;
      if (activePage === 'calendar' && typeof renderCalendar === 'function') renderCalendar();
    }

    async function fetchPracticeSessions({ preserveDraft = false } = {}) {
      if (!authState.user) return;
      try {
        const res = await fetch('/api/practice-sessions', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        psState.sessions = Array.isArray(data.sessions) ? data.sessions : [];
        updatePracticeStatsAndBadge();

        if (preserveDraft && psState.editing && psState.dirty) {
          // Keep user's active draft intact; only refresh deck strip and stats
          renderPracticeSlideStrip();
          return;
        }
        if (psState.activeId === '__new__' && psState.editing) {
          renderPracticeSlideStrip();
          return;
        }
        if (psState.activeId && psState.sessions.some((s) => s.id === psState.activeId)) {
          if (psState.editing) {
            const fresh = psState.sessions.find((s) => s.id === psState.activeId);
            psState.draft = clonePsSession(fresh);
          }
        } else {
          psState.activeId = psState.sessions.length > 0 ? psState.sessions[psState.sessions.length - 1].id : null;
          psState.editing = false;
          psState.dirty = false;
          psState.draft = null;
        }
        if (activePage === 'practice') renderPracticeSessions();
      } catch (e) {
        // ignore transient network failure
      }
    }

    function openPracticeSlideById(id, skipSave = false) {
      if (psState.editing && psState.dirty && psState.activeId !== id) {
        if (!window.confirm('You have unsaved changes on this slide. Discard them?')) return;
      }
      stopPracticeVoice();
      if (!psState.sessions.some((s) => s.id === id)) return;
      psState.activeId = id;
      psState.editing = false;
      psState.dirty = false;
      psState.draft = null;
      if (!skipSave) saveUiView({ practiceSlideId: id });
      renderPracticeSessions();
    }

    function startNewPracticeSlide() {
      if (!isAdminUser()) return;
      if (psState.editing && psState.dirty) {
        if (!window.confirm('You have unsaved changes on the current slide. Discard them and start a new slide?')) return;
      }
      stopPracticeVoice();
      const nextNum = psState.sessions.length + 1;
      psState.activeId = '__new__';
      psState.editing = true;
      psState.dirty = false;
      psState.draft = {
        id: '__new__',
        title: `Practice Session ${nextNum}`,
        sessionDate: getTodayIsoDate(),
        focus: '',
        generalNotes: '',
        playerNotes: [],
        photos: [],
      };
      renderPracticeSessions();
      setTimeout(() => document.getElementById('ps-title-input')?.focus(), 40);
    }

    function enterPracticeEditMode() {
      if (!isAdminUser()) return;
      const s = psState.sessions.find((x) => x.id === psState.activeId);
      if (!s) return;
      stopPracticeVoice();
      psState.draft = clonePsSession(s);
      psState.editing = true;
      psState.dirty = false;
      renderPracticeSessions();
    }

    function cancelPracticeEdit() {
      if (psState.dirty && !window.confirm('Discard your unsaved changes?')) return;
      stopPracticeVoice();
      if (psState.activeId === '__new__') {
        psState.activeId = psState.sessions.length > 0 ? psState.sessions[psState.sessions.length - 1].id : null;
      }
      psState.editing = false;
      psState.dirty = false;
      psState.draft = null;
      renderPracticeSessions();
    }

    async function saveCurrentPracticeSlide() {
      if (!psState.draft || psState.saving) return;
      stopPracticeVoice();
      const title = (psState.draft.title || '').trim() || `Practice Session ${psState.sessions.length + 1}`;
      psState.saving = true;
      const saveBtn = document.getElementById('ps-save-btn');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
      }
      try {
        const isNew = psState.activeId === '__new__';
        const url = isNew ? '/api/practice-sessions' : `/api/practice-sessions/${encodeURIComponent(psState.activeId)}`;
        const method = isNew ? 'POST' : 'PUT';
        const payload = {
          title,
          sessionDate: psState.draft.sessionDate || '',
          focus: psState.draft.focus || '',
          generalNotes: psState.draft.generalNotes || '',
          playerNotes: psState.draft.playerNotes.filter((n) => n.playerId),
          photos: psState.draft.photos,
        };
        const res = await fetch(url, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error((data && data.error) || 'Failed to save slide.');
        }
        const saved = data.session;
        if (isNew) {
          psState.sessions.push(saved);
        } else {
          const idx = psState.sessions.findIndex((s) => s.id === saved.id);
          if (idx >= 0) psState.sessions[idx] = saved;
          else psState.sessions.push(saved);
        }
        psState.activeId = saved.id;
        psState.editing = false;
        psState.dirty = false;
        psState.draft = null;
        saveUiView({ practiceSlideId: saved.id });
        updatePracticeStatsAndBadge();
        renderPracticeSessions();
        rtBroadcast('practice', { id: saved.id, action: isNew ? 'create' : 'update' });
        showToast(`Saved "${saved.title}"`);
      } catch (err) {
        showToast(err.message || 'Could not save slide.');
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save Slide';
        }
      } finally {
        psState.saving = false;
      }
    }

    async function deleteCurrentPracticeSlide() {
      if (!isAdminUser()) return;
      if (!psState.activeId || psState.activeId === '__new__') {
        cancelPracticeEdit();
        return;
      }
      const s = psState.sessions.find((x) => x.id === psState.activeId);
      if (!s) return;
      if (!window.confirm(`Delete "${s.title}" and all its notes and photos? This cannot be undone.`)) return;
      stopPracticeVoice();
      try {
        const res = await fetch(`/api/practice-sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Could not delete slide.');
        psState.sessions = psState.sessions.filter((x) => x.id !== s.id);
        psState.activeId = psState.sessions.length > 0 ? psState.sessions[psState.sessions.length - 1].id : null;
        psState.editing = false;
        psState.dirty = false;
        psState.draft = null;
        saveUiView({ practiceSlideId: psState.activeId });
        updatePracticeStatsAndBadge();
        renderPracticeSessions();
        rtBroadcast('practice', { id: s.id, action: 'delete' });
        showToast(`Deleted "${s.title}"`);
      } catch (err) {
        showToast(err.message || 'Delete failed.');
      }
    }

    function getFilteredPsSessions() {
      const q = psState.search.trim().toLowerCase();
      if (!q) return psState.sessions;
      return psState.sessions.filter((s) => {
        if ((s.title || '').toLowerCase().includes(q)) return true;
        if ((s.focus || '').toLowerCase().includes(q)) return true;
        if ((s.generalNotes || '').toLowerCase().includes(q)) return true;
        if ((s.sessionDate || '').toLowerCase().includes(q)) return true;
        return (s.playerNotes || []).some((n) => {
          const pl = getPsPlayerById(n.playerId);
          return pl.fullName.toLowerCase().includes(q) || pl.name.toLowerCase().includes(q) || (n.note || '').toLowerCase().includes(q);
        });
      });
    }

    function renderPracticeSlideStrip() {
      const strip = document.getElementById('ps-slide-strip');
      if (!strip) return;
      strip.innerHTML = '';

      const filtered = getFilteredPsSessions();
      filtered.forEach((s) => {
        const globalIdx = psState.sessions.findIndex((x) => x.id === s.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ps-slide-pill${psState.activeId === s.id ? ' is-active' : ''}`;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', psState.activeId === s.id ? 'true' : 'false');

        const top = document.createElement('div');
        top.className = 'ps-slide-pill-top';
        const num = document.createElement('span');
        num.className = 'ps-slide-num';
        num.textContent = `Slide ${globalIdx + 1}`;
        const dt = document.createElement('span');
        dt.className = 'ps-slide-date';
        dt.textContent = s.sessionDate ? formatPsDate(s.sessionDate) : 'No date';
        top.appendChild(num);
        top.appendChild(dt);

        const title = document.createElement('div');
        title.className = 'ps-slide-pill-title';
        title.textContent = s.title;

        const meta = document.createElement('div');
        meta.className = 'ps-slide-pill-meta';
        meta.textContent = `${(s.playerNotes || []).length} note${(s.playerNotes || []).length === 1 ? '' : 's'} \u2022 ${(s.photos || []).length} photo${(s.photos || []).length === 1 ? '' : 's'}`;

        btn.appendChild(top);
        btn.appendChild(title);
        btn.appendChild(meta);
        btn.addEventListener('click', () => openPracticeSlideById(s.id));
        strip.appendChild(btn);
      });

      if (psState.activeId === '__new__' && psState.draft) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ps-slide-pill is-active is-new';
        const top = document.createElement('div');
        top.className = 'ps-slide-pill-top';
        const num = document.createElement('span');
        num.className = 'ps-slide-num';
        num.textContent = 'New Draft';
        const dt = document.createElement('span');
        dt.className = 'ps-slide-date';
        dt.textContent = psState.draft.sessionDate ? formatPsDate(psState.draft.sessionDate) : 'Unsaved';
        top.appendChild(num);
        top.appendChild(dt);
        const title = document.createElement('div');
        title.className = 'ps-slide-pill-title';
        title.textContent = psState.draft.title || `Practice Session ${psState.sessions.length + 1}`;
        const meta = document.createElement('div');
        meta.className = 'ps-slide-pill-meta';
        meta.textContent = 'Not saved yet';
        btn.appendChild(top);
        btn.appendChild(title);
        btn.appendChild(meta);
        strip.appendChild(btn);
      }

      if (strip.children.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12px;color:var(--text-muted);padding:8px 4px;';
        empty.textContent = psState.search
          ? 'No slides match your search.'
          : 'No practice session slides yet — click "+ New Session Slide" to add Practice Session 1.';
        strip.appendChild(empty);
      }
    }

    function renderPracticeSessions() {
      updatePracticeStatsAndBadge();
      renderPracticeSlideStrip();

      const host = document.getElementById('ps-slide-host');
      if (!host) return;
      host.innerHTML = '';

      const activeSlide = psState.editing
        ? psState.draft
        : psState.sessions.find((s) => s.id === psState.activeId);

      if (!activeSlide) {
        const empty = document.createElement('div');
        empty.className = 'card ps-empty-state';
        const h = document.createElement('h3');
        h.textContent = 'Start your Practice Session Deck';
        const p = document.createElement('p');
        p.style.maxWidth = '460px';
        p.style.fontSize = '12.5px';
        p.textContent = isAdminUser()
          ? 'Add a slide after each training session, name it (like "Practice Session 1"), dictate voice notes for players, attach photos, and save everything cleanly to the database.'
          : 'No practice session slides have been published yet. Check back after the next training session.';
        const cta = document.createElement('button');
        cta.type = 'button';
        cta.className = 'btn btn-primary';
        cta.dataset.adminOnly = '1';
        cta.textContent = '+ Create Practice Session 1';
        cta.style.height = '38px';
        cta.style.padding = '0 18px';
        cta.addEventListener('click', startNewPracticeSlide);
        empty.appendChild(h);
        empty.appendChild(p);
        empty.appendChild(cta);
        host.appendChild(empty);
        return;
      }

      const card = document.createElement('div');
      card.className = 'card ps-slide-card';
      const idxInDeck = psState.sessions.findIndex((s) => s.id === psState.activeId);

      // ---- Slide Header ----
      const head = document.createElement('div');
      head.className = 'ps-slide-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'ps-slide-title-wrap';

      const kickerRow = document.createElement('div');
      kickerRow.className = 'ps-kicker-row';
      const kicker = document.createElement('span');
      kicker.className = 'archive-season-kicker';
      kicker.textContent = idxInDeck >= 0 ? `Slide ${idxInDeck + 1} of ${psState.sessions.length}` : `New Slide (#${psState.sessions.length + 1})`;
      kickerRow.appendChild(kicker);

      const statusPill = document.createElement('span');
      statusPill.id = 'ps-status-pill';
      if (psState.editing) {
        statusPill.className = `ps-status-pill ${psState.dirty ? 'is-dirty' : 'is-editing'}`;
        statusPill.textContent = psState.dirty ? 'Unsaved Changes' : (psState.activeId === '__new__' ? 'New Draft' : 'Editing');
      } else {
        statusPill.className = 'ps-status-pill is-saved';
        statusPill.textContent = 'Saved';
      }
      kickerRow.appendChild(statusPill);
      titleWrap.appendChild(kickerRow);

      if (psState.editing) {
        const fields = document.createElement('div');
        fields.className = 'ps-edit-fields';

        const mkField = (labelText, inputEl) => {
          const lbl = document.createElement('label');
          lbl.className = 'ps-field-label';
          lbl.textContent = labelText;
          lbl.appendChild(inputEl);
          return lbl;
        };

        const titleInput = document.createElement('input');
        titleInput.id = 'ps-title-input';
        titleInput.type = 'text';
        titleInput.className = 'profile-input';
        titleInput.maxLength = 80;
        titleInput.placeholder = 'e.g. Practice Session 1';
        titleInput.value = activeSlide.title;
        titleInput.addEventListener('input', () => {
          psState.draft.title = titleInput.value;
          markPracticeDraftDirty();
          renderPracticeSlideStrip();
        });

        const dateInput = document.createElement('input');
        dateInput.type = 'date';
        dateInput.className = 'profile-input';
        dateInput.value = activeSlide.sessionDate || '';
        dateInput.addEventListener('input', () => {
          psState.draft.sessionDate = dateInput.value;
          markPracticeDraftDirty();
          renderPracticeSlideStrip();
        });

        const focusInput = document.createElement('input');
        focusInput.type = 'text';
        focusInput.className = 'profile-input';
        focusInput.maxLength = 80;
        focusInput.placeholder = 'e.g. Pressing, Finishing, Set-Pieces';
        focusInput.value = activeSlide.focus || '';
        focusInput.addEventListener('input', () => {
          psState.draft.focus = focusInput.value;
          markPracticeDraftDirty();
        });

        fields.appendChild(mkField('Session Name', titleInput));
        fields.appendChild(mkField('Date', dateInput));
        fields.appendChild(mkField('Session Focus (Optional)', focusInput));
        titleWrap.appendChild(fields);
      } else {
        const h2 = document.createElement('h2');
        h2.className = 'ps-slide-title-display';
        h2.textContent = activeSlide.title;
        titleWrap.appendChild(h2);

        const metaRow = document.createElement('div');
        metaRow.className = 'ps-slide-meta-display';
        if (activeSlide.sessionDate) {
          const dSpan = document.createElement('span');
          dSpan.textContent = formatPsDate(activeSlide.sessionDate);
          metaRow.appendChild(dSpan);
        }
        if (activeSlide.focus) {
          const fChip = document.createElement('span');
          fChip.className = 'ps-focus-chip';
          fChip.textContent = activeSlide.focus;
          metaRow.appendChild(fChip);
        }
        titleWrap.appendChild(metaRow);
      }

      const controls = document.createElement('div');
      controls.className = 'ps-slide-controls';

      if (!psState.editing && psState.sessions.length > 1) {
        const arrows = document.createElement('div');
        arrows.className = 'ps-nav-arrows';
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'tool-btn';
        prevBtn.textContent = '\u2190 Prev';
        prevBtn.disabled = idxInDeck <= 0;
        prevBtn.addEventListener('click', () => {
          if (idxInDeck > 0) openPracticeSlideById(psState.sessions[idxInDeck - 1].id);
        });
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'tool-btn';
        nextBtn.textContent = 'Next \u2192';
        nextBtn.disabled = idxInDeck < 0 || idxInDeck >= psState.sessions.length - 1;
        nextBtn.addEventListener('click', () => {
          if (idxInDeck >= 0 && idxInDeck < psState.sessions.length - 1) openPracticeSlideById(psState.sessions[idxInDeck + 1].id);
        });
        arrows.appendChild(prevBtn);
        arrows.appendChild(nextBtn);
        controls.appendChild(arrows);
      }

      if (psState.editing) {
        const saveBtn = document.createElement('button');
        saveBtn.id = 'ps-save-btn';
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-primary';
        saveBtn.style.height = '34px';
        saveBtn.style.padding = '0 15px';
        saveBtn.textContent = 'Save Slide';
        saveBtn.addEventListener('click', saveCurrentPracticeSlide);

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'tool-btn';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', cancelPracticeEdit);

        controls.appendChild(saveBtn);
        controls.appendChild(cancelBtn);
      } else {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-primary';
        editBtn.dataset.adminOnly = '1';
        editBtn.style.height = '34px';
        editBtn.style.padding = '0 14px';
        editBtn.textContent = 'Edit Slide';
        editBtn.addEventListener('click', enterPracticeEditMode);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'tool-btn ps-danger-btn';
        delBtn.dataset.adminOnly = '1';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', deleteCurrentPracticeSlide);

        controls.appendChild(editBtn);
        controls.appendChild(delBtn);
      }

      head.appendChild(titleWrap);
      head.appendChild(controls);
      card.appendChild(head);

      // ---- 1. General Session Notes ----
      const genBlock = document.createElement('div');
      genBlock.className = 'ps-section-block';
      const genHead = document.createElement('div');
      genHead.className = 'ps-section-head';
      const genTitle = document.createElement('div');
      genTitle.className = 'ps-section-title';
      genTitle.textContent = 'Session Summary & Notes';
      genHead.appendChild(genTitle);

      if (psState.editing) {
        const genTa = document.createElement('textarea');
        genTa.className = 'ps-textarea';
        genTa.placeholder = 'Overall session takeaways, drill performance, team intensity... (or tap Voice to dictate)';
        genTa.value = activeSlide.generalNotes || '';
        genTa.addEventListener('input', () => {
          psState.draft.generalNotes = genTa.value;
          markPracticeDraftDirty();
        });

        const micBtn = document.createElement('button');
        micBtn.type = 'button';
        micBtn.className = 'ps-mic-btn';
        micBtn.innerHTML = '&#127908; Voice';
        micBtn.title = 'Dictate session summary';
        micBtn.addEventListener('click', () => togglePracticeVoiceInput('general', genTa, micBtn));
        genHead.appendChild(micBtn);

        genBlock.appendChild(genHead);
        genBlock.appendChild(genTa);
      } else {
        genBlock.appendChild(genHead);
        const genRead = document.createElement('div');
        genRead.className = `ps-note-read${activeSlide.generalNotes ? '' : ' is-empty'}`;
        genRead.textContent = activeSlide.generalNotes || 'No general session summary recorded.';
        genBlock.appendChild(genRead);
      }
      card.appendChild(genBlock);

      // ---- 2. Per-Player Notes ----
      const plBlock = document.createElement('div');
      plBlock.className = 'ps-section-block';
      const plHead = document.createElement('div');
      plHead.className = 'ps-section-head';
      const plTitle = document.createElement('div');
      plTitle.className = 'ps-section-title';
      const pNotes = activeSlide.playerNotes || [];
      plTitle.innerHTML = `<span>Player Notes</span><span class="pill-count">${pNotes.length}</span>`;
      plHead.appendChild(plTitle);

      if (psState.editing) {
        const addBar = document.createElement('div');
        addBar.className = 'ps-add-player-bar';

        const sel = document.createElement('select');
        sel.className = 'ps-tag-select';
        sel.style.height = '34px';
        sel.style.minWidth = '195px';
        const usedIds = new Set(pNotes.map((n) => n.playerId));
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = 'Select a player to add note...';
        sel.appendChild(placeholder);
        getPsSquadList().forEach((pl) => {
          if (usedIds.has(pl.id)) return;
          const opt = document.createElement('option');
          opt.value = pl.id;
          opt.textContent = `${getPlayerPos(pl)} \u2022 ${pl.fullName}`;
          sel.appendChild(opt);
        });

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn btn-primary';
        addBtn.style.height = '34px';
        addBtn.style.padding = '0 13px';
        addBtn.textContent = '+ Add Player Note';
        addBtn.addEventListener('click', () => {
          const pid = sel.value;
          if (!pid) {
            showToast('Choose a player first.');
            return;
          }
          psState.draft.playerNotes.push({ playerId: pid, tag: '', note: '' });
          markPracticeDraftDirty();
          renderPracticeSessions();
          setTimeout(() => {
            const ta = document.querySelector(`[data-ps-player-ta="${pid}"]`);
            if (ta) ta.focus();
          }, 30);
        });

        addBar.appendChild(sel);
        addBar.appendChild(addBtn);
        plHead.appendChild(addBar);
      }

      plBlock.appendChild(plHead);

      if (pNotes.length === 0) {
        const emptyNotes = document.createElement('div');
        emptyNotes.className = 'ps-note-read is-empty';
        emptyNotes.style.padding = '6px 2px';
        emptyNotes.textContent = psState.editing
          ? 'Select any player above to write or dictate their feedback for this session.'
          : 'No player-specific notes saved in this slide.';
        plBlock.appendChild(emptyNotes);
      } else {
        const grid = document.createElement('div');
        grid.className = 'ps-player-grid';

        pNotes.forEach((entry, nIdx) => {
          const info = getPsPlayerById(entry.playerId);
          const pCard = document.createElement('div');
          pCard.className = 'ps-player-card';

          const pHead = document.createElement('div');
          pHead.className = 'ps-player-card-head';

          const ident = document.createElement('div');
          ident.className = 'ps-player-ident';
          const av = document.createElement('img');
          av.className = 'ps-player-avatar';
          av.src = getPlayerPhoto(entry.playerId);
          av.alt = info.name;

          const nameWrap = document.createElement('div');
          nameWrap.className = 'ps-player-name-wrap';
          const nameEl = document.createElement('div');
          nameEl.className = 'ps-player-name';
          nameEl.textContent = info.fullName;
          const subEl = document.createElement('div');
          subEl.className = 'ps-player-sub';
          const posBadge = document.createElement('span');
          posBadge.className = `role-badge ${info.pos.toLowerCase()}`;
          posBadge.style.cssText = 'font-size:8.5px;min-width:28px;padding:1px 4px;';
          posBadge.textContent = info.pos;
          subEl.appendChild(posBadge);
          if (!psState.editing && entry.tag) {
            const tChip = document.createElement('span');
            tChip.className = `ps-tag-chip tag-${entry.tag}`;
            tChip.textContent = entry.tag;
            subEl.appendChild(tChip);
          }
          nameWrap.appendChild(nameEl);
          nameWrap.appendChild(subEl);
          ident.appendChild(av);
          ident.appendChild(nameWrap);
          pHead.appendChild(ident);

          if (psState.editing) {
            const tools = document.createElement('div');
            tools.className = 'ps-card-tools';

            const tagSel = document.createElement('select');
            tagSel.className = 'ps-tag-select';
            tagSel.title = 'Status tag';
            PS_TAGS.forEach((tg) => {
              const o = document.createElement('option');
              o.value = tg;
              o.textContent = tg || 'Tag';
              if ((entry.tag || '') === tg) o.selected = true;
              tagSel.appendChild(o);
            });
            tagSel.addEventListener('change', () => {
              entry.tag = tagSel.value;
              markPracticeDraftDirty();
            });

            const ta = document.createElement('textarea');
            ta.className = 'ps-textarea';
            ta.style.minHeight = '76px';
            ta.setAttribute('data-ps-player-ta', entry.playerId);
            ta.placeholder = `Describe ${info.name}'s performance, strengths, or areas to work on...`;
            ta.value = entry.note || '';
            ta.addEventListener('input', () => {
              entry.note = ta.value;
              markPracticeDraftDirty();
            });

            const micBtn = document.createElement('button');
            micBtn.type = 'button';
            micBtn.className = 'ps-mic-btn';
            micBtn.innerHTML = '&#127908; Voice';
            micBtn.title = `Dictate note for ${info.name}`;
            micBtn.addEventListener('click', () => togglePracticeVoiceInput(entry.playerId, ta, micBtn));

            const rmBtn = document.createElement('button');
            rmBtn.type = 'button';
            rmBtn.className = 'ps-icon-del';
            rmBtn.title = `Remove ${info.name}'s note`;
            rmBtn.innerHTML = '&times;';
            rmBtn.addEventListener('click', () => {
              if (psState.voice.targetKey === entry.playerId) stopPracticeVoice();
              psState.draft.playerNotes.splice(nIdx, 1);
              markPracticeDraftDirty();
              renderPracticeSessions();
            });

            tools.appendChild(tagSel);
            tools.appendChild(rmBtn);
            pHead.appendChild(tools);
            pCard.appendChild(pHead);
            pCard.appendChild(ta);

            const micRow = document.createElement('div');
            micRow.style.cssText = 'display:flex;justify-content:flex-end;';
            micRow.appendChild(micBtn);
            pCard.appendChild(micRow);
          } else {
            pCard.appendChild(pHead);
            const readEl = document.createElement('div');
            readEl.className = `ps-note-read${entry.note ? '' : ' is-empty'}`;
            readEl.style.fontSize = '12.5px';
            readEl.textContent = entry.note || 'No description entered.';
            pCard.appendChild(readEl);
          }

          grid.appendChild(pCard);
        });
        plBlock.appendChild(grid);
      }
      card.appendChild(plBlock);

      // ---- 3. Session Photos ----
      const phBlock = document.createElement('div');
      phBlock.className = 'ps-section-block';
      const phHead = document.createElement('div');
      phHead.className = 'ps-section-head';
      const photos = activeSlide.photos || [];
      const phTitle = document.createElement('div');
      phTitle.className = 'ps-section-title';
      phTitle.innerHTML = `<span>Session Pictures</span><span class="pill-count">${photos.length}</span>`;
      phHead.appendChild(phTitle);

      if (psState.editing) {
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.multiple = true;
        fileInput.style.display = 'none';
        fileInput.addEventListener('change', async () => {
          const files = Array.from(fileInput.files || []);
          fileInput.value = '';
          if (!files.length) return;
          const remaining = 20 - psState.draft.photos.length;
          if (remaining <= 0) {
            showToast('Maximum 20 photos per slide.');
            return;
          }
          const toAdd = files.slice(0, remaining);
          let added = 0;
          for (const f of toAdd) {
            try {
              const dataUrl = await compressImageFile(f);
              psState.draft.photos.push({
                id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                url: '',
                dataUrl,
                caption: '',
              });
              added++;
            } catch (err) {
              showToast(`Skipped ${f.name}: invalid image`);
            }
          }
          if (added > 0) {
            markPracticeDraftDirty();
            renderPracticeSessions();
            showToast(`Added ${added} photo${added === 1 ? '' : 's'} — click Save Slide to store.`);
          }
        });

        const addPhotoBtn = document.createElement('button');
        addPhotoBtn.type = 'button';
        addPhotoBtn.className = 'tool-btn';
        addPhotoBtn.style.height = '34px';
        addPhotoBtn.style.padding = '0 13px';
        addPhotoBtn.textContent = '+ Add Pictures';
        addPhotoBtn.addEventListener('click', () => fileInput.click());

        phHead.appendChild(fileInput);
        phHead.appendChild(addPhotoBtn);
      }

      phBlock.appendChild(phHead);

      if (photos.length === 0) {
        const emptyPh = document.createElement('div');
        emptyPh.className = 'ps-note-read is-empty';
        emptyPh.style.padding = '6px 2px';
        emptyPh.textContent = psState.editing
          ? 'Click "+ Add Pictures" to attach drill boards, squad photos, or match-clip screenshots.'
          : 'No pictures attached to this slide.';
        phBlock.appendChild(emptyPh);
      } else {
        const pGrid = document.createElement('div');
        pGrid.className = 'ps-photo-grid';
        photos.forEach((ph, pIdx) => {
          const tile = document.createElement('div');
          tile.className = 'ps-photo-tile';
          const img = document.createElement('img');
          img.className = 'ps-photo-thumb';
          img.src = ph.dataUrl || ph.url;
          img.alt = ph.caption || activeSlide.title;
          img.addEventListener('click', () => {
            document.getElementById('lightbox-img').src = ph.dataUrl || ph.url;
            document.getElementById('lightbox-caption').textContent = ph.caption || activeSlide.title;
            document.getElementById('lightbox-overlay').classList.add('is-visible');
          });
          tile.appendChild(img);

          if (psState.editing) {
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'ps-photo-remove';
            rm.title = 'Remove picture';
            rm.innerHTML = '&times;';
            rm.addEventListener('click', (e) => {
              e.stopPropagation();
              psState.draft.photos.splice(pIdx, 1);
              markPracticeDraftDirty();
              renderPracticeSessions();
            });
            tile.appendChild(rm);

            const capInput = document.createElement('input');
            capInput.type = 'text';
            capInput.className = 'ps-photo-caption-input';
            capInput.maxLength = 160;
            capInput.placeholder = 'Optional caption...';
            capInput.value = ph.caption || '';
            capInput.addEventListener('input', () => {
              ph.caption = capInput.value;
              markPracticeDraftDirty();
            });
            tile.appendChild(capInput);
          } else if (ph.caption) {
            const cap = document.createElement('div');
            cap.className = 'ps-photo-caption';
            cap.textContent = ph.caption;
            tile.appendChild(cap);
          }

          pGrid.appendChild(tile);
        });
        phBlock.appendChild(pGrid);
      }
      card.appendChild(phBlock);

      if (!psState.editing && (activeSlide.updatedBy || activeSlide.createdBy)) {
        const meta = document.createElement('div');
        meta.className = 'ps-slide-footer-meta';
        const who = activeSlide.updatedBy || activeSlide.createdBy;
        const when = formatRelativeTime(activeSlide.updatedAt || activeSlide.createdAt);
        meta.textContent = `Last saved by ${who}${when ? ` \u2022 ${when}` : ''}`;
        card.appendChild(meta);
      }

      host.appendChild(card);
    }

    function bindPracticeSessions() {
      document.getElementById('ps-new-slide-btn')?.addEventListener('click', startNewPracticeSlide);
      document.getElementById('ps-voice-stop-btn')?.addEventListener('click', stopPracticeVoice);
      document.getElementById('ps-search-input')?.addEventListener('input', (e) => {
        psState.search = e.target.value || '';
        renderPracticeSlideStrip();
      });
    }

