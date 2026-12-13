import React, { useState } from 'react';
import { Check, Lock, Sparkles, Trophy } from 'lucide-react';
import {
  CHALLENGES,
  CosmeticsState,
  RUNNER_COLORS,
  TRAIL_ITEMS,
  WALL_THEMES,
  isChallengeCompleted,
} from '../game/cosmetics';
import type { RunnerColorId, TrailStyleId, WallThemeId } from '../game/types';

type ShopTab = 'trails' | 'colors' | 'walls' | 'challenges';

interface ShopModalProps {
  cosmetics: CosmeticsState;
  onBuyOrEquipTrail: (id: TrailStyleId, cost: number) => void;
  onBuyOrEquipColor: (id: RunnerColorId, cost: number) => void;
  onBuyOrEquipWall: (id: WallThemeId, cost: number) => void;
  onClaimChallenge: (challengeId: string, rewardOrbs: number) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  cosmetics,
  onBuyOrEquipTrail,
  onBuyOrEquipColor,
  onBuyOrEquipWall,
  onClaimChallenge,
  onClose,
}) => {
  const [tab, setTab] = useState<ShopTab>('trails');

  const claimableCount = CHALLENGES.filter(
    (c) =>
      cosmetics.stats[c.metric] >= c.target &&
      !cosmetics.claimedChallenges.includes(c.id)
  ).length;

  const getChallengeTitle = (challengeId?: string): string => {
    if (!challengeId) return '';
    return CHALLENGES.find((c) => c.id === challengeId)?.title ?? 'Challenge';
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#060913]/85 p-3 backdrop-blur-md sm:p-4">
      <div className="flex max-h-full w-full max-w-xl flex-col rounded-xl border border-slate-800 bg-[#0D1322]/96 p-5 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Shop &amp; Challenges
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Earn Orbs in Play and Online races to unlock trails, runner colors, and maze
              themes.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="font-mono text-sm font-semibold tabular-nums text-emerald-300">
              {cosmetics.orbBalance} Orbs
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 items-center rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
            >
              Back
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="mt-4 grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-[#060913] p-1">
          <button
            type="button"
            onClick={() => setTab('trails')}
            className={`min-h-10 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'trails'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Trails
          </button>
          <button
            type="button"
            onClick={() => setTab('colors')}
            className={`min-h-10 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'colors'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Colors
          </button>
          <button
            type="button"
            onClick={() => setTab('walls')}
            className={`min-h-10 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'walls'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Walls
          </button>
          <button
            type="button"
            onClick={() => setTab('challenges')}
            className={`min-h-10 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'challenges'
                ? 'bg-slate-800 text-emerald-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {claimableCount > 0 ? `Challenges (${claimableCount})` : 'Challenges'}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {tab === 'trails' &&
            TRAIL_ITEMS.map((item) => {
              const unlocked = cosmetics.unlockedTrails.includes(item.id);
              const equipped = cosmetics.equippedTrail === item.id;
              const challengeMet = isChallengeCompleted(cosmetics, item.requiredChallengeId);
              const canAfford = cosmetics.orbBalance >= item.cost;

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3 ${
                    equipped
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-800 bg-[#060913]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-cyan-300" />
                      <span className="font-display text-sm font-semibold text-white">
                        {item.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{item.description}</p>
                    {!unlocked && item.requiredChallengeId && !challengeMet && (
                      <p className="mt-1 text-[11px] text-amber-300">
                        Requires challenge: {getChallengeTitle(item.requiredChallengeId)}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {equipped ? (
                      <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs font-semibold text-cyan-300">
                        <Check className="h-3.5 w-3.5" />
                        Equipped
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onBuyOrEquipTrail(item.id, 0)}
                        className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-semibold text-slate-100 hover:border-cyan-400"
                      >
                        Equip
                      </button>
                    ) : !challengeMet ? (
                      <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs text-slate-500">
                        <Lock className="h-3.5 w-3.5" />
                        Locked
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyOrEquipTrail(item.id, item.cost)}
                        className="h-10 rounded-lg bg-emerald-400 px-3.5 font-mono text-xs font-bold text-[#04140e] transition-colors hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        Buy · {item.cost}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

          {tab === 'colors' &&
            RUNNER_COLORS.map((item) => {
              const unlocked = cosmetics.unlockedColors.includes(item.id);
              const equipped = cosmetics.equippedColor === item.id;
              const challengeMet = isChallengeCompleted(cosmetics, item.requiredChallengeId);
              const canAfford = cosmetics.orbBalance >= item.cost;

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3 ${
                    equipped
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-800 bg-[#060913]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-7 w-7 shrink-0 rounded-full border border-white/20"
                      style={{
                        backgroundColor: item.hex,
                        boxShadow: `0 0 12px ${item.hex}`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-semibold text-white">
                        {item.name}
                      </div>
                      {!unlocked && item.requiredChallengeId && !challengeMet ? (
                        <p className="mt-0.5 text-[11px] text-amber-300">
                          Requires challenge: {getChallengeTitle(item.requiredChallengeId)}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs text-slate-400">
                          Custom runner glow &amp; trail tint
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {equipped ? (
                      <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs font-semibold text-cyan-300">
                        <Check className="h-3.5 w-3.5" />
                        Equipped
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onBuyOrEquipColor(item.id, 0)}
                        className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-semibold text-slate-100 hover:border-cyan-400"
                      >
                        Equip
                      </button>
                    ) : !challengeMet ? (
                      <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs text-slate-500">
                        <Lock className="h-3.5 w-3.5" />
                        Locked
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyOrEquipColor(item.id, item.cost)}
                        className="h-10 rounded-lg bg-emerald-400 px-3.5 font-mono text-xs font-bold text-[#04140e] transition-colors hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        Buy · {item.cost}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

          {tab === 'walls' &&
            WALL_THEMES.map((item) => {
              const unlocked = cosmetics.unlockedWallThemes.includes(item.id);
              const equipped = cosmetics.equippedWallTheme === item.id;
              const canAfford = cosmetics.orbBalance >= item.cost;

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3 ${
                    equipped
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-800 bg-[#060913]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="h-7 w-7 shrink-0 rounded-md border-2 bg-[#080D1A]"
                      style={{
                        borderColor: item.strokeHex,
                        boxShadow: `0 0 10px ${item.glowHex}`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-semibold text-white">
                        {item.name}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Neon corridor wall &amp; grid palette
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {equipped ? (
                      <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs font-semibold text-cyan-300">
                        <Check className="h-3.5 w-3.5" />
                        Equipped
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onBuyOrEquipWall(item.id, 0)}
                        className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-semibold text-slate-100 hover:border-cyan-400"
                      >
                        Equip
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyOrEquipWall(item.id, item.cost)}
                        className="h-10 rounded-lg bg-emerald-400 px-3.5 font-mono text-xs font-bold text-[#04140e] transition-colors hover:bg-emerald-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        Buy · {item.cost}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

          {tab === 'challenges' &&
            CHALLENGES.map((ch) => {
              const current = cosmetics.stats[ch.metric];
              const pct = Math.min(100, Math.round((current / ch.target) * 100));
              const completed = current >= ch.target;
              const claimed = cosmetics.claimedChallenges.includes(ch.id);

              return (
                <div
                  key={ch.id}
                  className="rounded-lg border border-slate-800 bg-[#060913] px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Trophy
                          className={`h-4 w-4 shrink-0 ${
                            completed ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        />
                        <span className="font-display text-sm font-semibold text-white">
                          {ch.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">{ch.description}</p>
                    </div>

                    <div className="shrink-0">
                      {claimed ? (
                        <span className="inline-flex h-10 items-center gap-1.5 px-3 text-xs font-semibold text-emerald-300">
                          <Check className="h-3.5 w-3.5" />
                          Claimed
                        </span>
                      ) : completed ? (
                        <button
                          type="button"
                          onClick={() => onClaimChallenge(ch.id, ch.rewardOrbs)}
                          className="h-10 rounded-lg bg-amber-400 px-3.5 font-mono text-xs font-bold text-[#140e02] transition-colors hover:bg-amber-300"
                        >
                          Claim +{ch.rewardOrbs} Orbs
                        </button>
                      ) : (
                        <span className="inline-flex h-10 items-center px-2 font-mono text-xs tabular-nums text-slate-400">
                          +{ch.rewardOrbs} Orbs
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          completed ? 'bg-emerald-400' : 'bg-cyan-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {Math.min(current, ch.target)}/{ch.target}
                    </span>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
