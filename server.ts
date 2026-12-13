import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { generateMazeLevel, MAX_LEVELS } from './src/game/maze.ts';
import type {
  MazeLevel,
  PublicRoomSummary,
  RoomPlayerInfo,
  RoomStatePayload,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 8;
const RECONNECT_GRACE_MS = 15000;
const HTTP_SESSION_TIMEOUT_MS = 25000;
const HTTP_POLL_WAIT_MS = 12000;
const MAX_HTTP_SESSIONS = 2000;
const MAX_HTTP_QUEUE_LEN = 120;

const PLAYER_COLORS = [
  '#22D3EE', // Cyan
  '#F59E0B', // Amber
  '#A78BFA', // Violet
  '#FB7185', // Rose
  '#34D399', // Emerald
  '#38BDF8', // Sky
  '#F472B6', // Pink
  '#FACC15', // Yellow
];

interface ClientConnection {
  playerId: string;
  roomCode: string | null;
  kind: 'ws' | 'http';
  send: (payload: unknown) => void;
}

interface HttpSession {
  sessionId: string;
  conn: ClientConnection;
  queue: unknown[];
  waiter: ((events: unknown[]) => void) | null;
  waiterTimer: NodeJS.Timeout | null;
  inactivityTimer: NodeJS.Timeout | null;
}

interface ServerPlayer extends RoomPlayerInfo {
  conn: ClientConnection | null;
  disconnectTimer: NodeJS.Timeout | null;
}

interface ServerRoom {
  code: string;
  hostId: string;
  level: number;
  fogOfWar: boolean;
  isPublic: boolean;
  status: 'WAITING' | 'IN_PROGRESS' | 'FINISHED';
  players: Map<string, ServerPlayer>;
  maze: MazeLevel | null;
  startedAtMs: number;
  matchTimer: NodeJS.Timeout | null;
  timeLimitMs: number;
  finishCount: number;
}

const rooms = new Map<string, ServerRoom>();
const wsMeta = new WeakMap<
  WebSocket,
  { conn: ClientConnection; isAlive: boolean }
>();
const httpSessions = new Map<string, HttpSession>();

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Runner';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Runner';
}

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(5);
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

function safeWsSend(ws: WebSocket | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function pushHttpEvent(session: HttpSession, payload: unknown): void {
  const evt = payload as { type?: string; playerId?: string };
  if (evt && evt.type === 'player:moved' && typeof evt.playerId === 'string') {
    const existingIdx = session.queue.findIndex(
      (q) =>
        (q as { type?: string; playerId?: string }).type === 'player:moved' &&
        (q as { type?: string; playerId?: string }).playerId === evt.playerId
    );
    if (existingIdx !== -1) {
      session.queue[existingIdx] = payload;
    } else {
      session.queue.push(payload);
    }
  } else {
    session.queue.push(payload);
  }

  if (session.queue.length > MAX_HTTP_QUEUE_LEN) {
    session.queue.splice(0, session.queue.length - MAX_HTTP_QUEUE_LEN);
  }

  if (session.waiter) {
    const resolveWaiter = session.waiter;
    session.waiter = null;
    if (session.waiterTimer) {
      clearTimeout(session.waiterTimer);
      session.waiterTimer = null;
    }
    const drained = session.queue.splice(0, session.queue.length);
    resolveWaiter(drained);
  }
}

function resetHttpInactivity(session: HttpSession): void {
  if (session.inactivityTimer) {
    clearTimeout(session.inactivityTimer);
  }
  session.inactivityTimer = setTimeout(() => {
    destroyHttpSession(session.sessionId);
  }, HTTP_SESSION_TIMEOUT_MS);
}

function destroyHttpSession(sessionId: string): void {
  const session = httpSessions.get(sessionId);
  if (!session) return;
  httpSessions.delete(sessionId);

  if (session.inactivityTimer) {
    clearTimeout(session.inactivityTimer);
    session.inactivityTimer = null;
  }
  if (session.waiterTimer) {
    clearTimeout(session.waiterTimer);
    session.waiterTimer = null;
  }
  if (session.waiter) {
    const w = session.waiter;
    session.waiter = null;
    w([]);
  }
  schedulePlayerDisconnect(session.conn);
}

function broadcastToRoom(room: ServerRoom, payload: unknown, excludeId?: string): void {
  for (const player of room.players.values()) {
    if (excludeId && player.id === excludeId) continue;
    player.conn?.send(payload);
  }
}

function toRoomPayload(room: ServerRoom): RoomStatePayload {
  return {
    code: room.code,
    hostId: room.hostId,
    level: room.level,
    fogOfWar: room.fogOfWar,
    isPublic: room.isPublic,
    status: room.status,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isHost: p.isHost,
      x: p.x,
      y: p.y,
      targetX: p.targetX,
      targetY: p.targetY,
      facingAngle: p.facingAngle,
      score: p.score,
      orbs: p.orbs,
      finishedRank: p.finishedRank,
      finishTimeMs: p.finishTimeMs,
    })),
  };
}

function getPublicRoomList(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.status === 'FINISHED') continue;
    if (room.players.size >= MAX_PLAYERS_PER_ROOM) continue;
    const host = room.players.get(room.hostId);
    list.push({
      code: room.code,
      hostName: host?.name ?? 'Runner',
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      level: room.level,
      fogOfWar: room.fogOfWar,
      status: room.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'WAITING',
    });
  }
  return list;
}

function endMatch(room: ServerRoom): void {
  if (room.matchTimer) {
    clearTimeout(room.matchTimer);
    room.matchTimer = null;
  }
  if (room.status === 'FINISHED') return;
  room.status = 'FINISHED';
  broadcastToRoom(room, {
    type: 'match:ended',
    room: toRoomPayload(room),
  });
}

function startMatch(room: ServerRoom, targetLevel: number): void {
  if (room.matchTimer) {
    clearTimeout(room.matchTimer);
    room.matchTimer = null;
  }

  const level = Math.max(1, Math.min(MAX_LEVELS, Math.floor(targetLevel)));
  room.level = level;
  room.status = 'IN_PROGRESS';
  room.finishCount = 0;

  const maze = generateMazeLevel(level, room.fogOfWar);
  maze.initialTimeSeconds = Math.max(25, Math.round(maze.initialTimeSeconds * 1.35));
  room.maze = maze;
  room.startedAtMs = Date.now();
  room.timeLimitMs = maze.initialTimeSeconds * 1000;

  for (const player of room.players.values()) {
    player.x = maze.start.col + 0.5;
    player.y = maze.start.row + 0.5;
    player.targetX = player.x;
    player.targetY = player.y;
    player.facingAngle = 0;
    player.orbs = 0;
    player.finishedRank = null;
    player.finishTimeMs = null;
  }

  room.matchTimer = setTimeout(() => {
    endMatch(room);
  }, room.timeLimitMs + 1500);

  broadcastToRoom(room, {
    type: 'match:started',
    maze,
    room: toRoomPayload(room),
    startedAtMs: room.startedAtMs,
  });
}

function finalizeRemovePlayer(roomCode: string, playerId: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const player = room.players.get(playerId);
  if (!player) return;

  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }

  room.players.delete(playerId);

  if (room.players.size === 0) {
    if (room.matchTimer) clearTimeout(room.matchTimer);
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }

  broadcastToRoom(room, {
    type: 'room:state',
    room: toRoomPayload(room),
  });

  if (room.status === 'IN_PROGRESS') {
    const allFinished = Array.from(room.players.values()).every(
      (p) => p.finishedRank !== null
    );
    if (allFinished) {
      endMatch(room);
    }
  }
}

function removePlayerImmediately(conn: ClientConnection): void {
  if (!conn.roomCode) return;
  const code = conn.roomCode;
  conn.roomCode = null;
  finalizeRemovePlayer(code, conn.playerId);
}

function schedulePlayerDisconnect(conn: ClientConnection): void {
  if (!conn.roomCode) return;

  const room = rooms.get(conn.roomCode);
  if (!room) {
    conn.roomCode = null;
    return;
  }

  const player = room.players.get(conn.playerId);
  if (!player || player.conn !== conn) return;

  player.conn = null;
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
  }
  const code = room.code;
  const pid = player.id;
  player.disconnectTimer = setTimeout(() => {
    finalizeRemovePlayer(code, pid);
  }, RECONNECT_GRACE_MS);
}

function pickPlayerColor(room: ServerRoom): string {
  const used = new Set(Array.from(room.players.values()).map((p) => p.color));
  for (const color of PLAYER_COLORS) {
    if (!used.has(color)) return color;
  }
  return PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
}

function createAndJoinRoom(
  conn: ClientConnection,
  name: string,
  level: number,
  fogOfWar: boolean,
  isPublic: boolean
): void {
  removePlayerImmediately(conn);

  const code = generateRoomCode();
  const clampedLevel = Math.max(1, Math.min(MAX_LEVELS, Math.floor(level || 1)));

  const room: ServerRoom = {
    code,
    hostId: conn.playerId,
    level: clampedLevel,
    fogOfWar: Boolean(fogOfWar),
    isPublic: Boolean(isPublic),
    status: 'WAITING',
    players: new Map(),
    maze: null,
    startedAtMs: 0,
    matchTimer: null,
    timeLimitMs: 0,
    finishCount: 0,
  };

  const player: ServerPlayer = {
    id: conn.playerId,
    name,
    color: PLAYER_COLORS[0],
    isHost: true,
    x: 0.5,
    y: 0.5,
    targetX: 0.5,
    targetY: 0.5,
    facingAngle: 0,
    score: 0,
    orbs: 0,
    finishedRank: null,
    finishTimeMs: null,
    conn,
    disconnectTimer: null,
  };

  room.players.set(conn.playerId, player);
  rooms.set(code, room);
  conn.roomCode = code;

  conn.send({
    type: 'room:joined',
    playerId: conn.playerId,
    room: toRoomPayload(room),
  });
}

function joinExistingRoom(
  conn: ClientConnection,
  name: string,
  rawCode: unknown
): void {
  const code = sanitizeRoomCode(rawCode);
  const room = rooms.get(code);
  if (!room) {
    conn.send({
      type: 'room:error',
      message: 'Room not found. Check the code and try again.',
    });
    return;
  }
  if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
    conn.send({ type: 'room:error', message: 'Room is full.' });
    return;
  }
  if (room.status === 'IN_PROGRESS') {
    conn.send({
      type: 'room:error',
      message: 'Match already in progress in this room.',
    });
    return;
  }

  removePlayerImmediately(conn);

  if (room.status === 'FINISHED') {
    room.status = 'WAITING';
  }

  const player: ServerPlayer = {
    id: conn.playerId,
    name,
    color: pickPlayerColor(room),
    isHost: false,
    x: 0.5,
    y: 0.5,
    targetX: 0.5,
    targetY: 0.5,
    facingAngle: 0,
    score: 0,
    orbs: 0,
    finishedRank: null,
    finishTimeMs: null,
    conn,
    disconnectTimer: null,
  };

  room.players.set(conn.playerId, player);
  conn.roomCode = code;

  conn.send({
    type: 'room:joined',
    playerId: conn.playerId,
    room: toRoomPayload(room),
  });

  broadcastToRoom(
    room,
    {
      type: 'room:state',
      room: toRoomPayload(room),
    },
    conn.playerId
  );
}

function handleRejoinRoom(
  conn: ClientConnection,
  rawRoomCode: unknown,
  rawPreviousPlayerId: unknown
): void {
  const code = sanitizeRoomCode(rawRoomCode);
  if (!code || typeof rawPreviousPlayerId !== 'string') return;

  const room = rooms.get(code);
  if (!room) {
    conn.send({
      type: 'room:error',
      message: 'Previous room expired. Please join or create a new room.',
    });
    return;
  }

  const existing = room.players.get(rawPreviousPlayerId);
  if (!existing) return;

  if (existing.disconnectTimer) {
    clearTimeout(existing.disconnectTimer);
    existing.disconnectTimer = null;
  }

  existing.conn = conn;
  conn.playerId = existing.id;
  conn.roomCode = room.code;

  if (room.status === 'IN_PROGRESS' && room.maze) {
    conn.send({
      type: 'match:started',
      maze: room.maze,
      room: toRoomPayload(room),
      startedAtMs: room.startedAtMs,
    });
  } else {
    conn.send({
      type: 'room:joined',
      playerId: existing.id,
      room: toRoomPayload(room),
    });
  }
}

function handleClientMessage(
  conn: ClientConnection,
  msg: Record<string, unknown>
): void {
  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'ws:ping': {
      conn.send({ type: 'ws:pong' });
      break;
    }

    case 'room:rejoin': {
      handleRejoinRoom(conn, msg.code, msg.playerId);
      break;
    }

    case 'room:create': {
      const name = sanitizeName(msg.name);
      const level = typeof msg.level === 'number' ? msg.level : 1;
      const fogOfWar = Boolean(msg.fogOfWar);
      const isPublic = msg.isPublic !== false;
      createAndJoinRoom(conn, name, level, fogOfWar, isPublic);
      break;
    }

    case 'room:join': {
      const name = sanitizeName(msg.name);
      joinExistingRoom(conn, name, msg.code);
      break;
    }

    case 'room:quickmatch': {
      const name = sanitizeName(msg.name);
      const fogOfWar = Boolean(msg.fogOfWar);
      const openRoom = Array.from(rooms.values()).find(
        (r) =>
          r.isPublic &&
          r.status === 'WAITING' &&
          r.players.size < MAX_PLAYERS_PER_ROOM
      );
      if (openRoom) {
        joinExistingRoom(conn, name, openRoom.code);
      } else {
        createAndJoinRoom(conn, name, 1, fogOfWar, true);
      }
      break;
    }

    case 'room:leave': {
      removePlayerImmediately(conn);
      break;
    }

    case 'room:settings': {
      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room || room.hostId !== conn.playerId || room.status === 'IN_PROGRESS') return;
      if (typeof msg.level === 'number' && Number.isFinite(msg.level)) {
        room.level = Math.max(1, Math.min(MAX_LEVELS, Math.floor(msg.level)));
      }
      if (typeof msg.fogOfWar === 'boolean') {
        room.fogOfWar = msg.fogOfWar;
      }
      if (typeof msg.isPublic === 'boolean') {
        room.isPublic = msg.isPublic;
      }
      broadcastToRoom(room, { type: 'room:state', room: toRoomPayload(room) });
      break;
    }

    case 'match:start': {
      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room || room.hostId !== conn.playerId) return;
      const requestedLevel =
        typeof msg.level === 'number' && Number.isFinite(msg.level)
          ? msg.level
          : room.level;
      startMatch(room, requestedLevel);
      break;
    }

    case 'player:move': {
      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room || room.status !== 'IN_PROGRESS' || !room.maze) return;
      const player = room.players.get(conn.playerId);
      if (!player) return;

      const x = Number(msg.x);
      const y = Number(msg.y);
      const facingAngle = Number(msg.facingAngle);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(facingAngle)) {
        return;
      }

      player.x = Math.max(0, Math.min(room.maze.cols, x));
      player.y = Math.max(0, Math.min(room.maze.rows, y));
      player.targetX = player.x;
      player.targetY = player.y;
      player.facingAngle = facingAngle;

      broadcastToRoom(
        room,
        {
          type: 'player:moved',
          playerId: player.id,
          x: player.x,
          y: player.y,
          facingAngle: player.facingAngle,
        },
        player.id
      );
      break;
    }

    case 'orb:claim': {
      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room || room.status !== 'IN_PROGRESS' || !room.maze) return;
      const player = room.players.get(conn.playerId);
      if (!player || typeof msg.orbId !== 'string') return;

      const orb = room.maze.orbs.find((o) => o.id === msg.orbId);
      if (!orb || orb.collected) return;

      const dist = Math.hypot(player.x - (orb.col + 0.5), player.y - (orb.row + 0.5));
      if (dist > 1.55) return;

      orb.collected = true;
      player.orbs += 1;
      player.score += Math.round(100 * (room.fogOfWar ? 1.5 : 1));

      if (room.matchTimer) {
        clearTimeout(room.matchTimer);
        const elapsed = Date.now() - room.startedAtMs;
        room.timeLimitMs += 3000;
        const remaining = Math.max(500, room.timeLimitMs - elapsed);
        room.matchTimer = setTimeout(() => endMatch(room), remaining + 1000);
      }

      broadcastToRoom(room, {
        type: 'orb:claimed',
        orbId: orb.id,
        byPlayerId: player.id,
        playerScore: player.score,
        playerOrbs: player.orbs,
      });
      break;
    }

    case 'player:finish': {
      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room || room.status !== 'IN_PROGRESS' || !room.maze) return;
      const player = room.players.get(conn.playerId);
      if (!player || player.finishedRank !== null) return;

      const dist = Math.hypot(
        player.x - (room.maze.exit.col + 0.5),
        player.y - (room.maze.exit.row + 0.5)
      );
      if (dist > 1.55) return;

      room.finishCount += 1;
      player.finishedRank = room.finishCount;
      player.finishTimeMs = Math.max(0, Date.now() - room.startedAtMs);
      const placementBonus = Math.max(100, 600 - (room.finishCount - 1) * 150);
      const mult = room.fogOfWar ? 1.5 : 1;
      player.score += Math.round((250 * room.level + placementBonus) * mult);

      broadcastToRoom(room, {
        type: 'player:finished',
        playerId: player.id,
        finishedRank: player.finishedRank,
        finishTimeMs: player.finishTimeMs,
        score: player.score,
      });

      const allDone = Array.from(room.players.values()).every(
        (p) => p.finishedRank !== null
      );
      if (allDone) {
        endMatch(room);
      }
      break;
    }
  }
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicRoomList() });
  });

  // HTTP Long-Poll transport endpoints (fallback when WebSockets are blocked by proxies/iframes)
  app.post('/api/mp/connect', (_req, res) => {
    if (httpSessions.size >= MAX_HTTP_SESSIONS) {
      res.status(503).json({ error: 'Server busy. Please try again.' });
      return;
    }

    const sessionId = crypto.randomBytes(16).toString('hex');
    const playerId = crypto.randomUUID();

    let sessionRef: HttpSession;
    const conn: ClientConnection = {
      playerId,
      roomCode: null,
      kind: 'http',
      send: (payload) => pushHttpEvent(sessionRef, payload),
    };

    sessionRef = {
      sessionId,
      conn,
      queue: [],
      waiter: null,
      waiterTimer: null,
      inactivityTimer: null,
    };

    httpSessions.set(sessionId, sessionRef);
    resetHttpInactivity(sessionRef);

    res.json({
      sessionId,
      playerId,
      events: [{ type: 'ws:welcome', playerId }],
    });
  });

  app.post('/api/mp/send', (req, res) => {
    const body = req.body as { sessionId?: unknown; message?: unknown } | undefined;
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : '';
    if (!/^[a-f0-9]{32}$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid session' });
      return;
    }

    const session = httpSessions.get(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session expired' });
      return;
    }

    resetHttpInactivity(session);
    const msg = body?.message;
    if (msg && typeof msg === 'object' && !Array.isArray(msg)) {
      handleClientMessage(session.conn, msg as Record<string, unknown>);
    }

    const events = session.queue.splice(0, session.queue.length);
    res.json({ ok: true, events });
  });

  app.get('/api/mp/poll', (req, res) => {
    const sessionId =
      typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    if (!/^[a-f0-9]{32}$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid session' });
      return;
    }

    const session = httpSessions.get(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session expired' });
      return;
    }

    resetHttpInactivity(session);

    if (session.queue.length > 0) {
      const events = session.queue.splice(0, session.queue.length);
      res.json({ events });
      return;
    }

    if (session.waiter) {
      const prevWaiter = session.waiter;
      session.waiter = null;
      if (session.waiterTimer) {
        clearTimeout(session.waiterTimer);
        session.waiterTimer = null;
      }
      prevWaiter([]);
    }

    let closed = false;
    req.on('close', () => {
      closed = true;
      if (session.waiter === finishPoll) {
        session.waiter = null;
      }
      if (session.waiterTimer) {
        clearTimeout(session.waiterTimer);
        session.waiterTimer = null;
      }
    });

    const finishPoll = (events: unknown[]) => {
      if (closed || res.headersSent) return;
      res.json({ events });
    };

    session.waiter = finishPoll;
    session.waiterTimer = setTimeout(() => {
      if (session.waiter === finishPoll) {
        session.waiter = null;
        session.waiterTimer = null;
        finishPoll([]);
      }
    }, HTTP_POLL_WAIT_MS);
  });

  app.post('/api/mp/disconnect', (req, res) => {
    const body = req.body as { sessionId?: unknown } | undefined;
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : '';
    if (/^[a-f0-9]{32}$/.test(sessionId)) {
      destroyHttpSession(sessionId);
    }
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
    perMessageDeflate: false,
  });

  // 25s protocol ping/pong keepalive for Cloud Run & reverse proxies
  const heartbeatInterval = setInterval(() => {
    for (const ws of wss.clients) {
      const meta = wsMeta.get(ws);
      if (!meta) continue;
      if (!meta.isAlive) {
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      ws.ping();
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    const playerId = crypto.randomUUID();
    const conn: ClientConnection = {
      playerId,
      roomCode: null,
      kind: 'ws',
      send: (payload) => safeWsSend(ws, payload),
    };
    wsMeta.set(ws, { conn, isAlive: true });

    ws.on('pong', () => {
      const meta = wsMeta.get(ws);
      if (meta) meta.isAlive = true;
    });

    conn.send({ type: 'ws:welcome', playerId });

    ws.on('message', (data) => {
      const meta = wsMeta.get(ws);
      if (!meta) return;
      meta.isAlive = true;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      handleClientMessage(meta.conn, msg);
    });

    ws.on('close', () => {
      const meta = wsMeta.get(ws);
      if (meta) {
        schedulePlayerDisconnect(meta.conn);
      }
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isProdRuntime =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distIndex)) ||
    (process.env.NODE_ENV !== 'development' &&
      process.env.npm_lifecycle_event !== 'dev' &&
      fs.existsSync(distIndex));

  if (!isProdRuntime) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Labryrnth server listening on port ${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Labryrnth server:', err);
  process.exit(1);
});
