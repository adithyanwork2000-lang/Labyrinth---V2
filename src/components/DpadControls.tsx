import React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { Direction } from '../game/types';

interface DpadControlsProps {
  activeDirection: Direction | null;
  onDirectionChange: (dir: Direction | null) => void;
}

export const DpadControls: React.FC<DpadControlsProps> = ({
  activeDirection,
  onDirectionChange,
}) => {
  const bindButton = (dir: Direction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      onDirectionChange(dir);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onDirectionChange(null);
    },
    onPointerCancel: () => onDirectionChange(null),
    onLostPointerCapture: () => onDirectionChange(null),
  });

  const btnClass = (dir: Direction) =>
    `flex h-12 w-12 sm:h-13 sm:w-13 items-center justify-center rounded-xl border transition-colors select-none touch-none focus-visible:outline-2 focus-visible:outline-cyan-400 ${
      activeDirection === dir
        ? 'border-cyan-400 bg-cyan-500/25 text-cyan-200'
        : 'border-slate-700/80 bg-slate-900/90 text-slate-300 active:border-cyan-400 active:bg-cyan-500/20'
    }`;

  return (
    <div
      className="grid grid-cols-3 grid-rows-3 gap-1.5 sm:gap-2 select-none touch-none"
      role="group"
      aria-label="Directional pad"
    >
      <div />
      <button
        type="button"
        aria-label="Move up"
        className={btnClass('up')}
        {...bindButton('up')}
      >
        <ChevronUp className="h-6 w-6" />
      </button>
      <div />

      <button
        type="button"
        aria-label="Move left"
        className={btnClass('left')}
        {...bindButton('left')}
      >
        <ChevronLeft className="h-6 w-6" />
      </button>
      <div className="flex h-12 w-12 sm:h-13 sm:w-13 items-center justify-center rounded-xl border border-slate-800/80 bg-slate-950/60">
        <div className="h-2 w-2 rounded-full bg-cyan-400/50" />
      </div>
      <button
        type="button"
        aria-label="Move right"
        className={btnClass('right')}
        {...bindButton('right')}
      >
        <ChevronRight className="h-6 w-6" />
      </button>

      <div />
      <button
        type="button"
        aria-label="Move down"
        className={btnClass('down')}
        {...bindButton('down')}
      >
        <ChevronDown className="h-6 w-6" />
      </button>
      <div />
    </div>
  );
};
