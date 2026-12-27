    /* =========================================================================
       STATE
    ========================================================================= */
let state = {
      activeFormationId: FORMATIONS[0].id,
      activeCategory: 'All',
      startingSlots: {},     // slotId -> { id, name, fullName }
      substitutes: [],       // [{ id, name, fullName }]
      customCoords: {},      // slotId -> { x, y }
      captainSlotId: 'argha',
      flipped: false,
      showLinks: true,
      showZones: false,
      phaseFormations: { ...DEFAULT_PHASE_FORMATIONS },
      notesByFormation: {},  // formationId -> string
      presets: [],           // [{ id, name, formationId, startingSlots, substitutes, customCoords, captainSlotId, savedAt }]
    };

    let historyStack = [];
    let selectedSlotId = null;
    let selectedSubIdx = null;
    let squadPosFilter = 'ALL';
    let profilePosFilter = 'ALL';
    let editingPlayerId = null;
    let playerProfiles = {}; // playerId -> full profile from SQLite
    const tokenEls = {};
    let toastTimer = null;

    // Auth & shared server sync state
    const authState = {
      usingServer: window.location.protocol !== 'file:',
      user: null,
      hasUsers: false,
      mode: 'register',
      revision: 0,
      updatedBy: null,
      updatedAt: null,
      lastAction: null,
      pendingAction: null,
      dirty: false,
      saving: false,
      bootstrapped: false,
    };
    const CLIENT_ID = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    let liveStream = null;
    let rtSocket = null;
    let rtHeartbeatTimer = null;
    let rtReconnectTimer = null;
    let rtRefCounter = 1;
    let rtJoined = false;
    const IS_LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname || '');
    const SUPABASE_RT_WS_URL = 'wss://dsgtnizxmeujkzzbjafq.supabase.co/realtime/v1/websocket?apikey=sb_publishable_DcCAfLn0BqVXSVQBMwlAiQ_5LO0yb5c&vsn=1.0.0';
    const SUPABASE_RT_TOPIC = 'realtime:benzofury-studio';

    function rtBroadcast(eventName, payload) {
      if (IS_LOCAL_HOST || !rtSocket || rtSocket.readyState !== 1 || !rtJoined) return;
      try {
        rtSocket.send(JSON.stringify({
          topic: SUPABASE_RT_TOPIC,
          event: 'broadcast',
          payload: { type: 'broadcast', event: eventName, payload },
          ref: String(++rtRefCounter),
          join_ref: '1',
        }));
      } catch (e) { /* ignore transient ws error */ }
    }
    let pendingRemoteBoard = null;

    let saveTimer = null;
    let metaPollTimer = null;
    let boardEventsBound = false;
    let logEntries = [];
    let activePage = 'studio'; // 'studio' | '2025' | '2026'
const coachesList = DEFAULT_COACHES_LIST;

    const ARCHIVE_STORAGE_KEY = 'benzofury_season_archive_v1';
    const archiveData = {
      '2025': { season: '2025', summary: '', photos: [], matches: [], players: [], updatedBy: null, updatedAt: null },
      '2026': { season: '2026', summary: '', photos: [], matches: [], players: [], updatedBy: null, updatedAt: null },
    };

    // Telestrator state
    let drawActive = false;
    let drawTool = 'arrow';
    let drawColor = '#fde047';
    let strokes = [];
    let currentStroke = null;

