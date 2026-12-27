    /* =========================================================================
       MSL 2027 GROUPS, FIXTURES & AUTO-SEEDED KNOCKOUT BRACKET
    ========================================================================= */
let fxFilter = 'ALL';
    const fxEditingGroups = new Set();

    function computeGroupStandings(groupKey) {
      const teams = (MSL_2027_GROUPS[groupKey] || []).map((t) => ({
        slot: t.slot,
        name: t.name,
        isBenzo: !!t.isBenzo,
        p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0,
      }));
      const bySlot = {};
      teams.forEach((t) => { bySlot[t.slot] = t; });

      const scores = (state.tournament2027 && state.tournament2027.scores) || {};
      MSL_2027_FIXTURES.forEach((m) => {
        if (m.group !== groupKey) return;
        const sc = scores[String(m.id)];
        if (!sc || sc.s1 === '' || sc.s2 === '' || sc.s1 === null || sc.s2 === null || sc.s1 === undefined || sc.s2 === undefined) return;
        const g1 = Number(sc.s1);
        const g2 = Number(sc.s2);
        if (Number.isNaN(g1) || Number.isNaN(g2)) return;
        const a = bySlot[m.s1];
        const b = bySlot[m.s2];
        if (!a || !b) return;
        a.p++; b.p++;
        a.gf += g1; a.ga += g2;
        b.gf += g2; b.ga += g1;
        if (g1 > g2) { a.w++; a.pts += 3; b.l++; }
        else if (g2 > g1) { b.w++; b.pts += 3; a.l++; }
        else { a.d++; b.d++; a.pts += 1; b.pts += 1; }
      });

      const overrides = (state.tournament2027 && state.tournament2027.tableOverrides && state.tournament2027.tableOverrides[groupKey]) || {};
      teams.forEach((t) => {
        const ov = overrides[t.slot];
        if (ov && typeof ov === 'object') {
          ['p', 'w', 'd', 'l', 'gf', 'ga', 'pts'].forEach((k) => {
            if (ov[k] !== undefined && ov[k] !== '' && ov[k] !== null) {
              const n = Number(ov[k]);
              if (!Number.isNaN(n)) t[k] = n;
            }
          });
        }
        t.gd = t.gf - t.ga;
      });

      teams.sort((a, b) => (b.pts - a.pts) || (b.gd - a.gd) || (b.gf - a.gf) || a.slot.localeCompare(b.slot));
      return teams;
    }

    function renderGroupCards2027() {
      const grid = document.getElementById('fx-groups-grid');
      if (!grid) return;
      grid.innerHTML = '';

      ['A', 'B', 'C', 'D'].forEach((gk) => {
        const isEditing = fxEditingGroups.has(gk);
        const rows = computeGroupStandings(gk);
        const hasOverrides = !!(state.tournament2027 && state.tournament2027.tableOverrides && state.tournament2027.tableOverrides[gk] && Object.keys(state.tournament2027.tableOverrides[gk]).length);

        const card = document.createElement('div');
        card.className = `fx-group-card${gk === 'C' ? ' is-benzo-group' : ''}`;

        const head = document.createElement('div');
        head.className = 'fx-group-head';
        head.innerHTML = `<span class="fx-group-title">Group ${gk}${gk === 'C' ? ' &bull; Benzofury' : ''}</span>`;
        const btnWrap = document.createElement('div');
        btnWrap.style.cssText = 'display:flex;gap:6px;align-items:center;';
        if (hasOverrides) {
          const resetAuto = document.createElement('button');
          resetAuto.type = 'button';
          resetAuto.className = 'tool-btn';
          resetAuto.style.cssText = 'height:24px;padding:0 8px;font-size:10.5px;';
          resetAuto.textContent = 'Reset Auto';
          resetAuto.addEventListener('click', () => {
            if (state.tournament2027 && state.tournament2027.tableOverrides) {
              delete state.tournament2027.tableOverrides[gk];
            }
            renderGroupCards2027();
            renderKnockoutBracket();
            saveToStorage(false, `Reset Group ${gk} table to auto`);
            showToast(`Group ${gk} reverted to auto standings`);
          });
          btnWrap.appendChild(resetAuto);
        }
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'tool-btn';
        editBtn.style.cssText = 'height:24px;padding:0 9px;font-size:10.5px;';
        editBtn.textContent = isEditing ? 'Done' : 'Edit Table';
        editBtn.addEventListener('click', () => {
          if (fxEditingGroups.has(gk)) fxEditingGroups.delete(gk);
          else fxEditingGroups.add(gk);
          renderGroupCards2027();
        });
        btnWrap.appendChild(editBtn);
        head.appendChild(btnWrap);
        card.appendChild(head);

        const wrap = document.createElement('div');
        wrap.className = 'fx-table-wrap';
        const tbl = document.createElement('table');
        tbl.className = 'fx-table';
        tbl.innerHTML = '<thead><tr><th>Team</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">GF</th><th class="num">GA</th><th class="num">GD</th><th class="num">Pts</th></tr></thead>';
        const tbody = document.createElement('tbody');
        rows.forEach((t) => {
          const tr = document.createElement('tr');
          if (t.isBenzo) tr.className = 'is-benzo-row';
          const tdName = document.createElement('td');
          tdName.style.fontWeight = t.isBenzo ? '800' : '600';
          tdName.textContent = t.isBenzo ? `${t.name} (FC)` : t.name;
          tr.appendChild(tdName);

          const cols = ['p', 'w', 'd', 'l', 'gf', 'ga', 'gd', 'pts'];
          cols.forEach((k) => {
            const td = document.createElement('td');
            td.className = `num${k === 'pts' ? ' fx-pts' : ''}`;
            if (isEditing && k !== 'gd') {
              const inp = document.createElement('input');
              inp.type = 'number';
              inp.className = 'fx-score-input';
              inp.style.width = '34px';
              inp.style.height = '24px';
              inp.value = String(t[k]);
              inp.addEventListener('change', () => {
                if (!state.tournament2027 || typeof state.tournament2027 !== 'object') {
                  state.tournament2027 = { scores: {}, koScores: {}, tableOverrides: {} };
                }
                if (!state.tournament2027.tableOverrides) state.tournament2027.tableOverrides = {};
                if (!state.tournament2027.tableOverrides[gk]) state.tournament2027.tableOverrides[gk] = {};
                if (!state.tournament2027.tableOverrides[gk][t.slot]) state.tournament2027.tableOverrides[gk][t.slot] = {};
                state.tournament2027.tableOverrides[gk][t.slot][k] = Number(inp.value) || 0;
                renderGroupCards2027();
                renderKnockoutBracket();
                saveToStorage(false, `Edited Group ${gk} table: ${t.name}`);
              });
              td.appendChild(inp);
            } else {
              td.textContent = k === 'gd' && t.gd > 0 ? `+${t.gd}` : String(t[k]);
            }
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        wrap.appendChild(tbl);
        card.appendChild(wrap);
        grid.appendChild(card);
      });
    }

    function renderFixtures2027() {
      const scores = (state.tournament2027 && state.tournament2027.scores) || {};
      const playedCount = MSL_2027_FIXTURES.filter((m) => {
        const sc = scores[String(m.id)];
        return sc && sc.s1 !== '' && sc.s2 !== '' && sc.s1 !== null && sc.s2 !== null && sc.s1 !== undefined && sc.s2 !== undefined;
      }).length;
      const elPlayed = document.getElementById('fx-stat-played');
      const elLeft = document.getElementById('fx-stat-left');
      if (elPlayed) elPlayed.textContent = String(playedCount);
      if (elLeft) elLeft.textContent = String(MSL_2027_FIXTURES.length - playedCount);

      renderGroupCards2027();

      const tbody = document.getElementById('fx-tbody');
      if (!tbody) return;
      tbody.innerHTML = '';

      const filtered = MSL_2027_FIXTURES.filter((m) => {
        if (fxFilter === 'ALL') return true;
        if (fxFilter === 'BENZO') return !!m.isBenzo;
        return m.group === fxFilter;
      });
      const countPill = document.getElementById('fx-count-pill');
      if (countPill) countPill.textContent = `${filtered.length} Match${filtered.length === 1 ? '' : 'es'}`;

      filtered.forEach((m) => {
        const sc = scores[String(m.id)] || { s1: '', s2: '' };
        const hasScore = sc.s1 !== '' && sc.s2 !== '' && sc.s1 !== null && sc.s2 !== null && sc.s1 !== undefined && sc.s2 !== undefined;
        const tr = document.createElement('tr');
        if (m.isBenzo) tr.className = 'is-benzo-row';

        tr.innerHTML = `
          <td class="num" style="color:var(--text-muted);font-weight:700;">${m.id}</td>
          <td class="num" style="font-weight:800;color:#7dd3fc;">${m.group}</td>
          <td style="font-weight:${m.s1 === 'C1' ? '800' : '600'};color:${m.s1 === 'C1' ? '#e0f2fe' : '#f8fafc'};">${m.t1}</td>
          <td style="text-align:center;">
            <span class="fx-score-cell">
              <input class="fx-score-input" type="number" min="0" max="99" placeholder="-" value="${hasScore || sc.s1 !== '' ? sc.s1 : ''}" data-mid="${m.id}" data-side="s1" aria-label="${m.t1} score" />
              <span style="color:var(--text-muted);font-weight:800;">:</span>
              <input class="fx-score-input" type="number" min="0" max="99" placeholder="-" value="${hasScore || sc.s2 !== '' ? sc.s2 : ''}" data-mid="${m.id}" data-side="s2" aria-label="${m.t2} score" />
            </span>
          </td>
          <td style="font-weight:${m.s2 === 'C1' ? '800' : '600'};color:${m.s2 === 'C1' ? '#e0f2fe' : '#f8fafc'};">${m.t2}</td>
          <td style="text-align:center;">
            <span style="display:inline-flex;align-items:center;gap:6px;justify-content:center;">
              <span class="fx-status-pill${hasScore ? ' is-ft' : ''}">${hasScore ? 'FT' : 'Upcoming'}</span>
              <button type="button" class="tool-btn fx-reset-match" data-mid="${m.id}" title="Reset match score" style="height:22px;padding:0 7px;font-size:10px;opacity:${hasScore || sc.s1 !== '' || sc.s2 !== '' ? '1' : '0.35'};" ${hasScore || sc.s1 !== '' || sc.s2 !== '' ? '' : 'disabled'}>&#8634;</button>
            </span>
          </td>
        `;

        const statusPill = tr.querySelector('.fx-status-pill');
        const resetBtn = tr.querySelector('.fx-reset-match');
        const syncResetBtn = (s1, s2) => {
          if (!resetBtn) return;
          const active = (s1 !== '' && s1 !== null && s1 !== undefined) || (s2 !== '' && s2 !== null && s2 !== undefined);
          resetBtn.disabled = !active;
          resetBtn.style.opacity = active ? '1' : '0.35';
        };
        const applyScoreUpdate = (e) => {
          const mid = e.target.dataset.mid;
          const side = e.target.dataset.side;
          const val = e.target.value === '' ? '' : Math.max(0, Math.min(99, Number(e.target.value) || 0));
          if (!state.tournament2027 || typeof state.tournament2027 !== 'object') {
            state.tournament2027 = { scores: {}, koScores: {}, tableOverrides: {} };
          }
          if (!state.tournament2027.scores) state.tournament2027.scores = {};
          const prev = state.tournament2027.scores[mid] || { s1: '', s2: '' };
          prev[side] = val;
          state.tournament2027.scores[mid] = prev;
          const bothSet = prev.s1 !== '' && prev.s2 !== '' && prev.s1 !== null && prev.s2 !== null;
          if (statusPill) {
            statusPill.textContent = bothSet ? 'FT' : 'Upcoming';
            statusPill.classList.toggle('is-ft', bothSet);
          }
          syncResetBtn(prev.s1, prev.s2);
          renderGroupCards2027();
          renderKnockoutBracket();
          saveToStorage(false, `Updated MSL 2027 score: ${m.t1} vs ${m.t2}`);
        };
        resetBtn?.addEventListener('click', () => {
          if (state.tournament2027 && state.tournament2027.scores) {
            delete state.tournament2027.scores[String(m.id)];
          }
          tr.querySelectorAll('.fx-score-input').forEach((inp) => { inp.value = ''; });
          if (statusPill) {
            statusPill.textContent = 'Upcoming';
            statusPill.classList.remove('is-ft');
          }
          syncResetBtn('', '');
          renderGroupCards2027();
          renderKnockoutBracket();
          saveToStorage(false, `Reset MSL 2027 match: ${m.t1} vs ${m.t2}`);
          showToast(`Reset: ${m.t1} vs ${m.t2}`);
        });

        tr.querySelectorAll('.fx-score-input').forEach((inp) => {
          inp.addEventListener('input', applyScoreUpdate);
          inp.addEventListener('change', applyScoreUpdate);
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              const otherSide = inp.dataset.side === 's1' ? 's2' : 's1';
              const otherInp = tr.querySelector(`.fx-score-input[data-side="${otherSide}"]`);
              if (otherInp && otherInp.value === '' && inp.value !== '') {
                otherInp.value = '0';
                otherInp.dispatchEvent(new Event('input', { bubbles: true }));
              }
              inp.blur();
            }
          });
        });
        tbody.appendChild(tr);
      });
      renderKnockoutBracket();
    }

    function getQualifiedLabel(groupKey, rankIdx) {
      const rows = computeGroupStandings(groupKey);
      const isComplete = rows.every((t) => t.p >= 2);
      const fallback = `${rankIdx === 0 ? '1st' : '2nd'} of ${groupKey}`;
      if (!isComplete || !rows[rankIdx]) {
        return { name: fallback, hint: '', isBenzo: false, decided: false };
      }
      const team = rows[rankIdx];
      return { name: team.name, hint: fallback, isBenzo: !!team.isBenzo, decided: true };
    }

    function getKoScore(key) {
      const ko = (state.tournament2027 && state.tournament2027.koScores) || {};
      return ko[key] || { s1: '', s2: '' };
    }

    function getKoWinner(key, t1, t2) {
      const sc = getKoScore(key);
      if (sc.s1 === '' || sc.s2 === '' || sc.s1 === null || sc.s2 === null) return { win: 0, tied: false };
      const g1 = Number(sc.s1), g2 = Number(sc.s2);
      if (!Number.isFinite(g1) || !Number.isFinite(g2)) return { win: 0, tied: false };
      if (g1 > g2) return { win: 1, tied: false };
      if (g2 > g1) return { win: 2, tied: false };
      return { win: 0, tied: true };
    }

    function buildKoMatchCard(key, heading, t1, t2, isFinal = false) {
      const sc = getKoScore(key);
      const res = getKoWinner(key, t1, t2);
      const card = document.createElement('div');
      card.className = `ko-match${isFinal ? ' is-final-card' : ''}`;

      const statusText = res.tied ? 'TIE (Add pen/decider)' : res.win ? 'FT' : 'Upcoming';
      const hasAnyKoScore = (sc.s1 !== '' && sc.s1 !== null && sc.s1 !== undefined) || (sc.s2 !== '' && sc.s2 !== null && sc.s2 !== undefined);
      const head = document.createElement('div');
      head.className = 'ko-match-head';
      head.innerHTML = `<span>${heading}</span><span style="display:inline-flex;align-items:center;gap:5px;"><span class="fx-status-pill${res.win ? ' is-ft' : ''}" style="font-size:9px;">${statusText}</span>${hasAnyKoScore ? `<button type="button" class="tool-btn ko-reset-btn" title="Reset match" style="height:20px;padding:0 6px;font-size:10px;">&#8634;</button>` : ''}</span>`;
      head.querySelector('.ko-reset-btn')?.addEventListener('click', () => {
        if (state.tournament2027 && state.tournament2027.koScores) {
          delete state.tournament2027.koScores[key];
        }
        renderKnockoutBracket();
        saveToStorage(false, `Reset MSL 2027 ${heading}`);
        showToast(`Reset: ${heading}`);
      });
      card.appendChild(head);

      const makeRow = (team, side, isWinner) => {
        const row = document.createElement('div');
        row.className = `ko-team-row${isWinner ? ' is-winner' : (team.isBenzo ? ' is-benzo' : '')}`;
        const lbl = document.createElement('span');
        lbl.className = 'ko-team-label';
        lbl.innerHTML = `${team.name}${team.isBenzo ? ' (FC)' : ''}${team.hint ? `<span class="ko-team-sub">${team.hint}</span>` : ''}`;
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = '0';
        inp.max = '99';
        inp.placeholder = '-';
        inp.className = 'fx-score-input';
        inp.value = (sc[side] !== '' && sc[side] !== null && sc[side] !== undefined) ? sc[side] : '';
        inp.addEventListener('change', (e) => {
          const val = e.target.value === '' ? '' : Math.max(0, Math.min(99, Number(e.target.value) || 0));
          if (!state.tournament2027 || typeof state.tournament2027 !== 'object') state.tournament2027 = { scores: {}, koScores: {}, tableOverrides: {} };
          if (!state.tournament2027.koScores) state.tournament2027.koScores = {};
          const prev = state.tournament2027.koScores[key] || { s1: '', s2: '' };
          prev[side] = val;
          state.tournament2027.koScores[key] = prev;
          renderKnockoutBracket();
          saveToStorage(false, `Updated MSL 2027 ${heading}: ${t1.name} vs ${t2.name}`);
        });
        row.appendChild(lbl);
        row.appendChild(inp);
        return row;
      };

      card.appendChild(makeRow(t1, 's1', res.win === 1));
      card.appendChild(makeRow(t2, 's2', res.win === 2));
      return { card, winner: res.win === 1 ? t1 : res.win === 2 ? t2 : null };
    }

    function renderKnockoutBracket() {
      const wrap = document.getElementById('ko-bracket');
      if (!wrap) return;
      wrap.innerHTML = '';

      const qfDefs = [
        { key: 'q1', label: 'Match (i) \u2022 QF 1',   t1: getQualifiedLabel('A', 0), t2: getQualifiedLabel('C', 1) },
        { key: 'q2', label: 'Match (ii) \u2022 QF 2',  t1: getQualifiedLabel('B', 0), t2: getQualifiedLabel('D', 1) },
        { key: 'q3', label: 'Match (iii) \u2022 QF 3', t1: getQualifiedLabel('C', 0), t2: getQualifiedLabel('A', 1) },
        { key: 'q4', label: 'Match (iv) \u2022 QF 4',  t1: getQualifiedLabel('D', 0), t2: getQualifiedLabel('B', 1) },
      ];
      const qfCol = document.createElement('div');
      qfCol.className = 'ko-col';
      qfCol.innerHTML = '<div class="ko-col-title">Quarter-Finals</div>';
      const qfWinners = {};
      qfDefs.forEach((q) => {
        const built = buildKoMatchCard(q.key, q.label, q.t1, q.t2);
        qfWinners[q.key] = built.winner;
        qfCol.appendChild(built.card);
      });

      const sfCol = document.createElement('div');
      sfCol.className = 'ko-col';
      sfCol.innerHTML = '<div class="ko-col-title">Semi-Finals</div>';
      const sf1 = buildKoMatchCard(
        'sf1', 'Semi-Final 1',
        qfWinners.q1 || { name: 'Winner of (i)', hint: '', isBenzo: false },
        qfWinners.q2 || { name: 'Winner of (ii)', hint: '', isBenzo: false }
      );
      const sf2 = buildKoMatchCard(
        'sf2', 'Semi-Final 2',
        qfWinners.q3 || { name: 'Winner of (iii)', hint: '', isBenzo: false },
        qfWinners.q4 || { name: 'Winner of (iv)', hint: '', isBenzo: false }
      );
      sfCol.appendChild(sf1.card);
      sfCol.appendChild(sf2.card);

      const fCol = document.createElement('div');
      fCol.className = 'ko-col is-final';
      fCol.innerHTML = '<div class="ko-col-title">&#127942; Final</div>';
      const fin = buildKoMatchCard(
        'final', 'MSL 2027 Final',
        sf1.winner || { name: 'Winner of SF 1', hint: '', isBenzo: false },
        sf2.winner || { name: 'Winner of SF 2', hint: '', isBenzo: false },
        true
      );
      fCol.appendChild(fin.card);

      if (fin.winner) {
        const champ = document.createElement('div');
        champ.className = 'ko-champ-banner';
        champ.textContent = `\uD83C\uDFC6 Champion: ${fin.winner.name}${fin.winner.isBenzo ? ' FC' : ''}!`;
        fCol.appendChild(champ);
      }

      wrap.appendChild(qfCol);
      wrap.appendChild(sfCol);
      wrap.appendChild(fCol);
    }

    function bindFixtures2027() {
      document.querySelectorAll('#fx-filters .sp-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          fxFilter = btn.dataset.fxFilter || 'ALL';
          document.querySelectorAll('#fx-filters .sp-chip').forEach((b) => b.classList.toggle('is-active', b === btn));
          renderFixtures2027();
        });
      });
      renderFixtures2027();
    }

