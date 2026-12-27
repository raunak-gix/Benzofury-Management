    // ================= TEAM CALENDAR & SCHEDULE (MATCHES + PRACTICES + EVENTS) =================
    const calUi = {
      year: new Date().getFullYear(),
      month: new Date().getMonth(), // 0-11
      selectedDate: '',
      filter: 'ALL',
      editingEventId: null,
    };

    function calTodayIso() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function ensureCalendarState() {
      if (!state.calendar || typeof state.calendar !== 'object') {
        state.calendar = { events: [], fixtureSchedule: {} };
      }
      if (!Array.isArray(state.calendar.events)) state.calendar.events = [];
      if (!state.calendar.fixtureSchedule || typeof state.calendar.fixtureSchedule !== 'object') {
        state.calendar.fixtureSchedule = {};
      }
      return state.calendar;
    }

    function calFormatTime12(hhmm) {
      if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
      const [h, m] = hhmm.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hr = h % 12 === 0 ? 12 : h % 12;
      return `${hr}:${String(m).padStart(2, '0')} ${ampm}`;
    }

    function calFormatPrettyDate(isoDate) {
      if (!isoDate) return '';
      const parts = isoDate.split('-').map(Number);
      if (parts.length !== 3) return isoDate;
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      if (isNaN(d.getTime())) return isoDate;
      return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    }

    function calDaysFromToday(isoDate) {
      if (!isoDate) return null;
      const [y, m, day] = isoDate.split('-').map(Number);
      const target = new Date(y, m - 1, day);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return Math.round((target - today) / 86400000);
    }

    function calCountdownInfo(isoDate) {
      const diff = calDaysFromToday(isoDate);
      if (diff === null) return null;
      if (diff === 0) return { label: 'Today', isPast: false };
      if (diff === 1) return { label: 'Tomorrow', isPast: false };
      if (diff > 1) return { label: `In ${diff}d`, isPast: false };
      if (diff === -1) return { label: 'Yesterday', isPast: true };
      return { label: `${Math.abs(diff)}d ago`, isPast: true };
    }

    function getAllCalendarItems() {
      const cal = ensureCalendarState();
      const items = [];

      // 1. Custom Matches, Practices & Team Events
      cal.events.forEach((ev) => {
        if (!ev || !ev.date) return;
        const type = (ev.type === 'match' || ev.type === 'practice' || ev.type === 'event') ? ev.type : 'event';
        items.push({
          id: ev.id,
          source: 'custom',
          type,
          title: ev.title || 'Untitled Event',
          date: ev.date,
          time: ev.time || '',
          venue: ev.venue || '',
          notes: ev.notes || '',
        });
      });

      // 2. Scheduled official MSL 2027 Group Fixtures
      const scores = (state.tournament2027 && state.tournament2027.scores) || {};
      (typeof MSL_2027_FIXTURES !== 'undefined' ? MSL_2027_FIXTURES : []).forEach((fx) => {
        const sch = cal.fixtureSchedule[String(fx.id)];
        if (!sch || !sch.date) return;
        const sc = scores[String(fx.id)];
        const hasScore = sc && sc.s1 !== '' && sc.s2 !== '' && sc.s1 != null && sc.s2 != null;
        const scoreSuffix = hasScore ? ` (${sc.s1}-${sc.s2})` : '';
        items.push({
          id: `fx-${fx.id}`,
          source: 'fixture',
          fixtureId: fx.id,
          type: 'match',
          title: `${fx.t1} vs ${fx.t2}${scoreSuffix}`,
          date: sch.date,
          time: sch.time || '',
          venue: sch.venue || '',
          notes: `MSL 2027 Group ${fx.group}${fx.isBenzo ? ' \u2022 Benzofury FC Match' : ''}`,
        });
      });

      // 3. Saved Practice Session slides (auto-synced by sessionDate!)
      (typeof psState !== 'undefined' && Array.isArray(psState.sessions) ? psState.sessions : []).forEach((s) => {
        if (!s || !s.sessionDate) return;
        const nCnt = Array.isArray(s.playerNotes) ? s.playerNotes.length : 0;
        const pCnt = Array.isArray(s.photos) ? s.photos.length : 0;
        items.push({
          id: `ps-${s.id}`,
          source: 'practice_slide',
          slideId: s.id,
          type: 'practice',
          title: s.title || 'Practice Session',
          date: s.sessionDate,
          time: '',
          venue: s.focus || '',
          notes: `${nCnt} player note${nCnt === 1 ? '' : 's'} \u2022 ${pCnt} photo${pCnt === 1 ? '' : 's'}${s.generalNotes ? '\n' + s.generalNotes.slice(0, 120) : ''}`,
        });
      });

      items.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title));
      return items;
    }

    function openCalEventModal(opts = {}) {
      const modal = document.getElementById('cal-event-modal');
      if (!modal) return;
      const isEdit = Boolean(opts.event);
      calUi.editingEventId = isEdit ? opts.event.id : null;
      document.getElementById('cal-modal-title').textContent = isEdit ? 'Edit Calendar Item' : 'Add Calendar Item';
      document.getElementById('cal-inp-type').value = isEdit ? (opts.event.type || 'match') : (opts.type || 'match');
      document.getElementById('cal-inp-date').value = isEdit ? opts.event.date : (opts.date || calUi.selectedDate || calTodayIso());
      document.getElementById('cal-inp-title').value = isEdit ? (opts.event.title || '') : '';
      document.getElementById('cal-inp-time').value = isEdit ? (opts.event.time || '') : '';
      document.getElementById('cal-inp-venue').value = isEdit ? (opts.event.venue || '') : '';
      document.getElementById('cal-inp-notes').value = isEdit ? (opts.event.notes || '') : '';
      const delBtn = document.getElementById('cal-modal-delete');
      if (delBtn) delBtn.style.display = isEdit ? 'inline-flex' : 'none';
      modal.classList.add('is-open');
      setTimeout(() => document.getElementById('cal-inp-title')?.focus(), 40);
    }

    function closeCalEventModal() {
      document.getElementById('cal-event-modal')?.classList.remove('is-open');
      calUi.editingEventId = null;
    }

    function openCalFixturesModal() {
      const modal = document.getElementById('cal-fx-modal');
      const list = document.getElementById('cal-fx-sched-list');
      if (!modal || !list) return;
      const cal = ensureCalendarState();
      list.innerHTML = '';
      (typeof MSL_2027_FIXTURES !== 'undefined' ? MSL_2027_FIXTURES : []).forEach((fx) => {
        const sch = cal.fixtureSchedule[String(fx.id)] || {};
        const row = document.createElement('div');
        row.className = `cal-fx-sched-row${fx.isBenzo ? ' is-benzo' : ''}`;
        row.dataset.fxId = String(fx.id);

        const nameDiv = document.createElement('div');
        nameDiv.className = 'cal-fx-name';
        nameDiv.style.cssText = 'font-size:12px;font-weight:800;color:#f8fafc;';
        nameDiv.textContent = `Grp ${fx.group}: ${fx.t1} vs ${fx.t2}`;

        const dInp = document.createElement('input');
        dInp.type = 'date';
        dInp.className = 'profile-input cal-fx-date';
        dInp.style.height = '32px';
        dInp.value = sch.date || '';

        const tInp = document.createElement('input');
        tInp.type = 'time';
        tInp.className = 'profile-input cal-fx-time';
        tInp.style.height = '32px';
        tInp.value = sch.time || '';

        const vInp = document.createElement('input');
        vInp.type = 'text';
        vInp.className = 'profile-input cal-fx-venue';
        vInp.style.height = '32px';
        vInp.placeholder = 'Venue...';
        vInp.value = sch.venue || '';

        row.appendChild(nameDiv);
        row.appendChild(dInp);
        row.appendChild(tInp);
        row.appendChild(vInp);
        list.appendChild(row);
      });
      modal.classList.add('is-open');
    }

    function buildCalItemCard(item) {
      const card = document.createElement('div');
      card.className = `cal-item-card type-${item.type}`;

      const top = document.createElement('div');
      top.className = 'cal-item-top';
      const badge = document.createElement('span');
      badge.className = `cal-type-badge type-${item.type}`;
      badge.textContent = item.source === 'fixture'
        ? 'MSL Fixture'
        : item.source === 'practice_slide'
        ? 'Practice Slide'
        : item.type === 'match'
        ? 'Match'
        : item.type === 'practice'
        ? 'Practice'
        : 'Event';
      top.appendChild(badge);

      const cd = calCountdownInfo(item.date);
      if (cd) {
        const cdEl = document.createElement('span');
        cdEl.className = `cal-countdown${cd.isPast ? ' is-past' : ''}`;
        cdEl.textContent = cd.label;
        top.appendChild(cdEl);
      }

      const title = document.createElement('div');
      title.className = 'cal-item-title';
      title.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'cal-item-meta';
      const bits = [calFormatPrettyDate(item.date)];
      if (item.time) bits.push(calFormatTime12(item.time));
      if (item.venue) bits.push(item.venue);
      meta.textContent = bits.join(' \u2022 ');

      card.appendChild(top);
      card.appendChild(title);
      card.appendChild(meta);

      if (item.notes) {
        const notes = document.createElement('div');
        notes.className = 'cal-item-notes';
        notes.textContent = item.notes;
        card.appendChild(notes);
      }

      const actions = document.createElement('div');
      actions.className = 'cal-item-actions';

      if (item.source === 'custom') {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'tool-btn';
        editBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => {
          const orig = ensureCalendarState().events.find((e) => e.id === item.id);
          if (orig) openCalEventModal({ event: orig });
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'tool-btn ps-danger-btn';
        delBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          if (!window.confirm(`Delete "${item.title}" from the calendar?`)) return;
          const cal = ensureCalendarState();
          cal.events = cal.events.filter((e) => e.id !== item.id);
          renderCalendar();
          saveToStorage(false, `Deleted calendar event: ${item.title}`);
          showToast('Removed from calendar');
        });
        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
      } else if (item.source === 'fixture') {
        const fxBtn = document.createElement('button');
        fxBtn.type = 'button';
        fxBtn.className = 'tool-btn';
        fxBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        fxBtn.textContent = 'Open Fixtures';
        fxBtn.addEventListener('click', () => switchPage('fixtures'));
        const dateBtn = document.createElement('button');
        dateBtn.type = 'button';
        dateBtn.className = 'tool-btn';
        dateBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        dateBtn.textContent = 'Edit Date';
        dateBtn.addEventListener('click', openCalFixturesModal);
        actions.appendChild(fxBtn);
        actions.appendChild(dateBtn);
      } else if (item.source === 'practice_slide') {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'tool-btn';
        openBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
        openBtn.textContent = 'Open Slide';
        openBtn.addEventListener('click', () => {
          switchPage('practice');
          if (typeof openPracticeSlideById === 'function') openPracticeSlideById(item.slideId);
        });
        actions.appendChild(openBtn);
      }

      if (actions.children.length > 0) card.appendChild(actions);
      const remindBtn = document.createElement('button');
      remindBtn.type = 'button';
      remindBtn.className = 'tool-btn wa-remind-trigger';
      remindBtn.style.cssText = 'height:26px;padding:0 9px;font-size:11px;';
      remindBtn.textContent = 'Remind Squad';
      remindBtn.addEventListener('click', () => openCalRemindModal(item));
      actions.appendChild(remindBtn);
      if (!actions.parentNode) card.appendChild(actions);
      return card;
    }

    // ================= WHATSAPP REMIND SQUAD (OPTION 1 — 100% FREE) =================
    const CAL_REMIND_SENT_KEY = 'bf_cal_remind_sent_v1';
    const calRemindUi = {
      item: null,
      fitOnly: true,
    };

    function loadRemindSentMap() {
      try {
        const raw = localStorage.getItem(CAL_REMIND_SENT_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return obj && typeof obj === 'object' ? obj : {};
      } catch (e) {
        return {};
      }
    }

    function saveRemindSentMap(map) {
      try { localStorage.setItem(CAL_REMIND_SENT_KEY, JSON.stringify(map)); } catch (e) {}
    }

    function normalizeWaDigits(rawPhone) {
      let digits = String(rawPhone || '').replace(/\D/g, '');
      if (!digits) return '';
      if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
      // Default 10-digit numbers to India (+91)
      if (digits.length === 10) return `91${digits}`;
      if (digits.length >= 11 && digits.length <= 15) return digits;
      return '';
    }

    function subtractMinutesFromHhmm(hhmm, mins) {
      if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm) || !mins) return '';
      const [h, m] = hhmm.split(':').map(Number);
      let total = h * 60 + m - mins;
      if (total < 0) total += 1440;
      const nh = Math.floor(total / 60);
      const nm = total % 60;
      return calFormatTime12(`${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`);
    }

    function buildReminderMessage(item, reportPreset) {
      if (!item) return '';
      const icon = item.type === 'match' ? '\u26BD' : item.type === 'practice' ? '\uD83D\uDCCB' : '\uD83D\uDCC5';
      const label = item.type === 'match' ? 'MATCH REMINDER' : item.type === 'practice' ? 'PRACTICE REMINDER' : 'TEAM REMINDER';
      const lines = [
        `${icon} *BENZOFURY FC — ${label}*`,
        `*${item.title}*`,
        `Date: ${calFormatPrettyDate(item.date)}`,
      ];
      if (item.time) lines.push(`Time: ${calFormatTime12(item.time)}`);
      if (reportPreset) {
        const minsMatch = reportPreset.match(/(\d+)/);
        const mins = minsMatch ? Number(minsMatch[1]) : 0;
        const reportClock = item.time && mins ? subtractMinutesFromHhmm(item.time, mins) : '';
        lines.push(`Reporting: ${reportClock ? `${reportClock} (${reportPreset})` : reportPreset}`);
      }
      if (item.venue) lines.push(`Venue: ${item.venue}`);
      if (item.notes) lines.push(`Note: ${item.notes}`);
      lines.push('', 'Please confirm your availability. \uD83D\uDD25');
      return lines.join('\n');
    }

    function getRemindSquadList() {
      const base = [...(Array.isArray(DEFAULT_STARTING_XI) ? DEFAULT_STARTING_XI : []), ...(Array.isArray(DEFAULT_SUBSTITUTES) ? DEFAULT_SUBSTITUTES : [])];
      const byId = new Map();
      base.forEach((p) => {
        if (!p || !p.id) return;
        const prof = (typeof playerProfiles !== 'undefined' && playerProfiles[p.id]) || {};
        byId.set(p.id, {
          id: p.id,
          name: prof.fullName || p.fullName || p.name || p.id,
          shortName: prof.name || p.name || p.id,
          pos: prof.pos || p.pos || 'MID',
          availability: String(prof.availability || 'FIT').toUpperCase(),
          contact: String(prof.contact || '').trim(),
          photo: typeof getPlayerPhoto === 'function' ? getPlayerPhoto(p) : '/players-photos/blank.png',
        });
      });
      if (typeof playerProfiles !== 'undefined' && playerProfiles) {
        Object.values(playerProfiles).forEach((prof) => {
          if (!prof || !prof.id || byId.has(prof.id)) return;
          byId.set(prof.id, {
            id: prof.id,
            name: prof.fullName || prof.name || prof.id,
            shortName: prof.name || prof.fullName || prof.id,
            pos: prof.pos || 'MID',
            availability: String(prof.availability || 'FIT').toUpperCase(),
            contact: String(prof.contact || '').trim(),
            photo: typeof getPlayerPhoto === 'function' ? getPlayerPhoto(prof) : '/players-photos/blank.png',
          });
        });
      }
      const order = { FIT: 0, DOUBTFUL: 1, INJURED: 2 };
      return [...byId.values()].sort(
        (a, b) => (order[a.availability] ?? 3) - (order[b.availability] ?? 3) || a.name.localeCompare(b.name),
      );
    }

    async function savePlayerContactQuick(playerId, rawPhone, btnEl) {
      const cleaned = String(rawPhone || '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 32);
      if (cleaned && !normalizeWaDigits(cleaned)) {
        showToast('Enter a valid 10+ digit phone number.');
        return;
      }
      if (!authState.usingServer || !authState.user) {
        showToast('Sign in to save phone numbers.');
        return;
      }
      if (btnEl) { btnEl.disabled = true; btnEl.textContent = '...'; }
      try {
        const res = await fetch(`/api/players/${encodeURIComponent(playerId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contact: cleaned }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save contact.');
        if (data.player) playerProfiles[playerId] = data.player;
        showToast(cleaned ? `Saved number for ${data.player?.fullName || 'player'}` : 'Cleared contact number');
        renderCalRemindList();
      } catch (err) {
        showToast(err.message || 'Save failed.');
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Save'; }
      }
    }

    function renderCalRemindList() {
      const list = document.getElementById('cal-remind-list');
      const prog = document.getElementById('cal-remind-progress');
      const fitBtn = document.getElementById('cal-remind-fit-btn');
      const allBtn = document.getElementById('cal-remind-all-btn');
      if (!list || !calRemindUi.item) return;

      fitBtn?.classList.toggle('is-active', calRemindUi.fitOnly);
      allBtn?.classList.toggle('is-active', !calRemindUi.fitOnly);

      const sentMap = loadRemindSentMap();
      const sentIds = new Set(Array.isArray(sentMap[calRemindUi.item.id]) ? sentMap[calRemindUi.item.id] : []);
      const allPlayers = getRemindSquadList();
      const shown = calRemindUi.fitOnly ? allPlayers.filter((p) => p.availability === 'FIT') : allPlayers;

      if (prog) {
        const withNum = shown.filter((p) => normalizeWaDigits(p.contact)).length;
        prog.textContent = `${sentIds.size}/${shown.length} sent \u2022 ${withNum} numbers saved`;
      }

      list.innerHTML = '';
      if (shown.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ps-note-read is-empty';
        empty.style.padding = '12px';
        empty.textContent = 'No FIT players found — toggle "All Squad" above to see everyone.';
        list.appendChild(empty);
        return;
      }

      shown.forEach((p) => {
        const isSent = sentIds.has(p.id);
        const waDigits = normalizeWaDigits(p.contact);
        const row = document.createElement('div');
        row.className = `cal-remind-row${isSent ? ' is-sent' : ''}${p.availability !== 'FIT' ? ' is-unavailable' : ''}`;

        const left = document.createElement('div');
        left.className = 'cal-remind-player';

        const img = document.createElement('img');
        img.className = 'cal-remind-avatar';
        img.src = p.photo || '/players-photos/blank.png';
        img.alt = p.name;
        img.onerror = () => { img.src = '/players-photos/blank.png'; };

        const info = document.createElement('div');
        info.style.minWidth = '0';
        const nm = document.createElement('div');
        nm.className = 'cal-remind-name';
        nm.textContent = p.name;
        const meta = document.createElement('div');
        meta.className = 'cal-remind-meta';
        const avail = document.createElement('span');
        avail.className = `cal-remind-avail is-${p.availability.toLowerCase()}`;
        avail.textContent = p.availability;
        const pos = document.createElement('span');
        pos.textContent = p.pos;
        meta.appendChild(pos);
        meta.appendChild(avail);
        if (waDigits) {
          const numTxt = document.createElement('span');
          numTxt.textContent = p.contact;
          meta.appendChild(numTxt);
        }
        info.appendChild(nm);
        info.appendChild(meta);
        left.appendChild(img);
        left.appendChild(info);
        row.appendChild(left);

        if (!waDigits) {
          const form = document.createElement('div');
          form.className = 'cal-remind-phone-form';
          const inp = document.createElement('input');
          inp.type = 'tel';
          inp.className = 'profile-input cal-remind-phone-inp';
          inp.placeholder = '10-digit number';
          inp.value = p.contact || '';
          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'tool-btn';
          saveBtn.style.cssText = 'height:29px;padding:0 10px;font-size:11px;';
          saveBtn.textContent = 'Save';
          saveBtn.addEventListener('click', () => savePlayerContactQuick(p.id, inp.value, saveBtn));
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); savePlayerContactQuick(p.id, inp.value, saveBtn); }
          });
          form.appendChild(inp);
          form.appendChild(saveBtn);
          row.appendChild(form);
        } else {
          const actions = document.createElement('div');
          actions.className = 'cal-remind-actions';
          const waBtn = document.createElement('button');
          waBtn.type = 'button';
          waBtn.className = isSent ? 'tool-btn' : 'btn wa-green-btn';
          waBtn.style.cssText = 'height:30px;padding:0 12px;font-size:11.5px;white-space:nowrap;';
          waBtn.textContent = isSent ? 'Resend \u2713' : 'WhatsApp';
          waBtn.addEventListener('click', () => {
            const msgEl = document.getElementById('cal-remind-msg');
            const text = (msgEl?.value || buildReminderMessage(calRemindUi.item, document.getElementById('cal-remind-report')?.value || '')).trim();
            const firstName = p.shortName || p.name.split(' ')[0];
            const personalMsg = `Hi ${firstName},\n${text}`;
            const url = `https://wa.me/${waDigits}?text=${encodeURIComponent(personalMsg)}`;
            window.open(url, '_blank', 'noopener,noreferrer');

            const m = loadRemindSentMap();
            const set = new Set(Array.isArray(m[calRemindUi.item.id]) ? m[calRemindUi.item.id] : []);
            set.add(p.id);
            m[calRemindUi.item.id] = [...set];
            saveRemindSentMap(m);
            renderCalRemindList();
          });
          actions.appendChild(waBtn);
          row.appendChild(actions);
        }
        list.appendChild(row);
      });
    }

    function openCalRemindModal(item) {
      if (!item) return;
      const modal = document.getElementById('cal-remind-modal');
      if (!modal) return;
      calRemindUi.item = item;
      document.getElementById('cal-remind-title').textContent = `Remind Squad — ${item.title}`;
      const repSel = document.getElementById('cal-remind-report');
      if (repSel) repSel.value = item.type === 'match' ? '60 min before' : item.type === 'practice' ? '30 min before' : '';
      const msgEl = document.getElementById('cal-remind-msg');
      if (msgEl) msgEl.value = buildReminderMessage(item, repSel?.value || '');
      renderCalRemindList();
      modal.classList.add('is-open');
    }

    function renderCalendar() {
      if (!calUi.selectedDate) calUi.selectedDate = calTodayIso();
      const allItems = getAllCalendarItems();
      const filtered = calUi.filter === 'ALL' ? allItems : allItems.filter((it) => it.type === calUi.filter);

      const todayIso = calTodayIso();
      const upcomingAll = allItems.filter((it) => it.date >= todayIso);
      const matchCnt = allItems.filter((it) => it.type === 'match').length;
      const pracCnt = allItems.filter((it) => it.type === 'practice').length;
      const evCnt = allItems.filter((it) => it.type === 'event').length;

      const sM = document.getElementById('cal-stat-matches');
      const sP = document.getElementById('cal-stat-practices');
      const sE = document.getElementById('cal-stat-events');
      const sU = document.getElementById('cal-stat-upcoming');
      const navBadge = document.getElementById('nav-calendar-badge');
      if (sM) sM.textContent = String(matchCnt);
      if (sP) sP.textContent = String(pracCnt);
      if (sE) sE.textContent = String(evCnt);
      if (sU) sU.textContent = String(upcomingAll.length);
      if (navBadge) navBadge.textContent = upcomingAll.length > 0 ? `${upcomingAll.length} Next` : 'Schedule';

      // Month label
      const monthTitle = document.getElementById('cal-month-title');
      if (monthTitle) {
        const md = new Date(calUi.year, calUi.month, 1);
        monthTitle.textContent = md.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      }

      // Group filtered items by YYYY-MM-DD
      const byDate = {};
      filtered.forEach((it) => {
        if (!byDate[it.date]) byDate[it.date] = [];
        byDate[it.date].push(it);
      });

      const grid = document.getElementById('cal-days-grid');
      if (grid) {
        grid.innerHTML = '';
        const firstDay = new Date(calUi.year, calUi.month, 1);
        const startOffset = firstDay.getDay(); // 0=Sun
        const startDate = new Date(calUi.year, calUi.month, 1 - startOffset);

        for (let i = 0; i < 42; i++) {
          const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const isOther = d.getMonth() !== calUi.month;
          const isToday = iso === todayIso;
          const isSelected = iso === calUi.selectedDate;
          const dayItems = byDate[iso] || [];

          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = `cal-day-cell${isOther ? ' is-other-month' : ''}${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}`;

          const numRow = document.createElement('div');
          numRow.className = 'cal-day-num-row';
          const num = document.createElement('span');
          num.className = 'cal-day-num';
          num.textContent = String(d.getDate());
          numRow.appendChild(num);
          cell.appendChild(numRow);

          if (dayItems.length > 0) {
            const pills = document.createElement('div');
            pills.className = 'cal-day-pills';
            dayItems.slice(0, 3).forEach((it) => {
              const p = document.createElement('div');
              p.className = `cal-pill type-${it.type}`;
              p.textContent = it.time ? `${it.time} ${it.title}` : it.title;
              pills.appendChild(p);
            });
            if (dayItems.length > 3) {
              const more = document.createElement('div');
              more.className = 'cal-more-lbl';
              more.textContent = `+${dayItems.length - 3} more`;
              pills.appendChild(more);
            }
            cell.appendChild(pills);

            const dots = document.createElement('div');
            dots.className = 'cal-dots-row';
            dayItems.slice(0, 5).forEach((it) => {
              const dot = document.createElement('i');
              dot.className = `cal-dot type-${it.type}`;
              dots.appendChild(dot);
            });
            cell.appendChild(dots);
          }

          cell.addEventListener('click', () => {
            calUi.selectedDate = iso;
            if (isOther) {
              calUi.year = d.getFullYear();
              calUi.month = d.getMonth();
            }
            renderCalendar();
          });
          grid.appendChild(cell);
        }
      }

      // Selected day panel
      const dayHeading = document.getElementById('cal-day-heading');
      if (dayHeading) dayHeading.textContent = calFormatPrettyDate(calUi.selectedDate);
      const dayList = document.getElementById('cal-day-list');
      if (dayList) {
        dayList.innerHTML = '';
        const selectedItems = byDate[calUi.selectedDate] || [];
        if (selectedItems.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'ps-note-read is-empty';
          empty.style.padding = '8px 2px';
          empty.textContent = 'Nothing scheduled on this day yet. Click "+ Add Here" to add a match, practice, or event.';
          dayList.appendChild(empty);
        } else {
          selectedItems.forEach((it) => dayList.appendChild(buildCalItemCard(it)));
        }
      }

      // Upcoming agenda panel
      const upFiltered = filtered.filter((it) => it.date >= todayIso).slice(0, 15);
      const upPill = document.getElementById('cal-upcoming-pill');
      if (upPill) upPill.textContent = `${upFiltered.length} Item${upFiltered.length === 1 ? '' : 's'}`;
      const upList = document.getElementById('cal-upcoming-list');
      if (upList) {
        upList.innerHTML = '';
        if (upFiltered.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'ps-note-read is-empty';
          empty.style.padding = '8px 2px';
          empty.textContent = 'No upcoming items yet — add a match, practice session, or schedule MSL 2027 fixtures above!';
          upList.appendChild(empty);
        } else {
          upFiltered.forEach((it) => upList.appendChild(buildCalItemCard(it)));
        }
      }
      if (upFiltered.length > 0 && typeof scheduleCalendarReminders === 'function') {
        scheduleCalendarReminders(allItems);
      }
    }

    function exportCalendarIcs() {
      const items = getAllCalendarItems();
      if (items.length === 0) {
        showToast('Add at least one match or event before exporting.');
        return;
      }
      const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Benzofury FC//MSL 2027 Tactical Studio//EN',
        'CALSCALE:GREGORIAN',
        'X-WR-CALNAME:Benzofury FC Schedule',
      ];
      items.forEach((it) => {
        const ymd = it.date.replace(/-/g, '');
        lines.push('BEGIN:VEVENT');
        lines.push(`UID:${it.id}@benzofuryfc`);
        if (it.time && /^\d{2}:\d{2}$/.test(it.time)) {
          const hm = it.time.replace(':', '');
          const endHr = String((Number(it.time.slice(0, 2)) + 1) % 24).padStart(2, '0');
          lines.push(`DTSTART:${ymd}T${hm}00`);
          lines.push(`DTEND:${ymd}T${endHr}${it.time.slice(3, 5)}00`);
        } else {
          lines.push(`DTSTART;VALUE=DATE:${ymd}`);
        }
        lines.push(`SUMMARY:${esc(it.title)}`);
        if (it.venue) lines.push(`LOCATION:${esc(it.venue)}`);
        if (it.notes) lines.push(`DESCRIPTION:${esc(it.notes)}`);
        lines.push('END:VEVENT');
      });
      lines.push('END:VCALENDAR');
      const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'benzofury-schedule-2027.ics';
      a.click();
      showToast('Exported .ics calendar file!');
    }

    function bindCalendar() {
      calUi.selectedDate = calTodayIso();
      document.getElementById('cal-prev-btn')?.addEventListener('click', () => {
        calUi.month--;
        if (calUi.month < 0) { calUi.month = 11; calUi.year--; }
        renderCalendar();
      });
      document.getElementById('cal-next-btn')?.addEventListener('click', () => {
        calUi.month++;
        if (calUi.month > 11) { calUi.month = 0; calUi.year++; }
        renderCalendar();
      });
      document.getElementById('cal-today-btn')?.addEventListener('click', () => {
        const now = new Date();
        calUi.year = now.getFullYear();
        calUi.month = now.getMonth();
        calUi.selectedDate = calTodayIso();
        renderCalendar();
      });
      document.getElementById('cal-add-btn')?.addEventListener('click', () => openCalEventModal({ date: calUi.selectedDate }));
      document.getElementById('cal-add-day-btn')?.addEventListener('click', () => openCalEventModal({ date: calUi.selectedDate }));
      document.getElementById('cal-fx-sched-btn')?.addEventListener('click', openCalFixturesModal);
      document.getElementById('cal-ics-btn')?.addEventListener('click', exportCalendarIcs);

      document.getElementById('cal-copy-btn')?.addEventListener('click', async () => {
        const todayIso = calTodayIso();
        const upcoming = getAllCalendarItems().filter((it) => it.date >= todayIso);
        if (upcoming.length === 0) {
          showToast('No upcoming events to copy.');
          return;
        }
        const tag = (t) => t === 'match' ? '\u26BD' : t === 'practice' ? '\uD83D\uDCCB' : '\uD83D\uDCC5';
        const lines = ['BENZOFURY FC — UPCOMING SCHEDULE'];
        upcoming.forEach((it) => {
          const bits = [calFormatPrettyDate(it.date)];
          if (it.time) bits.push(calFormatTime12(it.time));
          if (it.venue) bits.push(it.venue);
          lines.push(`${tag(it.type)} ${it.title} — ${bits.join(', ')}`);
        });
        try {
          await navigator.clipboard.writeText(lines.join('\n'));
          showToast('Schedule copied for WhatsApp!');
        } catch (e) {
          showToast('Could not copy automatically.');
        }
      });

      document.querySelectorAll('#cal-filters .sp-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          calUi.filter = btn.dataset.calFilter || 'ALL';
          document.querySelectorAll('#cal-filters .sp-chip').forEach((b) => b.classList.toggle('is-active', b === btn));
          renderCalendar();
        });
      });

      // Event Modal bindings
      document.getElementById('cal-modal-close')?.addEventListener('click', closeCalEventModal);
      document.getElementById('cal-modal-cancel')?.addEventListener('click', closeCalEventModal);
      document.getElementById('cal-event-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'cal-event-modal') closeCalEventModal();
      });
      document.getElementById('cal-modal-delete')?.addEventListener('click', () => {
        if (!calUi.editingEventId) return;
        const cal = ensureCalendarState();
        const found = cal.events.find((e) => e.id === calUi.editingEventId);
        if (!found) return;
        if (!window.confirm(`Delete "${found.title}"?`)) return;
        cal.events = cal.events.filter((e) => e.id !== calUi.editingEventId);
        closeCalEventModal();
        renderCalendar();
        saveToStorage(false, `Deleted calendar event: ${found.title}`);
        showToast('Removed from calendar');
      });
      document.getElementById('cal-event-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const type = document.getElementById('cal-inp-type').value;
        const date = document.getElementById('cal-inp-date').value;
        const title = document.getElementById('cal-inp-title').value.trim();
        const time = document.getElementById('cal-inp-time').value;
        const venue = document.getElementById('cal-inp-venue').value.trim();
        const notes = document.getElementById('cal-inp-notes').value.trim();
        if (!date || !title) return;
        const cal = ensureCalendarState();
        if (calUi.editingEventId) {
          const ev = cal.events.find((x) => x.id === calUi.editingEventId);
          if (ev) Object.assign(ev, { type, date, title, time, venue, notes });
          showToast(`Updated "${title}"`);
        } else {
          cal.events.push({ id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, type, date, title, time, venue, notes });
          showToast(`Added "${title}" to Calendar`);
        }
        calUi.selectedDate = date;
        const [y, m] = date.split('-').map(Number);
        if (y && m) { calUi.year = y; calUi.month = m - 1; }
        closeCalEventModal();
        renderCalendar();
        saveToStorage(false, `Updated calendar: ${title}`);
      });

      // Fixture Scheduler Modal bindings
      const closeFx = () => document.getElementById('cal-fx-modal')?.classList.remove('is-open');
      document.getElementById('cal-fx-modal-close')?.addEventListener('click', closeFx);
      document.getElementById('cal-fx-modal-cancel')?.addEventListener('click', closeFx);
      document.getElementById('cal-fx-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'cal-fx-modal') closeFx();
      });
      document.getElementById('cal-fx-modal-save')?.addEventListener('click', () => {
        const cal = ensureCalendarState();
        let count = 0;
        document.querySelectorAll('#cal-fx-sched-list .cal-fx-sched-row').forEach((row) => {
          const fxId = row.dataset.fxId;
          const date = row.querySelector('.cal-fx-date')?.value || '';
          const time = row.querySelector('.cal-fx-time')?.value || '';
          const venue = row.querySelector('.cal-fx-venue')?.value.trim() || '';
          if (date) {
            cal.fixtureSchedule[fxId] = { date, time, venue };
            count++;
          } else {
            delete cal.fixtureSchedule[fxId];
          }
        });
        closeFx();
        renderCalendar();
        saveToStorage(false, `Updated MSL 2027 fixture dates (${count} scheduled)`);
        showToast(`Saved fixture dates (${count} scheduled)`);
      });

      // WhatsApp Remind Squad Modal bindings
      const closeRemind = () => document.getElementById('cal-remind-modal')?.classList.remove('is-open');
      document.getElementById('cal-remind-close')?.addEventListener('click', closeRemind);
      document.getElementById('cal-remind-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'cal-remind-modal') closeRemind();
      });
      document.getElementById('cal-remind-next-btn')?.addEventListener('click', () => {
        const todayIso = calTodayIso();
        const upcoming = getAllCalendarItems().filter((it) => it.date >= todayIso);
        const nextMatch = upcoming.find((it) => it.type === 'match') || upcoming[0] || getAllCalendarItems()[0];
        if (!nextMatch) {
          showToast('Add a match or event on the Calendar first!');
          return;
        }
        openCalRemindModal(nextMatch);
      });
      document.getElementById('cal-remind-report')?.addEventListener('change', (e) => {
        if (!calRemindUi.item) return;
        const msgEl = document.getElementById('cal-remind-msg');
        if (msgEl) msgEl.value = buildReminderMessage(calRemindUi.item, e.target.value || '');
      });
      document.getElementById('cal-remind-copy-group')?.addEventListener('click', async () => {
        const text = (document.getElementById('cal-remind-msg')?.value || '').trim();
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          showToast('Copied message for WhatsApp Group!');
        } catch (e) {
          showToast('Select & copy the message box manually.');
        }
      });
      document.getElementById('cal-remind-sync-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        if (!authState.usingServer || !authState.user) {
          showToast('Sign in to sync Google Sheet.');
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Syncing...';
        try {
          const res = await fetch('/api/players/sync-sheet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Sheet sync failed.');
          if (Array.isArray(data.players)) {
            playerProfiles = {};
            data.players.forEach((p) => { playerProfiles[p.id] = p; });
          }
          renderCalRemindList();
          showToast(`Synced sheet! Updated ${data.updated ?? 0} players.`);
        } catch (err) {
          showToast(err.message || 'Could not sync Google Sheet.');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Sync Sheet';
        }
      });
      document.getElementById('cal-remind-fit-btn')?.addEventListener('click', () => {
        calRemindUi.fitOnly = true;
        renderCalRemindList();
      });
      document.getElementById('cal-remind-all-btn')?.addEventListener('click', () => {
        calRemindUi.fitOnly = false;
        renderCalRemindList();
      });
      document.getElementById('cal-remind-reset-sent')?.addEventListener('click', () => {
        if (!calRemindUi.item) return;
        const m = loadRemindSentMap();
        delete m[calRemindUi.item.id];
        saveRemindSentMap(m);
        renderCalRemindList();
        showToast('Reset sent checkmarks for this event.');
      });

      renderCalendar();
    }

