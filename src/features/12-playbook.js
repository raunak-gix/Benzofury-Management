    /* =========================================================================
       TACTICAL PLAYBOOK — 8 POPULAR FOOTBALL PLAYS + CUSTOM AI PLAY GENERATOR
    ========================================================================= */
    state.customPlays = Array.isArray(state.customPlays) ? state.customPlays : [];
    let pbCategoryFilter = 'ALL';
function buildPlayMiniPitchSVG(play) {
      const frs = play.frames || [];
      if (frs.length < 2) return '';
      const f0 = frs[0], fLast = frs[frs.length - 1];
      let dots = '';
      let arrows = '';
      (f0.spots || []).forEach((s, idx) => {
        const e = (fLast.spots && fLast.spots[idx]) || s;
        const dist = Math.hypot(e.x - s.x, e.y - s.y);
        if (idx > 0 && dist > 6) {
          arrows += `<line x1="${s.x}" y1="${s.y}" x2="${e.x}" y2="${e.y}" stroke="#fde047" stroke-width="1.3" stroke-dasharray="2.4 1.6" opacity="0.88" marker-end="url(#pbArrow)" />`;
        }
        const fill = idx === 0 ? '#f59e0b' : (idx >= 9 ? '#fb7185' : '#38bdf8');
        dots += `<circle cx="${s.x}" cy="${s.y}" r="2.7" fill="${fill}" stroke="#ffffff" stroke-width="0.65" />`;
      });
      const b0 = f0.ball || { x: 50, y: 50 };
      const bLast = fLast.ball || b0;
      const bDist = Math.hypot(bLast.x - b0.x, bLast.y - b0.y);
      const ballPath = bDist > 5
        ? `<line x1="${b0.x}" y1="${b0.y}" x2="${bLast.x}" y2="${bLast.y}" stroke="#ffffff" stroke-width="1.15" opacity="0.85" />`
        : '';
      return `
        <svg class="pb-mini-pitch" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <marker id="pbArrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4.5" markerHeight="4.5" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#fde047" />
            </marker>
          </defs>
          <rect x="4" y="4" width="92" height="92" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="0.9" />
          <line x1="4" y1="50" x2="96" y2="50" stroke="rgba(255,255,255,0.38)" stroke-width="0.8" />
          <circle cx="50" cy="50" r="11" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="0.8" />
          <rect x="26" y="4" width="48" height="17" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="0.8" />
          <rect x="26" y="79" width="48" height="17" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="0.8" />
          ${arrows}${ballPath}${dots}
          <circle cx="${b0.x}" cy="${b0.y}" r="2.2" fill="#ffffff" stroke="#0f172a" stroke-width="0.6" />
        </svg>
      `;
    }

    function loadPlayIntoPitch(play) {
      if (!play || !Array.isArray(play.frames) || play.frames.length < 2) {
        showToast('This play does not have enough frames to animate.');
        return;
      }
      stopReplay();
      pushHistory();
      const slots = getFormation().slots;
      state.replayFrames = play.frames.map((fr, fi) => {
        const coords = {};
        slots.forEach((slot, idx) => {
          const sp = (fr.spots && fr.spots[idx]) || { x: 50, y: 50 };
          coords[slot.id] = {
            x: Math.max(4, Math.min(96, Number(sp.x) || 50)),
            y: Math.max(4, Math.min(96, Number(sp.y) || 50)),
          };
        });
        return {
          id: `pb-f-${Date.now()}-${fi}`,
          label: `F${fi + 1}`,
          coords,
          ballPos: fr.ball ? { x: Number(fr.ball.x) || 50, y: Number(fr.ball.y) || 50 } : { x: 50, y: 50 },
        };
      });
      state.showBall = true;
      switchPage('studio');
      jumpToReplayFrame(0);
      saveToStorage(false, `Loaded playbook: ${play.name}`);
      showToast(`Loaded "${play.name}" \u2014 playing animation!`);
      setTimeout(() => {
        if (!replayTimer && state.replayFrames.length >= 2) toggleReplay();
      }, 220);
    }

    function renderPlaybook() {
      const grid = document.getElementById('pb-grid');
      const countPill = document.getElementById('pb-count-pill');
      if (!grid) return;

      const customList = Array.isArray(state.customPlays) ? state.customPlays : [];
      const allPlays = [
        ...POPULAR_PLAYS.map((p) => ({ ...p, isCustom: false })),
        ...customList.map((p) => ({ ...p, isCustom: true })),
      ];
      if (countPill) countPill.textContent = `${allPlays.length} Play${allPlays.length === 1 ? '' : 's'}`;

      const filtered = allPlays.filter((p) => {
        if (pbCategoryFilter === 'ALL') return true;
        if (pbCategoryFilter === 'CUSTOM') return p.isCustom;
        return (p.category || '') === pbCategoryFilter;
      });

      grid.innerHTML = '';
      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column:1/-1;font-size:12px;color:var(--text-muted);padding:14px 4px;text-align:center;';
        empty.textContent = pbCategoryFilter === 'CUSTOM'
          ? 'No custom AI plays yet \u2014 describe one above and click Generate AI Play.'
          : 'No plays in this category.';
        grid.appendChild(empty);
        return;
      }

      filtered.forEach((play) => {
        const card = document.createElement('article');
        card.className = 'pb-item';

        const top = document.createElement('div');
        top.className = 'pb-item-top';
        const badge = document.createElement('span');
        const safeCat = String(play.category || 'Attacking').replace(/[^A-Za-z-]/g, '');
        badge.className = `pb-cat-badge cat-${safeCat}`;
        badge.textContent = play.isCustom ? `AI \u2022 ${play.category || 'Custom'}` : (play.category || 'Play');
        top.appendChild(badge);
        if (play.isCustom) {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'tool-btn';
          del.style.cssText = 'height:22px;padding:0 7px;font-size:10px;color:#fda4af;';
          del.textContent = 'Delete';
          del.addEventListener('click', () => {
            state.customPlays = (state.customPlays || []).filter((x) => x.id !== play.id);
            renderPlaybook();
            saveToStorage(false, `Removed custom play: ${play.name}`);
            showToast(`Removed "${play.name}"`);
          });
          top.appendChild(del);
        }

        const title = document.createElement('div');
        title.className = 'pb-item-title';
        title.textContent = play.name || 'Untitled Play';

        const svgWrap = document.createElement('div');
        svgWrap.innerHTML = buildPlayMiniPitchSVG(play);

        const summary = document.createElement('p');
        summary.className = 'pb-summary';
        summary.textContent = play.summary || '';

        const stepsOl = document.createElement('ol');
        stepsOl.className = 'pb-steps';
        (play.steps || []).slice(0, 3).forEach((st) => {
          const li = document.createElement('li');
          li.textContent = st;
          stepsOl.appendChild(li);
        });

        const actions = document.createElement('div');
        actions.className = 'pb-actions';
        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'btn btn-primary';
        loadBtn.style.cssText = 'height:31px;padding:0 12px;font-size:11.5px;width:100%;';
        loadBtn.innerHTML = '&#9654; Load &amp; Play on Pitch';
        loadBtn.addEventListener('click', () => loadPlayIntoPitch(play));
        actions.appendChild(loadBtn);

        card.appendChild(top);
        card.appendChild(title);
        card.appendChild(svgWrap);
        if (play.summary) card.appendChild(summary);
        if ((play.steps || []).length) card.appendChild(stepsOl);
        card.appendChild(actions);
        grid.appendChild(card);
      });
    }

    function bindPlaybook() {
      document.querySelectorAll('#pb-filters .sp-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          pbCategoryFilter = btn.dataset.pbCat || 'ALL';
          document.querySelectorAll('#pb-filters .sp-chip').forEach((b) => b.classList.toggle('is-active', b === btn));
          renderPlaybook();
        });
      });

      const form = document.getElementById('pb-gen-form');
      const input = document.getElementById('pb-prompt-input');
      const genBtn = document.getElementById('pb-gen-btn');
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const prompt = (input?.value || '').trim();
        if (!prompt) {
          showToast('Describe the play you want AI to invent.');
          return;
        }
        if (genBtn) { genBtn.disabled = true; genBtn.textContent = 'Generating...'; }
        try {
          const res = await fetch('/api/ai/play', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok || !data.play) {
            throw new Error((data && data.error) || 'Could not generate play.');
          }
          if (!Array.isArray(state.customPlays)) state.customPlays = [];
          state.customPlays.unshift(data.play);
          if (input) input.value = '';
          pbCategoryFilter = 'ALL';
          document.querySelectorAll('#pb-filters .sp-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.pbCat === 'ALL'));
          renderPlaybook();
          saveToStorage(false, `Generated AI play: ${data.play.name}`);
          showToast(`Created AI play: "${data.play.name}"`);
        } catch (err) {
          showToast(err.message || 'Play generation failed.');
        } finally {
          if (genBtn) { genBtn.disabled = false; genBtn.innerHTML = '&#10024; Generate AI Play'; }
        }
      });

      renderPlaybook();
    }

