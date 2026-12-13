export type GameMode = 'PLAY' | 'MULTIPLAYER' | 'PRACTICE';

export type TrailStyleId = 'classic' | 'rings' | 'embers' | 'helix' | 'prismatic';
export type RunnerColorId = 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet' | 'crimson';
export type WallThemeId = 'cyan' | 'emerald' | 'amber' | 'violet';

export type GamePhase =
  | 'TITLE_MENU'
  | 'SHOP'
  | 'PRACTICE_SETUP'
  | 'MULTIPLAYER_LOBBY'
  | 'MULTIPLAYER_ROOM'
  | 'PLAYING'
  | 'PAUSED'
  | 'ROUND_SUMMARY'
  | 'CAMPAIGN_COMPLETE'
  | 'MULTIPLAYER_RESULTS'
  | 'GAME_OVER';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface CellWalls {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export interface MazeCell {
  col: number;
  row: number;
  walls: CellWalls;
  visitedByGen: boolean;
  visitedByPlayer: boolean;
}

export interface EnergyOrb {
  id: string;
  col: number;
  row: number;
  collected: boolean;
  pulseOffset: number;
}

export interface MazeLevel {
  level: number;
  cols: number;
  rows: number;
  grid: MazeCell[][];
  start: { col: number; row: number };
  exit: { col: number; row: number };
  orbs: EnergyOrb[];
  optimalSteps: number;
  initialTimeSeconds: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
}

export interface HighScoreRecord {
  bestScore: number;
  bestLevel: number;
  bestStandardScore: number;
  bestFogScore: number;
  totalOrbsCollected: number;
  lastUpdated: number;
}

export interface LevelSummary {
  level: number;
  timeRemaining: number;
  orbsCollected: number;
  totalOrbs: number;
  timeBonus: number;
  orbBonus: number;
  levelClearBonus: number;
  fogMultiplier: number;
  levelTotal: number;
  cumulativeScore: number;
}

export interface RoomPlayerInfo {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingAngle: number;
  score: number;
  orbs: number;
  finishedRank: number | null;
  finishTimeMs: number | null;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  level: number;
  fogOfWar: boolean;
  status: 'WAITING' | 'IN_PROGRESS';
}

export interface RoomStatePayload {
  code: string;
  hostId: string;
  level: number;
  fogOfWar: boolean;
  isPublic: boolean;
  status: 'WAITING' | 'IN_PROGRESS' | 'FINISHED';
  players: RoomPlayerInfo[];
}
