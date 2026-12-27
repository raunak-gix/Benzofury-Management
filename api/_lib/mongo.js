import { MongoClient, GridFSBucket } from 'mongodb';

const DB_NAME = process.env.MONGODB_DB_NAME || 'benzofury';

let cachedClient = null;
let cachedPromise = null;
let indexesEnsured = false;

function getMongoUri() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is missing.');
  }
  return uri;
}

export async function getClient() {
  if (cachedClient) return cachedClient;
  if (!cachedPromise) {
    const client = new MongoClient(getMongoUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    cachedPromise = client.connect().then((connected) => {
      cachedClient = connected;
      return connected;
    }).catch((err) => {
      cachedPromise = null;
      throw err;
    });
  }
  return cachedPromise;
}

export async function getDb() {
  const client = await getClient();
  const db = client.db(DB_NAME);
  if (!indexesEnsured) {
    indexesEnsured = true;
    await ensureIndexes(db).catch((err) => {
      indexesEnsured = false;
      console.error('Mongo index setup warning:', err);
    });
  }
  return db;
}

export async function getGridBucket() {
  const db = await getDb();
  return new GridFSBucket(db, { bucketName: 'practicePhotos' });
}

async function ensureIndexes(db) {
  await Promise.all([
    db.collection('users').createIndex({ usernameLower: 1 }, { unique: true }),
    db.collection('users').createIndex({ id: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ token: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ expiresAtDate: 1 }, { expireAfterSeconds: 0 }),
    db.collection('players').createIndex({ id: 1 }, { unique: true }),
    db.collection('season_archive').createIndex({ season: 1 }, { unique: true }),
    db.collection('practice_sessions').createIndex({ id: 1 }, { unique: true }),
    db.collection('practice_sessions').createIndex({ sort_order: 1, created_at: 1 }),
    db.collection('edit_log').createIndex({ id: -1 }),
    db.collection('push_subscriptions').createIndex({ endpoint: 1 }, { unique: true }),
  ]);
}

export async function getNextSeq(db, name) {
  const res = await db.collection('counters').findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  return Number(res?.seq ?? res?.value?.seq ?? 1);
}

export async function gridUploadBuffer(fname, buffer, contentType) {
  const bucket = await getGridBucket();
  // Remove any previous file with the same filename to behave like upsert
  const existing = await bucket.find({ filename: fname }).toArray();
  for (const f of existing) {
    await bucket.delete(f._id).catch(() => {});
  }
  await new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(fname, {
      contentType: contentType || 'application/octet-stream',
      metadata: {
        contentType: contentType || 'application/octet-stream',
        uploadedAt: new Date().toISOString(),
      },
    });
    stream.on('finish', resolve);
    stream.on('error', reject);
    stream.end(buffer);
  });
  return true;
}

export async function gridDownloadBuffer(fname) {
  const bucket = await getGridBucket();
  const files = await bucket.find({ filename: fname }).sort({ uploadDate: -1 }).limit(1).toArray();
  if (!files.length) return { ok: false };
  const fileDoc = files[0];
  const chunks = [];
  await new Promise((resolve, reject) => {
    const stream = bucket.openDownloadStream(fileDoc._id);
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  const extMime = fname.toLowerCase().endsWith('.png')
    ? 'image/png'
    : fname.toLowerCase().endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
  return {
    ok: true,
    buffer: Buffer.concat(chunks),
    contentType: fileDoc.metadata?.contentType || fileDoc.contentType || extMime,
  };
}

export async function gridDeleteMany(fnames) {
  if (!Array.isArray(fnames) || fnames.length === 0) return;
  const bucket = await getGridBucket();
  const files = await bucket.find({ filename: { $in: fnames } }).toArray();
  for (const f of files) {
    await bucket.delete(f._id).catch(() => {});
  }
}
