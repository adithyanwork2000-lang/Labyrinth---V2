import { HighScoreRecord } from './types';

const STORAGE_KEY = 'neon_labyrinth_high_scores_v1';

const DEFAULT_RECORD: HighScoreRecord = {
  bestScore: 0,
  bestLevel: 1,
  bestStandardScore: 0,
  bestFogScore: 0,
  totalOrbsCollected: 0,
  lastUpdated: 0,
};

export function createDefaultHighScores(): HighScoreRecord {
  return { ...DEFAULT_RECORD };
}

export function setStoredHighScores(record: HighScoreRecord): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHighScores(): HighScoreRecord {
  if (typeof window === 'undefined') return { ...DEFAULT_RECORD };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECORD };
    const parsed = JSON.parse(raw) as Partial<HighScoreRecord>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestLevel: typeof parsed.bestLevel === 'number' ? parsed.bestLevel : 1,
      bestStandardScore:
        typeof parsed.bestStandardScore === 'number' ? parsed.bestStandardScore : 0,
      bestFogScore: typeof parsed.bestFogScore === 'number' ? parsed.bestFogScore : 0,
      totalOrbsCollected:
        typeof parsed.totalOrbsCollected === 'number' ? parsed.totalOrbsCollected : 0,
      lastUpdated: typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : 0,
    };
  } catch {
    return { ...DEFAULT_RECORD };
  }
}

export function saveHighScores(
  score: number,
  levelReached: number,
  fogOfWar: boolean,
  orbsCollectedInRun: number
): { updated: HighScoreRecord; isNewBest: boolean } {
  const current = loadHighScores();
  const isNewBest = score > current.bestScore && score > 0;

  const updated: HighScoreRecord = {
    bestScore: Math.max(current.bestScore, score),
    bestLevel: Math.max(current.bestLevel, levelReached),
    bestStandardScore: fogOfWar
      ? current.bestStandardScore
      : Math.max(current.bestStandardScore, score),
    bestFogScore: fogOfWar
      ? Math.max(current.bestFogScore, score)
      : current.bestFogScore,
    totalOrbsCollected: current.totalOrbsCollected + orbsCollectedInRun,
    lastUpdated: Date.now(),
  };

  setStoredHighScores(updated);

  return { updated, isNewBest };
}
