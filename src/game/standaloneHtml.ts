export function buildStandaloneHtml(serverOrigin?: string): string {
  const safeOrigin =
    typeof serverOrigin === 'string' && /^https?:\/\//i.test(serverOrigin)
      ? serverOrigin.replace(/["'<>\\]/g, '')
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Labryrnth — 2D Maze Runner</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #060913;
      --panel: #0d1322;
      --border: rgba(148, 163, 184, 0.16);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --cyan: #22d3ee;
      --emerald: #34d399;
      --pink: #f472b6;
      --amber: #f59e0b;
      --rose: #fb7185;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      overscroll-behavior: none;
      overflow: hidden;
    }
    .app { display: flex; flex-direction: column; height: 100dvh; width: 100%; }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 18px;
      border-bottom: 1px solid var(--border);
      background: rgba(6, 9, 19, 0.94);
      flex-shrink: 0;
    }
    .brand { font-weight: 700; font-size: 18px; letter-spacing: -0.02em; white-space: nowrap; }
    .hud {
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 13px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
    }
    .hud strong { color: var(--text); font-weight: 600; }
    .hud .low { color: var(--rose); }
    .controls-top { display: flex; align-items: center; gap: 8px; shrink: 0; }
    button {
      font: inherit;
      cursor: pointer;
      border: 1px solid var(--border);
      background: #0f172a;
      color: var(--text);
      border-radius: 8px;
      padding: 8px 13px;
      font-size: 13px;
      font-weight: 500;
      transition: background 150ms, border-color 150ms;
      white-space: nowrap;
    }
    button:hover { border-color: rgba(34, 211, 238, 0.5); }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
    button.primary {
      background: var(--cyan);
      color: #041018;
      border-color: var(--cyan);
      font-weight: 700;
      padding: 10px 20px;
      font-size: 15px;
    }
    button.primary:hover { background: #67e8f9; }
    button.emerald {
      background: var(--emerald);
      color: #04140e;
      border-color: var(--emerald);
      font-weight: 700;
    }
    input {
      font: inherit;
      width: 100%;
      background: #060913;
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 11px;
      font-size: 13px;
      outline: none;
    }
    input:focus { border-color: var(--cyan); }
    .play-wrap { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; }
    .stage {
      position: relative;
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 10px;
      min-height: 0;
    }
    canvas { display: block; width: 100%; height: 100%; touch-action: none; }
    .overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(6, 9, 19, 0.84);
      backdrop-filter: blur(8px);
      overflow-y: auto;
    }
    .hidden { display: none !important; }
    .card {
      width: 100%;
      max-width: 450px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 15px;
    }
    h1, h2 { font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
    p.sub { color: var(--muted); font-size: 13px; line-height: 1.5; }
    .stats-row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
      color: var(--muted);
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
      padding: 11px 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
    }
    .stats-row strong { color: var(--text); display: block; font-size: 15px; margin-top: 2px; }
    .mode-switch {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      padding: 4px;
      background: #060913;
      border: 1px solid var(--border);
      border-radius: 10px;
    }
    .mode-switch button { border: none; background: transparent; color: var(--muted); padding: 8px 10px; }
    .mode-switch button.active { background: #1e293b; color: var(--cyan); }
    .btn-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .lvl-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .lvl-grid button { padding: 7px 4px; font-family: ui-monospace, monospace; font-size: 12px; }
    .lvl-grid button.active { border-color: var(--emerald); background: rgba(52, 211, 153, 0.18); color: #a7f3d0; }
    .list-box { max-height: 135px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
    .list-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #060913;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 12px;
    }
    .dot { display: inline-block; width: 9px; height: 9px; border-radius: 999px; margin-right: 7px; }
    .err {
      background: rgba(251, 113, 133, 0.12);
      border: 1px solid rgba(251, 113, 133, 0.4);
      color: #fda4af;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
    }
    .wait-banner {
      position: absolute;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(13, 19, 34, 0.92);
      border: 1px solid rgba(52, 211, 153, 0.45);
      color: #6ee7b7;
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 12px;
      pointer-events: none;
    }
    @media (orientation: landscape) and (max-height: 740px) and (pointer: coarse) {
      .play-wrap { flex-direction: row; }
      .dpad-wrap { border-top: none !important; border-left: 1px solid var(--border); padding: 12px 18px !important; }
    }
    .dpad-wrap {
      display: none;
      justify-content: center;
      align-items: center;
      padding: 6px 0 14px;
      flex-shrink: 0;
      touch-action: none;
      user-select: none;
      border-top: 1px solid var(--border);
    }
    @media (max-width: 1024px), (pointer: coarse) {
      .dpad-wrap { display: flex; }
      .hud { font-size: 12px; gap: 7px; }
    }
    .dpad {
      display: grid;
      grid-template-columns: repeat(3, 52px);
      grid-template-rows: repeat(3, 52px);
      gap: 6px;
    }
    .dpad button {
      padding: 0;
      font-size: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      touch-action: none;
    }
  </style>
</head>
<body>
<div class="app">
  <header>
    <div class="brand">Labryrnth</div>
    <div class="hud" id="hud"><span>Best <strong id="hud-best">0</strong></span></div>
    <div class="controls-top">
      <button id="mute-btn" type="button">Sound: On</button>
      <button id="pause-btn" type="button" class="hidden">Pause</button>
    </div>
  </header>
  <div class="play-wrap">
    <main class="stage" id="stage">
      <canvas id="canvas"></canvas>
      <div id="wait-banner" class="wait-banner hidden">Portal reached — waiting for other runners...</div>
      <div class="overlay" id="overlay">
        <!-- MAIN MENU -->
        <div class="card" id="menu-card">
          <div>
            <h1>Labryrnth</h1>
            <p class="sub" style="margin-top:5px;">Conquer 12 escalating levels, race players online, or explore maps without a timer.</p>
          </div>
          <div class="stats-row">
            <div>Best Score<strong id="menu-best">0</strong></div>
            <div>Max Level<strong id="menu-level">1/12</strong></div>
            <div>Fog Best<strong id="menu-fog">0</strong></div>
          </div>
          <div class="mode-switch">
            <button type="button" id="mode-std" class="active">Standard Vision</button>
            <button type="button" id="mode-fog">Fog of War (+50%)</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <button type="button" class="primary" id="start-btn">Play</button>
            <div class="btn-grid-2">
              <button type="button" id="mp-open-btn">Multiplayer (Online)</button>
              <button type="button" id="practice-open-btn">Practice (No Timer)</button>
            </div>
            <button type="button" id="shop-open-btn" style="display:flex;justify-content:space-between;align-items:center;">
              <span>Trails, Colors &amp; Challenges</span>
              <span id="menu-orbs" style="font-family:monospace;color:var(--emerald);">0 Orbs</span>
            </button>
          </div>
          <p class="sub">Controls: WASD / Arrows · Swipe / D-Pad · Gamepad Controller</p>
        </div>

        <!-- SHOP & CHALLENGES -->
        <div class="card hidden" id="shop-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <h2>Shop &amp; Challenges</h2>
              <p class="sub" style="margin-top:3px;">Earn Orbs in Play &amp; Online races to unlock styles.</p>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <span id="shop-orbs" style="font-family:monospace;color:var(--emerald);font-weight:700;">0 Orbs</span>
              <button type="button" id="shop-back-btn">Back</button>
            </div>
          </div>
          <div class="mode-switch" style="grid-template-columns:repeat(4,1fr);">
            <button type="button" id="tab-trails" class="active">Trails</button>
            <button type="button" id="tab-colors">Colors</button>
            <button type="button" id="tab-walls">Walls</button>
            <button type="button" id="tab-challenges">Challenges</button>
          </div>
          <div class="list-box" id="shop-list" style="max-height:260px;"></div>
        </div>

        <!-- PRACTICE LEVEL PICKER -->
        <div class="card hidden" id="practice-card">
          <div>
            <h2>Practice Mode</h2>
            <p class="sub" style="margin-top:4px;">Choose any of the 12 maze levels to explore with no timer.</p>
          </div>
          <div class="lvl-grid" id="practice-grid"></div>
          <div class="btn-grid-2">
            <button type="button" class="emerald" id="practice-go-btn">Explore Level 1</button>
            <button type="button" id="practice-back-btn">Back</button>
          </div>
        </div>

        <!-- MULTIPLAYER LOBBY -->
        <div class="card hidden" id="mp-lobby-card">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <h2>Online Multiplayer</h2>
            <span id="mp-conn-status" style="font-family:monospace;font-size:12px;color:var(--amber);">Connecting...</span>
          </div>
          <div id="mp-error" class="err hidden"></div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <label style="font-size:12px;color:var(--muted);">Runner Name
              <input id="mp-name" maxlength="16" value="Runner" style="margin-top:4px;" />
            </label>
            <label style="font-size:12px;color:var(--muted);">Server URL
              <input id="mp-server" placeholder="https://your-labryrnth-app.run.app" style="margin-top:4px;font-family:monospace;font-size:12px;" />
            </label>
          </div>
          <div class="btn-grid-2">
            <button type="button" class="primary" id="mp-quick-btn">Quick Match</button>
            <button type="button" id="mp-create-btn">Create Room</button>
          </div>
          <div style="display:flex;gap:8px;">
            <input id="mp-code-input" maxlength="6" placeholder="Room Code" style="text-transform:uppercase;font-family:monospace;" />
            <button type="button" id="mp-join-btn">Join</button>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-bottom:6px;">
              <span>Open Public Rooms</span>
              <button type="button" id="mp-refresh-btn" style="padding:2px 8px;font-size:11px;">Refresh</button>
            </div>
            <div class="list-box" id="mp-rooms-list"></div>
          </div>
          <button type="button" id="mp-lobby-back-btn">Back to Menu</button>
        </div>

        <!-- MULTIPLAYER WAITING ROOM -->
        <div class="card hidden" id="mp-room-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:11px;color:var(--muted);">Room Code</div>
              <div id="mp-room-code" style="font-family:monospace;font-size:24px;font-weight:700;color:var(--cyan);letter-spacing:0.12em;">-----</div>
            </div>
            <button type="button" id="mp-copy-btn">Copy Code</button>
          </div>
          <div class="list-box" id="mp-players-list"></div>
          <div id="mp-host-controls" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
              <span style="color:var(--muted);">Level (1–12)</span>
              <div style="display:flex;align-items:center;gap:8px;font-family:monospace;">
                <button type="button" id="mp-lvl-dec" style="padding:4px 10px;">-</button>
                <span id="mp-room-lvl">Lvl 1</span>
                <button type="button" id="mp-lvl-inc" style="padding:4px 10px;">+</button>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
              <span style="color:var(--muted);">Vision</span>
              <button type="button" id="mp-room-fog" style="padding:4px 10px;">Standard Vision</button>
            </div>
          </div>
          <div style="display:flex;gap:10px;">
            <button type="button" class="primary" id="mp-start-btn" style="flex:1;">Start Match</button>
            <button type="button" id="mp-leave-btn">Leave</button>
          </div>
        </div>

        <!-- SUMMARY / RESULTS / PAUSE -->
        <div class="card hidden" id="summary-card">
          <h2 id="summary-title">Level Complete</h2>
          <div class="stats-row" id="summary-stats"></div>
          <div class="list-box hidden" id="summary-standings"></div>
          <div style="display:flex;gap:10px;">
            <button type="button" class="primary" id="next-btn" style="flex:1;">Next Level</button>
            <button type="button" id="menu-btn">Main Menu</button>
          </div>
        </div>
      </div>
    </main>
    <div class="dpad-wrap">
      <div class="dpad">
        <div></div><button type="button" data-dir="up">&#9650;</button><div></div>
        <button type="button" data-dir="left">&#9664;</button><div></div><button type="button" data-dir="right">&#9654;</button>
        <div></div><button type="button" data-dir="down">&#9660;</button><div></div>
      </div>
    </div>
  </div>
</div>
<script>
(() => {
  const DEFAULT_SERVER_ORIGIN = ${JSON.stringify(safeOrigin)};
  const STORAGE_KEY = 'labryrnth_standalone_v2';
  const MAX_LEVELS = 12;

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const hud = document.getElementById('hud');
  const muteBtn = document.getElementById('mute-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const waitBanner = document.getElementById('wait-banner');

  const cards = {
    menu: document.getElementById('menu-card'),
    shop: document.getElementById('shop-card'),
    practice: document.getElementById('practice-card'),
    mpLobby: document.getElementById('mp-lobby-card'),
    mpRoom: document.getElementById('mp-room-card'),
    summary: document.getElementById('summary-card'),
  };

  const COSM_KEY = 'labryrnth_cosmetics_v1';
  const TRAIL_ITEMS = [
    { id: 'classic', name: 'Classic Ribbon', desc: 'Smooth fading neon wake.', cost: 0 },
    { id: 'rings', name: 'Pulse Rings', desc: 'Expanding energy rings.', cost: 10 },
    { id: 'embers', name: 'Spark Embers', desc: 'Glowing diamond sparks.', cost: 20, req: 'orb_hunter' },
    { id: 'helix', name: 'Dual Helix', desc: 'Twin interwoven streams.', cost: 30, req: 'sprinter' },
    { id: 'prismatic', name: 'Prismatic Void', desc: 'Multi-spectrum aura.', cost: 45, req: 'master_12' },
  ];
  const RUNNER_COLORS = [
    { id: 'cyan', name: 'Electric Cyan', hex: '#22D3EE', core: '#ECFEFF', cost: 0 },
    { id: 'emerald', name: 'Emerald Pulse', hex: '#34D399', core: '#ECFDF5', cost: 8 },
    { id: 'amber', name: 'Solar Amber', hex: '#F59E0B', core: '#FFFBEB', cost: 14 },
    { id: 'rose', name: 'Plasma Rose', hex: '#F472B6', core: '#FDF2F8', cost: 18 },
    { id: 'violet', name: 'Ultraviolet', hex: '#A78BFA', core: '#F5F3FF', cost: 24, req: 'shadow_runner' },
    { id: 'crimson', name: 'Crimson Nova', hex: '#FB7185', core: '#FFF1F2', cost: 30, req: 'online_racer' },
  ];
  const WALL_THEMES = [
    { id: 'cyan', name: 'Cyber Cyan', stroke: '#22D3EE', cost: 0 },
    { id: 'emerald', name: 'Emerald Matrix', stroke: '#34D399', cost: 15 },
    { id: 'amber', name: 'Amber Circuit', stroke: '#FBBF24', cost: 22 },
    { id: 'violet', name: 'Violet Synth', stroke: '#A78BFA', cost: 28 },
  ];
  const CHALLENGES = [
    { id: 'orb_hunter', title: 'Orb Collector', desc: 'Collect 15 orbs (Play or Online).', metric: 'orbsTotal', target: 15, reward: 15 },
    { id: 'sprinter', title: 'Deep Runner', desc: 'Reach Level 5 in Play mode.', metric: 'maxLevel', target: 5, reward: 20 },
    { id: 'shadow_runner', title: 'Shadow Walker', desc: 'Clear 3 levels in Fog of War.', metric: 'fogClears', target: 3, reward: 25 },
    { id: 'online_racer', title: 'Online Challenger', desc: 'Complete 3 Online races.', metric: 'multiplayerRaces', target: 3, reward: 25 },
    { id: 'master_12', title: 'Labyrinth Conqueror', desc: 'Beat all 12 levels in Play.', metric: 'campaignClears', target: 1, reward: 50 },
  ];

  function loadCosmetics() {
    const def = {
      orbBalance: 0, unlockedTrails: ['classic'], unlockedColors: ['cyan'], unlockedWallThemes: ['cyan'],
      equippedTrail: 'classic', equippedColor: 'cyan', equippedWallTheme: 'cyan', claimedChallenges: [],
      stats: { orbsTotal: 0, maxLevel: 1, fogClears: 0, campaignClears: 0, multiplayerRaces: 0 }
    };
    try {
      const p = JSON.parse(localStorage.getItem(COSM_KEY) || '{}');
      return { ...def, ...p, stats: { ...def.stats, ...(p.stats || {}) } };
    } catch { return def; }
  }
  let cosmetics = loadCosmetics();
  let shopTab = 'trails';
  function saveCosmetics() {
    try { localStorage.setItem(COSM_KEY, JSON.stringify(cosmetics)); } catch {}
  }
  function hexRgba(hex, a) {
    const c = (hex || '#22D3EE').replace('#', '');
    if (c.length !== 6) return 'rgba(34,211,238,' + a + ')';
    return 'rgba(' + parseInt(c.slice(0,2),16) + ',' + parseInt(c.slice(2,4),16) + ',' + parseInt(c.slice(4,6),16) + ',' + a + ')';
  }

  function showCard(name) {
    Object.values(cards).forEach(c => c.classList.add('hidden'));
    if (name && cards[name]) {
      cards[name].classList.remove('hidden');
      overlay.classList.remove('hidden');
    } else {
      overlay.classList.add('hidden');
    }
  }

  let audioCtx = null;
  let muted = false;
  let fogOfWar = false;
  let mode = 'PLAY'; // 'PLAY' | 'PRACTICE' | 'MULTIPLAYER'
  let phase = 'MENU';
  let level = 1;
  let practiceLvl = 1;
  let score = 0;
  let maze = null;
  let px = 0.5, py = 0.5, facing = 0;
  let timeLeft = 30;
  let lastTickSec = -1;
  let lastBump = 0;
  let trail = [], particles = [], floats = [];
  let keys = new Set();
  let padDir = null, swipeDir = null, touchStart = null;
  let prevGpA = false, prevGpStart = false;
  let lastFrame = performance.now();

  // Multiplayer state
  let ws = null;
  let mpTransport = null; // 'ws' | 'http' | null
  let httpSessionId = null;
  let httpPolling = false;
  let wsConnectTimer = null;
  let myId = null;
  let room = null;
  let remotes = new Map();
  let mpFinished = false;
  let lastMoveSent = 0;
  let pingTimer = null;

  const serverInput = document.getElementById('mp-server');
  const initialOrigin = DEFAULT_SERVER_ORIGIN || (window.location.protocol.startsWith('http') ? window.location.origin : '');
  serverInput.value = localStorage.getItem('labryrnth_server_url') || initialOrigin;

  function getServerHttpBase() {
    const raw = (serverInput.value || '').trim().replace(/\\/+$/, '');
    return raw;
  }
  function getServerWsUrl() {
    const base = getServerHttpBase();
    if (!base) return '';
    return base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:') + '/ws';
  }

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
  }
  function saveBest(s, lvl, fog) {
    const cur = loadBest();
    const next = {
      best: Math.max(cur.best || 0, s),
      level: Math.max(cur.level || 1, lvl),
      fog: fog ? Math.max(cur.fog || 0, s) : (cur.fog || 0)
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
    return { next, isNew: s > (cur.best || 0) && s > 0 };
  }
  function refreshMenuBest() {
    const b = loadBest();
    document.getElementById('menu-best').textContent = (b.best || 0).toLocaleString();
    document.getElementById('menu-level').textContent = (b.level || 1) + '/' + MAX_LEVELS;
    document.getElementById('menu-fog').textContent = (b.fog || 0).toLocaleString();
    const ready = CHALLENGES.filter(c => cosmetics.stats[c.metric] >= c.target && !cosmetics.claimedChallenges.includes(c.id)).length;
    document.getElementById('menu-orbs').textContent = cosmetics.orbBalance + ' Orbs' + (ready > 0 ? ' · ' + ready + ' Ready' : '');
  }

  function renderShop() {
    document.getElementById('shop-orbs').textContent = cosmetics.orbBalance + ' Orbs';
    ['trails','colors','walls','challenges'].forEach(t => {
      document.getElementById('tab-' + t).classList.toggle('active', shopTab === t);
    });
    const list = document.getElementById('shop-list');
    list.innerHTML = '';
    const chalMet = (req) => !req || (() => {
      const c = CHALLENGES.find(x => x.id === req);
      return !c || cosmetics.stats[c.metric] >= c.target;
    })();
    if (shopTab === 'trails') {
      TRAIL_ITEMS.forEach(item => {
        const row = document.createElement('div'); row.className = 'list-item';
        const left = document.createElement('div');
        const t = document.createElement('div'); t.style.fontWeight = '600'; t.textContent = item.name;
        const d = document.createElement('div'); d.style.color = 'var(--muted)'; d.style.fontSize = '11px'; d.textContent = item.desc;
        left.appendChild(t); left.appendChild(d);
        const btn = document.createElement('button');
        const unl = cosmetics.unlockedTrails.includes(item.id);
        const eq = cosmetics.equippedTrail === item.id;
        if (eq) { btn.textContent = 'Equipped'; btn.disabled = true; }
        else if (unl) { btn.textContent = 'Equip'; btn.onclick = () => { cosmetics.equippedTrail = item.id; saveCosmetics(); renderShop(); }; }
        else if (!chalMet(item.req)) { btn.textContent = 'Locked'; btn.disabled = true; }
        else {
          btn.textContent = 'Buy · ' + item.cost;
          btn.disabled = cosmetics.orbBalance < item.cost;
          btn.onclick = () => { if (cosmetics.orbBalance >= item.cost) { cosmetics.orbBalance -= item.cost; cosmetics.unlockedTrails.push(item.id); cosmetics.equippedTrail = item.id; saveCosmetics(); renderShop(); refreshMenuBest(); } };
        }
        row.appendChild(left); row.appendChild(btn); list.appendChild(row);
      });
    } else if (shopTab === 'colors') {
      RUNNER_COLORS.forEach(item => {
        const row = document.createElement('div'); row.className = 'list-item';
        const left = document.createElement('div'); left.style.display = 'flex'; left.style.alignItems = 'center';
        const dot = document.createElement('span'); dot.className = 'dot'; dot.style.backgroundColor = item.hex;
        const nm = document.createElement('span'); nm.style.fontWeight = '600'; nm.textContent = item.name;
        left.appendChild(dot); left.appendChild(nm);
        const btn = document.createElement('button');
        const unl = cosmetics.unlockedColors.includes(item.id);
        const eq = cosmetics.equippedColor === item.id;
        if (eq) { btn.textContent = 'Equipped'; btn.disabled = true; }
        else if (unl) { btn.textContent = 'Equip'; btn.onclick = () => { cosmetics.equippedColor = item.id; saveCosmetics(); renderShop(); }; }
        else if (!chalMet(item.req)) { btn.textContent = 'Locked'; btn.disabled = true; }
        else {
          btn.textContent = 'Buy · ' + item.cost;
          btn.disabled = cosmetics.orbBalance < item.cost;
          btn.onclick = () => { if (cosmetics.orbBalance >= item.cost) { cosmetics.orbBalance -= item.cost; cosmetics.unlockedColors.push(item.id); cosmetics.equippedColor = item.id; saveCosmetics(); renderShop(); refreshMenuBest(); } };
        }
        row.appendChild(left); row.appendChild(btn); list.appendChild(row);
      });
    } else if (shopTab === 'walls') {
      WALL_THEMES.forEach(item => {
        const row = document.createElement('div'); row.className = 'list-item';
        const left = document.createElement('div'); left.style.display = 'flex'; left.style.alignItems = 'center';
        const dot = document.createElement('span'); dot.className = 'dot'; dot.style.backgroundColor = item.stroke;
        const nm = document.createElement('span'); nm.style.fontWeight = '600'; nm.textContent = item.name;
        left.appendChild(dot); left.appendChild(nm);
        const btn = document.createElement('button');
        const unl = cosmetics.unlockedWallThemes.includes(item.id);
        const eq = cosmetics.equippedWallTheme === item.id;
        if (eq) { btn.textContent = 'Equipped'; btn.disabled = true; }
        else if (unl) { btn.textContent = 'Equip'; btn.onclick = () => { cosmetics.equippedWallTheme = item.id; saveCosmetics(); renderShop(); }; }
        else {
          btn.textContent = 'Buy · ' + item.cost;
          btn.disabled = cosmetics.orbBalance < item.cost;
          btn.onclick = () => { if (cosmetics.orbBalance >= item.cost) { cosmetics.orbBalance -= item.cost; cosmetics.unlockedWallThemes.push(item.id); cosmetics.equippedWallTheme = item.id; saveCosmetics(); renderShop(); refreshMenuBest(); } };
        }
        row.appendChild(left); row.appendChild(btn); list.appendChild(row);
      });
    } else {
      CHALLENGES.forEach(ch => {
        const row = document.createElement('div'); row.className = 'list-item';
        const cur = cosmetics.stats[ch.metric] || 0;
        const done = cur >= ch.target;
        const claimed = cosmetics.claimedChallenges.includes(ch.id);
        const left = document.createElement('div');
        const t = document.createElement('div'); t.style.fontWeight = '600'; t.textContent = ch.title + ' (' + Math.min(cur, ch.target) + '/' + ch.target + ')';
        const d = document.createElement('div'); d.style.color = 'var(--muted)'; d.style.fontSize = '11px'; d.textContent = ch.desc;
        left.appendChild(t); left.appendChild(d);
        const btn = document.createElement('button');
        if (claimed) { btn.textContent = 'Claimed'; btn.disabled = true; }
        else if (done) {
          btn.textContent = 'Claim +' + ch.reward;
          btn.className = 'emerald';
          btn.onclick = () => { cosmetics.orbBalance += ch.reward; cosmetics.claimedChallenges.push(ch.id); saveCosmetics(); renderShop(); refreshMenuBest(); };
        } else { btn.textContent = '+' + ch.reward + ' Orbs'; btn.disabled = true; }
        row.appendChild(left); row.appendChild(btn); list.appendChild(row);
      });
    }
  }

  function tone(freq, dur, type = 'sine', vol = 0.1, delay = 0) {
    if (muted) return;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime + delay;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function dimForLevel(lvl) {
    return 9 + (Math.min(MAX_LEVELS, Math.max(1, lvl)) - 1) * 3;
  }

  function genMaze(lvl) {
    const size = dimForLevel(lvl);
    const grid = Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, col) => ({
        col, row,
        walls: { top: true, right: true, bottom: true, left: true },
        visitedByGen: false,
        visitedByPlayer: false
      }))
    );
    const dirs = [
      { dc: 0, dr: -1, w: 'top', o: 'bottom' },
      { dc: 1, dr: 0, w: 'right', o: 'left' },
      { dc: 0, dr: 1, w: 'bottom', o: 'top' },
      { dc: -1, dr: 0, w: 'left', o: 'right' }
    ];
    const start = { col: 0, row: 0 };
    const stack = [{ col: 0, row: 0 }];
    grid[0][0].visitedByGen = true; grid[0][0].visitedByPlayer = true;
    const twist = Math.min(0.92, 0.35 + (lvl - 1) * 0.08);
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const opts = dirs.map((d, i) => ({ d, i })).filter(({ d }) => {
        const nc = cur.col + d.dc, nr = cur.row + d.dr;
        return nc >= 0 && nc < size && nr >= 0 && nr < size && !grid[nr][nc].visitedByGen;
      });
      if (!opts.length) { stack.pop(); continue; }
      let pick = opts[Math.floor(Math.random() * opts.length)];
      if (cur.ld !== undefined && opts.length > 1 && Math.random() > twist) {
        const s = opts.find(o => o.i === cur.ld);
        if (s) pick = s;
      }
      const nc = cur.col + pick.d.dc, nr = cur.row + pick.d.dr;
      grid[cur.row][cur.col].walls[pick.d.w] = false;
      grid[nr][nc].walls[pick.d.o] = false;
      grid[nr][nc].visitedByGen = true;
      stack.push({ col: nc, row: nr, ld: pick.i });
    }
    if (lvl >= 3) {
      let opened = 0, tries = 0;
      const goal = Math.min(Math.floor(size * size * 0.012), lvl);
      while (opened < goal && tries < goal * 12) {
        tries++;
        const r = 1 + Math.floor(Math.random() * (size - 2));
        const c = 1 + Math.floor(Math.random() * (size - 2));
        const d = dirs[Math.floor(Math.random() * dirs.length)];
        if (grid[r][c].walls[d.w]) { grid[r][c].walls[d.w] = false; grid[r + d.dr][c + d.dc].walls[d.o] = false; opened++; }
      }
    }
    const dist = Array.from({ length: size }, () => Array(size).fill(-1));
    const q = [start]; dist[0][0] = 0;
    let exit = { col: size - 1, row: size - 1 }, maxD = 0;
    for (let i = 0; i < q.length; i++) {
      const u = q[i];
      if (dist[u.row][u.col] > maxD) { maxD = dist[u.row][u.col]; exit = u; }
      for (const d of dirs) {
        if (!grid[u.row][u.col].walls[d.w]) {
          const nc = u.col + d.dc, nr = u.row + d.dr;
          if (dist[nr][nc] === -1) { dist[nr][nc] = dist[u.row][u.col] + 1; q.push({ col: nc, row: nr }); }
        }
      }
    }
    const orbs = [];
    const target = Math.min(28, 3 + Math.floor(lvl * 1.45));
    const cands = [];
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if ((c === 0 && r === 0) || (c === exit.col && r === exit.row) || dist[r][c] < 3) continue;
      cands.push({ col: c, row: r });
    }
    cands.sort(() => Math.random() - 0.5);
    for (const cand of cands) {
      if (orbs.length >= target) break;
      if (orbs.every(o => Math.abs(o.col - cand.col) + Math.abs(o.row - cand.row) >= 3)) {
        orbs.push({ id: 'orb-' + lvl + '-' + orbs.length, col: cand.col, row: cand.row, collected: false });
      }
    }
    const secPerStep = Math.max(0.22, 0.52 - (lvl - 1) * 0.025);
    let t = Math.max(15, Math.round(maxD * secPerStep + Math.max(4, 11 - Math.floor((lvl - 1) * 0.65))));
    if (fogOfWar) t = Math.round(t * 1.28);
    return { level: lvl, cols: size, rows: size, grid, start, exit, orbs, initialTimeSeconds: t };
  }

  function startLevel(lvl, customMaze) {
    level = lvl;
    maze = customMaze || genMaze(lvl);
    px = maze.start.col + 0.5;
    py = maze.start.row + 0.5;
    timeLeft = maze.initialTimeSeconds;
    lastTickSec = -1;
    trail = []; particles = []; floats = [];
    swipeDir = null;
    mpFinished = false;
    waitBanner.classList.add('hidden');
    phase = 'PLAY';
    showCard(null);
    pauseBtn.classList.toggle('hidden', mode === 'MULTIPLAYER');
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.floor(r.width * dpr));
    canvas.height = Math.max(1, Math.floor(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // Practice level grid
  const practiceGrid = document.getElementById('practice-grid');
  const practiceGoBtn = document.getElementById('practice-go-btn');
  function renderPracticeGrid() {
    practiceGrid.innerHTML = '';
    for (let i = 1; i <= MAX_LEVELS; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      if (i === practiceLvl) btn.className = 'active';
      const d = dimForLevel(i);
      btn.textContent = 'L' + i + ' (' + d + '×' + d + ')';
      btn.onclick = () => {
        practiceLvl = i;
        practiceGoBtn.textContent = 'Explore Level ' + i;
        renderPracticeGrid();
      };
      practiceGrid.appendChild(btn);
    }
  }
  renderPracticeGrid();

  // Multiplayer WebSocket helpers
  function setMpStatus(txt, color) {
    const el = document.getElementById('mp-conn-status');
    el.textContent = txt;
    el.style.color = color;
  }
  function setMpError(msg) {
    const el = document.getElementById('mp-error');
    if (!msg) { el.classList.add('hidden'); el.textContent = ''; }
    else { el.textContent = msg; el.classList.remove('hidden'); }
  }
  function wsSend(obj) {
    if (mpTransport === 'ws' && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
      return;
    }
    if (mpTransport === 'http' && httpSessionId) {
      const base = getServerHttpBase();
      if (!base) return;
      fetch(base + '/api/mp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: httpSessionId, message: obj })
      }).then(r => r.ok ? r.json() : null).then(d => {
        if (d && Array.isArray(d.events)) d.events.forEach(handleMpMsg);
      }).catch(() => {});
    }
  }
  function renderRoomUi() {
    if (!room) return;
    document.getElementById('mp-room-code').textContent = room.code;
    const list = document.getElementById('mp-players-list');
    list.innerHTML = '';
    room.players.forEach(p => {
      const row = document.createElement('div');
      row.className = 'list-item';
      const left = document.createElement('div');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.backgroundColor = p.color;
      const nameSpan = document.createElement('span');
      nameSpan.textContent = p.name + (p.id === myId ? ' (You)' : '');
      left.appendChild(dot); left.appendChild(nameSpan);
      const right = document.createElement('span');
      right.style.color = 'var(--cyan)';
      right.style.fontFamily = 'monospace';
      right.textContent = p.isHost ? 'Host' : '';
      row.appendChild(left); row.appendChild(right);
      list.appendChild(row);
    });
    const isHost = room.hostId === myId;
    document.getElementById('mp-room-lvl').textContent = 'Lvl ' + room.level;
    document.getElementById('mp-room-fog').textContent = room.fogOfWar ? 'Fog of War' : 'Standard Vision';
    document.getElementById('mp-lvl-dec').disabled = !isHost;
    document.getElementById('mp-lvl-inc').disabled = !isHost;
    document.getElementById('mp-room-fog').disabled = !isHost;
    document.getElementById('mp-start-btn').disabled = !isHost;
    document.getElementById('mp-start-btn').textContent = isHost ? 'Start Match' : 'Waiting for Host...';
  }
  async function refreshPublicRooms() {
    const base = getServerHttpBase();
    const box = document.getElementById('mp-rooms-list');
    box.innerHTML = '';
    if (!base) {
      const p = document.createElement('p'); p.className = 'sub';
      p.textContent = 'Enter your published Labryrnth server URL above to browse rooms.';
      box.appendChild(p); return;
    }
    try {
      const res = await fetch(base + '/api/rooms');
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) throw new Error('Bad response');
      const data = await res.json();
      const rooms = data.rooms || [];
      if (!rooms.length) {
        const p = document.createElement('p'); p.className = 'sub';
        p.textContent = 'No open rooms yet. Create one or click Quick Match.';
        box.appendChild(p); return;
      }
      rooms.forEach(r => {
        const row = document.createElement('div'); row.className = 'list-item';
        const info = document.createElement('span');
        info.style.fontFamily = 'monospace';
        info.textContent = r.code + ' · ' + r.hostName + ' · L' + r.level + ' (' + r.playerCount + '/' + r.maxPlayers + ')';
        const btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = r.status === 'IN_PROGRESS' ? 'In Race' : 'Join';
        btn.disabled = r.status === 'IN_PROGRESS';
        btn.style.padding = '4px 10px'; btn.style.fontSize = '11px';
        btn.onclick = () => {
          const nm = document.getElementById('mp-name').value || 'Runner';
          wsSend({ type: 'room:join', name: nm, code: r.code });
        };
        row.appendChild(info); row.appendChild(btn);
        box.appendChild(row);
      });
    } catch {
      const p = document.createElement('p'); p.className = 'sub';
      p.textContent = 'Unable to reach server URL.';
      box.appendChild(p);
    }
  }
  function handleMpMsg(msg) {
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'ws:welcome') { myId = msg.playerId; }
    else if (msg.type === 'room:joined') {
      myId = msg.playerId; room = msg.room; fogOfWar = room.fogOfWar;
      setMpError(null);
      remotes.clear();
      room.players.forEach(p => { if (p.id !== myId) remotes.set(p.id, { ...p, tx: p.x, ty: p.y }); });
      phase = 'MP_ROOM'; showCard('mpRoom'); renderRoomUi();
    } else if (msg.type === 'room:state') {
      room = msg.room; fogOfWar = room.fogOfWar;
      const next = new Map();
      room.players.forEach(p => {
        if (p.id === myId) return;
        const old = remotes.get(p.id);
        next.set(p.id, { ...p, x: old ? old.x : p.x, y: old ? old.y : p.y, tx: p.x, ty: p.y });
      });
      remotes = next;
      if (phase === 'MP_ROOM') renderRoomUi();
    } else if (msg.type === 'room:error') {
      setMpError(msg.message);
    } else if (msg.type === 'match:started') {
      mode = 'MULTIPLAYER'; room = msg.room; fogOfWar = room.fogOfWar;
      remotes.clear();
      room.players.forEach(p => { if (p.id !== myId) remotes.set(p.id, { ...p, tx: p.x, ty: p.y }); });
      const me = room.players.find(p => p.id === myId);
      score = me ? me.score : 0;
      startLevel(msg.maze.level, msg.maze);
    } else if (msg.type === 'player:moved') {
      const rp = remotes.get(msg.playerId);
      if (rp) { rp.tx = msg.x; rp.ty = msg.y; rp.facingAngle = msg.facingAngle; }
    } else if (msg.type === 'orb:claimed' && maze) {
      const orb = maze.orbs.find(o => o.id === msg.orbId);
      if (orb && !orb.collected) {
        orb.collected = true; timeLeft += 3;
        if (msg.byPlayerId === myId) {
          score = msg.playerScore;
          cosmetics.orbBalance += 1; cosmetics.stats.orbsTotal += 1; saveCosmetics();
          tone(587, 0.14, 'sine', 0.11, 0); tone(880, 0.16, 'sine', 0.11, 0.06);
          floats.push({ x: orb.col + 0.5, y: orb.row + 0.3, text: '+3s', life: 0.8 });
        }
      }
    } else if (msg.type === 'player:finished') {
      if (msg.playerId === myId) {
        score = msg.score; mpFinished = true;
        waitBanner.classList.remove('hidden');
        [523, 659, 784, 1046].forEach((f, idx) => tone(f, 0.25, 'sine', 0.1, idx * 0.07));
      }
    } else if (msg.type === 'match:ended') {
      room = msg.room; phase = 'MP_END';
      cosmetics.stats.multiplayerRaces += 1; saveCosmetics();
      waitBanner.classList.add('hidden');
      const isHost = room.hostId === myId;
      const nextLvl = room.level >= MAX_LEVELS ? 1 : room.level + 1;
      const sorted = [...room.players].sort((a, b) => (a.finishedRank ?? 99) - (b.finishedRank ?? 99) || b.score - a.score);
      showStandings('Race Standings — Level ' + room.level, sorted, isHost ? ('Next Level (' + nextLvl + ')') : 'Waiting for Host', () => {
        if (isHost) wsSend({ type: 'match:start', level: nextLvl });
      }, !isHost);
    }
  }
  function disconnectMp() {
    if (wsConnectTimer) { clearTimeout(wsConnectTimer); wsConnectTimer = null; }
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    if (ws) { try { ws.close(); } catch {} ws = null; }
    httpPolling = false;
    if (httpSessionId) {
      const base = getServerHttpBase(), sid = httpSessionId;
      httpSessionId = null;
      if (base) fetch(base + '/api/mp/disconnect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sid }) }).catch(() => {});
    }
    mpTransport = null;
  }
  async function connectHttpFallback() {
    const base = getServerHttpBase();
    if (!base || httpSessionId) return;
    try {
      const res = await fetch(base + '/api/mp/connect', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) throw new Error('HTTP connect failed');
      const data = await res.json();
      httpSessionId = data.sessionId;
      mpTransport = 'http';
      httpPolling = true;
      setMpStatus('Connected (HTTP)', 'var(--emerald)');
      if (Array.isArray(data.events)) data.events.forEach(handleMpMsg);
      while (httpPolling && httpSessionId === data.sessionId) {
        const pr = await fetch(base + '/api/mp/poll?sessionId=' + encodeURIComponent(data.sessionId));
        if (!pr.ok) break;
        const pd = await pr.json();
        if (Array.isArray(pd.events)) pd.events.forEach(handleMpMsg);
      }
    } catch {
      mpTransport = null; httpSessionId = null; httpPolling = false;
      setMpStatus('Disconnected', 'var(--rose)');
    }
  }
  function connectWs() {
    const url = getServerWsUrl();
    if (!url) { setMpStatus('No Server URL', 'var(--rose)'); return; }
    try { localStorage.setItem('labryrnth_server_url', getServerHttpBase()); } catch {}
    if (mpTransport === 'http' && httpSessionId) return;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    setMpStatus('Connecting...', 'var(--amber)');
    let opened = false, handedOff = false;
    const toHttp = () => {
      if (handedOff) return;
      handedOff = true;
      if (wsConnectTimer) { clearTimeout(wsConnectTimer); wsConnectTimer = null; }
      if (ws) { try { ws.close(); } catch {} ws = null; }
      connectHttpFallback();
    };
    wsConnectTimer = setTimeout(() => { if (!opened) toHttp(); }, 2000);
    ws = new WebSocket(url);
    ws.onopen = () => {
      if (handedOff) { try { ws.close(); } catch {} return; }
      opened = true; mpTransport = 'ws';
      if (wsConnectTimer) { clearTimeout(wsConnectTimer); wsConnectTimer = null; }
      setMpStatus('Connected', 'var(--emerald)');
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => wsSend({ type: 'ws:ping' }), 20000);
    };
    ws.onmessage = (e) => {
      try { handleMpMsg(JSON.parse(e.data)); } catch {}
    };
    ws.onerror = () => { if (!opened) toHttp(); };
    ws.onclose = () => {
      if (wsConnectTimer) { clearTimeout(wsConnectTimer); wsConnectTimer = null; }
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      ws = null;
      if (!opened && !handedOff) { toHttp(); return; }
      if (!handedOff) { mpTransport = null; setMpStatus('Disconnected', 'var(--rose)'); }
    };
  }

  function showSummary(title, rows, primaryLabel, onPrimary, disablePrimary = false) {
    document.getElementById('summary-title').textContent = title;
    const statsEl = document.getElementById('summary-stats');
    statsEl.classList.remove('hidden');
    document.getElementById('summary-standings').classList.add('hidden');
    statsEl.innerHTML = '';
    rows.forEach(r => {
      const div = document.createElement('div');
      div.textContent = r.k;
      const strong = document.createElement('strong');
      strong.textContent = String(r.v);
      div.appendChild(strong);
      statsEl.appendChild(div);
    });
    const btn = document.getElementById('next-btn');
    btn.textContent = primaryLabel;
    btn.disabled = disablePrimary;
    btn.onclick = onPrimary;
    showCard('summary');
  }

  function showStandings(title, players, primaryLabel, onPrimary, disablePrimary) {
    document.getElementById('summary-title').textContent = title;
    document.getElementById('summary-stats').classList.add('hidden');
    const list = document.getElementById('summary-standings');
    list.classList.remove('hidden');
    list.innerHTML = '';
    players.forEach((p, idx) => {
      const row = document.createElement('div'); row.className = 'list-item';
      const left = document.createElement('div');
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.backgroundColor = p.color;
      const txt = document.createElement('span'); txt.textContent = '#' + (idx + 1) + ' ' + p.name + (p.id === myId ? ' (You)' : '');
      left.appendChild(dot); left.appendChild(txt);
      const right = document.createElement('span'); right.style.fontFamily = 'monospace';
      right.textContent = (p.finishTimeMs !== null ? (p.finishTimeMs / 1000).toFixed(2) + 's · ' : 'DNF · ') + p.score.toLocaleString();
      row.appendChild(left); row.appendChild(right);
      list.appendChild(row);
    });
    const btn = document.getElementById('next-btn');
    btn.textContent = primaryLabel; btn.disabled = disablePrimary; btn.onclick = onPrimary;
    showCard('summary');
  }

  // Menu Listeners
  document.getElementById('mode-std').onclick = () => {
    fogOfWar = false;
    document.getElementById('mode-std').classList.add('active');
    document.getElementById('mode-fog').classList.remove('active');
  };
  document.getElementById('mode-fog').onclick = () => {
    fogOfWar = true;
    document.getElementById('mode-fog').classList.add('active');
    document.getElementById('mode-std').classList.remove('active');
  };
  muteBtn.onclick = () => { muted = !muted; muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On'; };
  pauseBtn.onclick = () => {
    if (mode === 'MULTIPLAYER') return;
    if (phase === 'PLAY') {
      phase = 'PAUSE';
      showSummary('Paused', [
        { k: 'Level', v: level + '/' + MAX_LEVELS },
        { k: 'Timer', v: mode === 'PRACTICE' ? 'No Timer' : timeLeft.toFixed(1) + 's' },
        { k: 'Score', v: score.toLocaleString() }
      ], 'Resume', () => { phase = 'PLAY'; showCard(null); });
    } else if (phase === 'PAUSE') {
      phase = 'PLAY'; showCard(null);
    }
  };
  document.getElementById('start-btn').onclick = () => {
    mode = 'PLAY'; score = 0; tone(640, 0.05, 'triangle', 0.08); startLevel(1);
  };
  document.getElementById('shop-open-btn').onclick = () => {
    phase = 'SHOP'; renderShop(); showCard('shop');
  };
  document.getElementById('shop-back-btn').onclick = () => {
    phase = 'MENU'; refreshMenuBest(); showCard('menu');
  };
  ['trails','colors','walls','challenges'].forEach(t => {
    document.getElementById('tab-' + t).onclick = () => { shopTab = t; renderShop(); };
  });
  document.getElementById('practice-open-btn').onclick = () => {
    mode = 'PRACTICE'; phase = 'PRACTICE_SETUP'; showCard('practice');
  };
  document.getElementById('practice-go-btn').onclick = () => {
    mode = 'PRACTICE'; score = 0; tone(640, 0.05, 'triangle', 0.08); startLevel(practiceLvl);
  };
  document.getElementById('practice-back-btn').onclick = () => { phase = 'MENU'; showCard('menu'); };
  document.getElementById('mp-open-btn').onclick = () => {
    mode = 'MULTIPLAYER'; phase = 'MP_LOBBY'; setMpError(null);
    showCard('mpLobby'); connectWs(); refreshPublicRooms();
  };
  document.getElementById('mp-refresh-btn').onclick = () => { connectWs(); refreshPublicRooms(); };
  document.getElementById('mp-quick-btn').onclick = () => {
    connectWs();
    wsSend({ type: 'room:quickmatch', name: document.getElementById('mp-name').value || 'Runner', fogOfWar });
  };
  document.getElementById('mp-create-btn').onclick = () => {
    connectWs();
    wsSend({ type: 'room:create', name: document.getElementById('mp-name').value || 'Runner', level: 1, fogOfWar, isPublic: true });
  };
  document.getElementById('mp-join-btn').onclick = () => {
    connectWs();
    wsSend({ type: 'room:join', name: document.getElementById('mp-name').value || 'Runner', code: document.getElementById('mp-code-input').value });
  };
  document.getElementById('mp-lobby-back-btn').onclick = () => {
    disconnectMp();
    phase = 'MENU'; showCard('menu');
  };
  document.getElementById('mp-copy-btn').onclick = () => {
    if (room) navigator.clipboard?.writeText(room.code).catch(() => {});
  };
  document.getElementById('mp-lvl-dec').onclick = () => {
    if (room) wsSend({ type: 'room:settings', level: Math.max(1, room.level - 1) });
  };
  document.getElementById('mp-lvl-inc').onclick = () => {
    if (room) wsSend({ type: 'room:settings', level: Math.min(MAX_LEVELS, room.level + 1) });
  };
  document.getElementById('mp-room-fog').onclick = () => {
    if (room) wsSend({ type: 'room:settings', fogOfWar: !room.fogOfWar });
  };
  document.getElementById('mp-start-btn').onclick = () => {
    if (room) wsSend({ type: 'match:start', level: room.level });
  };
  document.getElementById('mp-leave-btn').onclick = () => {
    wsSend({ type: 'room:leave' }); room = null; remotes.clear();
    phase = 'MENU'; showCard('menu');
  };
  document.getElementById('menu-btn').onclick = () => {
    if (mode === 'MULTIPLAYER') { wsSend({ type: 'room:leave' }); room = null; remotes.clear(); }
    phase = 'MENU'; pauseBtn.classList.add('hidden'); waitBanner.classList.add('hidden');
    showCard('menu'); refreshMenuBest();
  };

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    if (typeof e.key !== 'string') return;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.toLowerCase());
    if ((e.key.toLowerCase() === 'p' || e.key === 'Escape') && (phase === 'PLAY' || phase === 'PAUSE')) pauseBtn.click();
  });
  window.addEventListener('keyup', (e) => {
    if (typeof e.key === 'string') keys.delete(e.key.toLowerCase());
  });

  document.querySelectorAll('[data-dir]').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); padDir = btn.dataset.dir; swipeDir = null; });
    btn.addEventListener('pointerup', () => padDir = null);
    btn.addEventListener('pointercancel', () => padDir = null);
  });
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches[0]) touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (!touchStart || !e.touches[0]) return;
    const dx = e.touches[0].clientX - touchStart.x, dy = e.touches[0].clientY - touchStart.y;
    if (Math.hypot(dx, dy) > 22) {
      swipeDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  }, { passive: true });

  function loop(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    let gpX = 0, gpY = 0;
    if (navigator.getGamepads) {
      const gp = Array.from(navigator.getGamepads()).find(p => p && p.connected);
      if (gp) {
        const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
        if (Math.hypot(ax, ay) > 0.22) { gpX = ax; gpY = ay; }
        if (gp.buttons[14]?.pressed) gpX = -1;
        if (gp.buttons[15]?.pressed) gpX = 1;
        if (gp.buttons[12]?.pressed) gpY = -1;
        if (gp.buttons[13]?.pressed) gpY = 1;
        const aNow = !!gp.buttons[0]?.pressed, sNow = !!gp.buttons[9]?.pressed;
        if (aNow && !prevGpA) {
          if (phase === 'MENU') document.getElementById('start-btn').click();
          else if (phase === 'PAUSE' || phase === 'WIN' || phase === 'OVER') document.getElementById('next-btn').click();
        }
        if (sNow && !prevGpStart && (phase === 'PLAY' || phase === 'PAUSE')) pauseBtn.click();
        prevGpA = aNow; prevGpStart = sNow;
      }
    }

    remotes.forEach(rp => {
      const lr = Math.min(1, dt * 16);
      rp.x += (rp.tx - rp.x) * lr;
      rp.y += (rp.ty - rp.y) * lr;
    });

    if (phase === 'PLAY' && maze) {
      const usesTimer = mode === 'PLAY' || mode === 'MULTIPLAYER';
      if (usesTimer) {
        timeLeft = Math.max(0, timeLeft - dt);
        if (timeLeft <= 5 && timeLeft > 0) {
          const sec = Math.ceil(timeLeft);
          if (sec !== lastTickSec) { lastTickSec = sec; tone(sec <= 2 ? 1046 : 880, 0.05, 'sine', 0.07); }
        }
      }
      if (mode === 'PLAY' && timeLeft <= 0) {
        phase = 'OVER';
        tone(330, 0.2, 'sawtooth', 0.07, 0); tone(262, 0.2, 'sawtooth', 0.07, 0.14); tone(220, 0.25, 'sawtooth', 0.07, 0.28);
        const { isNew } = saveBest(score, level, fogOfWar);
        showSummary(isNew ? 'New High Score!' : 'Time Expired', [
          { k: 'Score', v: score.toLocaleString() },
          { k: 'Level', v: level + '/' + MAX_LEVELS },
          { k: 'Best', v: (loadBest().best || 0).toLocaleString() }
        ], 'Play Again', () => { score = 0; startLevel(1); });
      } else if (!mpFinished) {
        let ix = gpX, iy = gpY;
        if (keys.has('arrowleft') || keys.has('a') || padDir === 'left' || swipeDir === 'left') ix -= 1;
        if (keys.has('arrowright') || keys.has('d') || padDir === 'right' || swipeDir === 'right') ix += 1;
        if (keys.has('arrowup') || keys.has('w') || padDir === 'up' || swipeDir === 'up') iy -= 1;
        if (keys.has('arrowdown') || keys.has('s') || padDir === 'down' || swipeDir === 'down') iy += 1;
        if (Math.hypot(ix, iy) > 0.05) {
          facing = Math.atan2(iy, ix);
          const m = Math.hypot(ix, iy), dx = ix / m, dy = iy / m;
          const spd = 5.5 + Math.min(2.3, (level - 1) * 0.14), R = 0.27;
          const col = Math.floor(px), row = Math.floor(py), cell = maze.grid[row][col];
          let ax = 0, ay = 0;
          if (Math.abs(dx) > 0.5 && Math.abs(dy) < 0.25 && ((dx > 0 && !cell.walls.right) || (dx < 0 && !cell.walls.left))) {
            const off = (row + 0.5) - py;
            if (Math.abs(off) < 0.42) ay = Math.sign(off) * Math.min(Math.abs(off), spd * dt * 0.9);
          }
          if (Math.abs(dy) > 0.5 && Math.abs(dx) < 0.25 && ((dy > 0 && !cell.walls.bottom) || (dy < 0 && !cell.walls.top))) {
            const off = (col + 0.5) - px;
            if (Math.abs(off) < 0.42) ax = Math.sign(off) * Math.min(Math.abs(off), spd * dt * 0.9);
          }
          px += dx * spd * dt + ax; py += dy * spd * dt + ay;
          const nc = Math.max(0, Math.min(maze.cols - 1, Math.floor(px)));
          const nr = Math.max(0, Math.min(maze.rows - 1, Math.floor(py)));
          const ac = maze.grid[nr][nc];
          let bumped = false;
          if (ac.walls.left && px < nc + R) { px = nc + R; bumped = true; }
          if (ac.walls.right && px > nc + 1 - R) { px = nc + 1 - R; bumped = true; }
          if (ac.walls.top && py < nr + R) { py = nr + R; bumped = true; }
          if (ac.walls.bottom && py > nr + 1 - R) { py = nr + 1 - R; bumped = true; }
          if (bumped && now - lastBump > 200) { lastBump = now; tone(90, 0.06, 'triangle', 0.06); swipeDir = null; }
          maze.grid[nr][nc].visitedByPlayer = true;
          if (mode === 'MULTIPLAYER' && now - lastMoveSent >= 45) {
            lastMoveSent = now; wsSend({ type: 'player:move', x: px, y: py, facingAngle: facing });
          }
          trail.push({ x: px, y: py, a: 1 });
          if (trail.length > 10) trail.shift();
        }
        trail.forEach(t => t.a *= 0.88);
        for (const orb of maze.orbs) {
          if (!orb.collected && Math.hypot(px - (orb.col + 0.5), py - (orb.row + 0.5)) < 0.45) {
            orb.collected = true;
            if (mode === 'MULTIPLAYER') {
              wsSend({ type: 'orb:claim', orbId: orb.id });
            } else {
              if (mode === 'PLAY') {
                timeLeft += 3; score += Math.round(100 * (fogOfWar ? 1.5 : 1));
                cosmetics.orbBalance += 1; cosmetics.stats.orbsTotal += 1; saveCosmetics();
              }
              tone(587, 0.14, 'sine', 0.11, 0); tone(880, 0.16, 'sine', 0.11, 0.06);
              floats.push({ x: orb.col + 0.5, y: orb.row + 0.3, text: mode === 'PRACTICE' ? 'ORB' : '+3s', life: 0.8 });
              for (let i = 0; i < 10; i++) {
                const ang = Math.random() * Math.PI * 2;
                particles.push({ x: orb.col + 0.5, y: orb.row + 0.5, vx: Math.cos(ang)*2.5, vy: Math.sin(ang)*2.5, life: 0.45 });
              }
            }
          }
        }
        if (Math.hypot(px - (maze.exit.col + 0.5), py - (maze.exit.row + 0.5)) < 0.42) {
          if (mode === 'MULTIPLAYER') {
            mpFinished = true;
            wsSend({ type: 'player:move', x: px, y: py, facingAngle: facing });
            wsSend({ type: 'player:finish' });
          } else {
            phase = 'WIN';
            [523, 659, 784, 1046].forEach((f, idx) => tone(f, 0.25, 'sine', 0.1, idx * 0.07));
            const gotOrbs = maze.orbs.filter(o => o.collected).length;
            if (mode === 'PRACTICE') {
              const nextLvl = level >= MAX_LEVELS ? 1 : level + 1;
              showSummary('Practice: Level ' + level + ' Cleared', [
                { k: 'Orbs', v: gotOrbs + '/' + maze.orbs.length },
                { k: 'Mode', v: 'No Timer' }
              ], level >= MAX_LEVELS ? 'Explore Level 1' : 'Next Level', () => startLevel(nextLvl));
            } else {
              const mult = fogOfWar ? 1.5 : 1;
              score += Math.round((250 * level + Math.round(timeLeft * 25)) * mult);
              saveBest(score, level, fogOfWar);
              cosmetics.stats.maxLevel = Math.max(cosmetics.stats.maxLevel, level);
              if (fogOfWar) cosmetics.stats.fogClears += 1;
              if (level >= MAX_LEVELS) cosmetics.stats.campaignClears += 1;
              saveCosmetics();
              if (level >= MAX_LEVELS) {
                showSummary('All 12 Levels Complete!', [
                  { k: 'Final Score', v: score.toLocaleString() },
                  { k: 'Orbs', v: gotOrbs + '/' + maze.orbs.length }
                ], 'Play Again', () => { score = 0; startLevel(1); });
              } else {
                showSummary('Level ' + level + '/' + MAX_LEVELS + ' Complete', [
                  { k: 'Time Bonus', v: '+' + Math.round(timeLeft * 25) },
                  { k: 'Orbs', v: gotOrbs + '/' + maze.orbs.length },
                  { k: 'Total Score', v: score.toLocaleString() }
                ], 'Next Level', () => startLevel(level + 1));
              }
            }
          }
        }
      }
      particles = particles.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; return p.life > 0; });
      floats = floats.filter(f => { f.y -= dt * 0.9; f.life -= dt; return f.life > 0; });
      const gotCount = maze.orbs.filter(o => o.collected).length;
      hud.innerHTML = mode === 'PRACTICE'
        ? '<span>Practice <strong>' + level + '/' + MAX_LEVELS + '</strong></span> &middot; <span><strong>No Timer</strong></span> &middot; <span>Orbs <strong>' + gotCount + '/' + maze.orbs.length + '</strong></span>'
        : '<span>Lvl <strong>' + level + '/' + MAX_LEVELS + '</strong></span> &middot; <span class="' + (timeLeft < 6 ? 'low' : '') + '">Time <strong>' + timeLeft.toFixed(1) + 's</strong></span> &middot; <span>Orbs <strong>' + gotCount + '/' + maze.orbs.length + '</strong></span> &middot; <span>Score <strong>' + score.toLocaleString() + '</strong></span>';
    }

    const r = stage.getBoundingClientRect();
    ctx.fillStyle = '#060913';
    ctx.fillRect(0, 0, r.width, r.height);
    if (maze) {
      const pad = 12, aw = Math.max(120, r.width - pad * 2), ah = Math.max(120, r.height - pad * 2);
      const fitCs = Math.floor(Math.min(aw, ah) / maze.cols);
      const minCs = Math.max(24, Math.min(32, Math.floor(Math.min(aw, ah) / 14)));
      const cs = fitCs < minCs ? minCs : fitCs;
      const mw = cs * maze.cols;
      const ox = mw <= aw ? Math.floor((r.width - mw) / 2) : -Math.round(Math.max(-pad, Math.min(mw - r.width + pad, px * cs - r.width * 0.5)));
      const oy = mw <= ah ? Math.floor((r.height - mw) / 2) : -Math.round(Math.max(-pad, Math.min(mw - r.height + pad, py * cs - r.height * 0.5)));
      ctx.save(); ctx.translate(ox, oy);
      ctx.fillStyle = '#080d1a'; ctx.fillRect(0, 0, mw, mw);
      for (let row = 0; row < maze.rows; row++) for (let col = 0; col < maze.cols; col++) {
        if (maze.grid[row][col].visitedByPlayer) { ctx.fillStyle = 'rgba(34,211,238,0.05)'; ctx.fillRect(col*cs, row*cs, cs, cs); }
      }
      const ex = (maze.exit.col + 0.5) * cs, ey = (maze.exit.row + 0.5) * cs;
      ctx.strokeStyle = '#f472b6'; ctx.lineWidth = Math.max(2, cs * 0.08);
      ctx.beginPath(); ctx.arc(ex, ey, cs * 0.34, 0, Math.PI * 2); ctx.stroke();
      for (const o of maze.orbs) {
        if (o.collected) continue;
        ctx.fillStyle = '#34d399';
        ctx.beginPath(); ctx.arc((o.col + 0.5)*cs, (o.row + 0.5)*cs, Math.max(3, cs*0.18), 0, Math.PI*2); ctx.fill();
      }
      ctx.beginPath();
      for (let row = 0; row < maze.rows; row++) for (let col = 0; col < maze.cols; col++) {
        const w = maze.grid[row][col].walls, x1 = col*cs, y1 = row*cs, x2 = x1+cs, y2 = y1+cs;
        if (w.top) { ctx.moveTo(x1,y1); ctx.lineTo(x2,y1); }
        if (w.left) { ctx.moveTo(x1,y1); ctx.lineTo(x1,y2); }
        if (col === maze.cols-1 && w.right) { ctx.moveTo(x2,y1); ctx.lineTo(x2,y2); }
        if (row === maze.rows-1 && w.bottom) { ctx.moveTo(x1,y2); ctx.lineTo(x2,y2); }
      }
      const wallTheme = WALL_THEMES.find(w => w.id === cosmetics.equippedWallTheme) || WALL_THEMES[0];
      const runnerDef = RUNNER_COLORS.find(c => c.id === cosmetics.equippedColor) || RUNNER_COLORS[0];
      ctx.strokeStyle = wallTheme.stroke; ctx.lineWidth = Math.max(2, cs * 0.09); ctx.lineCap = 'round'; ctx.stroke();
      trail.forEach((t, i) => {
        const ratio = (i + 1) / trail.length;
        if (cosmetics.equippedTrail === 'rings') {
          ctx.strokeStyle = hexRgba(runnerDef.hex, t.a * 0.55); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(t.x*cs, t.y*cs, cs*(0.12 + (1-ratio)*0.16), 0, Math.PI*2); ctx.stroke();
        } else if (cosmetics.equippedTrail === 'prismatic') {
          ctx.fillStyle = 'hsla(' + ((now * 0.18 + i * 26) % 360) + ',94%,64%,' + (t.a * 0.58) + ')';
          ctx.beginPath(); ctx.arc(t.x*cs, t.y*cs, cs*0.18*ratio, 0, Math.PI*2); ctx.fill();
        } else if (cosmetics.equippedTrail === 'helix') {
          const wave = Math.sin(now * 0.01 + i * 0.7) * cs * 0.12;
          ctx.fillStyle = hexRgba(runnerDef.hex, t.a * 0.55);
          ctx.beginPath(); ctx.arc(t.x*cs + wave, t.y*cs, cs*0.1*ratio, 0, Math.PI*2); ctx.fill();
          ctx.beginPath(); ctx.arc(t.x*cs - wave, t.y*cs, cs*0.1*ratio, 0, Math.PI*2); ctx.fill();
        } else if (cosmetics.equippedTrail === 'embers') {
          const r = cs * 0.14 * ratio;
          ctx.fillStyle = hexRgba(runnerDef.hex, t.a * 0.65);
          ctx.fillRect(t.x*cs - r*0.6, t.y*cs - r*0.6, r*1.2, r*1.2);
        } else {
          ctx.fillStyle = hexRgba(runnerDef.hex, t.a*0.35);
          ctx.beginPath(); ctx.arc(t.x*cs, t.y*cs, cs*0.16*ratio, 0, Math.PI*2); ctx.fill();
        }
      });
      remotes.forEach(rp => {
        ctx.fillStyle = rp.color;
        ctx.beginPath(); ctx.arc(rp.x*cs, rp.y*cs, Math.max(4, cs*0.22), 0, Math.PI*2); ctx.fill();
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(rp.name, rp.x*cs, rp.y*cs - cs*0.3);
      });
      ctx.fillStyle = runnerDef.hex;
      ctx.beginPath(); ctx.arc(px*cs, py*cs, Math.max(4, cs*0.25), 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = runnerDef.core;
      ctx.beginPath(); ctx.arc(px*cs, py*cs, Math.max(2, cs*0.14), 0, Math.PI*2); ctx.fill();
      particles.forEach(p => {
        ctx.fillStyle = '#34d399'; ctx.globalAlpha = Math.max(0, p.life*2);
        ctx.beginPath(); ctx.arc(p.x*cs, p.y*cs, 3, 0, Math.PI*2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      floats.forEach(f => {
        ctx.fillStyle = '#6ee7b7'; ctx.globalAlpha = Math.max(0, f.life);
        ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x*cs, f.y*cs);
      });
      ctx.globalAlpha = 1;
      if (fogOfWar) {
        const vr = Math.max(1.02, 1.28 - (level - 1) * 0.024) * cs;
        const g = ctx.createRadialGradient(px*cs, py*cs, vr*0.2, px*cs, py*cs, vr);
        g.addColorStop(0, 'rgba(3,6,13,0)');
        g.addColorStop(0.48, 'rgba(3,6,13,0.12)');
        g.addColorStop(0.78, 'rgba(3,6,13,0.72)');
        g.addColorStop(1, 'rgba(3,6,13,0.985)');
        ctx.fillStyle = g; ctx.fillRect(-ox, -oy, r.width, r.height);
      }
      ctx.restore();
    }
    requestAnimationFrame(loop);
  }
  refreshMenuBest();
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;
}
