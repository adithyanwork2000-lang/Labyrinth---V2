import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import {
  Check,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Gamepad2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AuthModal } from './components/AuthModal';
import { DpadControls } from './components/DpadControls';
import { ShopModal } from './components/ShopModal';
import {
  auth,
  createOrEnsureCloudAccount,
  loadCloudPlayerData,
  saveCloudPlayerData,
  type CloudPlayerData,
} from './firebase';
import { soundEngine } from './game/audio';
import {
  CHALLENGES,
  CosmeticsState,
  createDefaultCosmetics,
  getRunnerColorDef,
  getWallThemeDef,
  loadCosmetics,
  saveCosmetics,
} from './game/cosmetics';
import { gamepadController } from './game/gamepad';
import {
  generateMazeLevel,
  getMazeDimensionForLevel,
  MAX_LEVELS,
} from './game/maze';
import { MultiplayerClient, WsServerEvent } from './game/multiplayerClient';
import { stepPlayerMovement } from './game/physics';
import { renderMazeFrame } from './game/renderer';
import { buildStandaloneHtml } from './game/standaloneHtml';
import {
  createDefaultHighScores,
  loadHighScores,
  saveHighScores,
  setStoredHighScores,
} from './game/storage';
import type {
  Direction,
  FloatingText,
  GameMode,
  GamePhase,
  HighScoreRecord,
  LevelSummary,
  MazeLevel,
  Particle,
  PublicRoomSummary,
  RoomPlayerInfo,
  RoomStatePayload,
  RunnerColorId,
  TrailPoint,
  TrailStyleId,
  WallThemeId,
} from './game/types';

interface HudSnapshot {
  level: number;
  timeRemaining: number;
  orbsCollected: number;
  totalOrbs: number;
  score: number;
  gridSize: number;
}

interface SimState {
  maze: MazeLevel;
  playerX: number;
  playerY: number;
  facingAngle: number;
  timeRemaining: number;
  score: number;
  totalOrbsInRun: number;
  orbsCollectedThisLevel: number;
  trail: TrailPoint[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  lastTickSecond: number;
  trailAccum: number;
  localFinished: boolean;
}

const ORB_TIME_BONUS_SECONDS = 3;
const ORB_SCORE_POINTS = 100;

function detectTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouchPoints = navigator.maxTouchPoints > 0;
  return coarse || hasTouchPoints;
}

function loadSavedNickname(): string {
  if (typeof window === 'undefined') return 'Runner';
  try {
    return localStorage.getItem('labryrnth_nickname') || 'Runner';
  } catch {
    return 'Runner';
  }
}

export default function App() {
  const [gameMode, setGameMode] = useState<GameMode>('PLAY');
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [fogOfWar, setFogOfWar] = useState<boolean>(false);
  const [practiceLevel, setPracticeLevel] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [showDpad, setShowDpad] = useState<boolean>(() => detectTouchCapable());
  const [isLandscapeCompact, setIsLandscapeCompact] = useState<boolean>(false);
  const [controllerConnected, setControllerConnected] = useState<boolean>(false);
  const [activePadDir, setActivePadDir] = useState<Direction | null>(null);
  const [highScores, setHighScores] = useState<HighScoreRecord>(() => loadHighScores());
  const [cosmetics, setCosmetics] = useState<CosmeticsState>(() => loadCosmetics());
  const [isNewHighScore, setIsNewHighScore] = useState<boolean>(false);
  const [levelSummary, setLevelSummary] = useState<LevelSummary | null>(null);
  const [gameOverStats, setGameOverStats] = useState<{
    score: number;
    levelReached: number;
    orbsCollected: number;
  } | null>(null);

  // Multiplayer state
  const [nickname, setNickname] = useState<string>(() => loadSavedNickname());
  const [joinCode, setJoinCode] = useState<string>('');
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [finishedWaiting, setFinishedWaiting] = useState<boolean>(false);

  // Account & Cloud Sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');

  const initialPreviewMaze = useRef<MazeLevel | null>(null);
  if (!initialPreviewMaze.current) {
    initialPreviewMaze.current = generateMazeLevel(1, false);
  }

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    level: 1,
    timeRemaining: initialPreviewMaze.current!.initialTimeSeconds,
    orbsCollected: 0,
    totalOrbs: initialPreviewMaze.current!.orbs.length,
    score: 0,
    gridSize: initialPreviewMaze.current!.cols,
  }));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const modeRef = useRef<GameMode>(gameMode);
  const fogRef = useRef<boolean>(fogOfWar);
  const myPlayerIdRef = useRef<string | null>(myPlayerId);
  const cosmeticsRef = useRef<CosmeticsState>(cosmetics);
  const highScoresRef = useRef<HighScoreRecord>(highScores);
  const nicknameRef = useRef<string>(nickname);
  const authUserRef = useRef<User | null>(authUser);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const skipNextOnAuthLoadUidRef = useRef<string | null>(null);
  const remotePlayersRef = useRef<Map<string, RoomPlayerInfo>>(new Map());
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const simRef = useRef<SimState>({
    maze: initialPreviewMaze.current,
    playerX: initialPreviewMaze.current.start.col + 0.5,
    playerY: initialPreviewMaze.current.start.row + 0.5,
    facingAngle: 0,
    timeRemaining: initialPreviewMaze.current.initialTimeSeconds,
    score: 0,
    totalOrbsInRun: 0,
    orbsCollectedThisLevel: 0,
    trail: [],
    particles: [],
    floatingTexts: [],
    lastTickSecond: -1,
    trailAccum: 0,
    localFinished: false,
  });

  const pressedKeysRef = useRef<Set<string>>(new Set());
  const padDirRef = useRef<Direction | null>(null);
  const swipeDirRef = useRef<Direction | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const canvasSizeRef = useRef<{ width: number; height: number }>({
    width: 640,
    height: 640,
  });

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    modeRef.current = gameMode;
  }, [gameMode]);

  useEffect(() => {
    fogRef.current = fogOfWar;
  }, [fogOfWar]);

  useEffect(() => {
    myPlayerIdRef.current = myPlayerId;
  }, [myPlayerId]);

  useEffect(() => {
    cosmeticsRef.current = cosmetics;
  }, [cosmetics]);

  useEffect(() => {
    highScoresRef.current = highScores;
  }, [highScores]);

  useEffect(() => {
    nicknameRef.current = nickname;
  }, [nickname]);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  const applyPlayerData = useCallback((data: CloudPlayerData) => {
    const cleanName = data.nickname.trim().slice(0, 16) || 'Runner';
    nicknameRef.current = cleanName;
    setNickname(cleanName);
    try {
      localStorage.setItem('labryrnth_nickname', cleanName);
    } catch {
      // Ignore storage error
    }

    highScoresRef.current = data.highScores;
    setHighScores(data.highScores);
    setStoredHighScores(data.highScores);

    cosmeticsRef.current = data.cosmetics;
    setCosmetics(data.cosmetics);
    saveCosmetics(data.cosmetics);
  }, []);

  const flushCloudSync = useCallback(async () => {
    const user = authUserRef.current;
    if (!user) return;
    setSyncStatus('syncing');
    try {
      await saveCloudPlayerData(user.uid, {
        nickname: nicknameRef.current,
        highScores: highScoresRef.current,
        cosmetics: cosmeticsRef.current,
      });
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      throw err;
    }
  }, []);

  const scheduleCloudSync = useCallback(
    (immediate = false) => {
      if (!authUserRef.current) return;
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      if (immediate) {
        void flushCloudSync().catch((err) => {
          console.error('Cloud sync failed:', err);
        });
        return;
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        cloudSyncTimerRef.current = null;
        void flushCloudSync().catch((err) => {
          console.error('Cloud sync failed:', err);
        });
      }, 1200);
    },
    [flushCloudSync]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthReady(true);
      setAuthUser(user);
      authUserRef.current = user;

      if (!user) {
        setSyncStatus('idle');
        return;
      }

      if (skipNextOnAuthLoadUidRef.current === user.uid) {
        skipNextOnAuthLoadUidRef.current = null;
        return;
      }

      void (async () => {
        setSyncStatus('syncing');
        try {
          const existing = await loadCloudPlayerData(user.uid);
          if (existing) {
            applyPlayerData(existing);
          } else {
            const seeded = await createOrEnsureCloudAccount(user, {
              nickname: user.displayName || nicknameRef.current,
              highScores: highScoresRef.current,
              cosmetics: cosmeticsRef.current,
            });
            applyPlayerData(seeded);
          }
          setSyncStatus('synced');
        } catch (err) {
          console.error('Failed to load cloud account:', err);
          setSyncStatus('error');
        }
      })();
    });

    return () => {
      unsubscribe();
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, [applyPlayerData]);

  const updateCosmetics = useCallback(
    (updater: (prev: CosmeticsState) => CosmeticsState) => {
      setCosmetics((prev) => {
        const next = updater(prev);
        cosmeticsRef.current = next;
        saveCosmetics(next);
        return next;
      });
      scheduleCloudSync(false);
    },
    [scheduleCloudSync]
  );

  // Track viewport orientation & gamepads
  useEffect(() => {
    const updateLayoutMetrics = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsLandscapeCompact(w > h && h < 740);
    };

    const handleGamepadConnected = () => setControllerConnected(true);
    const handleGamepadDisconnected = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const anyConnected = Array.from(pads).some((p) => Boolean(p?.connected));
      setControllerConnected(anyConnected);
    };

    updateLayoutMetrics();
    handleGamepadDisconnected();

    window.addEventListener('resize', updateLayoutMetrics);
    window.addEventListener('gamepadconnected', handleGamepadConnected);
    window.addEventListener('gamepaddisconnected', handleGamepadDisconnected);
    return () => {
      window.removeEventListener('resize', updateLayoutMetrics);
      window.removeEventListener('gamepadconnected', handleGamepadConnected);
      window.removeEventListener('gamepaddisconnected', handleGamepadDisconnected);
    };
  }, []);

  const syncHudFromSim = useCallback(() => {
    const sim = simRef.current;
    setHud({
      level: sim.maze.level,
      timeRemaining: sim.timeRemaining,
      orbsCollected: sim.orbsCollectedThisLevel,
      totalOrbs: sim.maze.orbs.length,
      score: sim.score,
      gridSize: sim.maze.cols,
    });
  }, []);

  const initLevel = useCallback(
    (levelNum: number, resetScore: boolean, useFog: boolean, customMaze?: MazeLevel) => {
      const nextMaze = customMaze ?? generateMazeLevel(levelNum, useFog);
      const prevSim = simRef.current;

      simRef.current = {
        maze: nextMaze,
        playerX: nextMaze.start.col + 0.5,
        playerY: nextMaze.start.row + 0.5,
        facingAngle: 0,
        timeRemaining: nextMaze.initialTimeSeconds,
        score: resetScore ? 0 : prevSim.score,
        totalOrbsInRun: resetScore ? 0 : prevSim.totalOrbsInRun,
        orbsCollectedThisLevel: 0,
        trail: [],
        particles: [],
        floatingTexts: [],
        lastTickSecond: -1,
        trailAccum: 0,
        localFinished: false,
      };

      swipeDirRef.current = null;
      padDirRef.current = null;
      setActivePadDir(null);
      setFinishedWaiting(false);
      syncHudFromSim();
    },
    [syncHudFromSim]
  );

  // Multiplayer WebSocket event handler
  const handleWsEvent = useCallback(
    (ev: WsServerEvent) => {
      switch (ev.type) {
        case 'ws:welcome': {
          setMyPlayerId(ev.playerId);
          break;
        }
        case 'room:joined': {
          setMyPlayerId(ev.playerId);
          setRoomState(ev.room);
          setMpError(null);
          setFogOfWar(ev.room.fogOfWar);
          remotePlayersRef.current.clear();
          for (const p of ev.room.players) {
            if (p.id !== ev.playerId) {
              remotePlayersRef.current.set(p.id, { ...p, targetX: p.x, targetY: p.y });
            }
          }
          setPhase('MULTIPLAYER_ROOM');
          break;
        }
        case 'room:state': {
          setRoomState(ev.room);
          setFogOfWar(ev.room.fogOfWar);
          const myId = myPlayerIdRef.current;
          const nextMap = new Map<string, RoomPlayerInfo>();
          for (const p of ev.room.players) {
            if (p.id === myId) continue;
            const existing = remotePlayersRef.current.get(p.id);
            nextMap.set(p.id, {
              ...p,
              x: existing ? existing.x : p.x,
              y: existing ? existing.y : p.y,
              targetX: p.x,
              targetY: p.y,
            });
          }
          remotePlayersRef.current = nextMap;
          break;
        }
        case 'room:error': {
          setMpError(ev.message);
          break;
        }
        case 'match:started': {
          soundEngine.unlock();
          soundEngine.playClick();
          setGameMode('MULTIPLAYER');
          setFogOfWar(ev.room.fogOfWar);
          setRoomState(ev.room);
          const myId = myPlayerIdRef.current;
          remotePlayersRef.current.clear();
          for (const p of ev.room.players) {
            if (p.id !== myId) {
              remotePlayersRef.current.set(p.id, { ...p, targetX: p.x, targetY: p.y });
            }
          }
          const myInfo = ev.room.players.find((p) => p.id === myId);
          initLevel(ev.maze.level, false, ev.room.fogOfWar, ev.maze);
          if (myInfo) {
            simRef.current.score = myInfo.score;
          }
          syncHudFromSim();
          setPhase('PLAYING');
          break;
        }
        case 'player:moved': {
          if (ev.playerId === myPlayerIdRef.current) return;
          const rp = remotePlayersRef.current.get(ev.playerId);
          if (rp) {
            rp.targetX = ev.x;
            rp.targetY = ev.y;
            rp.facingAngle = ev.facingAngle;
          }
          break;
        }
        case 'orb:claimed': {
          const sim = simRef.current;
          const orb = sim.maze.orbs.find((o) => o.id === ev.orbId);
          if (orb && !orb.collected) {
            orb.collected = true;
            sim.timeRemaining += ORB_TIME_BONUS_SECONDS;
            if (ev.byPlayerId === myPlayerIdRef.current) {
              sim.orbsCollectedThisLevel = ev.playerOrbs;
              sim.score = ev.playerScore;
              updateCosmetics((prev) => ({
                ...prev,
                orbBalance: prev.orbBalance + 1,
                stats: {
                  ...prev.stats,
                  orbsTotal: prev.stats.orbsTotal + 1,
                },
              }));
              soundEngine.playOrbPickup();
              gamepadController.rumble(90, 0.35, 0.1);
              sim.floatingTexts.push({
                x: orb.col + 0.5,
                y: orb.row + 0.25,
                text: '+3s',
                color: '#6EE7B7',
                life: 0.85,
                maxLife: 0.85,
              });
            }
            for (let p = 0; p < 10; p++) {
              const ang = (Math.PI * 2 * p) / 10 + Math.random() * 0.3;
              const spd = 1.5 + Math.random() * 2;
              sim.particles.push({
                x: orb.col + 0.5,
                y: orb.row + 0.5,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.45,
                maxLife: 0.45,
                color: p % 2 === 0 ? '#34D399' : '#A7F3D0',
                size: 3,
              });
            }
            syncHudFromSim();
          }
          break;
        }
        case 'player:finished': {
          if (ev.playerId === myPlayerIdRef.current) {
            simRef.current.score = ev.score;
            simRef.current.localFinished = true;
            setFinishedWaiting(true);
            soundEngine.playLevelClear();
            gamepadController.rumble(180, 0.45, 0.3);
            syncHudFromSim();
          } else {
            const rp = remotePlayersRef.current.get(ev.playerId);
            if (rp) {
              rp.finishedRank = ev.finishedRank;
              rp.finishTimeMs = ev.finishTimeMs;
              rp.score = ev.score;
            }
          }
          break;
        }
        case 'match:ended': {
          setRoomState(ev.room);
          setFinishedWaiting(false);
          updateCosmetics((prev) => ({
            ...prev,
            stats: {
              ...prev.stats,
              multiplayerRaces: prev.stats.multiplayerRaces + 1,
            },
          }));
          scheduleCloudSync(true);
          setPhase('MULTIPLAYER_RESULTS');
          break;
        }
      }
    },
    [initLevel, scheduleCloudSync, syncHudFromSim, updateCosmetics]
  );

  // Initialize Multiplayer client lazily when entering Multiplayer screens
  const ensureMpClient = useCallback(() => {
    if (!mpClientRef.current) {
      mpClientRef.current = new MultiplayerClient(handleWsEvent, setWsConnected);
    }
    mpClientRef.current.connect();
    return mpClientRef.current;
  }, [handleWsEvent]);

  const fetchPublicRooms = useCallback(async () => {
    try {
      const res = await fetch('https://labyrinth-yua.onrender.com/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
        if (Array.isArray(data.rooms)) {
          setPublicRooms(data.rooms);
        }
      }
    } catch {
      // Ignore network polling error
    }
  }, []);

  useEffect(() => {
    if (phase !== 'MULTIPLAYER_LOBBY') return;
    fetchPublicRooms();
    const id = window.setInterval(fetchPublicRooms, 3000);
    return () => window.clearInterval(id);
  }, [phase, fetchPublicRooms]);

  useEffect(() => {
    return () => {
      mpClientRef.current?.disconnect();
    };
  }, []);

  // Mode Launchers
  const handleStartCampaign = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setGameMode('PLAY');
    setIsNewHighScore(false);
    setLevelSummary(null);
    setGameOverStats(null);
    initLevel(1, true, fogRef.current);
    setPhase('PLAYING');
  }, [initLevel]);

  const handleOpenPracticeSetup = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setGameMode('PRACTICE');
    setPhase('PRACTICE_SETUP');
  }, []);

  const handleStartPractice = useCallback(
    (levelToExplore: number) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const clamped = Math.max(1, Math.min(MAX_LEVELS, levelToExplore));
      setPracticeLevel(clamped);
      setGameMode('PRACTICE');
      setLevelSummary(null);
      setGameOverStats(null);
      initLevel(clamped, true, fogRef.current);
      setPhase('PLAYING');
    },
    [initLevel]
  );

  const handleOpenMultiplayer = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setMpError(null);
    setGameMode('MULTIPLAYER');
    ensureMpClient();
    setPhase('MULTIPLAYER_LOBBY');
  }, [ensureMpClient]);

  const handleNextLevel = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    const curLvl = simRef.current.maze.level;
    const nextLvl = curLvl >= MAX_LEVELS ? 1 : curLvl + 1;
    setLevelSummary(null);
    initLevel(nextLvl, false, fogRef.current);
    setPhase('PLAYING');
  }, [initLevel]);

  const handleRegenerateMaze = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    const curLvl = simRef.current.maze.level;
    setLevelSummary(null);
    initLevel(curLvl, false, fogRef.current);
    setPhase('PLAYING');
  }, [initLevel]);

  const handleMainMenu = useCallback(() => {
    soundEngine.playClick();
    if (modeRef.current === 'MULTIPLAYER') {
      mpClientRef.current?.leaveRoom();
      setRoomState(null);
      remotePlayersRef.current.clear();
    }
    setGameMode('PLAY');
    initLevel(1, true, fogRef.current);
    setLevelSummary(null);
    setGameOverStats(null);
    setPhase('TITLE_MENU');
  }, [initLevel]);

  const handleTogglePause = useCallback(() => {
    if (modeRef.current === 'MULTIPLAYER') return;
    soundEngine.playClick();
    if (phaseRef.current === 'PLAYING') {
      setPhase('PAUSED');
    } else if (phaseRef.current === 'PAUSED') {
      setPhase('PLAYING');
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
    if (!next) {
      soundEngine.unlock();
      soundEngine.playClick();
    }
  }, [muted]);

  const handleDpadChange = useCallback((dir: Direction | null) => {
    if (dir) {
      soundEngine.unlock();
      swipeDirRef.current = null;
    }
    padDirRef.current = dir;
    setActivePadDir(dir);
  }, []);

  const handleDownloadStandalone = useCallback(() => {
    soundEngine.playClick();
    const html = buildStandaloneHtml('https://labyrinth-yua.onrender.com');
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'labryrnth.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const handleOpenShop = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setPhase('SHOP');
  }, []);

  const handleBuyOrEquipTrail = useCallback(
    (id: TrailStyleId, cost: number) => {
      soundEngine.playClick();
      updateCosmetics((prev) => {
        const unlocked = prev.unlockedTrails.includes(id);
        if (unlocked) {
          return { ...prev, equippedTrail: id };
        }
        if (prev.orbBalance < cost) return prev;
        return {
          ...prev,
          orbBalance: prev.orbBalance - cost,
          unlockedTrails: [...prev.unlockedTrails, id],
          equippedTrail: id,
        };
      });
    },
    [updateCosmetics]
  );

  const handleBuyOrEquipColor = useCallback(
    (id: RunnerColorId, cost: number) => {
      soundEngine.playClick();
      updateCosmetics((prev) => {
        const unlocked = prev.unlockedColors.includes(id);
        if (unlocked) {
          return { ...prev, equippedColor: id };
        }
        if (prev.orbBalance < cost) return prev;
        return {
          ...prev,
          orbBalance: prev.orbBalance - cost,
          unlockedColors: [...prev.unlockedColors, id],
          equippedColor: id,
        };
      });
    },
    [updateCosmetics]
  );

  const handleBuyOrEquipWall = useCallback(
    (id: WallThemeId, cost: number) => {
      soundEngine.playClick();
      updateCosmetics((prev) => {
        const unlocked = prev.unlockedWallThemes.includes(id);
        if (unlocked) {
          return { ...prev, equippedWallTheme: id };
        }
        if (prev.orbBalance < cost) return prev;
        return {
          ...prev,
          orbBalance: prev.orbBalance - cost,
          unlockedWallThemes: [...prev.unlockedWallThemes, id],
          equippedWallTheme: id,
        };
      });
    },
    [updateCosmetics]
  );

  const handleClaimChallenge = useCallback(
    (challengeId: string, rewardOrbs: number) => {
      soundEngine.playOrbPickup();
      updateCosmetics((prev) => {
        if (prev.claimedChallenges.includes(challengeId)) return prev;
        return {
          ...prev,
          orbBalance: prev.orbBalance + rewardOrbs,
          claimedChallenges: [...prev.claimedChallenges, challengeId],
        };
      });
    },
    [updateCosmetics]
  );

  const handleSaveNickname = useCallback(
    (val: string) => {
      setNickname(val);
      nicknameRef.current = val;
      try {
        localStorage.setItem('labryrnth_nickname', val);
      } catch {
        // Ignore storage error
      }
      scheduleCloudSync(false);
    },
    [scheduleCloudSync]
  );

  // ResizeObserver for crisp high-DPI canvas sizing across Phone, Tablet & Laptop
  useEffect(() => {
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    if (!stageEl || !canvasEl) return;

    const updateSize = () => {
      const rect = stageEl.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(200, Math.floor(rect.width));
      const cssH = Math.max(200, Math.floor(rect.height));

      canvasSizeRef.current = { width: cssW, height: cssH };
      canvasEl.width = Math.floor(cssW * dpr);
      canvasEl.height = Math.floor(cssH * dpr);
      const ctx = canvasEl.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(stageEl);
    window.addEventListener('resize', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Keyboard bindings (WASD, Arrows, Pause, Menu shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
      }
      if (typeof e.key !== 'string') return;

      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }

      if (phaseRef.current === 'PLAYING') {
        soundEngine.unlock();
        if (
          [
            'arrowup',
            'arrowdown',
            'arrowleft',
            'arrowright',
            'w',
            'a',
            's',
            'd',
          ].includes(key)
        ) {
          swipeDirRef.current = null;
          pressedKeysRef.current.add(key);
        }
      }

      if (key === 'p' || key === 'escape') {
        if (
          (phaseRef.current === 'PLAYING' || phaseRef.current === 'PAUSED') &&
          modeRef.current !== 'MULTIPLAYER'
        ) {
          handleTogglePause();
        }
      } else if (key === 'enter' || key === ' ') {
        if (phaseRef.current === 'ROUND_SUMMARY') {
          handleNextLevel();
        } else if (phaseRef.current === 'GAME_OVER' || phaseRef.current === 'CAMPAIGN_COMPLETE') {
          handleStartCampaign();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      pressedKeysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      pressedKeysRef.current.clear();
      padDirRef.current = null;
      setActivePadDir(null);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleNextLevel, handleStartCampaign, handleTogglePause]);

  // Main 60fps simulation, Gamepad polling, Multiplayer sync, and render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const sim = simRef.current;
      const currentPhase = phaseRef.current;
      const currentMode = modeRef.current;

      // Poll physical game controller
      const gp = gamepadController.poll();
      if (gp.connected !== controllerConnected) {
        setControllerConnected(gp.connected);
      }

      if (gp.connected) {
        if (gp.justPressedToggleMode && currentPhase === 'TITLE_MENU') {
          soundEngine.unlock();
          soundEngine.playClick();
          setFogOfWar((prev) => !prev);
        } else if (gp.justPressedPause) {
          if (currentPhase === 'TITLE_MENU') {
            handleStartCampaign();
          } else if (
            (currentPhase === 'PLAYING' || currentPhase === 'PAUSED') &&
            currentMode !== 'MULTIPLAYER'
          ) {
            handleTogglePause();
          }
        } else if (gp.justPressedConfirm) {
          if (currentPhase === 'TITLE_MENU') {
            handleStartCampaign();
          } else if (currentPhase === 'PAUSED') {
            handleTogglePause();
          } else if (currentPhase === 'ROUND_SUMMARY') {
            handleNextLevel();
          } else if (
            currentPhase === 'GAME_OVER' ||
            currentPhase === 'CAMPAIGN_COMPLETE'
          ) {
            handleStartCampaign();
          }
        } else if (gp.justPressedBack) {
          if (
            currentPhase === 'PAUSED' ||
            currentPhase === 'ROUND_SUMMARY' ||
            currentPhase === 'GAME_OVER' ||
            currentPhase === 'CAMPAIGN_COMPLETE' ||
            currentPhase === 'PRACTICE_SETUP' ||
            currentPhase === 'SHOP'
          ) {
            handleMainMenu();
          }
        }
      }

      // Smoothly interpolate remote players in Multiplayer
      if (currentMode === 'MULTIPLAYER' && remotePlayersRef.current.size > 0) {
        const lerpRate = Math.min(1, dt * 16);
        for (const rp of remotePlayersRef.current.values()) {
          rp.x += (rp.targetX - rp.x) * lerpRate;
          rp.y += (rp.targetY - rp.y) * lerpRate;
        }
      }

      if (currentPhase === 'PLAYING') {
        const usesTimer = currentMode === 'PLAY' || currentMode === 'MULTIPLAYER';

        if (usesTimer) {
          sim.timeRemaining = Math.max(0, sim.timeRemaining - dt);

          if (sim.timeRemaining <= 5 && sim.timeRemaining > 0) {
            const sec = Math.ceil(sim.timeRemaining);
            if (sec !== sim.lastTickSecond) {
              sim.lastTickSecond = sec;
              soundEngine.playTick(sec <= 2);
            }
          } else if (sim.timeRemaining > 5) {
            sim.lastTickSecond = -1;
          }
        }

        if (currentMode === 'PLAY' && sim.timeRemaining <= 0) {
          // Time expired in 12-level Play campaign
          soundEngine.playGameOver();
          gamepadController.rumble(280, 0.3, 0.6);
          const { updated, isNewBest } = saveHighScores(
            sim.score,
            sim.maze.level,
            fogRef.current,
            sim.totalOrbsInRun
          );
          highScoresRef.current = updated;
          setHighScores(updated);
          setIsNewHighScore(isNewBest);
          scheduleCloudSync(true);
          setGameOverStats({
            score: sim.score,
            levelReached: sim.maze.level,
            orbsCollected: sim.totalOrbsInRun,
          });
          syncHudFromSim();
          setPhase('GAME_OVER');
        } else {
          // Player Movement (disabled once local player finishes in multiplayer race)
          if (!sim.localFinished) {
            let ix = 0;
            let iy = 0;
            const keys = pressedKeysRef.current;
            const pad = padDirRef.current;
            const swipe = swipeDirRef.current;

            if (keys.has('arrowleft') || keys.has('a') || pad === 'left' || swipe === 'left') {
              ix -= 1;
            }
            if (keys.has('arrowright') || keys.has('d') || pad === 'right' || swipe === 'right') {
              ix += 1;
            }
            if (keys.has('arrowup') || keys.has('w') || pad === 'up' || swipe === 'up') {
              iy -= 1;
            }
            if (keys.has('arrowdown') || keys.has('s') || pad === 'down' || swipe === 'down') {
              iy += 1;
            }

            if (gp.connected && (gp.moveX !== 0 || gp.moveY !== 0)) {
              swipeDirRef.current = null;
              ix += gp.moveX;
              iy += gp.moveY;
            }

            if (Math.hypot(ix, iy) > 0.05) {
              soundEngine.unlock();
              sim.facingAngle = Math.atan2(iy, ix);
              const moved = stepPlayerMovement(
                sim.maze,
                sim.playerX,
                sim.playerY,
                ix,
                iy,
                dt
              );
              sim.playerX = moved.x;
              sim.playerY = moved.y;

              if (moved.bumpedWall) {
                soundEngine.playWallBump();
                if (swipeDirRef.current) {
                  swipeDirRef.current = null;
                }
              }

              const curCol = Math.max(
                0,
                Math.min(sim.maze.cols - 1, Math.floor(sim.playerX))
              );
              const curRow = Math.max(
                0,
                Math.min(sim.maze.rows - 1, Math.floor(sim.playerY))
              );
              sim.maze.grid[curRow][curCol].visitedByPlayer = true;

              if (currentMode === 'MULTIPLAYER') {
                mpClientRef.current?.sendMove(
                  sim.playerX,
                  sim.playerY,
                  sim.facingAngle,
                  now
                );
              }

              sim.trailAccum += dt;
              if (sim.trailAccum >= 0.025) {
                sim.trailAccum = 0;
                sim.trail.push({ x: sim.playerX, y: sim.playerY, alpha: 1 });
                if (sim.trail.length > 14) sim.trail.shift();
              }
            }
          }

          for (const t of sim.trail) {
            t.alpha = Math.max(0, t.alpha - dt * 2.4);
          }
          sim.trail = sim.trail.filter((t) => t.alpha > 0.02);

          // Check Energy Orb pickups
          let orbChanged = false;
          if (!sim.localFinished) {
            for (const orb of sim.maze.orbs) {
              if (orb.collected) continue;
              const dist = Math.hypot(
                sim.playerX - (orb.col + 0.5),
                sim.playerY - (orb.row + 0.5)
              );
              if (dist < 0.44) {
                if (currentMode === 'MULTIPLAYER') {
                  // Optimistically claim with server authority
                  orb.collected = true;
                  mpClientRef.current?.claimOrb(orb.id);
                  soundEngine.playOrbPickup();
                  gamepadController.rumble(90, 0.35, 0.1);
                } else {
                  orb.collected = true;
                  orbChanged = true;
                  if (currentMode === 'PLAY') {
                    sim.timeRemaining += ORB_TIME_BONUS_SECONDS;
                    sim.score += Math.round(
                      ORB_SCORE_POINTS * (fogRef.current ? 1.5 : 1)
                    );
                    updateCosmetics((prev) => ({
                      ...prev,
                      orbBalance: prev.orbBalance + 1,
                      stats: {
                        ...prev.stats,
                        orbsTotal: prev.stats.orbsTotal + 1,
                      },
                    }));
                  }
                  sim.orbsCollectedThisLevel += 1;
                  sim.totalOrbsInRun += 1;
                  soundEngine.playOrbPickup();
                  gamepadController.rumble(90, 0.35, 0.1);

                  sim.floatingTexts.push({
                    x: orb.col + 0.5,
                    y: orb.row + 0.25,
                    text: currentMode === 'PRACTICE' ? 'ORB' : '+3s',
                    color: '#6EE7B7',
                    life: 0.85,
                    maxLife: 0.85,
                  });

                  for (let p = 0; p < 12; p++) {
                    const ang = (Math.PI * 2 * p) / 12 + Math.random() * 0.3;
                    const spd = 1.6 + Math.random() * 2.2;
                    sim.particles.push({
                      x: orb.col + 0.5,
                      y: orb.row + 0.5,
                      vx: Math.cos(ang) * spd,
                      vy: Math.sin(ang) * spd,
                      life: 0.45,
                      maxLife: 0.45,
                      color: p % 2 === 0 ? '#34D399' : '#A7F3D0',
                      size: 3.2,
                    });
                  }
                }
              }
            }
          }

          // Check Exit Portal arrival
          const exitDist = Math.hypot(
            sim.playerX - (sim.maze.exit.col + 0.5),
            sim.playerY - (sim.maze.exit.row + 0.5)
          );
          if (!sim.localFinished && exitDist < 0.42) {
            if (currentMode === 'MULTIPLAYER') {
              sim.localFinished = true;
              mpClientRef.current?.sendMove(sim.playerX, sim.playerY, sim.facingAngle, now + 100);
              mpClientRef.current?.sendFinish();
            } else if (currentMode === 'PRACTICE') {
              soundEngine.playLevelClear();
              gamepadController.rumble(150, 0.4, 0.25);
              setLevelSummary({
                level: sim.maze.level,
                timeRemaining: 0,
                orbsCollected: sim.orbsCollectedThisLevel,
                totalOrbs: sim.maze.orbs.length,
                timeBonus: 0,
                orbBonus: 0,
                levelClearBonus: 0,
                fogMultiplier: 1,
                levelTotal: 0,
                cumulativeScore: 0,
              });
              syncHudFromSim();
              setPhase('ROUND_SUMMARY');
            } else {
              // Play mode: 12-level campaign
              soundEngine.playLevelClear();
              gamepadController.rumble(180, 0.45, 0.3);
              const fogMultiplier = fogRef.current ? 1.5 : 1;
              const levelClearBonus = 250 * sim.maze.level;
              const timeBonus = Math.round(sim.timeRemaining * 25);
              const orbBonus = sim.orbsCollectedThisLevel * ORB_SCORE_POINTS;
              const levelTotal = Math.round(
                (levelClearBonus + timeBonus) * fogMultiplier
              );

              sim.score += levelTotal;

              const { updated, isNewBest } = saveHighScores(
                sim.score,
                sim.maze.level,
                fogRef.current,
                sim.maze.level >= MAX_LEVELS ? sim.totalOrbsInRun : 0
              );
              highScoresRef.current = updated;
              setHighScores(updated);
              if (isNewBest) setIsNewHighScore(true);

              const clearedLevel = sim.maze.level;
              const usedFog = fogRef.current;
              updateCosmetics((prev) => ({
                ...prev,
                stats: {
                  ...prev.stats,
                  maxLevel: Math.max(prev.stats.maxLevel, clearedLevel),
                  fogClears: prev.stats.fogClears + (usedFog ? 1 : 0),
                  campaignClears:
                    prev.stats.campaignClears + (clearedLevel >= MAX_LEVELS ? 1 : 0),
                },
              }));
              scheduleCloudSync(true);

              setLevelSummary({
                level: sim.maze.level,
                timeRemaining: sim.timeRemaining,
                orbsCollected: sim.orbsCollectedThisLevel,
                totalOrbs: sim.maze.orbs.length,
                timeBonus,
                orbBonus,
                levelClearBonus,
                fogMultiplier,
                levelTotal: levelTotal + Math.round(orbBonus * fogMultiplier),
                cumulativeScore: sim.score,
              });

              syncHudFromSim();
              if (sim.maze.level >= MAX_LEVELS) {
                setPhase('CAMPAIGN_COMPLETE');
              } else {
                setPhase('ROUND_SUMMARY');
              }
            }
          } else if (orbChanged || now - lastHudSync >= 65) {
            lastHudSync = now;
            syncHudFromSim();
          }
        }
      }

      // Update particles & floating text
      if (sim.particles.length > 0) {
        sim.particles = sim.particles.filter((p) => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.life -= dt;
          return p.life > 0;
        });
      }
      if (sim.floatingTexts.length > 0) {
        sim.floatingTexts = sim.floatingTexts.filter((ft) => {
          ft.y -= dt * 0.85;
          ft.life -= dt;
          return ft.life > 0;
        });
      }

      // Render Canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { width, height } = canvasSizeRef.current;
          const remotes =
            currentMode === 'MULTIPLAYER'
              ? Array.from(remotePlayersRef.current.values())
              : undefined;

          const equippedCosmetics = cosmeticsRef.current;
          const runnerColorDef = getRunnerColorDef(equippedCosmetics.equippedColor);
          const wallThemeDef = getWallThemeDef(equippedCosmetics.equippedWallTheme);

          renderMazeFrame(ctx, width, height, {
            maze: sim.maze,
            playerX: sim.playerX,
            playerY: sim.playerY,
            facingAngle: sim.facingAngle,
            trail: sim.trail,
            particles: sim.particles,
            floatingTexts: sim.floatingTexts,
            fogOfWar: currentPhase === 'TITLE_MENU' ? false : fogRef.current,
            timeRemaining: sim.timeRemaining,
            nowMs: now,
            remotePlayers: remotes,
            trailStyle: equippedCosmetics.equippedTrail,
            runnerColor: runnerColorDef.hex,
            runnerCoreColor: runnerColorDef.coreHex,
            wallStrokeColor: wallThemeDef.strokeHex,
            wallGlowColor: wallThemeDef.glowHex,
            wallCoreColor: wallThemeDef.coreHex,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [
    controllerConnected,
    handleMainMenu,
    handleNextLevel,
    handleStartCampaign,
    handleTogglePause,
    scheduleCloudSync,
    syncHudFromSim,
    updateCosmetics,
  ]);

  // Touch swipe handlers on canvas
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'PLAYING') return;
    soundEngine.unlock();
    const touch = e.touches[0];
    if (touch) {
      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'PLAYING' || !touchOriginRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - touchOriginRef.current.x;
    const dy = touch.clientY - touchOriginRef.current.y;
    if (Math.hypot(dx, dy) >= 22) {
      if (Math.abs(dx) > Math.abs(dy)) {
        swipeDirRef.current = dx > 0 ? 'right' : 'left';
      } else {
        swipeDirRef.current = dy > 0 ? 'down' : 'up';
      }
      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = () => {
    touchOriginRef.current = null;
  };

  const isLowTime =
    (gameMode === 'PLAY' || gameMode === 'MULTIPLAYER') &&
    hud.timeRemaining <= 6 &&
    phase === 'PLAYING';
  const nextGridDim = getMazeDimensionForLevel(Math.min(MAX_LEVELS, hud.level + 1));
  const isHost = Boolean(roomState && myPlayerId && roomState.hostId === myPlayerId);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#060913] text-slate-100">
      {/* Top Bar Contract: 3 clean single-line zones */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#060913]/95 px-3 py-2.5 sm:px-5 sm:py-3 md:gap-8 md:px-6">
        <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 sm:text-lg">
          Labryrnth
        </span>

        <div className="flex min-w-0 items-center gap-1.5 font-mono text-xs tabular-nums text-slate-400 sm:gap-3 sm:text-sm whitespace-nowrap overflow-hidden">
          {phase === 'TITLE_MENU' ||
          phase === 'SHOP' ||
          phase === 'PRACTICE_SETUP' ||
          phase === 'MULTIPLAYER_LOBBY' ? (
            <>
              <span>
                Best{' '}
                <strong className="font-semibold text-slate-100">
                  {highScores.bestScore.toLocaleString()}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span>
                Orbs{' '}
                <strong className="font-semibold text-emerald-300">
                  {cosmetics.orbBalance}
                </strong>
              </span>
            </>
          ) : phase === 'MULTIPLAYER_ROOM' && roomState ? (
            <>
              <span>
                Room <strong className="font-semibold text-cyan-300">{roomState.code}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span>
                Players{' '}
                <strong className="font-semibold text-slate-100">
                  {roomState.players.length}/8
                </strong>
              </span>
            </>
          ) : gameMode === 'PRACTICE' ? (
            <>
              <span className="text-emerald-300 font-semibold">Practice</span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span>
                Lvl{' '}
                <strong className="font-semibold text-slate-100">
                  {hud.level}/{MAX_LEVELS}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span className="text-slate-300">No Timer</span>
              <span aria-hidden="true" className="hidden text-slate-700 sm:inline">
                ·
              </span>
              <span className="hidden sm:inline">
                Orbs{' '}
                <strong className="font-semibold text-emerald-300">
                  {hud.orbsCollected}/{hud.totalOrbs}
                </strong>
              </span>
            </>
          ) : (
            <>
              <span>
                <span className="hidden sm:inline">Lvl </span>
                <span className="sm:hidden">L</span>
                <strong className="font-semibold text-slate-100">
                  {hud.level}/{MAX_LEVELS}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span className={isLowTime ? 'text-rose-400' : ''}>
                <span className="hidden sm:inline">Time </span>
                <strong
                  className={`font-semibold ${
                    isLowTime
                      ? 'text-rose-300'
                      : hud.timeRemaining <= 10
                        ? 'text-amber-300'
                        : 'text-cyan-300'
                  }`}
                >
                  {hud.timeRemaining.toFixed(1)}s
                </strong>
                {isLowTime && (
                  <span className="ml-1 hidden text-[11px] font-semibold text-rose-400 md:inline">
                    LOW
                  </span>
                )}
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span>
                <span className="hidden sm:inline">Orbs </span>
                <strong className="font-semibold text-emerald-300">
                  {hud.orbsCollected}/{hud.totalOrbs}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-700">
                ·
              </span>
              <span>
                <span className="hidden md:inline">Score </span>
                <strong className="font-semibold text-slate-100">
                  {hud.score.toLocaleString()}
                </strong>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {phase === 'PLAYING' && gameMode === 'PRACTICE' && (
            <button
              type="button"
              onClick={handleRegenerateMaze}
              title="Generate New Maze"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Maze</span>
            </button>
          )}
          {phase === 'PLAYING' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowDpad((v) => !v);
              }}
              aria-label={showDpad ? 'Hide on-screen D-pad' : 'Show on-screen D-pad'}
              title={showDpad ? 'Hide D-Pad' : 'Show D-Pad'}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                showDpad
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-cyan-500/50 hover:text-white'
              }`}
            >
              <Gamepad2 className="h-4 w-4" />
              <span className="hidden lg:inline">D-Pad</span>
            </button>
          )}
          {(phase === 'PLAYING' || phase === 'PAUSED') && gameMode !== 'MULTIPLAYER' && (
            <button
              type="button"
              onClick={handleTogglePause}
              aria-label={phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 sm:px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              {phase === 'PAUSED' ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Pause</span>
                </>
              )}
            </button>
          )}
          {phase !== 'PLAYING' && authReady && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setShowAuthModal(true);
              }}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                authUser
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200 hover:border-cyan-400'
                  : 'border-slate-800 bg-slate-900/90 text-slate-200 hover:border-cyan-500/50 hover:text-white'
              }`}
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-24 truncate">
                {authUser ? nickname || 'Account' : 'Sign In'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/90 text-slate-300 transition-colors hover:border-cyan-500/50 hover:text-white shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Play Area Wrapper */}
      <div
        className={`flex min-h-0 flex-1 overflow-hidden ${
          isLandscapeCompact && showDpad && phase === 'PLAYING'
            ? 'flex-row'
            : 'flex-col'
        }`}
      >
        <main
          ref={stageRef}
          className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center p-2 sm:p-4"
        >
          <canvas
            ref={canvasRef}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="block h-full w-full touch-none"
          />

          {/* Waiting banner when finished first in Multiplayer */}
          {phase === 'PLAYING' && gameMode === 'MULTIPLAYER' && finishedWaiting && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-lg border border-emerald-500/40 bg-[#0D1322]/90 px-4 py-2 text-xs font-medium text-emerald-300 shadow-lg">
              Portal reached — waiting for other runners to finish...
            </div>
          )}

          {/* Subtle status footer on desktop / tablet */}
          {phase === 'PLAYING' && (
            <div className="pointer-events-none absolute right-4 bottom-3 hidden items-center gap-3 text-xs text-slate-500 md:flex">
              {controllerConnected && (
                <>
                  <span className="text-cyan-300/90">Controller Active</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>
                {hud.gridSize}×{hud.gridSize} grid
                {fogOfWar ? ' · Fog of War' : ''}
              </span>
            </div>
          )}

          {/* STARTUP MENU */}
          {phase === 'TITLE_MENU' && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#060913]/82 p-3 backdrop-blur-md sm:p-4">
              <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/95 p-5 shadow-2xl sm:p-8">
                <div className="space-y-1.5 sm:space-y-2">
                  <h1 className="font-display text-3xl font-bold tracking-tight text-white text-balance sm:text-4xl">
                    Labryrnth
                  </h1>
                  <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                    Conquer 12 escalating mazes from 9×9 to 42×42, race players online, or
                    explore freely without a timer.
                  </p>
                </div>

                {/* High Score Strip */}
                <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-800/90 py-3 font-mono tabular-nums sm:mt-5 sm:gap-4 sm:py-4">
                  <div>
                    <div className="text-[11px] text-slate-400 sm:text-xs">Best Score</div>
                    <div className="mt-0.5 text-base font-semibold text-white sm:text-lg">
                      {highScores.bestScore.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 sm:text-xs">Max Level</div>
                    <div className="mt-0.5 text-base font-semibold text-cyan-300 sm:text-lg">
                      {highScores.bestLevel}/{MAX_LEVELS}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 sm:text-xs">Fog Best</div>
                    <div className="mt-0.5 text-base font-semibold text-fuchsia-300 sm:text-lg">
                      {highScores.bestFogScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Vision Mode Selector */}
                <div className="mt-4 space-y-1.5 sm:mt-5">
                  <div className="text-xs font-medium text-slate-400">Vision Mode</div>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#060913] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFogOfWar(false);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        !fogOfWar
                          ? 'bg-slate-800 text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                      <span>Standard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setFogOfWar(true);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        fogOfWar
                          ? 'bg-slate-800 text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5 shrink-0" />
                      <span>Fog of War (+50%)</span>
                    </button>
                  </div>
                </div>

                {/* Main 3 Menu Actions: Play, Multiplayer [Online], Practice [No Timer] */}
                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleStartCampaign}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-400 px-5 py-3 font-display text-base font-bold text-[#041018] transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-cyan-200"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play</span>
                  </button>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleOpenMultiplayer}
                      className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-cyan-500/50 hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400"
                    >
                      <Users className="h-4 w-4 text-cyan-300 shrink-0" />
                      <span>Multiplayer (Online)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenPracticeSetup}
                      className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-emerald-500/50 hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400"
                    >
                      <Compass className="h-4 w-4 text-emerald-300 shrink-0" />
                      <span>Practice (No Timer)</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenShop}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-emerald-500/50 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-300 shrink-0" />
                      <span>Trails, Colors &amp; Challenges</span>
                    </span>
                    <span className="font-mono text-xs tabular-nums text-emerald-300">
                      {(() => {
                        const readyCount = CHALLENGES.filter(
                          (c) =>
                            cosmetics.stats[c.metric] >= c.target &&
                            !cosmetics.claimedChallenges.includes(c.id)
                        ).length;
                        return readyCount > 0
                          ? `${cosmetics.orbBalance} Orbs · ${readyCount} Ready`
                          : `${cosmetics.orbBalance} Orbs`;
                      })()}
                    </span>
                  </button>
                </div>

                {/* Account Sign-In / Cloud Progress */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowAuthModal(true);
                  }}
                  className="mt-3 flex h-10 w-full items-center justify-between rounded-lg border border-slate-800 bg-[#060913]/80 px-3.5 text-xs transition-colors hover:border-cyan-500/40"
                >
                  <span className="flex min-w-0 items-center gap-2 text-slate-200">
                    <UserIcon className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                    <span className="truncate font-medium">
                      {authUser
                        ? authUser.email || nickname
                        : 'Sign In / Sign Up (Email)'}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-cyan-300">
                    {authUser ? 'Account' : 'Cloud Save'}
                  </span>
                </button>

                {/* Controls & Standalone HTML */}
                <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                  <span>WASD / Arrows</span>
                  <span aria-hidden="true">·</span>
                  <span>Swipe / D-pad</span>
                  <span aria-hidden="true">·</span>
                  <span className={controllerConnected ? 'text-cyan-300' : ''}>
                    {controllerConnected ? 'Controller Ready' : 'Gamepad'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadStandalone}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-800/80 bg-transparent px-4 py-2 text-xs font-medium text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Single-File HTML</span>
                </button>
              </div>
            </div>
          )}

          {/* SHOP & CHALLENGES */}
          {phase === 'SHOP' && (
            <ShopModal
              cosmetics={cosmetics}
              onBuyOrEquipTrail={handleBuyOrEquipTrail}
              onBuyOrEquipColor={handleBuyOrEquipColor}
              onBuyOrEquipWall={handleBuyOrEquipWall}
              onClaimChallenge={handleClaimChallenge}
              onClose={handleMainMenu}
            />
          )}

          {/* PRACTICE SETUP (Choose any of the 12 maps to explore without timer) */}
          {phase === 'PRACTICE_SETUP' && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#060913]/82 p-3 backdrop-blur-md sm:p-4">
              <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/95 p-5 shadow-2xl sm:p-7">
                <h2 className="font-display text-2xl font-bold text-white">
                  Practice Mode
                </h2>
                <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                  Explore any of the 12 maze sizes with no countdown timer.
                </p>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                    <span>Select Level Map</span>
                    <span className="font-mono text-emerald-300">
                      {getMazeDimensionForLevel(practiceLevel)}×
                      {getMazeDimensionForLevel(practiceLevel)} grid
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {Array.from({ length: MAX_LEVELS }, (_, i) => i + 1).map((lvl) => {
                      const dim = getMazeDimensionForLevel(lvl);
                      const active = practiceLevel === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            setPracticeLevel(lvl);
                          }}
                          className={`rounded-lg border px-2 py-2 font-mono text-xs transition-colors ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                              : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="font-bold">Lvl {lvl}</div>
                          <div className="text-[10px] text-slate-400">
                            {dim}×{dim}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleStartPractice(practiceLevel)}
                    className="flex-1 rounded-lg bg-emerald-400 px-5 py-2.5 font-display text-sm font-bold text-[#04140e] transition-colors hover:bg-emerald-300"
                  >
                    Explore Level {practiceLevel}
                  </button>
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600"
                  >
                    Back
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MULTIPLAYER ONLINE LOBBY */}
          {phase === 'MULTIPLAYER_LOBBY' && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#060913]/82 p-3 backdrop-blur-md sm:p-4">
              <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0D1322]/95 p-5 shadow-2xl sm:p-7">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold text-white">
                    Online Multiplayer
                  </h2>
                  <span
                    className={`font-mono text-xs ${
                      wsConnected ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {wsConnected ? 'Server Connected' : 'Connecting...'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                  Race other runners through shared procedural mazes in real time.
                </p>

                {mpError && (
                  <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    {mpError}
                  </div>
                )}

                <div className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="runner-name"
                      className="block text-xs font-medium text-slate-400"
                    >
                      Runner Name
                    </label>
                    <input
                      id="runner-name"
                      type="text"
                      maxLength={16}
                      value={nickname}
                      onChange={(e) => handleSaveNickname(e.target.value)}
                      placeholder="Runner"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={!wsConnected}
                      onClick={() => {
                        soundEngine.playClick();
                        setMpError(null);
                        mpClientRef.current?.quickMatch(nickname, fogOfWar);
                      }}
                      className="rounded-lg bg-cyan-400 px-4 py-2.5 font-display text-sm font-bold text-[#041018] transition-colors hover:bg-cyan-300 disabled:opacity-50"
                    >
                      Quick Match
                    </button>
                    <button
                      type="button"
                      disabled={!wsConnected}
                      onClick={() => {
                        soundEngine.playClick();
                        setMpError(null);
                        mpClientRef.current?.createRoom(nickname, 1, fogOfWar, true);
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-cyan-500/50 disabled:opacity-50"
                    >
                      Create Room
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Enter Room Code"
                      className="flex-1 rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 font-mono text-sm uppercase tracking-wider text-white outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      disabled={!wsConnected || joinCode.trim().length < 4}
                      onClick={() => {
                        soundEngine.playClick();
                        setMpError(null);
                        mpClientRef.current?.joinRoom(nickname, joinCode);
                      }}
                      className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-4 py-2 text-sm font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 disabled:opacity-40 whitespace-nowrap"
                    >
                      Join Room
                    </button>
                  </div>

                  {/* Open Public Rooms */}
                  <div className="border-t border-slate-800 pt-3">
                    <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                      <span>Open Public Rooms</span>
                      <button
                        type="button"
                        onClick={fetchPublicRooms}
                        className="text-cyan-300 hover:text-cyan-200"
                      >
                        Refresh
                      </button>
                    </div>
                    {publicRooms.length === 0 ? (
                      <p className="py-2 text-xs text-slate-500">
                        No open rooms yet. Click Quick Match or Create Room to start one.
                      </p>
                    ) : (
                      <div className="max-h-32 space-y-1.5 overflow-y-auto">
                        {publicRooms.map((r) => (
                          <div
                            key={r.code}
                            className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#060913] px-3 py-2 text-xs"
                          >
                            <div className="font-mono">
                              <strong className="text-cyan-300">{r.code}</strong>
                              <span className="ml-2 text-slate-300">{r.hostName}</span>
                              <span className="ml-2 text-slate-500">
                                Lvl {r.level} · {r.playerCount}/{r.maxPlayers}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={r.status === 'IN_PROGRESS'}
                              onClick={() => {
                                soundEngine.playClick();
                                mpClientRef.current?.joinRoom(nickname, r.code);
                              }}
                              className="rounded bg-slate-800 px-2.5 py-1 font-medium text-cyan-300 hover:bg-slate-700 disabled:opacity-40"
                            >
                              {r.status === 'IN_PROGRESS' ? 'In Race' : 'Join'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:text-white"
                  >
                    Back to Menu
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MULTIPLAYER WAITING ROOM */}
          {phase === 'MULTIPLAYER_ROOM' && roomState && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#060913]/82 p-3 backdrop-blur-md sm:p-4">
              <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/95 p-5 shadow-2xl sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-400">Room Code</div>
                    <div className="font-mono text-2xl font-bold tracking-widest text-cyan-300">
                      {roomState.code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(roomState.code).catch(() => {});
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1500);
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Room Players */}
                <div className="mt-4 border-y border-slate-800 py-3">
                  <div className="mb-2 text-xs text-slate-400">
                    Runners ({roomState.players.length}/8)
                  </div>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {roomState.players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg bg-[#060913] px-3 py-2 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-block h-3 w-3 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="font-medium text-slate-100">
                            {p.name}
                            {p.id === myPlayerId ? ' (You)' : ''}
                          </span>
                        </div>
                        {p.isHost && (
                          <span className="font-mono text-xs text-cyan-300">Host</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Host Match Settings */}
                <div className="mt-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Level (1–12)</span>
                    {isHost ? (
                      <div className="flex items-center gap-2 font-mono">
                        <button
                          type="button"
                          onClick={() =>
                            mpClientRef.current?.updateSettings({
                              level: Math.max(1, roomState.level - 1),
                            })
                          }
                          className="h-7 w-7 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400"
                        >
                          -
                        </button>
                        <span className="w-20 text-center text-slate-100">
                          Lvl {roomState.level} ({getMazeDimensionForLevel(roomState.level)}×
                          {getMazeDimensionForLevel(roomState.level)})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            mpClientRef.current?.updateSettings({
                              level: Math.min(MAX_LEVELS, roomState.level + 1),
                            })
                          }
                          className="h-7 w-7 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-slate-200">
                        Level {roomState.level} ({getMazeDimensionForLevel(roomState.level)}×
                        {getMazeDimensionForLevel(roomState.level)})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Vision</span>
                    {isHost ? (
                      <button
                        type="button"
                        onClick={() =>
                          mpClientRef.current?.updateSettings({
                            fogOfWar: !roomState.fogOfWar,
                          })
                        }
                        className="rounded border border-slate-700 bg-slate-900 px-3 py-1 font-medium text-cyan-300 hover:border-cyan-400"
                      >
                        {roomState.fogOfWar ? 'Fog of War' : 'Standard Vision'}
                      </button>
                    ) : (
                      <span className="text-slate-200">
                        {roomState.fogOfWar ? 'Fog of War' : 'Standard Vision'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3">
                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => mpClientRef.current?.startMatch(roomState.level)}
                      className="flex-1 rounded-lg bg-cyan-400 px-5 py-3 font-display text-sm font-bold text-[#041018] transition-colors hover:bg-cyan-300"
                    >
                      Start Match
                    </button>
                  ) : (
                    <div className="flex-1 text-center text-xs text-slate-400">
                      Waiting for host to start the match...
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-medium text-slate-200 hover:border-slate-600"
                  >
                    Leave
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MULTIPLAYER RESULTS */}
          {phase === 'MULTIPLAYER_RESULTS' && roomState && (
            <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#060913]/85 p-4 backdrop-blur-md">
              <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/95 p-6 shadow-2xl sm:p-7">
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-6 w-6 text-amber-300" />
                  <h2 className="font-display text-2xl font-bold text-white">
                    Race Standings
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Level {roomState.level} ·{' '}
                  {roomState.fogOfWar ? 'Fog of War' : 'Standard Vision'}
                </p>

                <div className="mt-4 space-y-2 border-y border-slate-800 py-3 font-mono text-xs tabular-nums">
                  {[...roomState.players]
                    .sort((a, b) => {
                      if (a.finishedRank !== null && b.finishedRank !== null) {
                        return a.finishedRank - b.finishedRank;
                      }
                      if (a.finishedRank !== null) return -1;
                      if (b.finishedRank !== null) return 1;
                      return b.score - a.score;
                    })
                    .map((p, idx) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg bg-[#060913] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 text-slate-400">#{idx + 1}</span>
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="font-sans font-semibold text-slate-100">
                            {p.name}
                            {p.id === myPlayerId ? ' (You)' : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-400">
                            {p.finishTimeMs !== null
                              ? `${(p.finishTimeMs / 1000).toFixed(2)}s`
                              : 'DNF'}
                          </span>
                          <span className="font-bold text-cyan-300">
                            {p.score.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
                </div>

                <div className="mt-5 flex items-center gap-3">
                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => {
                        const nextLvl =
                          roomState.level >= MAX_LEVELS ? 1 : roomState.level + 1;
                        mpClientRef.current?.startMatch(nextLvl);
                      }}
                      className="flex-1 rounded-lg bg-cyan-400 px-5 py-3 font-display text-sm font-bold text-[#041018] hover:bg-cyan-300"
                    >
                      {roomState.level >= MAX_LEVELS
                        ? 'Restart Level 1'
                        : `Next Level (${roomState.level + 1})`}
                    </button>
                  ) : (
                    <div className="flex-1 text-center text-xs text-slate-400">
                      Waiting for host to launch next round...
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-medium text-slate-200 hover:border-slate-600"
                  >
                    Leave
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PAUSE OVERLAY */}
          {phase === 'PAUSED' && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#060913]/80 p-4 backdrop-blur-md">
              <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#0D1322]/95 p-6 shadow-2xl">
                <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
                <div className="mt-4 flex items-center justify-between border-y border-slate-800/90 py-3 font-mono text-sm tabular-nums text-slate-300">
                  <span>
                    Level {hud.level}/{MAX_LEVELS}
                  </span>
                  <span>
                    {gameMode === 'PRACTICE'
                      ? 'No Timer'
                      : `${hud.timeRemaining.toFixed(1)}s left`}
                  </span>
                  {gameMode === 'PLAY' && <span>{hud.score.toLocaleString()} pts</span>}
                </div>
                <div className="mt-6 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="w-full rounded-lg bg-cyan-400 px-4 py-2.5 font-display text-sm font-bold text-[#041018] transition-colors hover:bg-cyan-300"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerateMaze}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Restart Level</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="w-full rounded-lg border border-slate-800 bg-transparent px-4 py-2 text-sm font-medium text-slate-400 transition-colors hover:text-slate-200"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ROUND SUMMARY OVERLAY (Play levels 1-11 & Practice) */}
          {phase === 'ROUND_SUMMARY' && levelSummary && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#060913]/80 p-4 backdrop-blur-md">
              <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/95 p-6 shadow-2xl sm:p-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                    {gameMode === 'PRACTICE'
                      ? `Map ${levelSummary.level}/${MAX_LEVELS} Explored`
                      : `Level ${levelSummary.level}/${MAX_LEVELS} Complete`}
                  </h2>
                  {gameMode === 'PLAY' && isNewHighScore && (
                    <span className="font-mono text-xs font-semibold text-amber-300 whitespace-nowrap">
                      New High Score
                    </span>
                  )}
                </div>

                {gameMode === 'PRACTICE' ? (
                  <>
                    <p className="mt-2 text-sm text-slate-400">
                      Orbs found: {levelSummary.orbsCollected}/{levelSummary.totalOrbs} ·
                      No Timer mode
                    </p>
                    <div className="mt-6 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleNextLevel}
                        className="flex-1 rounded-lg bg-emerald-400 px-5 py-3 font-display text-sm font-bold text-[#04140e] transition-colors hover:bg-emerald-300 whitespace-nowrap"
                      >
                        {levelSummary.level >= MAX_LEVELS
                          ? 'Explore Level 1'
                          : `Next Level (${levelSummary.level + 1})`}
                      </button>
                      <button
                        type="button"
                        onClick={handleRegenerateMaze}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 hover:border-slate-600 whitespace-nowrap"
                      >
                        New Maze
                      </button>
                      <button
                        type="button"
                        onClick={handleMainMenu}
                        className="rounded-lg border border-slate-800 bg-transparent px-4 py-3 text-sm font-medium text-slate-300 hover:text-white whitespace-nowrap"
                      >
                        Main Menu
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm text-slate-400">
                      Next maze expands to {nextGridDim}×{nextGridDim} cells.
                    </p>

                    <div className="mt-5 space-y-2.5 border-y border-slate-800/90 py-4 font-mono text-sm tabular-nums">
                      <div className="flex justify-between text-slate-300">
                        <span>Clear Bonus</span>
                        <span>+{levelSummary.levelClearBonus.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>Time Left ({levelSummary.timeRemaining.toFixed(1)}s)</span>
                        <span className="text-cyan-300">
                          +{levelSummary.timeBonus.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-300">
                        <span>
                          Orbs ({levelSummary.orbsCollected}/{levelSummary.totalOrbs})
                        </span>
                        <span className="text-emerald-300">
                          +{levelSummary.orbBonus.toLocaleString()}
                        </span>
                      </div>
                      {levelSummary.fogMultiplier > 1 && (
                        <div className="flex justify-between text-fuchsia-300">
                          <span>Fog of War Multiplier</span>
                          <span>×{levelSummary.fogMultiplier.toFixed(1)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-slate-800 pt-2.5 text-base font-bold text-white">
                        <span>Total Score</span>
                        <span>{levelSummary.cumulativeScore.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleNextLevel}
                        className="flex-1 rounded-lg bg-cyan-400 px-5 py-3 font-display text-base font-bold text-[#041018] transition-colors hover:bg-cyan-300 whitespace-nowrap"
                      >
                        Next Level
                      </button>
                      <button
                        type="button"
                        onClick={handleMainMenu}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
                      >
                        Main Menu
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ALL 12 LEVELS VICTORY SCREEN */}
          {phase === 'CAMPAIGN_COMPLETE' && levelSummary && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#060913]/85 p-4 backdrop-blur-md">
              <div className="w-full max-w-md rounded-xl border border-cyan-500/40 bg-[#0D1322]/95 p-6 shadow-2xl sm:p-8">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="h-6 w-6 text-amber-300" />
                    <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                      All 12 Levels Cleared
                    </h2>
                  </div>
                  {isNewHighScore && (
                    <span className="font-mono text-xs font-semibold text-amber-300 whitespace-nowrap">
                      New High Score
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-300">
                  You conquered the 42×42 final labyrinth
                  {fogOfWar ? ' in Fog of War mode!' : '!'}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-800/90 py-4 font-mono tabular-nums">
                  <div>
                    <div className="text-xs text-slate-400">Final Score</div>
                    <div className="mt-0.5 text-2xl font-bold text-cyan-300">
                      {levelSummary.cumulativeScore.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Best Score</div>
                    <div className="mt-0.5 text-2xl font-bold text-white">
                      {highScores.bestScore.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartCampaign}
                    className="flex-1 rounded-lg bg-cyan-400 px-5 py-3 font-display text-base font-bold text-[#041018] transition-colors hover:bg-cyan-300 whitespace-nowrap"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GAME OVER OVERLAY */}
          {phase === 'GAME_OVER' && gameOverStats && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#060913]/85 p-4 backdrop-blur-md">
              <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1322]/95 p-6 shadow-2xl sm:p-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold text-rose-300 sm:text-3xl">
                    Time Expired
                  </h2>
                  {isNewHighScore && (
                    <span className="font-mono text-xs font-semibold text-amber-300 whitespace-nowrap">
                      New High Score
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm text-slate-400">
                  You reached Level {gameOverStats.levelReached} of {MAX_LEVELS}
                  {fogOfWar ? ' in Fog of War mode.' : '.'}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-800/90 py-4 font-mono tabular-nums">
                  <div>
                    <div className="text-xs text-slate-400">Final Score</div>
                    <div className="mt-0.5 text-2xl font-bold text-white">
                      {gameOverStats.score.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Best Score</div>
                    <div className="mt-0.5 text-2xl font-bold text-cyan-300">
                      {highScores.bestScore.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Level Reached</div>
                    <div className="mt-0.5 text-base font-semibold text-slate-200">
                      {gameOverStats.levelReached}/{MAX_LEVELS}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Orbs Collected</div>
                    <div className="mt-0.5 text-base font-semibold text-emerald-300">
                      {gameOverStats.orbsCollected}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartCampaign}
                    className="flex-1 rounded-lg bg-cyan-400 px-5 py-3 font-display text-base font-bold text-[#041018] transition-colors hover:bg-cyan-300 whitespace-nowrap"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={handleMainMenu}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap"
                  >
                    Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ACCOUNT AUTHENTICATION MODAL */}
          {showAuthModal && (
            <AuthModal
              currentUser={authUser}
              currentNickname={nickname}
              currentSeedData={{
                nickname,
                highScores,
                cosmetics,
              }}
              syncStatus={syncStatus}
              onAuthenticated={(user, profile) => {
                skipNextOnAuthLoadUidRef.current = user.uid;
                setAuthUser(user);
                authUserRef.current = user;
                applyPlayerData(profile);
                setSyncStatus('synced');
                setShowAuthModal(false);
              }}
              onSignedOut={() => {
                setAuthUser(null);
                authUserRef.current = null;
                setSyncStatus('idle');
                applyPlayerData({
                  nickname: 'Runner',
                  highScores: createDefaultHighScores(),
                  cosmetics: createDefaultCosmetics(),
                });
                setShowAuthModal(false);
              }}
              onUpdateNickname={handleSaveNickname}
              onClose={() => setShowAuthModal(false)}
            />
          )}
        </main>

        {/* On-Screen D-Pad */}
        {phase === 'PLAYING' && showDpad && (
          <div
            className={`flex shrink-0 items-center justify-center bg-[#060913] ${
              isLandscapeCompact
                ? 'border-l border-slate-800/70 px-4 py-2'
                : 'border-t border-slate-800/70 py-2.5 sm:py-3'
            }`}
          >
            <DpadControls
              activeDirection={activePadDir}
              onDirectionChange={handleDpadChange}
            />
          </div>
        )}
      </div>
      <Analytics />
    </div>
  );
}
