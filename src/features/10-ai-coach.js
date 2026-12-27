    /* ================= BENZOFURY AI COACH (TEXT + VOICE) ================= */
    const aiUiState = {
      open: false,
      busy: false,
      mode: 'builtin',
      ttsEnabled: localStorage.getItem('bf_ai_tts') === '1',
      history: [],
      recognition: null,
      listening: false,
      mediaRecorder: null,
      mediaChunks: [],
      recording: false,
    };

    function aiSpeak(text) {
      if (!aiUiState.ttsEnabled || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const clean = String(text || '').replace(/[\u2022•*#_`]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!clean) return;
        const utter = new SpeechSynthesisUtterance(clean.slice(0, 420));
        utter.rate = 1.03;
        utter.pitch = 1.0;
        window.speechSynthesis.speak(utter);
      } catch (e) { /* ignore speech errors */ }
    }

    function aiUpdateModeBadge() {
      const badge = document.getElementById('ai-mode-badge');
      if (!badge) return;
      const isGemini = aiUiState.mode === 'gemini';
      badge.textContent = isGemini ? 'Online' : 'Offline';
      badge.classList.toggle('is-gemini', isGemini);
    }

    async function aiFetchStatus() {
      if (!authState.usingServer || !authState.user) return;
      try {
        const res = await fetch('/api/ai/status', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        aiUiState.mode = data.mode || 'builtin';
        aiUpdateModeBadge();
      } catch (e) { /* ignore */ }
    }

    function aiAppendMessage(role, text, opts = {}) {
      const box = document.getElementById('ai-messages');
      if (!box) return;
      const bubble = document.createElement('div');
      bubble.className = `ai-msg ${role}`;
      bubble.textContent = text;

      if (Array.isArray(opts.actions) && opts.actions.length > 0) {
        const wrap = document.createElement('div');
        wrap.className = 'ai-action-pills';
        opts.actions.forEach((a) => {
          const pill = document.createElement('span');
          pill.className = 'ai-action-pill';
          pill.textContent = `\u2713 ${a}`;
          wrap.appendChild(pill);
        });
        bubble.appendChild(wrap);
      }

      if (opts.pendingConfirmation) {
        const conf = opts.pendingConfirmation;
        const card = document.createElement('div');
        card.className = 'ai-confirm-card';
        const title = document.createElement('div');
        title.className = 'ai-confirm-title';
        title.textContent = conf.label;
        const detail = document.createElement('div');
        detail.className = 'ai-confirm-detail';
        detail.textContent = conf.detail || '';
        const btns = document.createElement('div');
        btns.className = 'ai-confirm-btns';

        const btnOk = document.createElement('button');
        btnOk.type = 'button';
        btnOk.className = 'ai-btn-danger';
        btnOk.textContent = 'Confirm Delete';
        const btnNo = document.createElement('button');
        btnNo.type = 'button';
        btnNo.className = 'ai-btn-cancel';
        btnNo.textContent = 'Cancel';

        const resolveConfirm = async (approve) => {
          btnOk.disabled = true;
          btnNo.disabled = true;
          try {
            const res = await fetch('/api/ai/confirm', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ confirmId: conf.id, approve }),
            });
            const data = await res.json();
            card.remove();
            aiAppendMessage('assistant', data.reply || data.error || 'Done.', { actions: data.actions });
            await aiApplyEffects(data);
            if (approve && data.ok) aiSpeak(data.reply);
          } catch (err) {
            card.remove();
            aiAppendMessage('assistant', 'Could not complete confirmation.');
          }
        };
        btnOk.addEventListener('click', () => resolveConfirm(true));
        btnNo.addEventListener('click', () => resolveConfirm(false));

        btns.appendChild(btnOk);
        btns.appendChild(btnNo);
        card.appendChild(title);
        if (conf.detail) card.appendChild(detail);
        card.appendChild(btns);
        bubble.appendChild(card);
      }

      box.appendChild(bubble);
      box.scrollTop = box.scrollHeight;
    }

    function aiSwapPlayersById(p1Id, p2Id) {
      let loc1 = null;
      let loc2 = null;
      for (const slot of DEFAULT_STARTING_XI) {
        const p = state.startingSlots[slot.id];
        if (p && p.id === p1Id) loc1 = { kind: 'slot', key: slot.id };
        if (p && p.id === p2Id) loc2 = { kind: 'slot', key: slot.id };
      }
      state.substitutes.forEach((p, idx) => {
        if (p && p.id === p1Id) loc1 = { kind: 'sub', key: idx };
        if (p && p.id === p2Id) loc2 = { kind: 'sub', key: idx };
      });
      if (!loc1 || !loc2) return;
      const getAt = (loc) => (loc.kind === 'slot' ? state.startingSlots[loc.key] : state.substitutes[loc.key]);
      const setAt = (loc, val) => {
        if (loc.kind === 'slot') state.startingSlots[loc.key] = val;
        else state.substitutes[loc.key] = val;
      };
      const a = getAt(loc1);
      const b = getAt(loc2);
      setAt(loc1, b);
      setAt(loc2, a);
      renderAllBoardUI();
      saveToStorage(false, `AI swapped ${a.name} \u2194 ${b.name}`);
    }

    function aiApplyLineup(formationId, playerIds) {
      if (!Array.isArray(playerIds) || playerIds.length < 11) return;
      const targetForm = FORMATIONS.find((f) => f.id === formationId || f.id.startsWith(formationId)) || getFormation();
      state.activeFormationId = targetForm.id;
      state.customCoords = {};

      const allPool = [];
      const seen = new Set();
      DEFAULT_STARTING_XI.forEach((slot) => {
        const p = state.startingSlots[slot.id];
        if (p && !seen.has(p.id)) { seen.add(p.id); allPool.push(p); }
      });
      state.substitutes.forEach((p) => {
        if (p && !seen.has(p.id)) { seen.add(p.id); allPool.push(p); }
      });
      const byId = {};
      allPool.forEach((p) => { byId[p.id] = p; });

      const chosen = playerIds.map((id) => byId[id]).filter(Boolean).slice(0, 11);
      if (chosen.length < 11) return;

      const remaining = [...chosen];
      const pickForLine = (lineKey) => {
        const idx = remaining.findIndex((p) => getPlayerPos(p) === lineKey);
        if (idx >= 0) return remaining.splice(idx, 1)[0];
        return remaining.shift();
      };

      const slotPositions = targetForm.positions || {};
      const newSlots = {};
      // Assign GK first, then DEF, FWD, MID matching exact formation slot positions
      const slotList = DEFAULT_STARTING_XI.map((slot) => {
        const sObj = slotPositions[slot.id];
        const lineKey = sObj ? roleToLineKey(sObj.role) : slot.pos;
        return { slotId: slot.id, lineKey };
      });
      ['GK', 'DEF', 'FWD', 'MID'].forEach((lk) => {
        slotList.filter((s) => s.lineKey === lk).forEach((s) => {
          newSlots[s.slotId] = pickForLine(lk);
        });
      });

      const chosenIds = new Set(chosen.map((p) => p.id));
      state.startingSlots = newSlots;
      state.substitutes = allPool.filter((p) => !chosenIds.has(p.id));
      renderAllBoardUI();
      saveToStorage(false, `AI applied Best XI (${targetForm.name})`);
      showToast(`Applied Best XI (${targetForm.name}) to pitch!`);
    }

    async function aiApplyEffects(data) {
      if (!data) return;
      if (data.refreshPlayers) {
        await fetchPlayerProfiles();
      }
      if (data.refreshArchive && typeof fetchArchive === 'function') {
        await fetchArchive();
      }
      if (data.refreshBoard) {
        try {
          const res = await fetch('/api/state', { cache: 'no-store' });
          if (res.ok) {
            const st = await res.json();
            if (st.state) {
              applySerializedState(st.state);
              if (st.meta && typeof st.meta.revision === 'number') {
                authState.revision = st.meta.revision;
                authState.updatedBy = st.meta.updatedBy || authState.updatedBy;
                authState.updatedAt = st.meta.updatedAt || authState.updatedAt;
                authState.lastAction = st.meta.lastAction || authState.lastAction;
                rtBroadcast('board', { meta: st.meta, state: st.state, clientId: CLIENT_ID });
              }
              renderAllBoardUI();
              renderOpponentBoard();
            }
          }
        } catch (e) { /* ignore */ }
      }
      if (Array.isArray(data.boardCommands)) {
        data.boardCommands.forEach((cmd) => {
          if (cmd.type === 'switchFormation' && cmd.formationId) {
            const target = FORMATIONS.find((f) => f.id === cmd.formationId || f.id.startsWith(cmd.formationId));
            if (target) applyFormation(target.id, true, `AI switched formation to ${target.name}`);
          } else if (cmd.type === 'applyLineup') {
            aiApplyLineup(cmd.formationId, cmd.playerIds);
          } else if (cmd.type === 'switchPhase' && cmd.phase) {
            const btn = document.getElementById(`phase-btn-${cmd.phase}`);
            if (btn) btn.click();
          } else if (cmd.type === 'swapPlayers') {
            aiSwapPlayersById(cmd.player1Id, cmd.player2Id);
          }
        });
      }
      if (data.refreshLog) {
        fetchEditLog();
      }
    }

    async function aiSend(message, opts = {}) {
      const text = String(message || '').trim();
      if ((!text && !opts.audioBase64) || aiUiState.busy) return;
      if (!authState.usingServer || !authState.user) {
        aiAppendMessage('assistant', 'Please sign in on the local server first so AI can read and save your data.');
        return;
      }

      aiUiState.busy = true;
      const sendBtn = document.getElementById('ai-send-btn');
      const input = document.getElementById('ai-input');
      if (sendBtn) sendBtn.disabled = true;
      if (input) input.value = '';

      aiAppendMessage('user', text || '\ud83c\udfa4 Voice command');
      aiUiState.history.push({ role: 'user', text: text || '(voice command)' });

      try {
        const res = await fetch('/api/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: aiUiState.history.slice(-8),
            audioBase64: opts.audioBase64 || null,
            audioMimeType: opts.audioMimeType || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'AI request failed.');
        if (data.mode) {
          aiUiState.mode = data.mode === 'gemini' ? 'gemini' : 'builtin';
          aiUpdateModeBadge();
        }
        const reply = data.reply || 'Done.';
        aiAppendMessage('assistant', reply, {
          actions: data.actions,
          pendingConfirmation: data.pendingConfirmation,
        });
        aiUiState.history.push({ role: 'assistant', text: reply });
        await aiApplyEffects(data);
        if (opts.fromVoice || aiUiState.ttsEnabled) {
          aiSpeak(reply);
        }
      } catch (err) {
        aiAppendMessage('assistant', err.message || 'Could not reach AI Coach.');
      } finally {
        aiUiState.busy = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    }

    function aiToggleVoice() {
      const micBtn = document.getElementById('ai-mic-btn');
      const statusBar = document.getElementById('ai-status-bar');
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

      // Path 1: Free browser Speech Recognition (Chrome / Edge / Android WebView)
      if (SpeechRec) {
        if (aiUiState.listening && aiUiState.recognition) {
          aiUiState.recognition.stop();
          return;
        }
        const rec = new SpeechRec();
        rec.lang = 'en-IN';
        rec.interimResults = true;
        rec.continuous = false;
        aiUiState.recognition = rec;
        let finalText = '';

        rec.onstart = () => {
          aiUiState.listening = true;
          micBtn.classList.add('is-listening');
          statusBar.textContent = 'Listening... speak your command';
          statusBar.classList.add('is-visible');
        };
        rec.onresult = (e) => {
          let interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const t = e.results[i][0].transcript;
            if (e.results[i].isFinal) finalText += t;
            else interim += t;
          }
          const input = document.getElementById('ai-input');
          if (input) input.value = (finalText + interim).trim();
        };
        rec.onerror = (e) => {
          statusBar.textContent = e.error === 'not-allowed' ? 'Microphone permission blocked.' : `Mic error: ${e.error}`;
          setTimeout(() => statusBar.classList.remove('is-visible'), 2500);
        };
        rec.onend = () => {
          aiUiState.listening = false;
          micBtn.classList.remove('is-listening');
          statusBar.classList.remove('is-visible');
          const spoken = (finalText || document.getElementById('ai-input').value || '').trim();
          if (spoken) aiSend(spoken, { fromVoice: true });
        };
        rec.start();
        return;
      }

      // Path 2: Fallback audio recorder (for Gemini native audio when SpeechRecognition is unavailable)
      if (aiUiState.recording && aiUiState.mediaRecorder) {
        aiUiState.mediaRecorder.stop();
        return;
      }
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && aiUiState.mode === 'gemini') {
        navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
          const mr = new MediaRecorder(stream);
          aiUiState.mediaRecorder = mr;
          aiUiState.mediaChunks = [];
          aiUiState.recording = true;
          micBtn.classList.add('is-listening');
          statusBar.textContent = 'Recording voice... tap mic again to send';
          statusBar.classList.add('is-visible');
          mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) aiUiState.mediaChunks.push(ev.data); };
          mr.onstop = () => {
            aiUiState.recording = false;
            micBtn.classList.remove('is-listening');
            statusBar.classList.remove('is-visible');
            stream.getTracks().forEach((tr) => tr.stop());
            const blob = new Blob(aiUiState.mediaChunks, { type: mr.mimeType || 'audio/webm' });
            const reader = new FileReader();
            reader.onloadend = () => {
              const b64 = String(reader.result || '').split(',')[1] || '';
              if (b64) aiSend('', { audioBase64: b64, audioMimeType: blob.type || 'audio/webm', fromVoice: true });
            };
            reader.readAsDataURL(blob);
          };
          mr.start();
        }).catch(() => {
          showToast('Microphone access denied.');
        });
        return;
      }
      showToast('Voice input requires Chrome/Edge or a Gemini API key.');
    }

    function bindAiCoach() {
      const fab = document.getElementById('ai-fab');
      const drawer = document.getElementById('ai-drawer');
      const closeBtn = document.getElementById('ai-close-btn');
      const clearBtn = document.getElementById('ai-clear-btn');
      const ttsBtn = document.getElementById('ai-tts-toggle');
      const micBtn = document.getElementById('ai-mic-btn');
      const form = document.getElementById('ai-form');
      if (!fab || !drawer) return;

      ttsBtn.classList.toggle('is-active', aiUiState.ttsEnabled);

      const setOpen = (open) => {
        aiUiState.open = open;
        fab.classList.toggle('is-open', open);
        drawer.classList.toggle('is-open', open);
        if (open) {
          aiFetchStatus();
          const box = document.getElementById('ai-messages');
          if (box && box.children.length === 0) {
            aiAppendMessage(
              'assistant',
              'Hi Coach! Type or tap the mic to store/update data, safely delete items, control the board, or ask for lineup suggestions.\nTry: "Best XI", "Mark Tomojit doubtful", "Note for Jager: weak on left flank", or "help".'
            );
          }
          setTimeout(() => document.getElementById('ai-input')?.focus(), 120);
        }
      };

      fab.addEventListener('click', () => setOpen(true));
      closeBtn.addEventListener('click', () => setOpen(false));
      clearBtn.addEventListener('click', () => {
        aiUiState.history = [];
        document.getElementById('ai-messages').innerHTML = '';
        aiAppendMessage('assistant', 'Chat cleared. What should we work on next?');
      });
      ttsBtn.addEventListener('click', () => {
        aiUiState.ttsEnabled = !aiUiState.ttsEnabled;
        localStorage.setItem('bf_ai_tts', aiUiState.ttsEnabled ? '1' : '0');
        ttsBtn.classList.toggle('is-active', aiUiState.ttsEnabled);
        showToast(aiUiState.ttsEnabled ? 'AI voice replies ON' : 'AI voice replies OFF');
        if (!aiUiState.ttsEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      });
      micBtn.addEventListener('click', aiToggleVoice);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        aiSend(document.getElementById('ai-input').value);
      });
      drawer.querySelectorAll('.ai-chip').forEach((chip) => {
        chip.addEventListener('click', () => aiSend(chip.dataset.prompt || chip.textContent));
      });
    }

