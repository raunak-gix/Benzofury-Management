let cachedWebPush = null;
let vapidConfigured = false;
let lastKeyFingerprint = '';

async function loadWebPush() {
  if (cachedWebPush) return cachedWebPush;
  try {
    const mod = await import('web-push');
    const candidate = mod && typeof mod.setVapidDetails === 'function'
      ? mod
      : (mod?.default && typeof mod.default.setVapidDetails === 'function' ? mod.default : null);
    if (candidate) {
      cachedWebPush = candidate;
      return cachedWebPush;
    }
  } catch (err) {
    console.error('web-push load error:', err);
  }
  return null;
}

export function getVapidPublicKey() {
  return (process.env.VAPID_PUBLIC_KEY || '').trim();
}

export function isPushConfigured() {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  return Boolean(pub && priv);
}

async function ensureVapid() {
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@benzofuryfc.com').trim();
  if (!pub || !priv) return null;
  const wp = await loadWebPush();
  if (!wp) return null;
  const fp = `${pub}:${priv}:${subject}`;
  if (!vapidConfigured || fp !== lastKeyFingerprint) {
    wp.setVapidDetails(subject, pub, priv);
    vapidConfigured = true;
    lastKeyFingerprint = fp;
  }
  return wp;
}

export function normalizePushSubscription(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const endpoint = String(raw.endpoint || '').trim();
  const p256dh = String(raw.keys?.p256dh || '').trim();
  const auth = String(raw.keys?.auth || '').trim();
  if (!endpoint || !/^https:\/\//i.test(endpoint) || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/**
 * Fan out a real Web Push notification to all subscribed devices in MongoDB.
 * Automatically removes dead/expired endpoints (HTTP 404/410) and optionally
 * skips the sender's own device endpoint.
 */
export async function sendWebPushToAll(db, payload, opts = {}) {
  const wp = await ensureVapid();
  if (!wp) return { ok: false, configured: isPushConfigured(), sent: 0 };
  const excludeEndpoint = String(opts.excludeEndpoint || '').trim();
  const query = excludeEndpoint ? { endpoint: { $ne: excludeEndpoint } } : {};
  const subs = await db.collection('push_subscriptions').find(query).toArray();
  if (!subs.length) return { ok: true, configured: true, sent: 0, total: 0 };

  const bodyStr = JSON.stringify({
    title: String(payload.title || 'Benzofury FC').slice(0, 90),
    body: String(payload.body || 'New team update').slice(0, 220),
    page: String(payload.page || 'studio'),
    category: String(payload.category || 'board'),
    tag: String(payload.tag || `bf-${payload.category || 'update'}`),
    url: '/',
    ts: Date.now(),
  });

  const deadEndpoints = [];
  let sent = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await wp.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          bodyStr,
          { TTL: 3600 },
        );
        sent++;
      } catch (err) {
        const code = Number(err?.statusCode || 0);
        if (code === 404 || code === 410) {
          deadEndpoints.push(sub.endpoint);
        }
      }
    }),
  );

  if (deadEndpoints.length > 0) {
    await db.collection('push_subscriptions').deleteMany({ endpoint: { $in: deadEndpoints } }).catch(() => {});
  }
  return { ok: true, configured: true, sent, total: subs.length, pruned: deadEndpoints.length };
}
