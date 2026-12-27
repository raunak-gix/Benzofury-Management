    // ================= MOBILE NOTIFICATIONS & MATCH REMINDERS =================
    const NOTIF_PREFS_KEY = 'bf_notif_prefs_v1';
    const NOTIF_FEED_KEY = 'bf_notif_feed_v1';
    const NOTIF_SEEN_KEY = 'bf_notif_reminded_v1';
    const _notifLastByKey = {};

    function loadNotifPrefs() {
      try {
        const p = JSON.parse(localStorage.getItem(NOTIF_PREFS_KEY) || '{}');
        return {
          reminders: p.reminders !== false,
          players: p.players !== false,
          board: p.board !== false,
          practice: p.practice !== false,
          calendar: p.calendar !== false,
        };
      } catch (e) {
        return { reminders: true, players: true, board: true, practice: true, calendar: true };
      }
    }

    let _ownPushEndpoint = '';
    function getOwnPushEndpoint() {
      return _ownPushEndpoint || '';
    }

    function urlBase64ToUint8Array(base64String) {
      const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const rawData = atob(base64);
      const out = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; i++) out[i] = rawData.charCodeAt(i);
      return out;
    }

    async function syncWebPushSubscription({ silent = true } = {}) {
      try {
        if (!authState || !authState.usingServer || !authState.user) return false;
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;

        const keyRes = await fetch('/api/push/public-key');
        if (!keyRes.ok) return false;
        const keyData = await keyRes.json();
        if (!keyData || !keyData.configured || !keyData.publicKey) return false;

        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
          });
        }
        const subJson = sub.toJSON();
        _ownPushEndpoint = sub.endpoint || '';
        const saveRes = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: subJson }),
        });
        if (saveRes.ok && !silent) {
          showToast('Closed-app push alerts enabled for this device!');
        }
        return saveRes.ok;
      } catch (e) {
        if (!silent) showToast('Could not enable background push on this browser.');
        return false;
      }
    }
    function saveNotifPrefs(prefs) {
      try { localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
    }
    function loadNotifFeed() {
      try {
        const a = JSON.parse(localStorage.getItem(NOTIF_FEED_KEY) || '[]');
        return Array.isArray(a) ? a : [];
      } catch (e) { return []; }
    }
    function saveNotifFeed(list) {
      try { localStorage.setItem(NOTIF_FEED_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {}
    }

    function getNotifPermissionState() {
      if (window.BenzofuryNative && typeof window.BenzofuryNative.hasNotificationPermission === 'function') {
        try { return window.BenzofuryNative.hasNotificationPermission() ? 'granted' : 'default'; } catch (e) {}
      }
      if (typeof Notification !== 'undefined') return Notification.permission;
      return 'unsupported';
    }

    function updateNotifBadge(unreadCount) {
      const badge = document.getElementById('notif-badge');
      if (!badge) return;
      const n = typeof unreadCount === 'number'
        ? unreadCount
        : loadNotifFeed().filter((x) => !x.read).length;
      badge.textContent = n > 9 ? '9+' : String(n);
      badge.classList.toggle('is-visible', n > 0);
    }

    function fireSystemNotification(title, body, page = 'studio') {
      // 1. Native Android APK bridge (works directly in Android status bar, zero Firebase needed!)
      if (window.BenzofuryNative && typeof window.BenzofuryNative.notify === 'function') {
        try {
          if (window.BenzofuryNative.notify(title, body)) return true;
        } catch (e) {}
      }
      // 2. Service Worker / Web Notification API (Android Chrome, Desktop, iOS 16.4+ PWA)
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          if (navigator.serviceWorker && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then((reg) => {
              reg.showNotification(title, {
                body,
                icon: '/icons/icon-192.png',
                badge: '/icons/icon-192.png',
                data: { url: '/', page },
              });
            }).catch(() => {
              new Notification(title, { body, icon: '/icons/icon-192.png' });
            });
          } else {
            new Notification(title, { body, icon: '/icons/icon-192.png' });
          }
          return true;
        } catch (e) {}
      }
      return false;
    }

    function pushClubNotification(category, title, body, page = 'studio', opts = {}) {
      const prefs = loadNotifPrefs();
      if (!opts.force && prefs[category] === false) return;
      const cooldownKey = `${category}:${title}`;
      const now = Date.now();
      if (!opts.force && _notifLastByKey[cooldownKey] && now - _notifLastByKey[cooldownKey] < 18000) return;
      _notifLastByKey[cooldownKey] = now;

      const feed = loadNotifFeed();
      feed.unshift({ id: `n-${now}`, category, title, body, page, ts: new Date().toISOString(), read: false });
      saveNotifFeed(feed);
      updateNotifBadge();
      fireSystemNotification(title, body, page);
    }

    function scheduleCalendarReminders(allItems) {
      const prefs = loadNotifPrefs();
      if (!prefs.reminders) return;
      const nowMs = Date.now();
      let seenMap = {};
      try { seenMap = JSON.parse(localStorage.getItem(NOTIF_SEEN_KEY) || '{}') || {}; } catch (e) {}
      let dirtySeen = false;

      allItems.forEach((it) => {
        if (!it || !it.date) return;
        const [y, m, d] = it.date.split('-').map(Number);
        if (!y || !m || !d) return;
        let eventMs;
        if (it.time && /^\d{2}:\d{2}$/.test(it.time)) {
          const [hh, mm] = it.time.split(':').map(Number);
          eventMs = new Date(y, m - 1, d, hh, mm, 0).getTime();
        } else {
          eventMs = new Date(y, m - 1, d, 9, 0, 0).getTime();
        }
        const remindAtMs = (it.time && /^\d{2}:\d{2}$/.test(it.time)) ? eventMs - 60 * 60 * 1000 : eventMs;
        const label = it.type === 'match' ? 'Match Reminder' : it.type === 'practice' ? 'Practice Reminder' : 'Team Event Reminder';
        const body = `${it.title}${it.time ? ' at ' + calFormatTime12(it.time) : ''}${it.venue ? ' • ' + it.venue : ''}`;
        const key = `${it.id}:${it.date}:${it.time || ''}`;

        // Schedule native Android AlarmManager notification (fires even when app is closed!)
        if (remindAtMs > nowMs && remindAtMs - nowMs < 14 * 86400000) {
          if (window.BenzofuryNative && typeof window.BenzofuryNative.scheduleReminder === 'function') {
            try { window.BenzofuryNative.scheduleReminder(key, label, body, remindAtMs); } catch (e) {}
          }
        }
        // If event is today and reminder window already passed, show one gentle alert per day inside app/browser
        if (it.date === calTodayIso() && !seenMap[key]) {
          seenMap[key] = true;
          dirtySeen = true;
          pushClubNotification('reminders', `Today: ${label}`, body, 'calendar');
        }
      });

      if (dirtySeen) {
        try { localStorage.setItem(NOTIF_SEEN_KEY, JSON.stringify(seenMap)); } catch (e) {}
      }
    }

    function renderNotifModal() {
      const prefs = loadNotifPrefs();
      const statusEl = document.getElementById('notif-perm-status');
      const enableBtn = document.getElementById('notif-enable-btn');
      const perm = getNotifPermissionState();
      if (statusEl) {
        if (perm === 'granted') {
          statusEl.textContent = window.BenzofuryNative ? 'Enabled (Native Android Notifications active)' : 'Enabled (System Notifications active)';
          statusEl.style.color = '#6ee7b7';
        } else if (perm === 'denied') {
          statusEl.textContent = 'Blocked — enable in phone/browser Settings';
          statusEl.style.color = '#fda4af';
        } else if (perm === 'unsupported') {
          statusEl.textContent = 'In-app alerts active (install updated APK or PWA for banner alerts)';
          statusEl.style.color = '#fde68a';
        } else {
          statusEl.textContent = 'Tap "Enable Notifications" to receive mobile alerts';
          statusEl.style.color = 'var(--text-muted)';
        }
      }
      if (enableBtn) {
        enableBtn.textContent = perm === 'granted' ? 'Notifications On' : 'Enable Notifications';
        enableBtn.disabled = perm === 'granted';
      }

      ['reminders', 'players', 'board', 'practice', 'calendar'].forEach((k) => {
        const chk = document.getElementById(`notif-pref-${k}`);
        if (chk) chk.checked = prefs[k] !== false;
      });

      const list = document.getElementById('notif-feed-list');
      if (!list) return;
      list.innerHTML = '';
      const feed = loadNotifFeed();
      if (feed.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ps-note-read is-empty';
        empty.style.padding = '10px 4px';
        empty.textContent = 'No alerts yet. Tap "Send Test Alert" above to test notifications!';
        list.appendChild(empty);
        return;
      }
      feed.forEach((n) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'notif-feed-item';
        const t = document.createElement('div');
        t.className = 'notif-feed-title';
        t.textContent = n.title || 'Alert';
        const b = document.createElement('div');
        b.className = 'notif-feed-body';
        b.textContent = n.body || '';
        const tm = document.createElement('div');
        tm.className = 'notif-feed-time';
        tm.textContent = formatRelativeTime(n.ts) || '';
        btn.appendChild(t);
        btn.appendChild(b);
        if (tm.textContent) btn.appendChild(tm);
        btn.addEventListener('click', () => {
          document.getElementById('notif-modal')?.classList.remove('is-open');
          if (n.page) switchPage(n.page);
        });
        list.appendChild(btn);
      });
    }

    function bindNotifications() {
      const modal = document.getElementById('notif-modal');
      const closeModal = () => modal?.classList.remove('is-open');
      document.getElementById('notif-bell-btn')?.addEventListener('click', () => {
        const feed = loadNotifFeed().map((x) => ({ ...x, read: true }));
        saveNotifFeed(feed);
        updateNotifBadge(0);
        renderNotifModal();
        modal?.classList.add('is-open');
      });
      document.getElementById('notif-modal-close')?.addEventListener('click', closeModal);
      modal?.addEventListener('click', (e) => { if (e.target.id === 'notif-modal') closeModal(); });

      document.getElementById('notif-enable-btn')?.addEventListener('click', async () => {
        if (window.BenzofuryNative && typeof window.BenzofuryNative.requestNotificationPermission === 'function') {
          window.BenzofuryNative.requestNotificationPermission();
          setTimeout(() => {
            renderNotifModal();
            if (getNotifPermissionState() === 'granted') {
              pushClubNotification('reminders', 'Benzofury FC Alerts On!', 'You will now receive match reminders & team updates.', 'calendar', { force: true });
            }
          }, 900);
          return;
        }
        if (typeof Notification !== 'undefined') {
          try {
            const res = await Notification.requestPermission();
            renderNotifModal();
            if (res === 'granted') {
              await syncWebPushSubscription({ silent: false });
              pushClubNotification('reminders', 'Benzofury FC Alerts On!', 'You will now receive match reminders & team updates.', 'calendar', { force: true });
            }
          } catch (e) {}
        } else {
          showToast('Use the updated Android APK or Chrome/Safari PWA for banner alerts.');
        }
      });

      document.getElementById('notif-test-btn')?.addEventListener('click', async () => {
        pushClubNotification('reminders', 'Benzofury FC Test Alert', 'Notifications are working on this device! Ready for MSL 2027.', 'calendar', { force: true });
        renderNotifModal();
        showToast('Sent test notification!');
        if (authState.usingServer && authState.user) {
          try {
            await fetch('/api/push/test', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ endpoint: getOwnPushEndpoint() }),
            });
          } catch (e) {}
        }
      });

      ['reminders', 'players', 'board', 'practice', 'calendar'].forEach((k) => {
        document.getElementById(`notif-pref-${k}`)?.addEventListener('change', (e) => {
          const prefs = loadNotifPrefs();
          prefs[k] = Boolean(e.target.checked);
          saveNotifPrefs(prefs);
        });
      });

      document.getElementById('notif-clear-btn')?.addEventListener('click', () => {
        saveNotifFeed([]);
        updateNotifBadge(0);
        renderNotifModal();
      });

      updateNotifBadge();
      // Keep Web Push subscription fresh when already granted
      setTimeout(() => { syncWebPushSubscription({ silent: true }); }, 1800);
    }
