import { MazeLevel } from './types';

export const PLAYER_RADIUS = 0.27;

export interface StepMovementResult {
  x: number;
  y: number;
  bumpedWall: boolean;
}

function vertexHasWall(maze: MazeLevel, vx: number, vy: number): boolean {
  const { cols, rows, grid } = maze;
  // Boundary vertices always belong to outer perimeter walls
  if (vx <= 0 || vx >= cols || vy <= 0 || vy >= rows) {
    return true;
  }
  // Interior vertex (vx, vy) touches 4 cells:
  // top-left: (vx-1, vy-1) bottom/right
  // top-right: (vx, vy-1) bottom/left
  // bottom-left: (vx-1, vy) top/right
  // bottom-right: (vx, vy) top/left
  const tl = grid[vy - 1]?.[vx - 1];
  const tr = grid[vy - 1]?.[vx];
  const bl = grid[vy]?.[vx - 1];
  const br = grid[vy]?.[vx];

  return Boolean(
    tl?.walls.right ||
      tl?.walls.bottom ||
      tr?.walls.left ||
      tr?.walls.bottom ||
      bl?.walls.right ||
      bl?.walls.top ||
      br?.walls.left ||
      br?.walls.top
  );
}

export function stepPlayerMovement(
  maze: MazeLevel,
  posX: number,
  posY: number,
  inputX: number,
  inputY: number,
  dt: number
): StepMovementResult {
  const clampedDt = Math.min(dt, 0.05);
  if (inputX === 0 && inputY === 0) {
    return { x: posX, y: posY, bumpedWall: false };
  }

  // Normalize diagonal input
  const mag = Math.hypot(inputX, inputY);
  let dx = inputX / mag;
  let dy = inputY / mag;

  // Scale speed smoothly on larger mazes so huge labyrinths stay snappy
  const baseSpeed = 5.5 + Math.min(2.3, (maze.level - 1) * 0.14);

  // Sub-step to guarantee zero wall tunneling
  const maxStep = 0.14;
  const totalDist = baseSpeed * clampedDt;
  const subSteps = Math.max(1, Math.ceil(totalDist / maxStep));
  const stepDist = totalDist / subSteps;

  let x = posX;
  let y = posY;
  let bumpedWall = false;

  for (let s = 0; s < subSteps; s++) {
    const col = Math.max(0, Math.min(maze.cols - 1, Math.floor(x)));
    const row = Math.max(0, Math.min(maze.rows - 1, Math.floor(y)));
    const cell = maze.grid[row][col];

    // Corridor corner-assist: gently center player when steering into an open perpendicular lane
    let assistX = 0;
    let assistY = 0;
    const centerX = col + 0.5;
    const centerY = row + 0.5;

    if (Math.abs(dx) > 0.5 && Math.abs(dy) < 0.25) {
      const targetDirOpen = dx > 0 ? !cell.walls.right : !cell.walls.left;
      const offset = centerY - y;
      if (targetDirOpen && Math.abs(offset) > 0.01 && Math.abs(offset) < 0.42) {
        assistY = Math.sign(offset) * Math.min(Math.abs(offset), stepDist * 0.9);
      }
    } else if (Math.abs(dy) > 0.5 && Math.abs(dx) < 0.25) {
      const targetDirOpen = dy > 0 ? !cell.walls.bottom : !cell.walls.top;
      const offset = centerX - x;
      if (targetDirOpen && Math.abs(offset) > 0.01 && Math.abs(offset) < 0.42) {
        assistX = Math.sign(offset) * Math.min(Math.abs(offset), stepDist * 0.9);
      }
    }

    const prevX = x;
    const prevY = y;
    x += dx * stepDist + assistX;
    y += dy * stepDist + assistY;

    // Resolve cell walls for current cell and immediate neighbors overlapped by radius
    const cCol = Math.max(0, Math.min(maze.cols - 1, Math.floor(x)));
    const cRow = Math.max(0, Math.min(maze.rows - 1, Math.floor(y)));
    const activeCell = maze.grid[cRow][cCol];

    if (activeCell.walls.left && x < cCol + PLAYER_RADIUS) {
      x = cCol + PLAYER_RADIUS;
      if (dx < -0.1) bumpedWall = true;
    }
    if (activeCell.walls.right && x > cCol + 1 - PLAYER_RADIUS) {
      x = cCol + 1 - PLAYER_RADIUS;
      if (dx > 0.1) bumpedWall = true;
    }
    if (activeCell.walls.top && y < cRow + PLAYER_RADIUS) {
      y = cRow + PLAYER_RADIUS;
      if (dy < -0.1) bumpedWall = true;
    }
    if (activeCell.walls.bottom && y > cRow + 1 - PLAYER_RADIUS) {
      y = cRow + 1 - PLAYER_RADIUS;
      if (dy > 0.1) bumpedWall = true;
    }

    // Circle-to-vertex corner post collision for smooth sliding around 90-deg turns
    const corners: Array<[number, number]> = [
      [cCol, cRow],
      [cCol + 1, cRow],
      [cCol, cRow + 1],
      [cCol + 1, cRow + 1],
    ];

    for (const [vx, vy] of corners) {
      if (!vertexHasWall(maze, vx, vy)) continue;
      const diffX = x - vx;
      const diffY = y - vy;
      const dist = Math.hypot(diffX, diffY);
      if (dist > 0.0001 && dist < PLAYER_RADIUS) {
        const push = PLAYER_RADIUS - dist;
        x += (diffX / dist) * push;
        y += (diffY / dist) * push;
      }
    }

    // Clamp to outer maze bounds as safety invariant
    x = Math.max(PLAYER_RADIUS, Math.min(maze.cols - PLAYER_RADIUS, x));
    y = Math.max(PLAYER_RADIUS, Math.min(maze.rows - PLAYER_RADIUS, y));

    if (Math.hypot(x - prevX, y - prevY) < stepDist * 0.05 && (dx !== 0 || dy !== 0)) {
      bumpedWall = true;
    }
  }

  return { x, y, bumpedWall };
}
