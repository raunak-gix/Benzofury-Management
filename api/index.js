import {
  getDb,
  getNextSeq,
  gridUploadBuffer,
  gridDownloadBuffer,
  gridDeleteMany,
} from './_lib/mongo.js';
import {
  USERNAME_RE,
  PRACTICE_PHOTO_NAME_RE,
  MAX_PRACTICE_PHOTO_BYTES,
  VALID_ARCHIVE_SEASONS,
  VALID_PRIMARY_POS,
  VALID_FEET,
  VALID_AVAILABILITY,
  VALID_SPECIFIC_ROLES,
  POS_ORDER,
  sendJson,
  makeSessionCookie,
  clearSessionCookie,
  parseSessionToken,
  readJsonBody,
  randomHex,
  hashPassword,
  timingSafeEqualHex,
  hmacSignHex,
  verifySignedConfirm,
  serializeUser,
  serializeMeta,
  serializeLogEntry,
  serializePlayer,
  serializePracticeSession,
  clampStat,
  createSession,
  getAuthenticatedUser,
  getBoardMeta,
  logAuthEvent,
  extractPracticePhotoName,
  normalizePracticePlayerNotes,
  normalizePracticePhotos,
  syncPlayersFromSheet,
} from './_lib/helpers.js';
import {
  getGeminiConfig,
  buildStandingsSummary,
  fallbackCustomPlay,
  ensureCalendar,
  saveBoardStateByAi,
  findMslFixture,
  normalizeTime24,
  buildCalendarSummary,
  executeCalendarTool,
  callGemini,
  callGeminiWithTools,
  parseAvailabilityIntent,
} from './_lib/aiCoach.js';
import {
  getVapidPublicKey,
  isPushConfigured,
  normalizePushSubscription,
  sendWebPushToAll,
} from './_lib/push.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '12mb',
    },
  },
};

function resolveRoute(req) {
  const url = new URL(req.url || '/', 'http://localhost');
  const qRoute = url.searchParams.get('__route');
  let route;
  if (qRoute !== null) {
    route = '/' + String(qRoute).replace(/^\/+/, '');
  } else {
    route = url.pathname;
    if (route === '/api' || route === '/api/index') route = '/';
    else if (route.startsWith('/api/')) route = route.slice(4);
  }
  return { route, searchParams: url.searchParams };
}

export default async function handler(req, res) {
  const method = String(req.method || 'GET').toUpperCase();
  const { route, searchParams } = resolveRoute(req);

  try {
    const db = await getDb();

    const getGoogleClientId = () => String(process.env.GOOGLE_CLIENT_ID || '').trim();

    // GET /auth/status
    if (method === 'GET' && route === '/auth/status') {
      const userCount = await db.collection('users').countDocuments();
      const user = await getAuthenticatedUser(db, req);
      const metaRow = user ? await getBoardMeta(db) : null;
      return sendJson(res, 200, {
        hasUsers: userCount > 0,
        userCount,
        googleClientId: getGoogleClientId(),
        user: user ? serializeUser(user) : null,
        meta: user && metaRow ? serializeMeta(metaRow) : null,
      });
    }

    // POST /auth/register
    if (method === 'POST' && route === '/auth/register') {
      const data = await readJsonBody(req, res);
      if (!data) return;
      const displayName = String(data.username ?? '').trim();
      const password = String(data.password ?? '');
      const remember = data.remember !== false;

      if (!USERNAME_RE.test(displayName)) {
        return sendJson(res, 400, {
          error: 'Username must be 2-24 characters (letters, numbers, spaces, . _ -).',
        });
      }
      if (password.length < 4) {
        return sendJson(res, 400, { error: 'Password must be at least 4 characters long.' });
      }

      const usernameLower = displayName.toLowerCase();
      const existing = await db.collection('users').findOne({ usernameLower }, { projection: { _id: 1 } });
      if (existing) {
        return sendJson(res, 409, {
          error: 'That username is already registered. Please sign in instead.',
        });
      }

      const { saltHex, hashHex } = hashPassword(password);
      const id = await getNextSeq(db, 'users');
      const nowIso = new Date().toISOString();
      const existingCount = await db.collection('users').countDocuments();
      const role = existingCount === 0 ? 'admin' : 'viewer';
      const userDoc = {
        id,
        username: displayName,
        usernameLower,
        display_name: displayName,
        role,
        password_salt: saltHex,
        password_hash: hashHex,
        created_at: nowIso,
      };
      try {
        await db.collection('users').insertOne(userDoc);
      } catch (e) {
        if (e && e.code === 11000) {
          return sendJson(res, 409, {
            error: 'That username is already registered. Please sign in instead.',
          });
        }
        throw e;
      }

      const token = await createSession(db, userDoc.id, remember);
      await logAuthEvent(db, userDoc.id, userDoc.display_name, 'Registered account', nowIso);
      return sendJson(
        res,
        201,
        { user: serializeUser(userDoc), hasUsers: true },
        { 'Set-Cookie': makeSessionCookie(req, token, remember) },
      );
    }

    // POST /auth/login
    if (method === 'POST' && route === '/auth/login') {
      const data = await readJsonBody(req, res);
      if (!data) return;
      const username = String(data.username ?? '').trim();
      const password = String(data.password ?? '');
      const remember = data.remember !== false;

      if (!username || !password) {
        return sendJson(res, 400, { error: 'Enter both username and password.' });
      }

      const row = await db.collection('users').findOne({ usernameLower: username.toLowerCase() });
      if (!row || !row.password_salt || !row.password_hash) {
        return sendJson(res, 401, { error: 'Invalid username or password.' });
      }
      const { hashHex } = hashPassword(password, row.password_salt);
      if (!timingSafeEqualHex(hashHex, row.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid username or password.' });
      }

      const token = await createSession(db, row.id, remember);
      await logAuthEvent(db, row.id, row.display_name, 'Signed in', new Date().toISOString());
      return sendJson(
        res,
        200,
        { user: serializeUser(row) },
        { 'Set-Cookie': makeSessionCookie(req, token, remember) },
      );
    }

    const verifyGoogleToken = async (credential, clientId, expectedNonce = '') => {
      const gRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
        { method: 'GET' },
      );
      if (!gRes.ok) return { error: 'Invalid or expired Google token.', status: 401 };
      const gPayload = await gRes.json();
      const issOk = gPayload.iss === 'accounts.google.com' || gPayload.iss === 'https://accounts.google.com';
      const audOk = gPayload.aud === clientId;
      const expOk = Number(gPayload.exp || 0) > Math.floor(Date.now() / 1000);
      const verified = gPayload.email_verified === 'true' || gPayload.email_verified === true;
      const nonceOk = !expectedNonce || gPayload.nonce === expectedNonce;
      const email = String(gPayload.email || '').trim().toLowerCase();
      const sub = String(gPayload.sub || '').trim();
      if (!issOk || !audOk || !expOk || !verified || !nonceOk || !email || !sub) {
        return { error: 'Google account verification failed.', status: 401 };
      }
      return { payload: gPayload, email, sub };
    };

    const upsertGoogleUser = async (dbRef, gPayload, email, sub, nowIso) => {
      let userDoc = await dbRef.collection('users').findOne({ google_sub: sub });
      let actionLabel = 'Signed in with Google';
      if (!userDoc) {
        const byEmail = await dbRef.collection('users').findOne({ emailLower: email });
        if (byEmail) {
          await dbRef.collection('users').updateOne(
            { id: byEmail.id },
            { $set: { google_sub: sub, email, emailLower: email } },
          );
          userDoc = { ...byEmail, google_sub: sub, email, emailLower: email };
        }
      }
      if (!userDoc) {
        const rawBase = String(gPayload.name || email.split('@')[0] || 'User')
          .replace(/[^A-Za-z0-9 ._-]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 20);
        const baseName = rawBase.length >= 2 ? rawBase : 'Google User';
        let displayName = baseName;
        let suffix = 2;
        while (await dbRef.collection('users').findOne({ usernameLower: displayName.toLowerCase() }, { projection: { _id: 1 } })) {
          const tail = ` ${suffix++}`;
          displayName = baseName.slice(0, Math.max(2, 24 - tail.length)) + tail;
        }
        const existingCount = await dbRef.collection('users').countDocuments();
        const role = existingCount === 0 ? 'admin' : 'viewer';
        const { saltHex, hashHex } = hashPassword(randomHex(32));
        const id = await getNextSeq(dbRef, 'users');
        userDoc = {
          id,
          username: displayName,
          usernameLower: displayName.toLowerCase(),
          display_name: displayName,
          email,
          emailLower: email,
          google_sub: sub,
          role,
          password_salt: saltHex,
          password_hash: hashHex,
          created_at: nowIso,
        };
        await dbRef.collection('users').insertOne(userDoc);
        actionLabel = 'Registered via Google';
      }
      return { userDoc, actionLabel };
    };

    // POST /auth/google (Google Identity Services ID token verification)
    if (method === 'POST' && route === '/auth/google') {
      const clientId = getGoogleClientId();
      if (!clientId) {
        return sendJson(res, 503, { error: 'Google Sign-In is not configured on this server.' });
      }
      const data = await readJsonBody(req, res);
      if (!data) return;
      const credential = String(data.credential ?? '').trim();
      const remember = data.remember !== false;
      if (!credential) {
        return sendJson(res, 400, { error: 'Missing Google credential token.' });
      }
      let checked;
      try {
        checked = await verifyGoogleToken(credential, clientId);
      } catch (e) {
        return sendJson(res, 502, { error: 'Could not verify token with Google. Please try again.' });
      }
      if (checked.error) {
        return sendJson(res, checked.status, { error: checked.error });
      }
      const nowIso = new Date().toISOString();
      const { userDoc, actionLabel } = await upsertGoogleUser(db, checked.payload, checked.email, checked.sub, nowIso);
      const token = await createSession(db, userDoc.id, remember);
      await logAuthEvent(db, userDoc.id, userDoc.display_name, actionLabel, nowIso);
      return sendJson(
        res,
        200,
        { user: serializeUser(userDoc), hasUsers: true },
        { 'Set-Cookie': makeSessionCookie(req, token, remember) },
      );
    }

    // POST /auth/google/handoff (Android system browser -> single-use 2-min deep-link code)
    if (method === 'POST' && route === '/auth/google/handoff') {
      const clientId = getGoogleClientId();
      if (!clientId) {
        return sendJson(res, 503, { error: 'Google Sign-In is not configured on this server.' });
      }
      const data = await readJsonBody(req, res);
      if (!data) return;
      const credential = String(data.credential ?? '').trim();
      const nonce = String(data.nonce ?? '').trim();
      if (!credential) {
        return sendJson(res, 400, { error: 'Missing Google credential token.' });
      }
      let checked;
      try {
        checked = await verifyGoogleToken(credential, clientId, nonce);
      } catch (e) {
        return sendJson(res, 502, { error: 'Could not verify token with Google.' });
      }
      if (checked.error) {
        return sendJson(res, checked.status, { error: checked.error });
      }
      const nowIso = new Date().toISOString();
      const { userDoc, actionLabel } = await upsertGoogleUser(db, checked.payload, checked.email, checked.sub, nowIso);
      const code = randomHex(24);
      const expiresAt = Date.now() + 2 * 60 * 1000;
      await db.collection('auth_handoffs').insertOne({
        code,
        user_id: userDoc.id,
        action_label: actionLabel,
        created_at: nowIso,
        expires_at: expiresAt,
      });
      return sendJson(res, 200, { code });
    }

    // POST /auth/google/exchange (Android WebView exchanges single-use code for real cookie session)
    if (method === 'POST' && route === '/auth/google/exchange') {
      const data = await readJsonBody(req, res);
      if (!data) return;
      const code = String(data.code ?? '').trim();
      if (!code || code.length < 16) {
        return sendJson(res, 400, { error: 'Invalid sign-in code.' });
      }
      const delRes = await db.collection('auth_handoffs').findOneAndDelete({ code });
      const handoff = delRes && typeof delRes === 'object' && 'value' in delRes ? delRes.value : delRes;
      if (!handoff || Number(handoff.expires_at || 0) < Date.now()) {
        return sendJson(res, 401, { error: 'Sign-in link expired. Please try again.' });
      }
      const userDoc = await db.collection('users').findOne({ id: handoff.user_id });
      if (!userDoc) {
        return sendJson(res, 404, { error: 'Account not found.' });
      }
      const token = await createSession(db, userDoc.id, true);
      await logAuthEvent(db, userDoc.id, userDoc.display_name, handoff.action_label || 'Signed in with Google (App)', new Date().toISOString());
      return sendJson(
        res,
        200,
        { user: serializeUser(userDoc), hasUsers: true },
        { 'Set-Cookie': makeSessionCookie(req, token, true) },
      );
    }

    // POST /auth/logout
    if (method === 'POST' && route === '/auth/logout') {
      const user = await getAuthenticatedUser(db, req);
      const token = parseSessionToken(req);
      if (token) {
        await db.collection('sessions').deleteOne({ token });
      }
      if (user) {
        await logAuthEvent(db, user.id, user.display_name, 'Signed out', new Date().toISOString());
      }
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie(req) });
    }

    // GET /export-png/:fname (HMAC-signed 10-min attachment download for mobile browsers)
    if (method === 'GET' && route.startsWith('/export-png/')) {
      const fname = decodeURIComponent(route.slice('/export-png/'.length)).trim();
      if (!/^exp-[a-zA-Z0-9_-]+\.png$/.test(fname)) {
        return sendJson(res, 400, { error: 'Invalid export filename.' });
      }
      const dlNameRaw = (searchParams.get('name') || 'benzofury-export.png').trim();
      const dlName = dlNameRaw.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'benzofury-export.png';
      const exp = Number(searchParams.get('exp') || '0');
      const sig = (searchParams.get('sig') || '').trim();
      if (!Number.isFinite(exp) || exp < Date.now() || !sig) {
        return sendJson(res, 403, { error: 'Download link expired. Please export again.' });
      }
      const expected = hmacSignHex(`export:${fname}:${dlName}:${exp}`);
      if (!timingSafeEqualHex(sig, expected)) {
        return sendJson(res, 403, { error: 'Invalid download signature.' });
      }
      const dl = await gridDownloadBuffer(fname);
      if (!dl.ok || !dl.buffer) {
        return sendJson(res, 404, { error: 'Export file not found.' });
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', `attachment; filename="${dlName}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(dl.buffer);
      return;
    }

    // Authenticated routes below
    const user = await getAuthenticatedUser(db, req);
    if (!user) {
      return sendJson(res, 401, { error: 'Authentication required.' });
    }
    const isAdmin = user.role === 'admin';
    const requireAdmin = () => {
      if (!isAdmin) {
        sendJson(res, 403, { error: 'Admin access required.' });
        return false;
      }
      return true;
    };

    // GET /users (Admin-only)
    if (method === 'GET' && route === '/users') {
      if (!requireAdmin()) return;
      const rows = await db
        .collection('users')
        .find({}, { projection: { _id: 0, password_salt: 0, password_hash: 0 } })
        .sort({ id: 1 })
        .toArray();
      return sendJson(res, 200, { users: rows.map(serializeUser) });
    }

    // PUT /users/:id/role (Admin-only)
    const roleMatch = route.match(/^\/users\/(\d+)\/role$/);
    if (method === 'PUT' && roleMatch) {
      if (!requireAdmin()) return;
      const targetId = Number(roleMatch[1]);
      const data = await readJsonBody(req, res);
      if (!data) return;
      const nextRole = data.role === 'admin' ? 'admin' : (data.role === 'viewer' ? 'viewer' : '');
      if (!nextRole) return sendJson(res, 400, { error: 'Role must be admin or viewer.' });
      const target = await db.collection('users').findOne({ id: targetId }, { projection: { _id: 0, password_salt: 0, password_hash: 0 } });
      if (!target) return sendJson(res, 404, { error: 'User not found.' });
      if (target.role === 'admin' && nextRole === 'viewer') {
        const adminCnt = await db.collection('users').countDocuments({ role: 'admin' });
        if (adminCnt <= 1) {
          return sendJson(res, 400, { error: 'Cannot demote the last remaining admin.' });
        }
      }
      await db.collection('users').updateOne({ id: targetId }, { $set: { role: nextRole } });
      return sendJson(res, 200, { user: serializeUser({ ...target, role: nextRole }) });
    }

    // POST /export-png (GridFS temporary PNG + signed download URL)
    if (method === 'POST' && route === '/export-png') {
      if (!requireAdmin()) return;
      const data = await readJsonBody(req, res);
      if (!data) return;
      const rawUrl = String(data.dataUrl ?? '').trim();
      const rawName = String(data.filename ?? 'benzofury-export.png').trim();
      const dlName = rawName.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'benzofury-export.png';
      const match = /^data:image\/png;base64,(.+)$/is.exec(rawUrl);
      if (!match) return sendJson(res, 400, { error: 'Expected a PNG data URL.' });
      const buf = Buffer.from(match[1].replace(/\s+/g, ''), 'base64');
      if (!buf.length || buf.length > MAX_PRACTICE_PHOTO_BYTES) {
        return sendJson(res, 400, { error: 'PNG file size is invalid.' });
      }
      const fname = `exp-${Math.floor(Date.now() / 1000)}-${randomHex(5)}.png`;
      await gridUploadBuffer(fname, buf, 'image/png');
      const exp = Date.now() + 10 * 60 * 1000;
      const sig = hmacSignHex(`export:${fname}:${dlName}:${exp}`);
      return sendJson(res, 200, {
        ok: true,
        url: `/api/export-png/${encodeURIComponent(fname)}?name=${encodeURIComponent(dlName)}&exp=${exp}&sig=${sig}`,
      });
    }

    // GET /practice-photos/:fname (authenticated GridFS photo stream)
    if (method === 'GET' && route.startsWith('/practice-photos/')) {
      const fname = decodeURIComponent(route.slice('/practice-photos/'.length)).trim();
      if (!PRACTICE_PHOTO_NAME_RE.test(fname)) {
        return sendJson(res, 400, { error: 'Invalid photo filename.' });
      }
      const dl = await gridDownloadBuffer(fname);
      if (!dl.ok || !dl.buffer) {
        return sendJson(res, 404, { error: 'Photo not found.' });
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', dl.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(dl.buffer);
      return;
    }

    // GET /state
    if (method === 'GET' && route === '/state') {
      const row = await db.collection('board_state').findOne({ id: 1 }, { projection: { _id: 0 } });
      return sendJson(res, 200, {
        state: row?.payload_json ?? null,
        meta: serializeMeta(row),
      });
    }

    // GET /state/meta
    if (method === 'GET' && route === '/state/meta') {
      const row = await getBoardMeta(db);
      return sendJson(res, 200, { meta: serializeMeta(row) });
    }

    // PUT /state (does NOT spam edit_log — login-only log)
    if (method === 'PUT' && route === '/state') {
      if (!requireAdmin()) return;
      const data = await readJsonBody(req, res);
      if (!data) return;
      const boardState = data.state;
      if (!boardState || typeof boardState !== 'object' || Array.isArray(boardState)) {
        return sendJson(res, 400, { error: 'State must be a JSON object.' });
      }
      const actionRaw = typeof data.action === 'string' ? data.action.trim().slice(0, 160) : '';
      const action = actionRaw || 'Updated tactical board';
      const nowIso = new Date().toISOString();

      const current = await getBoardMeta(db);
      const nextRev = Number(current?.revision ?? 0) + 1;
      const updated = {
        id: 1,
        payload_json: boardState,
        revision: nextRev,
        updated_by_user_id: user.id,
        updated_by_name: user.display_name,
        updated_at: nowIso,
        last_action: action,
      };
      await db.collection('board_state').updateOne({ id: 1 }, { $set: updated }, { upsert: true });
      const excludeEndpoint = String(req.headers['x-push-endpoint'] || '').trim();
      const isCal = /calendar|fixture|scheduled/i.test(action);
      const isLineupNoise = /auto-save|note|drawing|ink|reset/i.test(action);
      if (isCal || !isLineupNoise) {
        const shouldSend = await (async () => {
          if (isCal) return true;
          const gate = await db.collection('counters').findOne({ _id: 'push_board_last' });
          const nowMs = Date.now();
          if (gate && nowMs - Number(gate.ts || 0) < 25000) return false;
          await db.collection('counters').updateOne({ _id: 'push_board_last' }, { $set: { ts: nowMs } }, { upsert: true });
          return true;
        })();
        if (shouldSend) {
          await sendWebPushToAll(db, {
            category: isCal ? 'calendar' : 'board',
            title: isCal ? 'Calendar Updated' : 'Lineup Updated',
            body: `${user.display_name}: ${action}`,
            page: isCal ? 'calendar' : 'studio',
          }, { excludeEndpoint }).catch(() => {});
        }
      }
      return sendJson(res, 200, { meta: serializeMeta(updated) });
    }

    // GET /log
    if (method === 'GET' && route === '/log') {
      const rows = await db
        .collection('edit_log')
        .find({}, { projection: { _id: 0 } })
        .sort({ id: -1 })
        .limit(60)
        .toArray();
      return sendJson(res, 200, { entries: rows.map(serializeLogEntry) });
    }

    // GET /players
    if (method === 'GET' && route === '/players') {
      const rows = await db.collection('players').find({}, { projection: { _id: 0 } }).toArray();
      rows.sort(
        (a, b) =>
          (POS_ORDER[a.primary_pos] ?? 4) - (POS_ORDER[b.primary_pos] ?? 4) ||
          String(a.full_name || '').localeCompare(String(b.full_name || '')),
      );
      return sendJson(res, 200, { players: rows.map(serializePlayer) });
    }

    // GET /push/public-key
    if (method === 'GET' && route === '/push/public-key') {
      return sendJson(res, 200, {
        configured: isPushConfigured(),
        publicKey: getVapidPublicKey(),
      });
    }

    // POST /push/subscribe
    if (method === 'POST' && route === '/push/subscribe') {
      const data = await readJsonBody(req, res);
      if (!data) return;
      const sub = normalizePushSubscription(data.subscription);
      if (!sub) return sendJson(res, 400, { error: 'Invalid push subscription.' });
      await db.collection('push_subscriptions').updateOne(
        { endpoint: sub.endpoint },
        {
          $set: {
            endpoint: sub.endpoint,
            keys: sub.keys,
            user_id: user.id,
            username: user.display_name,
            updated_at: new Date().toISOString(),
          },
        },
        { upsert: true },
      );
      return sendJson(res, 200, { ok: true, configured: isPushConfigured() });
    }

    // POST /push/unsubscribe
    if (method === 'POST' && route === '/push/unsubscribe') {
      const data = await readJsonBody(req, res);
      if (!data) return;
      const endpoint = String(data.endpoint || '').trim();
      if (endpoint) {
        await db.collection('push_subscriptions').deleteOne({ endpoint });
      }
      return sendJson(res, 200, { ok: true });
    }

    // POST /push/test
    if (method === 'POST' && route === '/push/test') {
      if (!isPushConfigured()) {
        return sendJson(res, 200, { ok: false, configured: false, sent: 0, error: 'VAPID keys not configured on server yet.' });
      }
      const data = await readJsonBody(req, res);
      const endpoint = String(data?.endpoint || '').trim();
      const result = await sendWebPushToAll(db, {
        category: 'reminders',
        title: 'Benzofury FC Push Test',
        body: `${user.display_name} tested closed-app push notifications!`,
        page: 'studio',
        tag: `bf-test-${Date.now()}`,
      }, { excludeEndpoint: '' });
      return sendJson(res, 200, { ...result, hasEndpoint: Boolean(endpoint) });
    }

    // POST /players/sync-sheet
    if (method === 'POST' && route === '/players/sync-sheet') {
      if (!requireAdmin()) return;
      const result = await syncPlayersFromSheet(db, user.display_name);
      if (result.updated > 0) {
        const excludeEndpoint = String(req.headers['x-push-endpoint'] || '').trim();
        await sendWebPushToAll(db, {
          category: 'players',
          title: 'Squad Updated (Sheet Sync)',
          body: `${user.display_name} synced Google Sheet (${result.updated} player${result.updated === 1 ? '' : 's'} updated).`,
          page: 'studio',
        }, { excludeEndpoint }).catch(() => {});
      }
      return sendJson(res, 200, result);
    }

    // PUT /players/:id
    if (method === 'PUT' && route.startsWith('/players/')) {
      if (!requireAdmin()) return;
      const playerId = decodeURIComponent(route.slice('/players/'.length)).trim();
      if (!playerId || playerId.includes('/') || playerId.length > 40) {
        return sendJson(res, 400, { error: 'Invalid player ID.' });
      }
      const data = await readJsonBody(req, res);
      if (!data) return;

      const existing = await db.collection('players').findOne({ id: playerId }, { projection: { _id: 0 } });
      if (!existing) return sendJson(res, 404, { error: 'Player not found.' });

      const shortName = String(data.name ?? existing.short_name).trim().slice(0, 20) || existing.short_name;
      const fullName = String(data.fullName ?? existing.full_name).trim().slice(0, 48) || existing.full_name;
      const primaryPos = String(data.pos ?? existing.primary_pos).toUpperCase().trim();
      if (!VALID_PRIMARY_POS.has(primaryPos)) {
        return sendJson(res, 400, { error: 'Primary position must be GK, DEF, MID, or FWD.' });
      }
      const specificRole = String(data.specificRole ?? existing.specific_role).toUpperCase().trim();
      if (specificRole && !VALID_SPECIFIC_ROLES.has(specificRole)) {
        return sendJson(res, 400, { error: 'Invalid specific role.' });
      }
      const secondaryPos = String(data.secondaryPos ?? existing.secondary_pos).trim().slice(0, 40);
      const preferredFootRaw = String(data.preferredFoot ?? existing.preferred_foot).trim();
      const preferredFoot = VALID_FEET.has(preferredFootRaw) ? preferredFootRaw : 'Right';

      let jerseyNumber = null;
      const rawNum = data.jerseyNumber;
      if (rawNum !== undefined && rawNum !== null && rawNum !== '') {
        const parsedNum = Number(rawNum);
        if (Number.isInteger(parsedNum) && parsedNum >= 1 && parsedNum <= 99) {
          jerseyNumber = parsedNum;
        }
      }

      const availRaw = String(data.availability ?? existing.availability ?? 'FIT').trim().toUpperCase();
      const availability = VALID_AVAILABILITY.has(availRaw) ? availRaw : 'FIT';
      const nowIso = new Date().toISOString();

      const patch = {
        short_name: shortName,
        full_name: fullName,
        primary_pos: primaryPos,
        specific_role: specificRole,
        secondary_pos: secondaryPos,
        jersey_number: jerseyNumber,
        preferred_foot: preferredFoot,
        availability,
        pace: clampStat(data.pace, existing.pace),
        shooting: clampStat(data.shooting, existing.shooting),
        passing: clampStat(data.passing, existing.passing),
        dribbling: clampStat(data.dribbling, existing.dribbling),
        defending: clampStat(data.defending, existing.defending),
        stamina: clampStat(data.stamina, existing.stamina),
        notes: String(data.notes ?? existing.notes).trim().slice(0, 400),
        contact: 'contact' in data
          ? String(data.contact ?? '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 32)
          : (existing.contact ?? ''),
        updated_by: user.display_name,
        updated_at: nowIso,
      };
      await db.collection('players').updateOne({ id: playerId }, { $set: patch });
      const excludeEndpoint = String(req.headers['x-push-endpoint'] || '').trim();
      const oldAvail = String(existing.availability || 'FIT').toUpperCase();
      const availChanged = oldAvail !== availability;
      await sendWebPushToAll(db, {
        category: 'players',
        title: availChanged ? `${fullName} is now ${availability}` : `${fullName} Profile Updated`,
        body: availChanged
          ? `${user.display_name} changed ${fullName} from ${oldAvail} to ${availability}.`
          : `${user.display_name} updated ${fullName}'s profile (${specificRole || primaryPos}).`,
        page: 'studio',
        tag: `bf-player-${playerId}`,
      }, { excludeEndpoint }).catch(() => {});
      return sendJson(res, 200, { player: serializePlayer({ ...existing, ...patch }) });
    }

    // GET /archive
    if (method === 'GET' && route === '/archive') {
      const rows = await db
        .collection('season_archive')
        .find({}, { projection: { _id: 0 } })
        .sort({ season: 1 })
        .toArray();
      const seasons = {};
      for (const r of rows) {
        const p = r.payload_json || {};
        seasons[r.season] = {
          season: r.season,
          summary: String(p.summary ?? ''),
          photos: Array.isArray(p.photos) ? p.photos : [],
          matches: Array.isArray(p.matches) ? p.matches : [],
          players: Array.isArray(p.players) ? p.players : [],
          updatedBy: r.updated_by ?? null,
          updatedAt: r.updated_at ?? null,
        };
      }
      return sendJson(res, 200, { seasons });
    }

    // PUT /archive/:season
    if (method === 'PUT' && route.startsWith('/archive/')) {
      if (!requireAdmin()) return;
      const season = decodeURIComponent(route.slice('/archive/'.length)).trim();
      if (!VALID_ARCHIVE_SEASONS.has(season)) {
        return sendJson(res, 400, { error: 'Season must be 2025 or 2026.' });
      }
      const data = await readJsonBody(req, res);
      if (!data) return;
      const payload = {
        summary: String(data.summary ?? '').trim().slice(0, 500),
        photos: Array.isArray(data.photos) ? data.photos.slice(0, 30) : [],
        matches: Array.isArray(data.matches) ? data.matches.slice(0, 100) : [],
        players: Array.isArray(data.players) ? data.players.slice(0, 80) : [],
      };
      const nowIso = new Date().toISOString();
      await db.collection('season_archive').updateOne(
        { season },
        {
          $set: {
            season,
            payload_json: payload,
            updated_by: user.display_name,
            updated_at: nowIso,
          },
        },
        { upsert: true },
      );
      return sendJson(res, 200, {
        season: { season, ...payload, updatedBy: user.display_name, updatedAt: nowIso },
      });
    }

    // GET /practice-sessions
    if (method === 'GET' && route === '/practice-sessions') {
      const rows = await db
        .collection('practice_sessions')
        .find({}, { projection: { _id: 0 } })
        .sort({ sort_order: 1, created_at: 1 })
        .toArray();
      return sendJson(res, 200, { sessions: rows.map(serializePracticeSession) });
    }

    // POST /practice-sessions
    if (method === 'POST' && route === '/practice-sessions') {
      if (!requireAdmin()) return;
      const data = await readJsonBody(req, res);
      if (!data) return;
      const existingList = await db
        .collection('practice_sessions')
        .find({}, { projection: { _id: 0, sort_order: 1 } })
        .sort({ sort_order: -1 })
        .toArray();
      const nextOrder = existingList.length > 0 ? Number(existingList[0].sort_order ?? 0) + 1 : 0;
      const nextNum = existingList.length + 1;

      const nowIso = new Date().toISOString();
      const sid = `ps-${randomHex(6)}`;
      const title = String(data.title ?? '').trim().slice(0, 80) || `Practice Session ${nextNum}`;
      const sessionDate = String(data.sessionDate ?? '').trim().slice(0, 20);
      const focus = String(data.focus ?? '').trim().slice(0, 80);
      const generalNotes = String(data.generalNotes ?? '').trim().slice(0, 4000);
      const playerNotes = normalizePracticePlayerNotes(data.playerNotes);
      const { photos } = await normalizePracticePhotos(data.photos, [], user.display_name, nowIso);

      const doc = {
        id: sid,
        title,
        session_date: sessionDate,
        focus,
        general_notes: generalNotes,
        player_notes_json: playerNotes,
        photos_json: photos,
        sort_order: nextOrder,
        created_by: user.display_name,
        created_at: nowIso,
        updated_by: user.display_name,
        updated_at: nowIso,
      };
      await db.collection('practice_sessions').insertOne(doc);
      await sendWebPushToAll(db, {
        category: 'practice',
        title: 'New Practice Slide Added',
        body: `${user.display_name} saved "${title}".`,
        page: 'practice',
      }, { excludeEndpoint: String(req.headers['x-push-endpoint'] || '').trim() }).catch(() => {});
      return sendJson(res, 201, { session: serializePracticeSession(doc) });
    }

    // PUT /practice-sessions/:id
    if (method === 'PUT' && route.startsWith('/practice-sessions/')) {
      if (!requireAdmin()) return;
      const sid = decodeURIComponent(route.slice('/practice-sessions/'.length)).trim();
      if (!sid || sid.includes('/') || sid.length > 48) {
        return sendJson(res, 400, { error: 'Invalid session ID.' });
      }
      const data = await readJsonBody(req, res);
      if (!data) return;

      const ex = await db.collection('practice_sessions').findOne({ id: sid }, { projection: { _id: 0 } });
      if (!ex) return sendJson(res, 404, { error: 'Practice session not found.' });

      const nowIso = new Date().toISOString();
      const existingPhotos = Array.isArray(ex.photos_json) ? ex.photos_json : [];
      let photos = existingPhotos;
      let removedFiles = [];
      if ('photos' in data) {
        const resPh = await normalizePracticePhotos(data.photos, existingPhotos, user.display_name, nowIso);
        photos = resPh.photos;
        removedFiles = resPh.removedFiles;
      }

      const patch = {
        title: String(data.title ?? ex.title).trim().slice(0, 80) || ex.title,
        session_date: String(data.sessionDate ?? ex.session_date).trim().slice(0, 20),
        focus: String(data.focus ?? ex.focus).trim().slice(0, 80),
        general_notes: String(data.generalNotes ?? ex.general_notes).trim().slice(0, 4000),
        player_notes_json: 'playerNotes' in data ? normalizePracticePlayerNotes(data.playerNotes) : ex.player_notes_json,
        photos_json: photos,
        updated_by: user.display_name,
        updated_at: nowIso,
      };
      await db.collection('practice_sessions').updateOne({ id: sid }, { $set: patch });
      if (removedFiles.length > 0) await gridDeleteMany(removedFiles);
      await sendWebPushToAll(db, {
        category: 'practice',
        title: 'Practice Slide Updated',
        body: `${user.display_name} updated "${patch.title}".`,
        page: 'practice',
      }, { excludeEndpoint: String(req.headers['x-push-endpoint'] || '').trim() }).catch(() => {});
      return sendJson(res, 200, { session: serializePracticeSession({ ...ex, ...patch }) });
    }

    // DELETE /practice-sessions/:id
    if (method === 'DELETE' && route.startsWith('/practice-sessions/')) {
      if (!requireAdmin()) return;
      const sid = decodeURIComponent(route.slice('/practice-sessions/'.length)).trim();
      if (!sid || sid.includes('/') || sid.length > 48) {
        return sendJson(res, 400, { error: 'Invalid session ID.' });
      }
      const ex = await db.collection('practice_sessions').findOne({ id: sid }, { projection: { _id: 0 } });
      if (!ex) return sendJson(res, 404, { error: 'Practice session not found.' });
      const toDelete = (Array.isArray(ex.photos_json) ? ex.photos_json : [])
        .map((p) => extractPracticePhotoName(p?.url))
        .filter(Boolean);
      await db.collection('practice_sessions').deleteOne({ id: sid });
      if (toDelete.length > 0) await gridDeleteMany(toDelete);
      await sendWebPushToAll(db, {
        category: 'practice',
        title: 'Practice Slide Removed',
        body: `${user.display_name} deleted "${ex.title || 'a practice slide'}".`,
        page: 'practice',
      }, { excludeEndpoint: String(req.headers['x-push-endpoint'] || '').trim() }).catch(() => {});
      return sendJson(res, 200, { ok: true });
    }

    // GET /ai/status
    if (method === 'GET' && route === '/ai/status') {
      const { apiKey, model } = getGeminiConfig();
      return sendJson(res, 200, {
        mode: apiKey ? 'gemini' : 'builtin',
        model: apiKey ? model : 'built-in',
        configured: Boolean(apiKey),
      });
    }

    // POST /ai/play
    if (method === 'POST' && route === '/ai/play') {
      if (!requireAdmin()) return;
      const data = await readJsonBody(req, res);
      if (!data) return;
      const prompt = String(data.prompt ?? '').trim().slice(0, 240);
      if (!prompt) return sendJson(res, 400, { error: 'Please describe the play you want AI to create.' });
      const { apiKey } = getGeminiConfig();
      if (!apiKey) {
        return sendJson(res, 200, { ok: true, mode: 'builtin', play: fallbackCustomPlay(prompt) });
      }
      const sys = 'You are a football tactical coach for Benzofury FC. Return STRICT JSON ONLY (no markdown fences) matching: {"name":"short title","category":"Build-Up|Attacking|Pressing|Set-Piece","summary":"1-2 sentences","steps":["step1","step2","step3"],"frames":[{"ball":{"x":50,"y":72},"spots":[{"x":50,"y":90},...11 spots total (x,y in 6..94)]}, frame2, frame3]}. Exactly 3 frames, exactly 11 spots per frame (index 0 is GK near y=90).';
      const raw = await callGemini(sys, [{ text: `Create a football play for: ${prompt}` }]);
      if (raw) {
        try {
          const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
          const parsed = JSON.parse(cleaned);
          if (parsed && Array.isArray(parsed.frames) && parsed.frames.length >= 2) {
            parsed.id = `play-${Date.now()}`;
            return sendJson(res, 200, { ok: true, mode: 'gemini', play: parsed });
          }
        } catch {
          // fall through
        }
      }
      return sendJson(res, 200, { ok: true, mode: 'builtin', play: fallbackCustomPlay(prompt) });
    }

    // POST /ai
    if (method === 'POST' && route === '/ai') {
      if (!requireAdmin()) return;
      const data = await readJsonBody(req, res);
      if (!data) return;
      const message = String(data.message ?? '').trim().slice(0, 1200);
      const audioBase64 = typeof data.audioBase64 === 'string' ? data.audioBase64.trim() : '';
      const audioMime = typeof data.audioMime === 'string' ? data.audioMime.trim() : 'audio/webm';
      if (!message && !audioBase64) {
        return sendJson(res, 400, { error: 'Type or speak a message first.' });
      }

      const [playerRows, boardRow, practiceSlides] = await Promise.all([
        db.collection('players').find({}, { projection: { _id: 0 } }).toArray(),
        db.collection('board_state').findOne({ id: 1 }, { projection: { _id: 0, payload_json: 1 } }),
        db.collection('practice_sessions').find({}, { projection: { _id: 0, id: 1, title: 1, session_date: 1, focus: 1 } }).sort({ sort_order: 1 }).toArray(),
      ]);
      const players = playerRows.map(serializePlayer);
      const board = boardRow?.payload_json && typeof boardRow.payload_json === 'object' ? boardRow.payload_json : {};
      const standingsText = buildStandingsSummary(board);
      const calendarText = buildCalendarSummary(board, practiceSlides);
      const todayIso = new Date().toISOString().slice(0, 10);
      const { apiKey } = getGeminiConfig();

      if (message && /\b(sync|refresh|pull|update)\b.*\b(sheet|google sheet|spreadsheet|roster)\b/i.test(message)) {
        const synced = await syncPlayersFromSheet(db, `${user.display_name} (via AI)`);
        return sendJson(res, 200, {
          ok: true,
          mode: apiKey ? 'gemini' : 'builtin',
          reply: `Synced Google Sheet! Matched ${synced.matched} players and updated ${synced.updated} records.`,
          actions: ['Google Sheet Sync'],
          refreshPlayers: true,
        });
      }

      const squadSummary = players
        .map(
          (p) =>
            `${p.fullName} (${p.pos}${p.specificRole ? '/' + p.specificRole : ''}, ${p.availability}, PACE:${p.pace} SHO:${p.shooting} PAS:${p.passing} DRI:${p.dribbling} DEF:${p.defending} STA:${p.stamina}${p.notes ? ', note: ' + p.notes : ''})`,
        )
        .join('\n');

      const systemPrompt = `You are Benzofury FC AI Tactical Coach inside the MSL 2027 Tactical Studio.
Today's date is ${todayIso}. Resolve relative dates like "today", "tomorrow", "next Friday", or "5 Jan" accurately to YYYY-MM-DD (prefer upcoming date if no year given).
Be concise, practical, and coach-friendly. You have tools to list/add/edit/schedule/delete calendar events AND update_player_availability to change any player's status between FIT, DOUBTFUL, and INJURED.
CRITICAL: When updating player availability (e.g. "make Asifur Rahaman to doubtful from injured"), pass the NEW target status (DOUBTFUL), NEVER the old status and NEVER default to FIT.
ALWAYS call calendar_delete when asked to delete/remove a calendar event or fixture date so the user sees a Confirm Delete button.

CURRENT CALENDAR & SCHEDULE:
${calendarText}

CURRENT SQUAD (${players.length} players):
${squadSummary}

MSL 2027 TOURNAMENT STANDINGS & KNOCKOUT PATH:
${standingsText}

Coaches: Raunak Das (Goalkeeping), Auvik Das (Scouting), Tapobrata Roy (Attacking), Dhiman Dey (Tactical), Aftab Hussain (Defensive).`;

      if (apiKey) {
        const parts = [];
        if (audioBase64) {
          parts.push({ inline_data: { mime_type: audioMime, data: audioBase64 } });
          parts.push({ text: message || 'Listen to this voice message from the coach and execute any requested calendar or coaching action.' });
        } else {
          parts.push({ text: message });
        }
        const toolRes = await callGeminiWithTools(db, systemPrompt, parts, board, user, practiceSlides, players);
        if (toolRes) {
          return sendJson(res, 200, {
            ok: true,
            mode: 'gemini',
            reply: toolRes.reply,
            actions: toolRes.actions,
            refreshBoard: toolRes.refreshBoard,
            refreshPlayers: toolRes.refreshPlayers,
            pendingConfirmation: toolRes.pendingConfirmation,
          });
        }
      }

      // Smart built-in offline availability + calendar + info fallback
      const avIntent = parseAvailabilityIntent(message);
      if (avIntent) {
        const out = await executeCalendarTool(
          db,
          'update_player_availability',
          { playerName: avIntent.query, availability: avIntent.status },
          board,
          user,
          practiceSlides,
          players,
        );
        if (out.action) {
          return sendJson(res, 200, {
            ok: true,
            mode: 'builtin',
            reply: `Done! ${out.action}.`,
            actions: [out.action],
            refreshPlayers: true,
          });
        }
      }

      const low = message.toLowerCase();
      const isoMatch = message.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      const timeMatch = message.match(/\b(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{2}:\d{2})\b/i);
      const parsedTime = timeMatch ? normalizeTime24(timeMatch[1]) : '';
      const venueMatch = message.match(/\b(?:at|venue)\s+(?!\d)([^,.\n]+?)(?:\s+on\b|\s+at\s+\d|$)/i);
      const parsedVenue = venueMatch ? venueMatch[1].trim() : '';

      if ((/\b(delete|remove|cancel|clear)\b/.test(low) && /\b(calendar|event|meeting|friendly|match|practice|schedule|fixture|date)\b/.test(low)) || /\b(delete|remove)\b/.test(low)) {
        const cleaned = message.replace(/\b(please|can you|delete|remove|cancel|clear|from|the|calendar|schedule|date|for|event)\b/gi, ' ').replace(/\s+/g, ' ').trim();
        if (cleaned) {
          const out = await executeCalendarTool(db, 'calendar_delete', { targetTitle: cleaned }, board, user, practiceSlides);
          if (out.pendingConfirmation) {
            return sendJson(res, 200, {
              ok: true,
              mode: 'builtin',
              reply: `Please confirm: ${out.pendingConfirmation.label}?`,
              pendingConfirmation: out.pendingConfirmation,
            });
          }
        }
      }

      if (isoMatch && /\b(schedule|set date|move|reschedule)\b/.test(low)) {
        const fx = findMslFixture(message);
        if (fx) {
          const out = await executeCalendarTool(
            db,
            'calendar_schedule_fixture',
            { fixtureId: fx.id, date: isoMatch[1], time: parsedTime, venue: parsedVenue },
            board,
            user,
            practiceSlides,
          );
          return sendJson(res, 200, {
            ok: true,
            mode: 'builtin',
            reply: out.action ? `Done! ${out.action}.` : String(out.result.error ?? 'Updated fixture.'),
            actions: out.action ? [out.action] : [],
            refreshBoard: Boolean(out.refreshBoard),
          });
        }
      }

      if (isoMatch && /\b(add|schedule|create|book)\b/.test(low)) {
        const evType = /\b(practice|training|session|drill)\b/.test(low)
          ? 'practice'
          : /\b(match|friendly|game|vs)\b/.test(low)
            ? 'match'
            : 'event';
        const title = message
          .replace(/\b(please|can you|add|schedule|create|book|a|an|on|to the calendar|calendar|for)\b/gi, ' ')
          .replace(isoMatch[0], ' ')
          .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80) || 'Team Event';
        const out = await executeCalendarTool(
          db,
          'calendar_add',
          { type: evType, title, date: isoMatch[1], time: parsedTime, venue: parsedVenue },
          board,
          user,
          practiceSlides,
        );
        return sendJson(res, 200, {
          ok: true,
          mode: 'builtin',
          reply: out.action ? `Done! ${out.action}.` : String(out.result.error ?? 'Could not add event.'),
          actions: out.action ? [out.action] : [],
          refreshBoard: Boolean(out.refreshBoard),
        });
      }

      if (/\b(calendar|schedule|upcoming|next match|when is|when's)\b/.test(low)) {
        return sendJson(res, 200, { ok: true, mode: 'builtin', reply: `Current Calendar:\n${calendarText}`, actions: [] });
      }

      let reply = `Live MSL 2027 snapshot:\n${standingsText}\n\nTry: "What's on our calendar?", "Add Friendly vs Jager on 2027-01-12 at 16:30", "Schedule Benzo vs Monks on 2027-01-15", or "sync google sheet".`;
      if (low.includes('injur') || low.includes('doubt') || low.includes('avail')) {
        const unavailable = players.filter((p) => p.availability !== 'FIT');
        reply = unavailable.length
          ? 'Unavailable/Doubtful:\n' + unavailable.map((p) => `• ${p.fullName}: ${p.availability}`).join('\n')
          : 'All 20 squad players are currently marked FIT!';
      } else if (low.includes('knockout') || low.includes('face') || low.includes('bracket') || low.includes('table')) {
        reply = `MSL 2027 Standings & Knockout Path:\n${standingsText}`;
      }
      return sendJson(res, 200, { ok: true, mode: apiKey ? 'gemini' : 'builtin', reply, actions: [] });
    }

    // POST /ai/confirm
    if (method === 'POST' && route === '/ai/confirm') {
      if (!requireAdmin()) return;
      const data = await readJsonBody(req, res);
      if (!data) return;
      const confirmId = String(data.confirmId ?? '').trim();
      const approve = Boolean(data.approve);
      if (!confirmId) return sendJson(res, 400, { error: 'Missing confirmation ID.' });

      const item = verifySignedConfirm(confirmId, user.id);
      if (!item) return sendJson(res, 404, { ok: false, error: 'Confirmation expired or invalid.' });
      if (!approve) return sendJson(res, 200, { ok: true, cancelled: true, reply: `Cancelled: ${item.label}.` });

      if (item.tool === 'calendar_delete') {
        const boardRow = await db.collection('board_state').findOne({ id: 1 }, { projection: { _id: 0, payload_json: 1 } });
        const board = boardRow?.payload_json && typeof boardRow.payload_json === 'object' ? boardRow.payload_json : {};
        const cal = ensureCalendar(board);
        let msg = '';
        if (item.args.kind === 'custom') {
          cal.events = cal.events.filter((e) => e.id !== item.args.eventId);
          msg = `Deleted calendar event: ${item.args.title}`;
        } else if (item.args.kind === 'fixture') {
          delete cal.fixtureSchedule[String(item.args.fixtureId)];
          msg = `Cleared fixture date: ${item.args.title}`;
        }
        await saveBoardStateByAi(db, board, user, msg);
        return sendJson(res, 200, { ok: true, reply: `Done — ${msg}.`, actions: [msg], refreshBoard: true });
      }
      return sendJson(res, 400, { ok: false, error: 'Unsupported confirmation action.' });
    }

    return sendJson(res, 404, { error: 'Not found.' });
  } catch (err) {
    console.error('Mongo API error:', err);
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
}
