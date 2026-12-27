    /* =========================================================================
       EVENT BINDING & BOOTSTRAP
    ========================================================================= */
    function bindEvents() {
      // Studio panel tabs
      document.querySelectorAll('.panel-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          switchPanelTabByName(tab.dataset.tab);
          saveUiView({ tab: tab.dataset.tab, ...(tab.dataset.tab === 'profiles' ? {} : { profileId: null }) });
        });
      });

      document.getElementById('refresh-log-btn').addEventListener('click', () => {
        fetchEditLog();
        showToast('Login log refreshed');
      });

      // Header buttons
      document.getElementById('undo-btn').addEventListener('click', undoLast);
      document.getElementById('reset-btn').addEventListener('click', resetAll);
      document.getElementById('squad-reset-btn').addEventListener('click', resetAll);
      document.getElementById('export-png-btn').addEventListener('click', exportLineupPNG);
      document.getElementById('copy-lineup-btn').addEventListener('click', copyLineupText);
      document.getElementById('cancel-select-btn').addEventListener('click', () => {
        selectedSlotId = null;
        selectedSubIdx = null;
        updateSelectionUI();
      });

      // Pitch toolbar toggles
      document.getElementById('toggle-links-btn').addEventListener('click', (e) => {
        state.showLinks = !state.showLinks;
        e.currentTarget.classList.toggle('is-active', state.showLinks);
        renderPitch();
        saveToStorage(false, state.showLinks ? 'Turned passing links ON' : 'Turned passing links OFF');
      });

      document.getElementById('toggle-zones-btn').addEventListener('click', (e) => {
        state.showZones = !state.showZones;
        e.currentTarget.classList.toggle('is-active', state.showZones);
        renderPitch();
        saveToStorage(false, state.showZones ? 'Turned zones grid ON' : 'Turned zones grid OFF');
      });

      document.getElementById('toggle-flip-btn').addEventListener('click', (e) => {
        state.flipped = !state.flipped;
        e.currentTarget.classList.toggle('is-active', state.flipped);
        renderPitch();
        saveToStorage(false, state.flipped ? 'Flipped pitch view (Down)' : 'Flipped pitch view (Up)');
        showToast(state.flipped ? 'View flipped (Attacking Down)' : 'View normal (Attacking Up)');
      });

      document.getElementById('snap-btn').addEventListener('click', () => {
        if (Object.keys(state.customCoords).length === 0) {
          showToast('Players already snapped to shape');
          return;
        }
        pushHistory();
        state.customCoords = {};
        renderPitch();
        saveToStorage(false, `Snapped shape back to ${getFormation().name}`);
        showToast(`Snapped back to ${getFormation().name}`);
      });

      // Telestrator controls
      document.getElementById('toggle-draw-btn').addEventListener('click', (e) => {
        drawActive = !drawActive;
        e.currentTarget.classList.toggle('is-active', drawActive);
        document.getElementById('pitch').classList.toggle('is-drawing', drawActive);
        document.getElementById('draw-bar').classList.toggle('is-visible', drawActive);
        if (drawActive) {
          resizeCanvas();
          showToast('Telestrator active — draw arrows or runs on the pitch');
        }
      });

      document.querySelectorAll('.swatch').forEach((sw) => {
        sw.addEventListener('click', () => {
          document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('is-active'));
          sw.classList.add('is-active');
          drawColor = sw.dataset.color;
        });
      });

      document.getElementById('draw-mode-arrow').addEventListener('click', (e) => {
        drawTool = 'arrow';
        e.currentTarget.classList.add('is-active');
        document.getElementById('draw-mode-pen').classList.remove('is-active');
      });

      document.getElementById('draw-mode-pen').addEventListener('click', (e) => {
        drawTool = 'pen';
        e.currentTarget.classList.add('is-active');
        document.getElementById('draw-mode-arrow').classList.remove('is-active');
      });

      document.getElementById('draw-undo-btn').addEventListener('click', () => {
        strokes.pop();
        redrawStrokes();
        sendLiveDraw({ action: 'undo' }, true);
      });

      document.getElementById('draw-clear-btn').addEventListener('click', () => {
        strokes = [];
        redrawStrokes();
        sendLiveDraw({ action: 'clear' }, true);
      });

      // Live Multiplayer Laser Pointer toggle & pointer streaming
      const laserBtn = document.getElementById('toggle-laser-btn');
      const pitchEl = document.getElementById('pitch');
      if (laserBtn && pitchEl) {
        let laserDown = false;
        const emitLaser = (ev) => {
          const r = pitchEl.getBoundingClientRect();
          const x = Math.min(99, Math.max(1, ((ev.clientX - r.left) / r.width) * 100));
          const y = Math.min(99, Math.max(1, ((ev.clientY - r.top) / r.height) * 100));
          const myName = (authState.user && authState.user.displayName) || 'You';
          showLaserDot('self', x, y, myName, '#ff2e5b');
          sendLiveDraw({ action: 'laser', x, y, color: '#ff2e5b' });
        };
        laserBtn.addEventListener('click', () => {
          laserActive = !laserActive;
          if (laserActive && drawActive) {
            drawActive = false;
            document.getElementById('toggle-draw-btn').classList.remove('is-active');
            pitchEl.classList.remove('is-drawing');
            document.getElementById('draw-bar').classList.remove('is-visible');
          }
          laserBtn.classList.toggle('is-active', laserActive);
          pitchEl.classList.toggle('is-laser-active', laserActive);
          if (!laserActive) {
            hideLaserDot('self');
            sendLiveDraw({ action: 'laser_off' }, true);
          }
          showToast(laserActive ? 'Live Laser ON — point on the pitch!' : 'Live Laser OFF');
        });
        pitchEl.addEventListener('pointerdown', (ev) => {
          if (!laserActive) return;
          ev.preventDefault();
          laserDown = true;
          emitLaser(ev);
        });
        pitchEl.addEventListener('pointermove', (ev) => {
          if (!laserActive) return;
          if (ev.pointerType === 'touch' && !laserDown) return;
          ev.preventDefault();
          emitLaser(ev);
        });
        const stopLaser = () => {
          if (!laserActive) return;
          laserDown = false;
          hideLaserDot('self');
          sendLiveDraw({ action: 'laser_off' }, true);
        };
        pitchEl.addEventListener('pointerup', stopLaser);
        pitchEl.addEventListener('pointercancel', stopLaser);
        pitchEl.addEventListener('pointerleave', stopLaser);
      }

      // Squad search & position filters
      document.getElementById('squad-search').addEventListener('input', renderSquadLists);
      document.querySelectorAll('#squad-filter-row .squad-filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          squadPosFilter = btn.dataset.pos || 'ALL';
          document.querySelectorAll('#squad-filter-row .squad-filter-btn').forEach((b) => {
            b.classList.toggle('is-active', b === btn);
          });
          renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
        });
      });

      // Player Profiles database tab
      document.querySelectorAll('#profiles-filter-row .squad-filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          profilePosFilter = btn.dataset.ppos || 'ALL';
          document.querySelectorAll('#profiles-filter-row .squad-filter-btn').forEach((b) => {
            b.classList.toggle('is-active', b === btn);
          });
          renderProfilesList();
        });
      });
      document.getElementById('profile-back-btn').addEventListener('click', closeProfileEditor);
      document.getElementById('profile-editor').addEventListener('submit', saveProfileToDatabase);
      ['prof-primary-pos', 'prof-specific-role', 'prof-secondary-pos', 'prof-foot',
       'prof-pace', 'prof-shooting', 'prof-passing', 'prof-dribbling', 'prof-defending', 'prof-stamina'
      ].forEach((id) => {
        document.getElementById(id).addEventListener('input', updateProfileEditorLiveMetrics);
        document.getElementById(id).addEventListener('change', updateProfileEditorLiveMetrics);
      });
      document.getElementById('prof-apply-rec-btn').addEventListener('click', (e) => {
        const pos = e.currentTarget.dataset.recPos;
        const role = e.currentTarget.dataset.recRole;
        if (pos && role) {
          document.getElementById('prof-primary-pos').value = pos;
          document.getElementById('prof-specific-role').value = role;
          updateProfileEditorLiveMetrics();
          showToast(`Applied suggested role: ${role} (${pos})`);
        }
      });
      document.getElementById('sync-sheet-btn').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        if (!authState.usingServer || !authState.user) {
          showToast('Sign in on the local server to sync Google Sheet.');
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Syncing...';
        try {
          const pushHdr = typeof getOwnPushEndpoint === 'function' ? getOwnPushEndpoint() : '';
          const res = await fetch('/api/players/sync-sheet', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(pushHdr ? { 'X-Push-Endpoint': pushHdr } : {}),
            },
            body: '{}',
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Sheet sync failed.');
          if (Array.isArray(data.players)) {
            playerProfiles = {};
            data.players.forEach((p) => { playerProfiles[p.id] = p; });
          }
          if (data.updated > 0) {
            const actor = (authState.user && authState.user.displayName) || 'A coach';
            rtBroadcast('players', {
              clientId: CLIENT_ID,
              title: 'Squad Updated (Sheet Sync)',
              body: `${actor} synced Google Sheet (${data.updated} player${data.updated === 1 ? '' : 's'} updated).`,
            });
          }
          applyPlayerNameSync();
          renderPitch();
          renderSquadLists();
      if (typeof renderFsSubsDropdown === 'function') renderFsSubsDropdown();
          renderProfilesList();
          if (editingPlayerId) openProfileEditor(editingPlayerId);
          fetchEditLog();
          showToast(`Sheet synced: ${data.matched} matched, ${data.updated} updated!`);
        } catch (err) {
          showToast(err.message || 'Could not sync Google Sheet');
        } finally {
          btn.disabled = false;
          btn.innerHTML = '&#8635; Sync Sheet';
        }
      });

      // Auto-save coach notes
      document.getElementById('coach-note-input').addEventListener('input', (e) => {
        state.notesByFormation[state.activeFormationId] = e.target.value;
        saveToStorage(false, `Updated coach note (${getFormation().name})`);
      });

      // Preset saving
      document.getElementById('preset-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('preset-name-input');
        const name = input.value.trim();
        if (!name) {
          showToast('Enter a name for your lineup preset');
          return;
        }
        state.presets.unshift({
          id: Date.now(),
          name,
          formationId: state.activeFormationId,
          startingSlots: deepClone(state.startingSlots),
          substitutes: deepClone(state.substitutes),
          customCoords: deepClone(state.customCoords),
          captainSlotId: state.captainSlotId,
          savedAt: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        });
        input.value = '';
        renderPresets();
        saveToStorage(false, `Saved preset "${name}"`);
        showToast(`Saved preset "${name}"`);
      });

      // 3-Phase Match Switcher
      ['attacking', 'normal', 'defensive'].forEach((phase) => {
        document.getElementById(`phase-btn-${phase}`).addEventListener('click', () => {
          switchToPhase(phase);
        });
        document.getElementById(`phase-select-${phase}`).addEventListener('change', (e) => {
          state.phaseFormations[phase] = e.target.value;
          renderPhaseBar();
          saveToStorage(false, `Set ${PHASE_LABELS[phase]} to ${getFormation(e.target.value).name}`);
          showToast(`Set ${PHASE_LABELS[phase]} to ${getFormation(e.target.value).name}`);
        });
      });

      document.getElementById('phase-config-btn').addEventListener('click', (e) => {
        const panel = document.getElementById('phase-config-panel');
        const open = panel.classList.toggle('is-visible');
        e.currentTarget.classList.toggle('is-active', open);
      });

      // Keyboard shortcuts
      document.addEventListener('keydown', (e) => {
        if (document.body.classList.contains('auth-locked')) return;
        if (e.key === 'Escape') {
          const lb = document.getElementById('lightbox-overlay');
          if (lb && lb.classList.contains('is-visible')) {
            lb.classList.remove('is-visible');
            return;
          }
        }
        if (activePage !== 'studio') return;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
        if (e.key === '1') {
          switchToPhase('attacking');
        } else if (e.key === '2') {
          switchToPhase('normal');
        } else if (e.key === '3') {
          switchToPhase('defensive');
        } else if (e.key === 'Escape') {
          selectedSlotId = null;
          selectedSubIdx = null;
          updateSelectionUI();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          undoLast();
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const idx = FORMATIONS.findIndex((f) => f.id === state.activeFormationId);
          const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + FORMATIONS.length) % FORMATIONS.length;
          applyFormation(FORMATIONS[next].id, true);
        } else if (e.key.toLowerCase() === 'l') {
          document.getElementById('toggle-links-btn').click();
        } else if (e.key.toLowerCase() === 'z') {
          document.getElementById('toggle-zones-btn').click();
        }
      });

      window.addEventListener('resize', resizeCanvas);
      window.addEventListener('beforeunload', () => {
        if (authState.usingServer && authState.user && authState.dirty) {
          fetch('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: serializeBoardState() }),
            keepalive: true,
          }).catch(() => {});
        }
      });
    }

    // PWA Service Worker & Install Prompt
    let deferredInstallPrompt = null;
    const isStandaloneApp = () =>
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const isIOSDevice = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

    function setInstallButtonsVisible(visible) {
      document.querySelectorAll('#install-app-btn, #auth-install-btn').forEach((btn) => {
        btn.classList.toggle('is-visible', Boolean(visible));
      });
    }

    async function triggerAppInstall() {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('Installing Benzofury FC app...');
          setInstallButtonsVisible(false);
        }
        deferredInstallPrompt = null;
        return;
      }
      if (isIOSDevice()) {
        showToast('On iPhone: tap Share \u2192 "Add to Home Screen" to install Benzofury FC');
      } else {
        showToast('Open browser menu \u2192 "Install app" or "Add to Home screen"');
      }
    }

    function initPWA() {
      // Detect Capacitor / Android WebView so the top bar clears the status & notification bar.
      const isNativeAndroidWebView =
        Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
        (/Android/i.test(navigator.userAgent) && /;\s*wv\)/i.test(navigator.userAgent));
      if (isNativeAndroidWebView) {
        document.body.classList.add('is-native-app');
        try {
          if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar) {
            window.Capacitor.Plugins.StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
            window.Capacitor.Plugins.StatusBar.setBackgroundColor({ color: '#05090f' }).catch(() => {});
          }
        } catch (e) { /* ignore if StatusBar plugin unavailable */ }
      }

      if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
      }

      document.querySelectorAll('#install-app-btn, #auth-install-btn').forEach((btn) => {
        btn.addEventListener('click', triggerAppInstall);
      });

      if (isStandaloneApp()) {
        setInstallButtonsVisible(false);
        return;
      }

      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        setInstallButtonsVisible(true);
      });

      window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        setInstallButtonsVisible(false);
        showToast('Benzofury FC installed on your device!');
      });

      // iOS Safari doesn't fire beforeinstallprompt, so expose the helpful hint button directly.
      if (isIOSDevice()) {
        setInstallButtonsVisible(true);
      }
    }

