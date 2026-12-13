import type { MazeLevel, RoomStatePayload } from './types';

export type WsServerEvent =
  | { type: 'ws:welcome'; playerId: string }
  | { type: 'ws:pong' }
  | { type: 'room:joined'; playerId: string; room: RoomStatePayload }
  | { type: 'room:state'; room: RoomStatePayload }
  | { type: 'room:error'; message: string }
  | {
      type: 'match:started';
      maze: MazeLevel;
      room: RoomStatePayload;
      startedAtMs: number;
    }
  | {
      type: 'player:moved';
      playerId: string;
      x: number;
      y: number;
      facingAngle: number;
    }
  | {
      type: 'orb:claimed';
      orbId: string;
      byPlayerId: string;
      playerScore: number;
      playerOrbs: number;
    }
  | {
      type: 'player:finished';
      playerId: string;
      finishedRank: number;
      finishTimeMs: number;
      score: number;
    }
  | { type: 'match:ended'; room: RoomStatePayload };

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private onEvent: (ev: WsServerEvent) => void;
  private onConnectionChange: (connected: boolean) => void;
  private lastMoveSentMs = 0;
  private shouldStayConnected = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private activeRoomCode: string | null = null;
  private activePlayerId: string | null = null;

  constructor(
    onEvent: (ev: WsServerEvent) => void,
    onConnectionChange: (connected: boolean) => void
  ) {
    this.onEvent = onEvent;
    this.onConnectionChange = onConnectionChange;
  }

  public connect(): void {
    this.shouldStayConnected = true;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const url = 'wss://' + 'labyrinth-yua.onrender.com/ws';
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.onConnectionChange(true);

      // Rejoin previous room automatically if reconnecting after brief drop
      if (this.activeRoomCode && this.activePlayerId) {
        this.send({
          type: 'room:rejoin',
          code: this.activeRoomCode,
          playerId: this.activePlayerId,
        });
      }

      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ws:ping' });
      }, 20000);
    };

    ws.onmessage = (e) => {
      try {
        const parsed = JSON.parse(String(e.data)) as WsServerEvent;
        if (!parsed || typeof parsed.type !== 'string') return;

        if (parsed.type === 'ws:welcome') {
          if (!this.activeRoomCode) {
            this.activePlayerId = parsed.playerId;
          }
        } else if (parsed.type === 'room:joined') {
          this.activePlayerId = parsed.playerId;
          this.activeRoomCode = parsed.room.code;
        } else if (parsed.type === 'room:error') {
          // Clear stale room rejoin state if room no longer exists
          if (parsed.message.includes('expired')) {
            this.activeRoomCode = null;
          }
        }

        this.onEvent(parsed);
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => {
      this.onConnectionChange(false);
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.shouldStayConnected) {
        const delay = Math.min(4000, 750 * Math.pow(1.6, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => {
          this.connect();
        }, delay);
      }
    };

    ws.onerror = () => {
      this.onConnectionChange(false);
    };
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    this.activeRoomCode = null;
    this.activePlayerId = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.onConnectionChange(false);
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public createRoom(
    name: string,
    level: number,
    fogOfWar: boolean,
    isPublic: boolean
  ): void {
    this.send({ type: 'room:create', name, level, fogOfWar, isPublic });
  }

  public joinRoom(name: string, code: string): void {
    this.send({ type: 'room:join', name, code });
  }

  public quickMatch(name: string, fogOfWar: boolean): void {
    this.send({ type: 'room:quickmatch', name, fogOfWar });
  }

  public updateSettings(settings: {
    level?: number;
    fogOfWar?: boolean;
    isPublic?: boolean;
  }): void {
    this.send({ type: 'room:settings', ...settings });
  }

  public startMatch(level?: number): void {
    this.send({ type: 'match:start', level });
  }

  public leaveRoom(): void {
    this.activeRoomCode = null;
    this.send({ type: 'room:leave' });
  }

  public sendMove(x: number, y: number, facingAngle: number, nowMs: number): void {
    if (nowMs - this.lastMoveSentMs < 45) return;
    this.lastMoveSentMs = nowMs;
    this.send({ type: 'player:move', x, y, facingAngle });
  }

  public claimOrb(orbId: string): void {
    this.send({ type: 'orb:claim', orbId });
  }

  public sendFinish(): void {
    this.send({ type: 'player:finish' });
  }
}
