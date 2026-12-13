import type { EnergyOrb, MazeCell, MazeLevel } from './types.ts';

export const MAX_LEVELS = 12;

interface NeighborOption {
  col: number;
  row: number;
  wall: 'top' | 'right' | 'bottom' | 'left';
  opposite: 'top' | 'right' | 'bottom' | 'left';
}

const DIRECTIONS: NeighborOption[] = [
  { col: 0, row: -1, wall: 'top', opposite: 'bottom' },
  { col: 1, row: 0, wall: 'right', opposite: 'left' },
  { col: 0, row: 1, wall: 'bottom', opposite: 'top' },
  { col: -1, row: 0, wall: 'left', opposite: 'right' },
];

export function getMazeDimensionForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVELS, level));
  // 12 progressive levels: 9x9, 12x12, 15x15, ..., up to 42x42 on Level 12
  return 9 + (clamped - 1) * 3;
}

export function generateMazeLevel(level: number, fogOfWar: boolean): MazeLevel {
  const size = getMazeDimensionForLevel(level);
  const cols = size;
  const rows = size;

  const grid: MazeCell[][] = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({
      col,
      row,
      walls: { top: true, right: true, bottom: true, left: true },
      visitedByGen: false,
      visitedByPlayer: false,
    }))
  );

  // Rotate starting corner each level
  const cornerIndex = (level - 1) % 4;
  const start =
    cornerIndex === 0
      ? { col: 0, row: 0 }
      : cornerIndex === 1
        ? { col: cols - 1, row: 0 }
        : cornerIndex === 2
          ? { col: cols - 1, row: rows - 1 }
          : { col: 0, row: rows - 1 };

  // Randomized Iterative Backtracker with progressive twist & branching difficulty
  const stack: Array<{ col: number; row: number; lastDir?: number }> = [
    { col: start.col, row: start.row },
  ];
  grid[start.row][start.col].visitedByGen = true;
  grid[start.row][start.col].visitedByPlayer = true;

  // Higher levels twist more frequently to minimize easy straightaways
  const twistChance = Math.min(0.92, 0.35 + (level - 1) * 0.08);
  // Occasional random stack jump on higher levels creates denser multi-way junctions
  const branchJumpChance = level >= 3 ? Math.min(0.18, (level - 2) * 0.025) : 0;

  while (stack.length > 0) {
    // Occasionally branch from a recent ancestor to create tricky multi-corridor hubs
    let stackIdx = stack.length - 1;
    if (stack.length > 6 && Math.random() < branchJumpChance) {
      stackIdx = stack.length - 1 - Math.floor(Math.random() * Math.min(5, stack.length - 1));
    }

    const current = stack[stackIdx];
    const unvisited: Array<{ dirIdx: number; opt: NeighborOption }> = [];

    for (let i = 0; i < DIRECTIONS.length; i++) {
      const opt = DIRECTIONS[i];
      const nc = current.col + opt.col;
      const nr = current.row + opt.row;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && !grid[nr][nc].visitedByGen) {
        unvisited.push({ dirIdx: i, opt });
      }
    }

    if (unvisited.length === 0) {
      stack.splice(stackIdx, 1);
      continue;
    }

    let chosen = unvisited[Math.floor(Math.random() * unvisited.length)];
    if (
      current.lastDir !== undefined &&
      unvisited.length > 1 &&
      Math.random() > twistChance
    ) {
      const straight = unvisited.find((u) => u.dirIdx === current.lastDir);
      if (straight) {
        chosen = straight;
      }
    }

    const nextCol = current.col + chosen.opt.col;
    const nextRow = current.row + chosen.opt.row;

    grid[current.row][current.col].walls[chosen.opt.wall] = false;
    grid[nextRow][nextCol].walls[chosen.opt.opposite] = false;
    grid[nextRow][nextCol].visitedByGen = true;

    stack.push({ col: nextCol, row: nextRow, lastDir: chosen.dirIdx });
  }

  // On levels >= 3, add deceptive interior loops (braiding) that scale with level
  if (level >= 3) {
    const extraOpenings = Math.min(Math.floor((cols * rows) * 0.012), level);
    let opened = 0;
    let attempts = 0;
    while (opened < extraOpenings && attempts < extraOpenings * 12) {
      attempts++;
      const r = 1 + Math.floor(Math.random() * (rows - 2));
      const c = 1 + Math.floor(Math.random() * (cols - 2));
      const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const nc = c + dir.col;
      const nr = r + dir.row;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && grid[r][c].walls[dir.wall]) {
        grid[r][c].walls[dir.wall] = false;
        grid[nr][nc].walls[dir.opposite] = false;
        opened++;
      }
    }
  }

  // BFS from start to compute exact shortest path distance to every cell
  const distances = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const queue: Array<{ col: number; row: number }> = [start];
  distances[start.row][start.col] = 0;

  let farthestCell = { col: start.col, row: start.row };
  let maxDist = 0;

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currDist = distances[curr.row][curr.col];

    if (currDist > maxDist) {
      maxDist = currDist;
      farthestCell = { col: curr.col, row: curr.row };
    }

    for (const dir of DIRECTIONS) {
      if (!grid[curr.row][curr.col].walls[dir.wall]) {
        const nc = curr.col + dir.col;
        const nr = curr.row + dir.row;
        if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && distances[nr][nc] === -1) {
          distances[nr][nc] = currDist + 1;
          queue.push({ col: nc, row: nr });
        }
      }
    }
  }

  // Scale orb count up with level & grid area so giant mazes remain rewarding
  const targetOrbCount = Math.min(28, 3 + Math.floor(level * 1.45));
  const deadEndCandidates: Array<{ col: number; row: number; dist: number }> = [];
  const otherCandidates: Array<{ col: number; row: number; dist: number }> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (
        (c === start.col && r === start.row) ||
        (c === farthestCell.col && r === farthestCell.row)
      ) {
        continue;
      }
      const d = distances[r][c];
      if (d < 3) continue;

      const w = grid[r][c].walls;
      const wallCount =
        (w.top ? 1 : 0) + (w.right ? 1 : 0) + (w.bottom ? 1 : 0) + (w.left ? 1 : 0);

      if (wallCount === 3) {
        deadEndCandidates.push({ col: c, row: r, dist: d });
      } else {
        otherCandidates.push({ col: c, row: r, dist: d });
      }
    }
  }

  shuffleInPlace(deadEndCandidates);
  shuffleInPlace(otherCandidates);

  const selectedCells: Array<{ col: number; row: number }> = [];
  const minOrbSpacing = Math.max(3, Math.min(5, Math.floor(size / 6)));
  const isFarEnough = (c: number, r: number) =>
    selectedCells.every((s) => Math.abs(s.col - c) + Math.abs(s.row - r) >= minOrbSpacing);

  for (const cand of deadEndCandidates) {
    if (selectedCells.length >= targetOrbCount) break;
    if (isFarEnough(cand.col, cand.row)) {
      selectedCells.push({ col: cand.col, row: cand.row });
    }
  }

  for (const cand of otherCandidates) {
    if (selectedCells.length >= targetOrbCount) break;
    if (isFarEnough(cand.col, cand.row)) {
      selectedCells.push({ col: cand.col, row: cand.row });
    }
  }

  const orbs: EnergyOrb[] = selectedCells.map((cell, idx) => ({
    id: `orb-${level}-${idx}`,
    col: cell.col,
    row: cell.row,
    collected: false,
    pulseOffset: idx * 0.9,
  }));

  // Tighter countdown budget each level so players must sprint & collect +3s orbs
  const secondsPerOptimalStep = Math.max(0.22, 0.52 - (level - 1) * 0.025);
  const baseBuffer = Math.max(4, 11 - Math.floor((level - 1) * 0.65));
  let initialTimeSeconds = Math.max(
    15,
    Math.round(maxDist * secondsPerOptimalStep + baseBuffer)
  );
  if (fogOfWar) {
    initialTimeSeconds = Math.round(initialTimeSeconds * 1.28);
  }

  return {
    level,
    cols,
    rows,
    grid,
    start,
    exit: farthestCell,
    orbs,
    optimalSteps: maxDist,
    initialTimeSeconds,
  };
}

function shuffleInPlace<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
