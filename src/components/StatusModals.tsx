import React from 'react';
import { Globe, Usb } from 'lucide-react';
import type {
  GameState,
  MissionMode,
  RunSummary,
  WorldId,
} from '../game/types';

interface StatusModalsProps {
  gameState: GameState;
  missionMode: MissionMode;
  worldId: WorldId;
  runSummary: RunSummary | null;
  onSelectWorld: (worldId: WorldId) => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onOpenController: () => void;
}

const WORLDS: Array<{ id: WorldId; label: string }> = [
  { id: 'earth', label: 'Earth' },
  { id: 'alien', label: 'Alien Planet' },
  { id: 'space', label: 'Outer Space' },
];

export const StatusModals: React.FC<StatusModalsProps> = ({
  gameState,
  missionMode,
  worldId,
  runSummary,
  onSelectWorld,
  onResume,
  onRestart,
  onMainMenu,
  onOpenController,
}) => {
  if (gameState !== 'paused' && gameState !== 'gameover') {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      {gameState === 'paused' ? (
        <div className="w-full max-w-md bg-[#0d1624] border border-slate-600/45 p-7 shadow-2xl text-slate-100">
          <p className="text-xs font-mono-hud uppercase tracking-widest text-amber-300">
            Mission Suspended · {missionMode === 'combat' ? 'Combat' : 'Free Flight'}
          </p>
          <h2
            id="status-modal-title"
            className="font-display text-3xl font-bold uppercase tracking-tight mt-1 mb-4"
          >
            Mission Paused
          </h2>

          <div className="mb-5">
            <div className="text-[11px] font-mono-hud uppercase text-slate-400 mb-1.5 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              <span>Environment / World</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-900/90 p-1 border border-slate-700/60">
              {WORLDS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWorld(w.id);
                  }}
                  className={`py-1.5 text-xs font-mono-hud cursor-pointer transition-colors ${
                    worldId === w.id
                      ? 'bg-sky-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold uppercase tracking-wide cursor-pointer"
            >
              Resume Mission
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenController();
              }}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Usb className="w-4 h-4 text-sky-400" />
              <span>Touchpad Sensitivity &amp; ESP32 Setup</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm cursor-pointer"
            >
              Restart Mission
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onMainMenu();
              }}
              className="w-full py-2.5 bg-transparent hover:bg-slate-800/70 border border-slate-700 text-slate-300 font-medium text-sm cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-md bg-[#0d1624] border border-red-500/45 p-7 shadow-2xl text-slate-100">
          <p className="text-xs font-mono-hud uppercase tracking-widest text-red-400">
            Aircraft Lost
          </p>
          <h2
            id="status-modal-title"
            className="font-display text-3xl font-bold uppercase tracking-tight mt-1 mb-5"
          >
            Mission Debrief
          </h2>

          {runSummary && (
            <div className="grid grid-cols-2 gap-3 mb-6 font-mono-hud">
              <div className="bg-slate-900/80 border border-slate-700/60 p-3">
                <div className="text-[11px] text-slate-400 uppercase">Score</div>
                <div className="text-2xl font-bold text-amber-400 mt-0.5">
                  {runSummary.score}
                </div>
                <div className="text-[11px] text-slate-400">
                  Best: {runSummary.bestScore}
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-700/60 p-3">
                <div className="text-[11px] text-slate-400 uppercase">
                  Enemies Down
                </div>
                <div className="text-2xl font-bold text-white mt-0.5">
                  {runSummary.enemiesDestroyed}
                </div>
                <div className="text-[11px] text-slate-400 capitalize">
                  Tier: {runSummary.difficulty} · {runSummary.worldId}
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-700/60 p-3">
                <div className="text-[11px] text-slate-400 uppercase">
                  Accuracy
                </div>
                <div className="text-xl font-bold text-emerald-300 mt-0.5">
                  {runSummary.accuracyPct}%
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-700/60 p-3">
                <div className="text-[11px] text-slate-400 uppercase">
                  Flight Time
                </div>
                <div className="text-xl font-bold text-sky-300 mt-0.5">
                  {runSummary.elapsedSec}s
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold uppercase tracking-wide cursor-pointer"
            >
              Restart Mission
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onMainMenu();
              }}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
