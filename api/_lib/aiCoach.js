import { createSignedConfirm, getBoardMeta, randomHex } from './helpers.js';
import { sendWebPushToAll } from './push.js';

export const MSL_GROUPS = {
  A: [{ slot: 'A1', name: 'Intercity' }, { slot: 'A2', name: 'Cosmic' }, { slot: 'A3', name: 'Cobra' }],
  B: [{ slot: 'B1', name: 'Zenyx' }, { slot: 'B2', name: 'Mariners' }, { slot: 'B3', name: 'Unemployed' }],
  C: [{ slot: 'C1', name: 'Benzo', isBenzo: true }, { slot: 'C2', name: 'Monks' }, { slot: 'C3', name: 'Jager' }],
  D: [{ slot: 'D1', name: 'Drakes' }, { slot: 'D2', name: 'Blitz' }, { slot: 'D3', name: 'Timber' }],
};

export const MSL_FIXTURES = [
  { id: 1, group: 'A', s1: 'A1', s2: 'A2', t1: 'Intercity', t2: 'Cosmic' },
  { id: 2, group: 'B', s1: 'B1', s2: 'B2', t1: 'Zenyx', t2: 'Mariners' },
  { id: 3, group: 'C', s1: 'C1', s2: 'C2', t1: 'Benzo', t2: 'Monks' },
  { id: 4, group: 'D', s1: 'D1', s2: 'D2', t1: 'Drakes', t2: 'Blitz' },
  { id: 5, group: 'A', s1: 'A2', s2: 'A3', t1: 'Cosmic', t2: 'Cobra' },
  { id: 6, group: 'B', s1: 'B2', s2: 'B3', t1: 'Mariners', t2: 'Unemployed' },
  { id: 7, group: 'C', s1: 'C2', s2: 'C3', t1: 'Monks', t2: 'Jager' },
  { id: 8, group: 'D', s1: 'D2', s2: 'D3', t1: 'Blitz', t2: 'Timber' },
  { id: 9, group: 'A', s1: 'A1', s2: 'A3', t1: 'Intercity', t2: 'Cobra' },
  { id: 10, group: 'B', s1: 'B1', s2: 'B3', t1: 'Zenyx', t2: 'Unemployed' },
  { id: 11, group: 'C', s1: 'C1', s2: 'C3', t1: 'Benzo', t2: 'Jager' },
  { id: 12, group: 'D', s1: 'D1', s2: 'D3', t1: 'Drakes', t2: 'Timber' },
];

export function getGeminiConfig() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  return { apiKey, model };
}

export function buildStandingsSummary(board) {
  const t = board?.tournament2027 || {};
  const scores = t.scores || {};
  const lines = [];
  for (const gk of ['A', 'B', 'C', 'D']) {
    const map = {};
    for (const tm of MSL_GROUPS[gk]) {
      map[tm.slot] = { name: tm.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    }
    for (const m of MSL_FIXTURES) {
      if (m.group !== gk) continue;
      const sc = scores[String(m.id)];
      if (!sc || sc.s1 === '' || sc.s2 === '' || sc.s1 == null || sc.s2 == null) continue;
      const g1 = Number(sc.s1);
      const g2 = Number(sc.s2);
      if (Number.isNaN(g1) || Number.isNaN(g2)) continue;
      const a = map[m.s1];
      const b = map[m.s2];
      a.p++; b.p++; a.gf += g1; a.ga += g2; b.gf += g2; b.ga += g1;
      if (g1 > g2) { a.w++; a.pts += 3; b.l++; }
      else if (g2 > g1) { b.w++; b.pts += 3; a.l++; }
      else { a.d++; b.d++; a.pts += 1; b.pts += 1; }
    }
    const sorted = Object.values(map).sort(
      (a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf,
    );
    lines.push(`Group ${gk}: ` + sorted.map((x) => `${x.name} ${x.pts}pts (${x.p}P GD:${x.gf - x.ga})`).join(', '));
  }
  lines.push('Knockouts: QF1 A1vC2, QF2 B1vD2, QF3 C1vA2, QF4 D1vB2 -> SF1 QF1vQF2, SF2 QF3vQF4 -> Final.');
  return lines.join('\n');
}

export function fallbackCustomPlay(prompt) {
  const title = prompt.slice(0, 42) || 'Custom Tactical Move';
  const lower = prompt.toLowerCase();
  const category = lower.includes('corner') || lower.includes('free kick') || lower.includes('set piece')
    ? 'Set-Piece'
    : lower.includes('press')
      ? 'Pressing'
      : lower.includes('build') || lower.includes('back')
        ? 'Build-Up'
        : 'Attacking';
  return {
    id: `play-${Date.now()}`,
    name: title.charAt(0).toUpperCase() + title.slice(1),
    category,
    summary: `Custom ${category.toLowerCase()} play tailored for: ${prompt}`,
    steps: [
      'Establish spacing and draw pressure toward the ball-side flank.',
      'Trigger a sharp forward run into the vacated half-space channel.',
      'Deliver the final ball across the penalty spot for the arriving finisher.',
    ],
    frames: [
      { ball: { x: 50, y: 72 }, spots: [{ x: 50, y: 90 }, { x: 25, y: 74 }, { x: 50, y: 76 }, { x: 75, y: 74 }, { x: 38, y: 60 }, { x: 62, y: 60 }, { x: 18, y: 46 }, { x: 50, y: 48 }, { x: 82, y: 46 }, { x: 50, y: 34 }, { x: 50, y: 20 }] },
      { ball: { x: 66, y: 38 }, spots: [{ x: 50, y: 88 }, { x: 28, y: 66 }, { x: 50, y: 66 }, { x: 74, y: 62 }, { x: 40, y: 50 }, { x: 66, y: 40 }, { x: 24, y: 28 }, { x: 54, y: 34 }, { x: 86, y: 24 }, { x: 58, y: 22 }, { x: 44, y: 18 }] },
      { ball: { x: 52, y: 15 }, spots: [{ x: 50, y: 85 }, { x: 30, y: 62 }, { x: 50, y: 62 }, { x: 72, y: 58 }, { x: 42, y: 44 }, { x: 64, y: 34 }, { x: 28, y: 18 }, { x: 50, y: 22 }, { x: 84, y: 14 }, { x: 54, y: 13 }, { x: 42, y: 12 }] },
    ],
  };
}

export function ensureCalendar(board) {
  if (!board.calendar || typeof board.calendar !== 'object' || Array.isArray(board.calendar)) {
    board.calendar = { events: [], fixtureSchedule: {} };
  }
  if (!Array.isArray(board.calendar.events)) board.calendar.events = [];
  if (!board.calendar.fixtureSchedule || typeof board.calendar.fixtureSchedule !== 'object' || Array.isArray(board.calendar.fixtureSchedule)) {
    board.calendar.fixtureSchedule = {};
  }
  return board.calendar;
}

export async function saveBoardStateByAi(db, board, user, action) {
  const current = await getBoardMeta(db);
  const nextRev = Number(current?.revision ?? 0) + 1;
  const nowIso = new Date().toISOString();
  await db.collection('board_state').updateOne(
    { id: 1 },
    {
      $set: {
        id: 1,
        payload_json: board,
        revision: nextRev,
        updated_by_user_id: user.id,
        updated_by_name: `${user.display_name} (via AI)`,
        updated_at: nowIso,
        last_action: String(action || '').slice(0, 160),
      },
    },
    { upsert: true },
  );
  return true;
}

export function findMslFixture(query, fixtureId) {
  if (fixtureId) {
    const byId = MSL_FIXTURES.find((f) => f.id === Number(fixtureId));
    if (byId) return byId;
  }
  const q = String(query || '').toLowerCase();
  if (!q) return null;
  for (const fx of MSL_FIXTURES) {
    const a = fx.t1.toLowerCase();
    const b = fx.t2.toLowerCase();
    const aMatch = q.includes(a) || (a === 'benzo' && q.includes('benzofury'));
    const bMatch = q.includes(b) || (b === 'benzo' && q.includes('benzofury'));
    if (aMatch && bMatch) return fx;
  }
  return null;
}

export function normalizeIsoDate(raw) {
  const s = String(raw ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

export function normalizeTime24(raw) {
  const s = String(raw ?? '').trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(s);
  if (!m) return '';
  let h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  const ap = (m[3] ?? '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function buildCalendarSummary(board, practiceSlides) {
  const cal = ensureCalendar(board);
  const lines = [];
  for (const ev of cal.events) {
    if (!ev || !ev.date) continue;
    lines.push(`[EVENT id=${ev.id}] ${ev.date}${ev.time ? ' ' + ev.time : ''} | ${String(ev.type || 'event').toUpperCase()} | ${ev.title}${ev.venue ? ' @ ' + ev.venue : ''}${ev.notes ? ' (' + ev.notes + ')' : ''}`);
  }
  for (const fx of MSL_FIXTURES) {
    const sch = cal.fixtureSchedule[String(fx.id)];
    if (sch && sch.date) {
      lines.push(`[FIXTURE id=${fx.id}] ${sch.date}${sch.time ? ' ' + sch.time : ''} | MATCH | ${fx.t1} vs ${fx.t2} (Group ${fx.group})${sch.venue ? ' @ ' + sch.venue : ''}`);
    }
  }
  for (const ps of practiceSlides || []) {
    if (ps.session_date) {
      lines.push(`[PRACTICE_SLIDE id=${ps.id}] ${ps.session_date} | PRACTICE | ${ps.title}${ps.focus ? ' (' + ps.focus + ')' : ''}`);
    }
  }
  lines.sort();
  return lines.length > 0 ? lines.join('\n') : 'No calendar events or fixture dates scheduled yet.';
}

export const AI_CALENDAR_TOOLS = [
  {
    function_declarations: [
      {
        name: 'calendar_list',
        description: 'List scheduled calendar events, MSL 2027 fixture dates, and saved practice session slides.',
        parameters: { type: 'OBJECT', properties: { filter: { type: 'STRING', description: 'Optional filter: ALL, match, practice, or event' } } },
      },
      {
        name: 'calendar_add',
        description: 'Add a new custom match/friendly, scheduled practice session, or team event to the Calendar.',
        parameters: {
          type: 'OBJECT',
          properties: {
            type: { type: 'STRING', description: 'One of: match, practice, event' },
            title: { type: 'STRING', description: 'Short clear title' },
            date: { type: 'STRING', description: 'Date in YYYY-MM-DD format' },
            time: { type: 'STRING', description: 'Optional 24h time HH:MM' },
            venue: { type: 'STRING', description: 'Optional venue name' },
            notes: { type: 'STRING', description: 'Optional extra notes' },
          },
          required: ['type', 'title', 'date'],
        },
      },
      {
        name: 'calendar_update',
        description: 'Edit or move an existing custom calendar event matched by its title or id.',
        parameters: {
          type: 'OBJECT',
          properties: {
            matchTitle: { type: 'STRING', description: 'Existing event title or id' },
            title: { type: 'STRING' },
            type: { type: 'STRING' },
            date: { type: 'STRING' },
            time: { type: 'STRING' },
            venue: { type: 'STRING' },
            notes: { type: 'STRING' },
          },
          required: ['matchTitle'],
        },
      },
      {
        name: 'calendar_schedule_fixture',
        description: 'Set or update the date, kickoff time, and venue of an official MSL 2027 group fixture.',
        parameters: {
          type: 'OBJECT',
          properties: {
            fixtureId: { type: 'NUMBER' },
            matchQuery: { type: 'STRING' },
            date: { type: 'STRING' },
            time: { type: 'STRING' },
            venue: { type: 'STRING' },
          },
          required: ['date'],
        },
      },
      {
        name: 'calendar_delete',
        description: 'Request confirmation before deleting a custom calendar event OR clearing an official MSL 2027 fixture date.',
        parameters: {
          type: 'OBJECT',
          properties: { targetTitle: { type: 'STRING' }, fixtureId: { type: 'NUMBER' } },
          required: ['targetTitle'],
        },
      },
      {
        name: 'update_player_availability',
        description: 'Update a squad player availability status in the database. ALWAYS pass the NEW target status (FIT, DOUBTFUL, or INJURED). For "make X to doubtful from injured" or "change X from injured to doubtful", pass availability="DOUBTFUL" (the destination status, NEVER the old status and NEVER default to FIT).',
        parameters: {
          type: 'OBJECT',
          properties: {
            playerName: { type: 'STRING', description: 'Player full name or first name' },
            availability: { type: 'STRING', description: 'Exact NEW status: FIT, DOUBTFUL, or INJURED' },
          },
          required: ['playerName', 'availability'],
        },
      },
    ],
  },
];

export function findPlayerFuzzy(players, query) {
  const q = String(query || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q || !Array.isArray(players)) return null;
  const qTokens = q.split(' ').filter((t) => t.length >= 2);
  let best = null;
  let bestScore = 0;
  for (const p of players) {
    const fn = String(p.fullName || p.full_name || '').toLowerCase();
    const sn = String(p.name || p.short_name || '').toLowerCase();
    const id = String(p.id || '').toLowerCase();
    if (q === id || q === fn || q === sn) return p;
    let score = 0;
    if (fn.includes(q) || sn.includes(q)) score += 10;
    for (const t of qTokens) {
      if (sn === t) score += 6;
      else if (fn.includes(t)) score += 4;
      else if (t.length >= 4 && fn.includes(t.slice(0, 4))) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore >= 4 ? best : null;
}

export function parseAvailabilityIntent(message) {
  const raw = String(message || '').trim();
  if (!raw) return null;
  const STATUS = '(fit|injured|doubtful)';
  // "make/change/move/set X to NEW from OLD"
  let m = raw.match(new RegExp(`\\b(?:make|change|move|update|set|mark)\\s+(.+?)\\s+(?:status\\s+)?(?:to|as)\\s+${STATUS}\\s+from\\s+${STATUS}\\b`, 'i'));
  if (m) return { query: m[1].trim(), status: m[2].toUpperCase() };
  // "make/change/move/set X from OLD to NEW"
  m = raw.match(new RegExp(`\\b(?:make|change|move|update|set|mark)\\s+(.+?)\\s+from\\s+${STATUS}\\s+(?:to|into|as)\\s+${STATUS}\\b`, 'i'));
  if (m) return { query: m[1].trim(), status: m[3].toUpperCase() };
  // "make/mark/set/change/update X (as|to) NEW"
  m = raw.match(new RegExp(`\\b(?:make|mark|set|change|update)\\s+(.+?)\\s+(?:(?:as|to)\\s+)?${STATUS}\\b`, 'i'));
  if (m) return { query: m[1].trim(), status: m[2].toUpperCase() };
  // "X is (now) NEW"
  m = raw.match(new RegExp(`\\b([A-Za-z][A-Za-z\\s]{1,30}?)\\s+(?:is|looks|now)\\s+(?:marked\\s+)?${STATUS}\\b`, 'i'));
  if (m) return { query: m[1].trim(), status: m[2].toUpperCase() };
  return null;
}

export async function executeCalendarTool(db, name, args, board, user, practiceSlides, players = []) {
  if (name === 'update_player_availability') {
    const rawAv = String(args.availability ?? '').trim().toUpperCase();
    if (rawAv !== 'FIT' && rawAv !== 'DOUBTFUL' && rawAv !== 'INJURED') {
      return { result: { error: 'Availability must be exactly FIT, DOUBTFUL, or INJURED.' } };
    }
    const target = findPlayerFuzzy(players, args.playerName);
    if (!target) {
      return { result: { error: `No squad player matching "${args.playerName}" found.` } };
    }
    const nowIso = new Date().toISOString();
    const oldAv = String(target.availability || 'FIT').toUpperCase();
    await db.collection('players').updateOne(
      { id: target.id },
      { $set: { availability: rawAv, updated_by: `${user.display_name} (via AI)`, updated_at: nowIso } },
    );
    target.availability = rawAv;
    const action = `Updated ${target.fullName} from ${oldAv} to ${rawAv}`;
    if (oldAv !== rawAv) {
      try {
        await sendWebPushToAll(db, {
          title: `${target.fullName} is now ${rawAv}`,
          body: `${user.display_name} (AI Coach) changed ${target.fullName} from ${oldAv} to ${rawAv}.`,
          url: '/',
          tag: `player-${target.id}`,
        });
      } catch (e) { /* non-fatal push error */ }
    }
    return {
      result: { ok: true, player: target.fullName, previousStatus: oldAv, availability: rawAv },
      action,
      refreshPlayers: true,
    };
  }
  const cal = ensureCalendar(board);

  if (name === 'calendar_list') {
    return { result: { calendar: buildCalendarSummary(board, practiceSlides) } };
  }
  if (name === 'calendar_add') {
    const rawType = String(args.type ?? 'event').toLowerCase().trim();
    const type = rawType === 'match' || rawType === 'practice' || rawType === 'event' ? rawType : 'event';
    const title = String(args.title ?? '').trim().slice(0, 90);
    const date = normalizeIsoDate(args.date);
    if (!title || !date) return { result: { error: 'Need a valid title and date (YYYY-MM-DD).' } };
    const time = normalizeTime24(args.time);
    const venue = String(args.venue ?? '').trim().slice(0, 80);
    const notes = String(args.notes ?? '').trim().slice(0, 600);
    const ev = { id: `cal-${Date.now()}-${randomHex(3)}`, type, title, date, time, venue, notes };
    cal.events.push(ev);
    const action = `Added ${type}: ${title} on ${date}${time ? ' ' + time : ''}`;
    await saveBoardStateByAi(db, board, user, action);
    return { result: { ok: true, event: ev }, action, refreshBoard: true };
  }
  if (name === 'calendar_update') {
    const q = String(args.matchTitle ?? '').trim().toLowerCase();
    const ev = cal.events.find(
      (e) =>
        String(e.id ?? '').toLowerCase() === q ||
        String(e.title ?? '').toLowerCase() === q ||
        String(e.title ?? '').toLowerCase().includes(q),
    );
    if (!ev) return { result: { error: `No calendar event matching "${args.matchTitle}" found.` } };
    if (args.title) ev.title = String(args.title).trim().slice(0, 90);
    if (args.type) {
      const rt = String(args.type).toLowerCase().trim();
      if (rt === 'match' || rt === 'practice' || rt === 'event') ev.type = rt;
    }
    if (args.date) {
      const nd = normalizeIsoDate(args.date);
      if (nd) ev.date = nd;
    }
    if (args.time !== undefined && args.time !== '') ev.time = normalizeTime24(args.time);
    if (args.venue !== undefined) ev.venue = String(args.venue).trim().slice(0, 80);
    if (args.notes !== undefined) ev.notes = String(args.notes).trim().slice(0, 600);
    const action = `Updated calendar: ${ev.title} (${ev.date}${ev.time ? ' ' + ev.time : ''})`;
    await saveBoardStateByAi(db, board, user, action);
    return { result: { ok: true, event: ev }, action, refreshBoard: true };
  }
  if (name === 'calendar_schedule_fixture') {
    const fx = findMslFixture(String(args.matchQuery ?? ''), args.fixtureId ? Number(args.fixtureId) : undefined);
    const date = normalizeIsoDate(args.date);
    if (!fx) return { result: { error: 'Could not identify which MSL 2027 fixture to schedule.' } };
    if (!date) return { result: { error: 'Please provide a valid date in YYYY-MM-DD format.' } };
    const time = normalizeTime24(args.time);
    const venue = String(args.venue ?? '').trim().slice(0, 80);
    cal.fixtureSchedule[String(fx.id)] = { date, time, venue };
    const action = `Scheduled ${fx.t1} vs ${fx.t2} on ${date}${time ? ' ' + time : ''}`;
    await saveBoardStateByAi(db, board, user, action);
    return { result: { ok: true, fixture: fx, schedule: cal.fixtureSchedule[String(fx.id)] }, action, refreshBoard: true };
  }
  if (name === 'calendar_delete') {
    const q = String(args.targetTitle ?? '').trim().toLowerCase();
    const customMatch = cal.events.find(
      (e) =>
        String(e.id ?? '').toLowerCase() === q ||
        String(e.title ?? '').toLowerCase() === q ||
        (q.length >= 2 && String(e.title ?? '').toLowerCase().includes(q)),
    );
    if (customMatch) {
      const conf = createSignedConfirm(
        user.id,
        'calendar_delete',
        `Delete "${customMatch.title}" (${customMatch.date})`,
        'This removes the event from the shared team calendar.',
        { kind: 'custom', eventId: customMatch.id, title: customMatch.title },
      );
      return { result: { needsConfirmation: true, message: conf.label }, pendingConfirmation: conf };
    }
    const fx = findMslFixture(String(args.targetTitle ?? ''), args.fixtureId ? Number(args.fixtureId) : undefined);
    if (fx && cal.fixtureSchedule[String(fx.id)]) {
      const conf = createSignedConfirm(
        user.id,
        'calendar_delete',
        `Clear date for "${fx.t1} vs ${fx.t2}"`,
        'This removes the scheduled date from the calendar (the fixture itself remains).',
        { kind: 'fixture', fixtureId: fx.id, title: `${fx.t1} vs ${fx.t2}` },
      );
      return { result: { needsConfirmation: true, message: conf.label }, pendingConfirmation: conf };
    }
    return { result: { error: `No scheduled event or fixture matching "${args.targetTitle}" found.` } };
  }
  return { result: { error: `Unknown tool: ${name}` } };
}

export async function callGemini(systemPrompt, userParts) {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: userParts }],
      generationConfig: { temperature: 0.45, maxOutputTokens: 1024 },
    }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === 'string' ? text.trim() : null;
}

export async function callGeminiWithTools(db, systemPrompt, userParts, board, user, practiceSlides, players = []) {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const contents = [{ role: 'user', parts: userParts }];
  const actions = [];
  let refreshBoard = false;
  let refreshPlayers = false;
  let pendingConfirmation = null;
  let reply = '';

  for (let round = 0; round < 3; round++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools: AI_CALENDAR_TOOLS,
        generationConfig: { temperature: 0.35, maxOutputTokens: 1024 },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const parts = json?.candidates?.[0]?.content?.parts ?? [];
    if (!Array.isArray(parts) || parts.length === 0) break;
    contents.push({ role: 'model', parts });

    const fnCalls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);
    const textParts = parts.filter((p) => typeof p.text === 'string').map((p) => p.text);
    if (textParts.length > 0) reply = textParts.join('\n').trim();
    if (fnCalls.length === 0) break;

    const fnResponses = [];
    for (const fc of fnCalls) {
      const out = await executeCalendarTool(db, fc.name, fc.args ?? {}, board, user, practiceSlides, players);
      if (out.action) actions.push(out.action);
      if (out.refreshBoard) refreshBoard = true;
      if (out.refreshPlayers) refreshPlayers = true;
      if (out.pendingConfirmation) pendingConfirmation = out.pendingConfirmation;
      fnResponses.push({ functionResponse: { name: fc.name, response: { result: out.result } } });
    }
    contents.push({ role: 'user', parts: fnResponses });
  }

  if (!reply) {
    if (pendingConfirmation) reply = `Please confirm: ${pendingConfirmation.label}?`;
    else if (actions.length > 0) reply = 'Done! ' + actions.join('; ');
    else reply = 'Done!';
  }
  return { ok: true, reply, actions, refreshBoard, refreshPlayers, pendingConfirmation };
}
