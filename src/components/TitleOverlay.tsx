import React from 'react';
import {
  Compass,
  Globe,
  MousePointer2,
  ShieldAlert,
  SlidersHorizontal,
  Usb,
} from 'lucide-react';
import {
  esp32Controller,
  type SerialControllerState,
} from '../game/serialController';
import type { MissionMode, WorldId } from '../game/types';

interface TitleOverlayProps {
  bestScore: number;
  serialState: SerialControllerState;
  missionMode: MissionMode;
  worldId: WorldId;
  onSelectMissionMode: (mode: MissionMode) => void;
  onSelectWorld: (worldId: WorldId) => void;
  onStart: () => void;
  onOpenController: () => void;
}

const WORLDS: Array<{ id: WorldId; label: string }> = [
  { id: 'earth', label: 'Earth' },
  { id: 'alien', label: 'Alien Planet' },
  { id: 'space', label: 'Outer Space' },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  serialState,
  missionMode,
  worldId,
  onSelectMissionMode,
  onSelectWorld,
  onStart,
  onOpenController,
}) => {
  const isConnected = serialState.status === 'connected';
  const isEsp32Active = serialState.controlMode === 'esp32' && isConnected;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-7 md:p-10 bg-[radial-gradient(ellipse_at_top_left,rgba(7,13,22,0.8)_0%,rgba(7,13,22,0.38)_44%,transparent_76%)]">
      {/* Top-left lockup over sky negative space */}
      <div className="max-w-xl pointer-events-auto">
        <div className="flex items-center gap-3 mb-3">
          <svg
            viewBox="0 0 48 48"
            className="w-11 h-11 shrink-0"
            aria-hidden="true"
          >
            <polygon
              points="24,3 44,14 44,34 24,45 4,34 4,14"
              fill="rgba(10, 17, 28, 0.85)"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            <polygon
              points="24,10 30,27 38,31 38,34 26,31 24,38 22,31 10,34 10,31 18,27"
              fill="#f59e0b"
            />
          </svg>
          <div>
            <p className="text-xs font-mono-hud tracking-[0.22em] text-sky-300 uppercase hud-text-shadow">
              3D Sci-Fi Fighter Combat · Land, Walk &amp; Refuel
            </p>
            <h1 className="font-display text-4xl md:text-6xl font-bold tracking-tight text-white hud-text-shadow leading-none mt-1">
              MOTION STRIKE
            </h1>
          </div>
        </div>

        <p className="text-sm md:text-base text-slate-100 max-w-md leading-relaxed hud-text-shadow mb-4">
          Battle progressive alien squadrons across Earth, Alien Planet Xylar,
          and Outer Space—or touch down on runways and skyports to walk, shop,
          repair, and refuel.
        </p>

        {/* World, Flight Mode & Control Mode Selectors */}
        <div className="flex flex-col gap-2.5 mb-4">
          {/* Playable World Selector */}
          <div
            className="inline-flex self-start items-center bg-[rgba(10,17,28,0.9)] border border-slate-400/30 p-1"
            role="group"
            aria-label="Select environment"
          >
            <span className="px-2.5 text-[11px] font-mono-hud text-sky-300 flex items-center gap-1 uppercase">
              <Globe className="w-3.5 h-3.5" />
              <span>World</span>
            </span>
            {WORLDS.map((w) => (
              <button
                key={w.id}
                type="button"
                data-testid={`world-${w.id}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectWorld(w.id);
                }}
                className={`px-3 py-1.5 text-xs font-mono-hud transition-colors cursor-pointer whitespace-nowrap ${
                  worldId === w.id
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex items-center bg-[rgba(10,17,28,0.9)] border border-slate-400/30 p-1"
              role="group"
              aria-label="Flight mission mode"
            >
              <button
                type="button"
                data-testid="mission-combat"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectMissionMode('combat');
                }}
                className={`px-3 py-1.5 text-xs font-mono-hud flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  missionMode === 'combat'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Combat Mission</span>
              </button>
              <button
                type="button"
                data-testid="mission-freeflight"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectMissionMode('freeflight');
                }}
                className={`px-3 py-1.5 text-xs font-mono-hud flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  missionMode === 'freeflight'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Free Flight</span>
              </button>
            </div>

            {missionMode === 'combat' && (
              <span className="bg-[rgba(10,17,28,0.9)] border border-emerald-400/35 px-3 py-2 text-[11px] font-mono-hud text-emerald-300">
                0–10 Beginner → 11–20 Medium → 21+ Hard
              </span>
            )}
          </div>

          {/* Control Mode Selector */}
          <div
            className="inline-flex self-start items-center bg-[rgba(10,17,28,0.9)] border border-slate-400/30 p-1"
            role="group"
            aria-label="Flight control mode"
          >
            <button
              type="button"
              data-testid="mode-touchpad"
              onClick={(e) => {
                e.currentTarget.blur();
                esp32Controller.setControlMode('touchpad');
              }}
              className={`px-3.5 py-1.5 text-xs font-mono-hud flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                !isEsp32Active
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span>Touchpad / Mouse</span>
            </button>
            <button
              type="button"
              data-testid="mode-esp32"
              onClick={(e) => {
                e.currentTarget.blur();
                if (isConnected) {
                  esp32Controller.setControlMode('esp32');
                } else {
                  onOpenController();
                }
              }}
              className={`px-3.5 py-1.5 text-xs font-mono-hud flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isEsp32Active
                  ? 'bg-emerald-400 text-slate-950 font-bold'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <Usb className="w-3.5 h-3.5" />
              <span>ESP32 Motion</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-7 py-3 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-base tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            {missionMode === 'freeflight' ? 'Launch Free Flight' : 'Start Mission'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenController();
            }}
            className="px-5 py-3 bg-[rgba(10,17,28,0.84)] hover:bg-[rgba(20,32,50,0.94)] border border-slate-400/35 text-slate-100 font-medium text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <span>
              {isConnected ? 'Controls & ESP32 (Online)' : 'Controls & ESP32'}
            </span>
          </button>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-hud text-slate-200/90 hud-text-shadow">
          <span>
            Controller:{' '}
            <strong
              className={
                isEsp32Active
                  ? 'text-emerald-300 font-semibold'
                  : 'text-amber-300 font-semibold'
              }
            >
              {isEsp32Active ? 'ESP32 Motion' : 'Touchpad / Mouse + Keys'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            USB:{' '}
            <strong
              className={
                isConnected
                  ? 'text-emerald-300 font-semibold'
                  : 'text-slate-300 font-semibold'
              }
            >
              {isConnected ? 'Connected' : 'Not Connected'}
            </strong>
          </span>
          {bestScore > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Best Score: <strong className="text-white">{bestScore}</strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Bottom safe margin single-line control hint */}
      <div className="flex items-center justify-between text-xs font-mono-hud text-slate-100/90 hud-text-shadow">
        <p className="bg-[rgba(8,14,24,0.78)] px-3.5 py-2 border border-white/10">
          Fly: Mouse/Touchpad + Arrow Keys Steer · Space Shoot · Enter Boost · S/Shift Brake | Ground: W/A/S/D Walk · E Exit/Shop
        </p>
      </div>
    </div>
  );
};
