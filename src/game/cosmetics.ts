import type { RunnerColorId, TrailStyleId, WallThemeId } from './types';

export interface TrailItem {
  id: TrailStyleId;
  name: string;
  description: string;
  cost: number;
  requiredChallengeId?: string;
}

export interface RunnerColorItem {
  id: RunnerColorId;
  name: string;
  hex: string;
  coreHex: string;
  cost: number;
  requiredChallengeId?: string;
}

export interface WallThemeItem {
  id: WallThemeId;
  name: string;
  strokeHex: string;
  glowHex: string;
  coreHex: string;
  cost: number;
}

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  metric:
    | 'orbsTotal'
    | 'maxLevel'
    | 'fogClears'
    | 'campaignClears'
    | 'multiplayerRaces';
  target: number;
  rewardOrbs: number;
}

export interface PlayerProgressStats {
  orbsTotal: number;
  maxLevel: number;
  fogClears: number;
  campaignClears: number;
  multiplayerRaces: number;
}

export interface CosmeticsState {
  orbBalance: number;
  unlockedTrails: TrailStyleId[];
  unlockedColors: RunnerColorId[];
  unlockedWallThemes: WallThemeId[];
  equippedTrail: TrailStyleId;
  equippedColor: RunnerColorId;
  equippedWallTheme: WallThemeId;
  claimedChallenges: string[];
  stats: PlayerProgressStats;
}

export const TRAIL_ITEMS: TrailItem[] = [
  {
    id: 'classic',
    name: 'Classic Ribbon',
    description: 'Smooth fading neon wake behind your runner.',
    cost: 0,
  },
  {
    id: 'rings',
    name: 'Pulse Rings',
    description: 'Expanding concentric energy rings along your path.',
    cost: 10,
  },
  {
    id: 'embers',
    name: 'Spark Embers',
    description: 'Glowing diamond sparks drifting off your movement.',
    cost: 20,
    requiredChallengeId: 'orb_hunter',
  },
  {
    id: 'helix',
    name: 'Dual Helix',
    description: 'Twin interwoven neon streams following every turn.',
    cost: 30,
    requiredChallengeId: 'sprinter',
  },
  {
    id: 'prismatic',
    name: 'Prismatic Void',
    description: 'Shifting multi-spectrum aura unlocked by maze mastery.',
    cost: 45,
    requiredChallengeId: 'master_12',
  },
];

export const RUNNER_COLORS: RunnerColorItem[] = [
  {
    id: 'cyan',
    name: 'Electric Cyan',
    hex: '#22D3EE',
    coreHex: '#ECFEFF',
    cost: 0,
  },
  {
    id: 'emerald',
    name: 'Emerald Pulse',
    hex: '#34D399',
    coreHex: '#ECFDF5',
    cost: 8,
  },
  {
    id: 'amber',
    name: 'Solar Amber',
    hex: '#F59E0B',
    coreHex: '#FFFBEB',
    cost: 14,
  },
  {
    id: 'rose',
    name: 'Plasma Rose',
    hex: '#F472B6',
    coreHex: '#FDF2F8',
    cost: 18,
  },
  {
    id: 'violet',
    name: 'Ultraviolet',
    hex: '#A78BFA',
    coreHex: '#F5F3FF',
    cost: 24,
    requiredChallengeId: 'shadow_runner',
  },
  {
    id: 'crimson',
    name: 'Crimson Nova',
    hex: '#FB7185',
    coreHex: '#FFF1F2',
    cost: 30,
    requiredChallengeId: 'online_racer',
  },
];

export const WALL_THEMES: WallThemeItem[] = [
  {
    id: 'cyan',
    name: 'Cyber Cyan',
    strokeHex: '#22D3EE',
    glowHex: '#06B6D4',
    coreHex: 'rgba(207, 250, 254, 0.72)',
    cost: 0,
  },
  {
    id: 'emerald',
    name: 'Emerald Matrix',
    strokeHex: '#34D399',
    glowHex: '#10B981',
    coreHex: 'rgba(209, 250, 229, 0.72)',
    cost: 15,
  },
  {
    id: 'amber',
    name: 'Amber Circuit',
    strokeHex: '#FBBF24',
    glowHex: '#D97706',
    coreHex: 'rgba(254, 243, 199, 0.72)',
    cost: 22,
  },
  {
    id: 'violet',
    name: 'Violet Synth',
    strokeHex: '#A78BFA',
    glowHex: '#7C3AED',
    coreHex: 'rgba(237, 233, 254, 0.72)',
    cost: 28,
  },
];

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'orb_hunter',
    title: 'Orb Collector',
    description: 'Collect 15 energy orbs across Play or Online matches.',
    metric: 'orbsTotal',
    target: 15,
    rewardOrbs: 15,
  },
  {
    id: 'sprinter',
    title: 'Deep Runner',
    description: 'Reach Level 5 in Play mode.',
    metric: 'maxLevel',
    target: 5,
    rewardOrbs: 20,
  },
  {
    id: 'shadow_runner',
    title: 'Shadow Walker',
    description: 'Clear 3 levels with Fog of War enabled.',
    metric: 'fogClears',
    target: 3,
    rewardOrbs: 25,
  },
  {
    id: 'online_racer',
    title: 'Online Challenger',
    description: 'Complete 3 Online Multiplayer races.',
    metric: 'multiplayerRaces',
    target: 3,
    rewardOrbs: 25,
  },
  {
    id: 'master_12',
    title: 'Labyrinth Conqueror',
    description: 'Beat all 12 levels in Play mode.',
    metric: 'campaignClears',
    target: 1,
    rewardOrbs: 50,
  },
];

const COSMETICS_STORAGE_KEY = 'labryrnth_cosmetics_v1';

const DEFAULT_COSMETICS: CosmeticsState = {
  orbBalance: 0,
  unlockedTrails: ['classic'],
  unlockedColors: ['cyan'],
  unlockedWallThemes: ['cyan'],
  equippedTrail: 'classic',
  equippedColor: 'cyan',
  equippedWallTheme: 'cyan',
  claimedChallenges: [],
  stats: {
    orbsTotal: 0,
    maxLevel: 1,
    fogClears: 0,
    campaignClears: 0,
    multiplayerRaces: 0,
  },
};

export function createDefaultCosmetics(): CosmeticsState {
  return structuredClone(DEFAULT_COSMETICS);
}

export function loadCosmetics(): CosmeticsState {
  if (typeof window === 'undefined') {
    return structuredClone(DEFAULT_COSMETICS);
  }
  try {
    const raw = localStorage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_COSMETICS);
    const parsed = JSON.parse(raw) as Partial<CosmeticsState>;
    return {
      orbBalance: typeof parsed.orbBalance === 'number' ? parsed.orbBalance : 0,
      unlockedTrails: Array.isArray(parsed.unlockedTrails) && parsed.unlockedTrails.length
        ? parsed.unlockedTrails
        : ['classic'],
      unlockedColors: Array.isArray(parsed.unlockedColors) && parsed.unlockedColors.length
        ? parsed.unlockedColors
        : ['cyan'],
      unlockedWallThemes:
        Array.isArray(parsed.unlockedWallThemes) && parsed.unlockedWallThemes.length
          ? parsed.unlockedWallThemes
          : ['cyan'],
      equippedTrail: parsed.equippedTrail || 'classic',
      equippedColor: parsed.equippedColor || 'cyan',
      equippedWallTheme: parsed.equippedWallTheme || 'cyan',
      claimedChallenges: Array.isArray(parsed.claimedChallenges)
        ? parsed.claimedChallenges
        : [],
      stats: {
        orbsTotal: parsed.stats?.orbsTotal ?? 0,
        maxLevel: parsed.stats?.maxLevel ?? 1,
        fogClears: parsed.stats?.fogClears ?? 0,
        campaignClears: parsed.stats?.campaignClears ?? 0,
        multiplayerRaces: parsed.stats?.multiplayerRaces ?? 0,
      },
    };
  } catch {
    return structuredClone(DEFAULT_COSMETICS);
  }
}

export function saveCosmetics(state: CosmeticsState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function isChallengeCompleted(
  state: CosmeticsState,
  challengeId?: string
): boolean {
  if (!challengeId) return true;
  const def = CHALLENGES.find((c) => c.id === challengeId);
  if (!def) return true;
  return state.stats[def.metric] >= def.target;
}

export function getRunnerColorDef(id: RunnerColorId): RunnerColorItem {
  return RUNNER_COLORS.find((c) => c.id === id) ?? RUNNER_COLORS[0];
}

export function getWallThemeDef(id: WallThemeId): WallThemeItem {
  return WALL_THEMES.find((t) => t.id === id) ?? WALL_THEMES[0];
}
