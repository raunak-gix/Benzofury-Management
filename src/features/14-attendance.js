    /* =========================================================================
       PLAYER ATTENDANCE TRACKER (EXCEL-STYLE CHECKBOX SHEET)
    ========================================================================= */
    function todayIsoDate() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function formatOrdinal(n) {
      const s = ['th', 'st', 'nd', 'rd'];
      const v = n % 100;
      return n + (s[(v - 20) % 10] || s[v] || s[0]);
    }

    function ensureAttendanceState() {
      if (!state.attendance || typeof state.attendance !== 'object' || !Array.isArray(state.attendance.sessions)) {
        const today = todayIsoDate();
        state.attendance = {
          activeSessionId: 'att-s1',
          sessions: [
            { id: 'att-s1', date: today, label: '', marks: {} },
            { id: 'att-s2', date: '', label: '', marks: {} },
            { id: 'att-s3', date: '', label: '', marks: {} },
          ],
        };
      }
      if (state.attendance.sessions.length === 0) {
        state.attendance.sessions.push({ id: `att-${Date.now()}`, date: todayIsoDate(), label: '', marks: {} });
      }
      return state.attendance;
    }

    let attPosFilter = 'ALL';

    function renderAttendance() {
      const thead = document.getElementById('att-thead');
      const tbody = document.getElementById('att-tbody');
      if (!thead || !tbody) return;

      const att = ensureAttendanceState();
      const sessions = att.sessions;
      sessions.forEach((s) => { if (!s.marks || typeof s.marks !== 'object') s.marks = {}; });

      const allPlayers = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES]
        .sort((a, b) => (POS_GROUP_ORDER[getPlayerPos(a)] ?? 9) - (POS_GROUP_ORDER[getPlayerPos(b)] ?? 9) || a.fullName.localeCompare(b.fullName));

      const filtered = allPlayers.filter((pl) => attPosFilter === 'ALL' || getPlayerPos(pl) === attPosFilter);
      const countEl = document.getElementById('att-count-pill');
      if (countEl) countEl.textContent = `${filtered.length} Player${filtered.length === 1 ? '' : 's'}`;
      const headingEl = document.getElementById('att-active-heading');
      if (headingEl) headingEl.textContent = `Attendance Sheet \u2022 ${sessions.length} Session${sessions.length === 1 ? '' : 's'}`;

      thead.innerHTML = '';
      const htr = document.createElement('tr');
      const thPlayer = document.createElement('th');
      thPlayer.className = 'att-sticky-left';
      thPlayer.textContent = 'Player';
      htr.appendChild(thPlayer);

      sessions.forEach((s, idx) => {
        const th = document.createElement('th');
        th.className = 'att-col-th';
        const ordRow = document.createElement('div');
        ordRow.className = 'att-col-ord';
        const ordTxt = document.createElement('span');
        ordTxt.textContent = formatOrdinal(idx + 1);
        ordRow.appendChild(ordTxt);
        if (sessions.length > 1) {
          const del = document.createElement('span');
          del.className = 'att-col-del';
          del.textContent = '\u00d7';
          del.title = `Remove ${formatOrdinal(idx + 1)} session`;
          del.addEventListener('click', () => {
            att.sessions.splice(idx, 1);
            renderAttendance();
            saveToStorage(false, `Removed ${formatOrdinal(idx + 1)} attendance session`);
          });
          ordRow.appendChild(del);
        }
        th.appendChild(ordRow);

        const subText = s.label || (s.date ? s.date.slice(5) : '');
        if (subText) {
          const sub = document.createElement('div');
          sub.className = 'att-col-date';
          sub.textContent = subText;
          sub.title = [s.date, s.label].filter(Boolean).join(' — ');
          th.appendChild(sub);
        }

        const allChecked = allPlayers.every((p) => s.marks[p.id] === 'P' || s.marks[p.id] === 'L' || s.marks[p.id] === true);
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'att-col-all-btn';
        toggleBtn.textContent = allChecked ? 'Clear' : 'All';
        toggleBtn.addEventListener('click', () => {
          allPlayers.forEach((p) => {
            if (allChecked) delete s.marks[p.id];
            else s.marks[p.id] = 'P';
          });
          renderAttendance();
          saveToStorage(false, `${allChecked ? 'Cleared' : 'Checked all'} in ${formatOrdinal(idx + 1)} session`);
        });
        th.appendChild(toggleBtn);
        htr.appendChild(th);
      });

      const thPct = document.createElement('th');
      thPct.className = 'att-sticky-right';
      thPct.innerHTML = '<span class="att-pct-head-full">Attendance %</span><span class="att-pct-head-short">%</span>';
      htr.appendChild(thPct);
      thead.appendChild(htr);

      const totalSessions = sessions.length;
      let totalChecks = 0;
      let totalPctSum = 0;
      tbody.innerHTML = '';

      allPlayers.forEach((pl) => {
        let presentCount = 0;
        sessions.forEach((s) => {
          const m = s.marks[pl.id];
          if (m === 'P' || m === 'L' || m === true) presentCount++;
        });
        totalChecks += presentCount;
        const pct = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : 0;
        totalPctSum += pct;

        if (attPosFilter !== 'ALL' && getPlayerPos(pl) !== attPosFilter) return;

        const natPos = getPlayerPos(pl);
        const photoUrl = getPlayerPhoto(pl.id);
        const barCls = pct >= 75 ? '' : pct >= 50 ? ' is-mid' : ' is-low';

        const tr = document.createElement('tr');
        const tdName = document.createElement('td');
        tdName.className = 'att-sticky-left';
        tdName.innerHTML = `
          <div class="att-player-cell" style="display:flex;align-items:center;gap:8px;">
            ${photoUrl ? `<img src="${photoUrl}" alt="${pl.name}" class="player-avatar-mini" style="width:24px;height:24px;" />` : ''}
            <span class="role-badge att-pos-badge ${natPos.toLowerCase()}" style="font-size:8.5px;min-width:28px;padding:1px 4px;">${natPos}</span>
            <span class="att-name-full" style="font-weight:700;color:#f8fafc;">${pl.fullName}</span>
            <span class="att-name-short" style="font-weight:700;color:#f8fafc;overflow:hidden;text-overflow:ellipsis;max-width:78px;">${pl.name}</span>
          </div>
        `;
        tr.appendChild(tdName);

        sessions.forEach((s, idx) => {
          const td = document.createElement('td');
          td.className = 'att-check-cell';
          const chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.className = 'att-checkbox';
          const m = s.marks[pl.id];
          chk.checked = m === 'P' || m === 'L' || m === true;
          const toggleMark = () => {
            if (chk.checked) s.marks[pl.id] = 'P';
            else delete s.marks[pl.id];
            renderAttendance();
            saveToStorage(false, `${pl.name} ${chk.checked ? 'present' : 'absent'} (${formatOrdinal(idx + 1)} session)`);
          };
          chk.addEventListener('change', toggleMark);
          td.addEventListener('click', (ev) => {
            if (ev.target === chk) return;
            chk.checked = !chk.checked;
            toggleMark();
          });
          td.appendChild(chk);
          tr.appendChild(td);
        });

        const tdPct = document.createElement('td');
        tdPct.className = 'att-sticky-right';
        const pctColor = pct >= 75 ? '#6ee7b7' : pct >= 50 ? '#fde047' : '#fda4af';
        tdPct.innerHTML = `
          <div class="att-pct-wrap">
            <div class="att-bar"><div class="att-bar-fill${barCls}" style="width:${pct}%;"></div></div>
            <span class="att-pct-full" style="font-size:11px;font-weight:900;min-width:52px;text-align:right;font-variant-numeric:tabular-nums;color:${pctColor};">${presentCount}/${totalSessions} (${pct}%)</span>
            <span class="att-pct-short" style="font-size:11px;font-weight:900;font-variant-numeric:tabular-nums;color:${pctColor};">${pct}%</span>
          </div>
        `;
        tr.appendChild(tdPct);
        tbody.appendChild(tr);
      });

      const possibleChecks = allPlayers.length * totalSessions;
      const absentChecks = Math.max(0, possibleChecks - totalChecks);
      const sEl = document.getElementById('att-stat-sessions');
      const pEl = document.getElementById('att-stat-present');
      const lEl = document.getElementById('att-stat-late');
      const aEl = document.getElementById('att-stat-absent');
      const avgEl = document.getElementById('att-stat-avg');
      if (sEl) sEl.textContent = totalSessions;
      if (pEl) pEl.textContent = totalChecks;
      if (lEl) lEl.textContent = allPlayers.length;
      if (aEl) aEl.textContent = absentChecks;
      if (avgEl) avgEl.textContent = allPlayers.length > 0 ? `${Math.round(totalPctSum / allPlayers.length)}%` : '0%';
      const lLbl = lEl?.nextElementSibling;
      if (lLbl) lLbl.textContent = 'Players';
    }

    function bindAttendance() {
      const dateInp = document.getElementById('att-date-input');
      if (dateInp && !dateInp.value) dateInp.value = todayIsoDate();

      document.getElementById('att-add-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const att = ensureAttendanceState();
        const date = (document.getElementById('att-date-input').value || '').trim();
        const label = (document.getElementById('att-title-input').value || '').trim();
        att.sessions.push({ id: `att-${Date.now()}`, date, label, marks: {} });
        document.getElementById('att-title-input').value = '';
        renderAttendance();
        saveToStorage(false, `Added ${formatOrdinal(att.sessions.length)} attendance session`);
        showToast(`Added ${formatOrdinal(att.sessions.length)} session column!`);
      });

      document.getElementById('att-copy-btn')?.addEventListener('click', async () => {
        const att = ensureAttendanceState();
        const all = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES]
          .sort((a, b) => (POS_GROUP_ORDER[getPlayerPos(a)] ?? 9) - (POS_GROUP_ORDER[getPlayerPos(b)] ?? 9) || a.fullName.localeCompare(b.fullName));
        const total = att.sessions.length;
        const lines = [`BENZOFURY FC ATTENDANCE (${total} Sessions)`];
        all.forEach((pl) => {
          const p = att.sessions.filter((s) => s.marks[pl.id] === 'P' || s.marks[pl.id] === 'L' || s.marks[pl.id] === true).length;
          const pct = total > 0 ? Math.round((p / total) * 100) : 0;
          lines.push(`\u2022 ${pl.fullName}: ${p}/${total} (${pct}%)`);
        });
        try {
          await navigator.clipboard.writeText(lines.join('\n'));
          showToast('Attendance sheet copied for WhatsApp!');
        } catch (e) {
          showToast('Could not copy automatically.');
        }
      });

      document.getElementById('att-csv-btn')?.addEventListener('click', () => {
        const att = ensureAttendanceState();
        const all = [...DEFAULT_STARTING_XI, ...DEFAULT_SUBSTITUTES]
          .sort((a, b) => (POS_GROUP_ORDER[getPlayerPos(a)] ?? 9) - (POS_GROUP_ORDER[getPlayerPos(b)] ?? 9) || a.fullName.localeCompare(b.fullName));
        const headers = ['Player', 'Position', ...att.sessions.map((s, i) => `${formatOrdinal(i + 1)}${s.date ? ' (' + s.date + ')' : ''}`), 'Present', 'Total', 'Percentage'];
        const rows = all.map((pl) => {
          let cnt = 0;
          const cols = att.sessions.map((s) => {
            const ok = s.marks[pl.id] === 'P' || s.marks[pl.id] === 'L' || s.marks[pl.id] === true;
            if (ok) cnt++;
            return ok ? '1' : '0';
          });
          const pct = att.sessions.length > 0 ? Math.round((cnt / att.sessions.length) * 100) : 0;
          return [pl.fullName, getPlayerPos(pl), ...cols, cnt, att.sessions.length, `${pct}%`];
        });
        const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'benzofury-attendance-2027.csv';
        a.click();
        showToast('Exported CSV for Excel!');
      });

      document.querySelectorAll('#att-filters .sp-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          attPosFilter = btn.dataset.attPos || 'ALL';
          document.querySelectorAll('#att-filters .sp-chip').forEach((b) => b.classList.toggle('is-active', b === btn));
          renderAttendance();
        });
      });
      renderAttendance();
    }

    function bootStudio() {
      initPWA();
      bindOpponentEvents();
      bindArchiveEvents();
      bindAiCoach();
      bindAllNewTacticalTools();
      bindPlaybook();
      bindFixtures2027();
      bindAttendance();
      bindPracticeSessions();
      bindCalendar();
      bindNotifications();
      document.getElementById('export-preview-close')?.addEventListener('click', closeExportPreviewModal);
      document.getElementById('export-preview-done')?.addEventListener('click', closeExportPreviewModal);
      document.getElementById('export-preview-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'export-preview-modal') closeExportPreviewModal();
      });
      let scrollSaveTimer = null;
      window.addEventListener('scroll', () => {
        clearTimeout(scrollSaveTimer);
        scrollSaveTimer = setTimeout(() => saveUiView({ scrollY: window.scrollY }), 220);
      }, { passive: true });
      initAuthAndApp();
    }

