import type {
  FloatingText,
  MazeLevel,
  Particle,
  RoomPlayerInfo,
  TrailPoint,
  TrailStyleId,
} from './types';

export interface RenderState {
  maze: MazeLevel;
  playerX: number;
  playerY: number;
  facingAngle: number;
  trail: TrailPoint[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  fogOfWar: boolean;
  timeRemaining: number;
  nowMs: number;
  remotePlayers?: RoomPlayerInfo[];
  trailStyle?: TrailStyleId;
  runnerColor?: string;
  runnerCoreColor?: string;
  wallStrokeColor?: string;
  wallGlowColor?: string;
  wallCoreColor?: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return `rgba(34, 211, 238, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(34, 211, 238, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

let fogOffscreenCanvas: HTMLCanvasElement | null = null;

export function renderMazeFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
): void {
  const { maze, playerX, playerY, trail, particles, floatingTexts, fogOfWar, nowMs } =
    state;
  const timeSec = nowMs * 0.001;
  const trailStyle: TrailStyleId = state.trailStyle ?? 'classic';
  const runnerColor = state.runnerColor ?? '#22D3EE';
  const runnerCoreColor = state.runnerCoreColor ?? '#ECFEFF';
  const wallStrokeColor = state.wallStrokeColor ?? '#22D3EE';
  const wallGlowColor = state.wallGlowColor ?? '#06B6D4';
  const wallCoreColor = state.wallCoreColor ?? 'rgba(207, 250, 254, 0.72)';

  // Clear background
  ctx.fillStyle = '#060913';
  ctx.fillRect(0, 0, width, height);

  const padding = Math.max(10, Math.round(Math.min(width, height) * 0.03));
  const availW = Math.max(120, width - padding * 2);
  const availH = Math.max(120, height - padding * 2);

  // Determine fit cell size vs comfortable minimum cell size for giant mazes
  const fitCellSize = Math.floor(Math.min(availW / maze.cols, availH / maze.rows));
  const minReadableCellSize = Math.max(24, Math.min(32, Math.floor(Math.min(availW, availH) / 14)));
  const isScrollingCamera = fitCellSize < minReadableCellSize;
  const cellSize = isScrollingCamera ? minReadableCellSize : fitCellSize;

  const mazeW = cellSize * maze.cols;
  const mazeH = cellSize * maze.rows;

  // Compute camera offset in world pixels
  let offsetX: number;
  let offsetY: number;

  if (mazeW <= availW) {
    offsetX = Math.floor((width - mazeW) * 0.5);
  } else {
    const targetCamX = playerX * cellSize - width * 0.5;
    const minCamX = -padding;
    const maxCamX = mazeW - width + padding;
    const camX = Math.max(minCamX, Math.min(maxCamX, targetCamX));
    offsetX = -Math.round(camX);
  }

  if (mazeH <= availH) {
    offsetY = Math.floor((height - mazeH) * 0.5);
  } else {
    const targetCamY = playerY * cellSize - height * 0.5;
    const minCamY = -padding;
    const maxCamY = mazeH - height + padding;
    const camY = Math.max(minCamY, Math.min(maxCamY, targetCamY));
    offsetY = -Math.round(camY);
  }

  // Visible cell bounds for fast culling even on 42x42 mazes
  const minVisCol = Math.max(0, Math.floor(-offsetX / cellSize) - 1);
  const maxVisCol = Math.min(maze.cols - 1, Math.ceil((width - offsetX) / cellSize) + 1);
  const minVisRow = Math.max(0, Math.floor(-offsetY / cellSize) - 1);
  const maxVisRow = Math.min(maze.rows - 1, Math.ceil((height - offsetY) / cellSize) + 1);

  ctx.save();
  ctx.translate(offsetX, offsetY);

  // Arena floor fill
  ctx.fillStyle = '#080D1A';
  ctx.fillRect(0, 0, mazeW, mazeH);

  // Subtle floor grid (culled to visible region)
  ctx.strokeStyle = hexToRgba(wallStrokeColor, 0.045);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = Math.max(1, minVisCol); c <= maxVisCol; c++) {
    const gx = c * cellSize + 0.5;
    ctx.moveTo(gx, minVisRow * cellSize);
    ctx.lineTo(gx, (maxVisRow + 1) * cellSize);
  }
  for (let r = Math.max(1, minVisRow); r <= maxVisRow; r++) {
    const gy = r * cellSize + 0.5;
    ctx.moveTo(minVisCol * cellSize, gy);
    ctx.lineTo((maxVisCol + 1) * cellSize, gy);
  }
  ctx.stroke();

  // Subtle breadcrumb highlight for explored cells (culled)
  ctx.fillStyle = hexToRgba(wallStrokeColor, 0.045);
  for (let r = minVisRow; r <= maxVisRow; r++) {
    for (let c = minVisCol; c <= maxVisCol; c++) {
      if (maze.grid[r][c].visitedByPlayer) {
        ctx.fillRect(c * cellSize + 1, r * cellSize + 1, cellSize - 2, cellSize - 2);
      }
    }
  }

  // Start cell subtle anchor marker
  if (
    maze.start.col >= minVisCol &&
    maze.start.col <= maxVisCol &&
    maze.start.row >= minVisRow &&
    maze.start.row <= maxVisRow
  ) {
    const startCx = (maze.start.col + 0.5) * cellSize;
    const startCy = (maze.start.row + 0.5) * cellSize;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = Math.max(1.5, cellSize * 0.06);
    ctx.beginPath();
    ctx.arc(startCx, startCy, cellSize * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Glowing Exit Portal (if visible)
  if (
    maze.exit.col >= minVisCol - 1 &&
    maze.exit.col <= maxVisCol + 1 &&
    maze.exit.row >= minVisRow - 1 &&
    maze.exit.row <= maxVisRow + 1
  ) {
    const exitCx = (maze.exit.col + 0.5) * cellSize;
    const exitCy = (maze.exit.row + 0.5) * cellSize;
    const portalBaseR = cellSize * 0.34;
    const pulse = 1 + Math.sin(timeSec * 4.2) * 0.08;

    const portalGrad = ctx.createRadialGradient(
      exitCx,
      exitCy,
      portalBaseR * 0.1,
      exitCx,
      exitCy,
      portalBaseR * 1.45
    );
    portalGrad.addColorStop(0, 'rgba(244, 114, 182, 0.85)');
    portalGrad.addColorStop(0.5, 'rgba(168, 85, 247, 0.35)');
    portalGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = portalGrad;
    ctx.beginPath();
    ctx.arc(exitCx, exitCy, portalBaseR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(exitCx, exitCy);
    ctx.rotate(timeSec * 2.1);
    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = Math.max(1.8, cellSize * 0.075);
    ctx.setLineDash([cellSize * 0.18, cellSize * 0.12]);
    ctx.beginPath();
    ctx.arc(0, 0, portalBaseR * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(-timeSec * 3.8);
    const innerR = portalBaseR * 0.48;
    ctx.strokeStyle = '#FDE68A';
    ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
    ctx.lineWidth = Math.max(1.4, cellSize * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, -innerR);
    ctx.lineTo(innerR, 0);
    ctx.lineTo(0, innerR);
    ctx.lineTo(-innerR, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Collectible Energy Orbs (+3s), culled to visible bounds
  for (const orb of maze.orbs) {
    if (orb.collected) continue;
    if (
      orb.col < minVisCol ||
      orb.col > maxVisCol ||
      orb.row < minVisRow ||
      orb.row > maxVisRow
    ) {
      continue;
    }

    const ox = (orb.col + 0.5) * cellSize;
    const oy = (orb.row + 0.5) * cellSize;
    const orbPulse = 1 + Math.sin(timeSec * 5 + orb.pulseOffset) * 0.12;
    const orbR = Math.max(3.5, cellSize * 0.17) * orbPulse;

    const orbGlow = ctx.createRadialGradient(ox, oy, 0, ox, oy, orbR * 2.4);
    orbGlow.addColorStop(0, 'rgba(52, 211, 153, 0.7)');
    orbGlow.addColorStop(0.55, 'rgba(16, 185, 129, 0.22)');
    orbGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(110, 231, 183, 0.75)';
    ctx.lineWidth = Math.max(1.2, cellSize * 0.04);
    ctx.beginPath();
    ctx.arc(ox, oy, orbR * 1.32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.arc(ox, oy, orbR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ECFDF5';
    ctx.beginPath();
    ctx.arc(ox - orbR * 0.25, oy - orbR * 0.25, orbR * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Batched Neon Maze Walls (culled to visible region for locked 60fps at any grid size)
  ctx.beginPath();
  for (let r = minVisRow; r <= maxVisRow; r++) {
    for (let c = minVisCol; c <= maxVisCol; c++) {
      const cell = maze.grid[r][c];
      const x1 = c * cellSize;
      const y1 = r * cellSize;
      const x2 = x1 + cellSize;
      const y2 = y1 + cellSize;

      if (cell.walls.top) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y1);
      }
      if (cell.walls.left) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1, y2);
      }
      if (c === maze.cols - 1 && cell.walls.right) {
        ctx.moveTo(x2, y1);
        ctx.lineTo(x2, y2);
      }
      if (r === maze.rows - 1 && cell.walls.bottom) {
        ctx.moveTo(x1, y2);
        ctx.lineTo(x2, y2);
      }
    }
  }

  const wallWidth = Math.max(2, Math.min(4.2, cellSize * 0.1));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.save();
  ctx.shadowColor = wallGlowColor;
  ctx.shadowBlur = Math.max(6, cellSize * 0.28);
  ctx.strokeStyle = wallStrokeColor;
  ctx.lineWidth = wallWidth;
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = wallCoreColor;
  ctx.lineWidth = Math.max(1, wallWidth * 0.36);
  ctx.stroke();

  // Player motion trail (styled by equipped TrailStyleId)
  if (trail.length > 0) {
    if (trailStyle === 'rings') {
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const ageRatio = 1 - (i + 1) / trail.length;
        const ringR = Math.max(2.5, cellSize * (0.12 + ageRatio * 0.17));
        ctx.strokeStyle = hexToRgba(runnerColor, pt.alpha * 0.6);
        ctx.lineWidth = Math.max(1.2, cellSize * 0.045);
        ctx.beginPath();
        ctx.arc(pt.x * cellSize, pt.y * cellSize, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (trailStyle === 'embers') {
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const tRatio = (i + 1) / trail.length;
        const driftX = Math.sin(timeSec * 8 + i * 1.9) * cellSize * 0.08 * (1 - tRatio);
        const driftY = Math.cos(timeSec * 7 + i * 2.3) * cellSize * 0.08 * (1 - tRatio);
        const cx = pt.x * cellSize + driftX;
        const cy = pt.y * cellSize + driftY;
        const r = Math.max(2, cellSize * 0.14 * tRatio);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(timeSec * 3 + i * 0.6);
        ctx.fillStyle = i % 2 === 0 ? hexToRgba(runnerColor, pt.alpha * 0.72) : hexToRgba(runnerCoreColor, pt.alpha * 0.65);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.75, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.75, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (trailStyle === 'helix') {
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const prev = i > 0 ? trail[i - 1] : pt;
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const tRatio = (i + 1) / trail.length;
        const wave = Math.sin(timeSec * 10 + i * 0.7) * cellSize * 0.13;
        const cx = pt.x * cellSize;
        const cy = pt.y * cellSize;
        const dotR = Math.max(1.8, cellSize * 0.11 * tRatio);

        ctx.fillStyle = hexToRgba(runnerColor, pt.alpha * 0.6);
        ctx.beginPath();
        ctx.arc(cx + nx * wave, cy + ny * wave, dotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hexToRgba(runnerCoreColor, pt.alpha * 0.5);
        ctx.beginPath();
        ctx.arc(cx - nx * wave, cy - ny * wave, dotR * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (trailStyle === 'prismatic') {
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const tRatio = (i + 1) / trail.length;
        const hue = (nowMs * 0.18 + i * 26) % 360;
        ctx.fillStyle = `hsla(${hue}, 94%, 64%, ${pt.alpha * 0.58})`;
        ctx.beginPath();
        ctx.arc(
          pt.x * cellSize,
          pt.y * cellSize,
          Math.max(2.2, cellSize * 0.2 * tRatio),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    } else {
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const tRatio = (i + 1) / trail.length;
        ctx.fillStyle = hexToRgba(runnerColor, pt.alpha * 0.35);
        ctx.beginPath();
        ctx.arc(
          pt.x * cellSize,
          pt.y * cellSize,
          Math.max(2, cellSize * 0.18 * tRatio),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  }

  // Remote Multiplayer Runners (drawn beneath local player, occluded by Fog of War if active)
  if (state.remotePlayers && state.remotePlayers.length > 0) {
    const rRadius = Math.max(4, cellSize * 0.23);
    for (const rp of state.remotePlayers) {
      const rx = rp.x * cellSize;
      const ry = rp.y * cellSize;

      ctx.save();
      ctx.globalAlpha = rp.finishedRank !== null ? 0.45 : 0.92;
      ctx.shadowColor = rp.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = rp.color;
      ctx.beginPath();
      ctx.arc(rx, ry, rRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#060913';
      ctx.beginPath();
      ctx.arc(
        rx + Math.cos(rp.facingAngle) * rRadius * 0.65,
        ry + Math.sin(rp.facingAngle) * rRadius * 0.65,
        Math.max(1.3, rRadius * 0.22),
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Runner name tag
      ctx.save();
      ctx.font = `600 ${Math.max(10, Math.min(12, Math.round(cellSize * 0.36)))}px "DM Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(6, 9, 19, 0.78)';
      const tagW = ctx.measureText(rp.name).width + 8;
      ctx.fillRect(rx - tagW * 0.5, ry - rRadius - 17, tagW, 14);
      ctx.fillStyle = rp.color;
      ctx.fillText(rp.name, rx, ry - rRadius - 4);
      ctx.restore();
    }
  }

  // Player Avatar
  const px = playerX * cellSize;
  const py = playerY * cellSize;
  const pRadius = Math.max(4, cellSize * 0.25);

  const playerHalo = ctx.createRadialGradient(px, py, 0, px, py, pRadius * 2.5);
  playerHalo.addColorStop(0, hexToRgba(runnerColor, 0.65));
  playerHalo.addColorStop(0.55, hexToRgba(runnerColor, 0.2));
  playerHalo.addColorStop(1, hexToRgba(runnerColor, 0));
  ctx.fillStyle = playerHalo;
  ctx.beginPath();
  ctx.arc(px, py, pRadius * 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = runnerColor;
  ctx.shadowBlur = 10;
  ctx.fillStyle = runnerColor;
  ctx.beginPath();
  ctx.arc(px, py, pRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = runnerCoreColor;
  ctx.beginPath();
  ctx.arc(px, py, pRadius * 0.56, 0, Math.PI * 2);
  ctx.fill();

  const pipX = px + Math.cos(state.facingAngle) * pRadius * 0.72;
  const pipY = py + Math.sin(state.facingAngle) * pRadius * 0.72;
  ctx.fillStyle = '#083344';
  ctx.beginPath();
  ctx.arc(pipX, pipY, Math.max(1.4, pRadius * 0.22), 0, Math.PI * 2);
  ctx.fill();

  // Particles
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * cellSize, p.y * cellSize, p.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating +3s texts
  for (const ft of floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.max(12, Math.round(cellSize * 0.42))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x * cellSize, ft.y * cellSize);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // Fog of War overlay: rendered in viewport space around the player's screen position
  // Vision radius subtly narrows at higher levels to keep escalating tension
  if (fogOfWar) {
    if (!fogOffscreenCanvas) {
      fogOffscreenCanvas = document.createElement('canvas');
    }
    const targetW = Math.max(1, Math.ceil(width));
    const targetH = Math.max(1, Math.ceil(height));
    if (fogOffscreenCanvas.width !== targetW || fogOffscreenCanvas.height !== targetH) {
      fogOffscreenCanvas.width = targetW;
      fogOffscreenCanvas.height = targetH;
    }

    const fctx = fogOffscreenCanvas.getContext('2d');
    if (fctx) {
      fctx.clearRect(0, 0, targetW, targetH);
      fctx.fillStyle = 'rgba(3, 6, 13, 0.985)';
      fctx.fillRect(0, 0, targetW, targetH);

      // Corridor-sized light radius: ~1.28 cells on Level 1 down to ~1.02 cells on Level 12
      const baseVision = Math.max(1.02, 1.28 - (maze.level - 1) * 0.024);
      const visionCells = baseVision + Math.sin(timeSec * 2.4) * 0.025;
      const visionPx = visionCells * cellSize;
      const screenPx = offsetX + px;
      const screenPy = offsetY + py;

      fctx.globalCompositeOperation = 'destination-out';
      const cutGrad = fctx.createRadialGradient(
        screenPx,
        screenPy,
        visionPx * 0.18,
        screenPx,
        screenPy,
        visionPx
      );
      cutGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      cutGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.92)');
      cutGrad.addColorStop(0.76, 'rgba(0, 0, 0, 0.35)');
      cutGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fctx.fillStyle = cutGrad;
      fctx.beginPath();
      fctx.arc(screenPx, screenPy, visionPx, 0, Math.PI * 2);
      fctx.fill();
      fctx.globalCompositeOperation = 'source-over';

      ctx.drawImage(fogOffscreenCanvas, 0, 0);
    }
  } else if (isScrollingCamera) {
    // Compact radar minimap for massive scrolling mazes in Standard Vision
    const mapSize = Math.max(76, Math.min(116, Math.floor(Math.min(width, height) * 0.22)));
    const mx = width - mapSize - 14;
    const my = 14;
    const mCell = mapSize / maze.cols;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 9, 19, 0.85)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx, my, mapSize, mapSize, 8);
    ctx.fill();
    ctx.stroke();

    // Visited path cells on minimap
    ctx.fillStyle = 'rgba(34, 211, 238, 0.26)';
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        if (maze.grid[r][c].visitedByPlayer) {
          ctx.fillRect(
            mx + c * mCell,
            my + r * mCell,
            Math.max(1.2, mCell),
            Math.max(1.2, mCell)
          );
        }
      }
    }

    // Remaining orbs on minimap
    ctx.fillStyle = 'rgba(52, 211, 153, 0.85)';
    for (const orb of maze.orbs) {
      if (orb.collected) continue;
      ctx.beginPath();
      ctx.arc(
        mx + (orb.col + 0.5) * mCell,
        my + (orb.row + 0.5) * mCell,
        Math.max(1.5, mCell * 0.4),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Exit portal beacon on minimap
    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.arc(
      mx + (maze.exit.col + 0.5) * mCell,
      my + (maze.exit.row + 0.5) * mCell,
      Math.max(2.6, mCell * 0.6),
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Remote players on minimap
    if (state.remotePlayers) {
      for (const rp of state.remotePlayers) {
        ctx.fillStyle = rp.color;
        ctx.beginPath();
        ctx.arc(
          mx + rp.x * mCell,
          my + rp.y * mCell,
          Math.max(2, mCell * 0.48),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    // Player dot on minimap
    ctx.fillStyle = '#ECFEFF';
    ctx.beginPath();
    ctx.arc(
      mx + playerX * mCell,
      my + playerY * mCell,
      Math.max(2.4, mCell * 0.55),
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.restore();
  }
}
