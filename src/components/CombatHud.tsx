import React from 'react';
import {
  AlertTriangle,
  Camera,
  Coins,
  Crosshair,
  Fuel,
  Globe,
  MousePointer2,
  Moon,
  Pause,
  PlaneLanding,
  PlaneTakeoff,
  Shield,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Usb,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { pointerController } from '../game/pointerController';
import {
  esp32Controller,
  type SerialControllerState,
} from '../game/serialController';
import type {
  ActiveWeaponId,
  HudSnapshot,
  TimeOfDayPeriod,
  WorldId,
} from '../game/types';

interface CombatHudProps {
  hud: HudSnapshot;
  serialState: SerialControllerState;
  muted: boolean;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenController: () => void;
  onInteract: () => void;
  onTakeoff: () => void;
  onSelectWeapon: (id: ActiveWeaponId) => void;
  onDropBomb: () => void;
}

function renderTimeIcon(period: TimeOfDayPeriod) {
  if (period === 'Morning') return <Sunrise className="w-3.5 h-3.5 text-amber-300" />;
  if (period === 'Afternoon') return <Sun className="w-3.5 h-3.5 text-yellow-300" />;
  if (period === 'Evening' || period === 'Sunset') {
    return <Sunset className="w-3.5 h-3.5 text-orange-400" />;
  }
  return <Moon className="w-3.5 h-3.5 text-sky-300" />;
}

function formatWorldName(worldId: WorldId): string {
  if (worldId === 'alien') return 'ALIEN PLANET';
  if (worldId === 'space') return 'OUTER SPACE';
  return 'EARTH';
}

export const CombatHud: React.FC<CombatHudProps> = ({
  hud,
  serialState,
  muted,
  onToggleCamera,
  onToggleMute,
  onPause,
  onOpenController,
  onInteract,
  onTakeoff,
  onSelectWeapon,
  onDropBomb,
}) => {
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const healthLow = healthPct <= 30;
  const serialConnected = serialState.status === 'connected';
  const isEsp32Active = hud.controlMode === 'esp32' && serialConnected;
  const isCombat = hud.missionMode === 'combat';

  const onGroundWalking =
    hud.gameplayPhase === 'walking' ||
    hud.gameplayPhase === 'shop_interaction' ||
    hud.gameplayPhase === 'shopping' ||
    hud.gameplayPhase === 'returning';
  const isLanded = hud.gameplayPhase === 'landed';
  const isFlyingPhase = !onGroundWalking && !isLanded;

  const shieldLabel =
    hud.shield.phase === 'active'
      ? `ACTIVE ${hud.shield.remainingSec.toFixed(1)}s`
      : hud.shield.phase === 'cooldown'
        ? `RECHARGE ${hud.shield.cooldownRemainingSec.toFixed(1)}s`
        : 'AUTO READY';

  const shieldColor =
    hud.shield.phase === 'active'
      ? 'text-sky-300 border-sky-400/70'
      : hud.shield.phase === 'cooldown'
        ? 'text-amber-300 border-amber-400/40'
        : 'text-emerald-300 border-emerald-400/40';

  const rollRad = (hud.flight.rollDeg * Math.PI) / 180;
  const horizonTiltDeg = -hud.flight.rollDeg;
  const pitchOffsetPx = Math.max(-28, Math.min(28, hud.flight.pitchDeg * 0.8));

  const steerDotX = hud.flight.steerX * 36;
  const steerDotY = -hud.flight.steerY * 36;

  const levelTone =
    hud.progression.level === 3
      ? 'text-rose-300 border-rose-400/50'
      : hud.progression.level === 2
        ? 'text-amber-300 border-amber-400/50'
        : 'text-emerald-300 border-emerald-400/45';

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden"
      data-testid="combat-hud"
      data-control-mode={isEsp32Active ? 'esp32' : 'touchpad'}
      data-mission-mode={hud.missionMode}
      data-difficulty={hud.difficulty}
      data-world={hud.worldId}
      data-phase={hud.gameplayPhase}
    >
      {/* Subtle perimeter feedback flashes */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none border-[10px] border-red-500/60"
          style={{ opacity: hud.damageFlash * 0.7 }}
        />
      )}
      {hud.shield.phase === 'active' && (
        <div className="fixed inset-0 pointer-events-none border-[6px] border-sky-400/45" />
      )}
      {hud.flight.boostActive && isFlyingPhase && (
        <div className="fixed inset-0 pointer-events-none border-[4px] border-sky-300/35" />
      )}

      {/* Level-Up Celebration Banner */}
      {hud.progression.levelUpFlash > 0.05 && (
        <div
          data-testid="hud-level-up"
          className="fixed top-20 left-1/2 -translate-x-1/2 bg-[rgba(14,22,36,0.92)] border border-amber-400 px-6 py-2.5 text-center shadow-xl"
          style={{ opacity: Math.min(1, hud.progression.levelUpFlash * 1.35) }}
        >
          <div className="text-[11px] font-mono-hud uppercase tracking-widest text-amber-300">
            Difficulty Increased
          </div>
          <div className="font-display text-xl font-bold text-white tracking-wide">
            {hud.progression.tierLabel}
          </div>
        </div>
      )}

      {/* 3D Projected Enemy Target Brackets */}
      {isCombat &&
        isFlyingPhase &&
        hud.targetMarkers.map((m) => {
          if (!m.inFront) {
            const edgeX = m.screenX < 0.5 ? 6 : 94;
            return (
              <div
                key={m.id}
                className="fixed text-[11px] font-mono-hud text-amber-300 hud-text-shadow flex items-center gap-1"
                style={{
                  left: `${edgeX}%`,
                  top: `${Math.max(14, Math.min(84, m.screenY * 100))}%`,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <span>{edgeX < 50 ? '◀' : '▶'}</span>
                <span>{Math.round(m.distance)}m</span>
              </div>
            );
          }

          const hpRatio = Math.max(0, Math.min(1, m.hp / m.maxHp));
          return (
            <div
              key={m.id}
              className="fixed -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${m.screenX * 100}%`,
                top: `${m.screenY * 100}%`,
              }}
            >
              <div
                className={`w-11 h-11 border-2 ${
                  m.isLocked ? 'border-red-400' : 'border-emerald-400/85'
                }`}
                style={{
                  clipPath:
                    'polygon(0 0, 32% 0, 32% 14%, 14% 14%, 14% 32%, 0 32%, 0 100%, 32% 100%, 32% 86%, 14% 86%, 14% 68%, 0 68%, 100% 68%, 86% 68%, 86% 86%, 68% 86%, 68% 100%, 100% 100%, 100% 32%, 86% 32%, 86% 14%, 68% 14%, 68% 0, 100% 0)',
                }}
              />
              <div className="mt-1 text-center font-mono-hud text-[10px] leading-tight hud-text-shadow whitespace-nowrap">
                <div className={m.isLocked ? 'text-red-300 font-bold' : 'text-emerald-200'}>
                  {m.isLocked ? 'LOCK ' : ''}
                  {m.callsign} · {Math.round(m.distance)}m
                </div>
                <div className="w-14 h-1.5 bg-slate-900/90 mx-auto mt-0.5 overflow-hidden">
                  <div
                    className={m.isLocked ? 'h-full bg-red-400' : 'h-full bg-emerald-400'}
                    style={{ width: `${hpRatio * 100}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}

      {/* Center Tactical Crosshair & Artificial Horizon (Airborne only) */}
      {isFlyingPhase && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <svg
            viewBox="-80 -80 160 160"
            className="w-40 h-40 overflow-visible"
            aria-hidden="true"
          >
            <g
              transform={`rotate(${horizonTiltDeg}) translate(0, ${pitchOffsetPx})`}
              opacity="0.65"
            >
              <line x1="-58" y1="0" x2="-22" y2="0" stroke="#34d399" strokeWidth="1.5" />
              <line x1="22" y1="0" x2="58" y2="0" stroke="#34d399" strokeWidth="1.5" />
              <line x1="-34" y1="-16" x2="-16" y2="-16" stroke="#34d399" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="16" y1="-16" x2="34" y2="-16" stroke="#34d399" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="-34" y1="16" x2="-16" y2="16" stroke="#34d399" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="16" y1="16" x2="34" y2="16" stroke="#34d399" strokeWidth="1" strokeDasharray="3 3" />
            </g>

            {!isEsp32Active && (
              <g opacity="0.88">
                <line
                  x1="0"
                  y1="0"
                  x2={steerDotX}
                  y2={steerDotY}
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={steerDotX}
                  cy={steerDotY}
                  r="3.2"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.6"
                />
              </g>
            )}

            {hud.lockedTarget && (
              <polygon
                points="0,-24 24,0 0,24 -24,0"
                fill="none"
                stroke="#f87171"
                strokeWidth="1.4"
                opacity="0.9"
              />
            )}

            <circle
              cx="0"
              cy="0"
              r="14"
              fill="none"
              stroke={hud.lockedTarget ? '#f87171' : '#34d399'}
              strokeWidth="1.5"
              opacity="0.9"
            />
            <circle
              cx="0"
              cy="0"
              r="2"
              fill={hud.lockedTarget ? '#f87171' : '#34d399'}
            />
            <line x1="-22" y1="0" x2="-16" y2="0" stroke="#34d399" strokeWidth="1.5" />
            <line x1="16" y1="0" x2="22" y2="0" stroke="#34d399" strokeWidth="1.5" />
            <line x1="0" y1="-22" x2="0" y2="-16" stroke="#34d399" strokeWidth="1.5" />
            <line x1="0" y1="16" x2="0" y2="22" stroke="#34d399" strokeWidth="1.5" />

            {isCombat &&
              hud.threatIndicators.map((t) => {
                const deg = (t.angleRad * 180) / Math.PI;
                const fill =
                  t.kind === 'missile'
                    ? '#ef4444'
                    : t.kind === 'enemy_lock'
                      ? '#fb923c'
                      : '#facc15';
                return (
                  <g key={t.id} transform={`rotate(${deg})`} opacity="0.92">
                    <polygon
                      points="0,-75 -5.5,-65 5.5,-65"
                      fill={fill}
                      stroke="#090d16"
                      strokeWidth="0.9"
                    />
                  </g>
                );
              })}

            {hud.hitConfirmFlash > 0.05 && (
              <g
                stroke="#fbbf24"
                strokeWidth="2.4"
                opacity={hud.hitConfirmFlash}
              >
                <line x1="-11" y1="-11" x2="-5" y2="-5" />
                <line x1="11" y1="-11" x2="5" y2="-5" />
                <line x1="-11" y1="11" x2="-5" y2="5" />
                <line x1="11" y1="11" x2="5" y2="5" />
              </g>
            )}
          </svg>

          {(hud.missileWarning || (isCombat && hud.enemyLockWarning)) && (
            <div className="mt-1 flex flex-col items-center gap-1">
              {hud.missileWarning && (
                <div
                  data-testid="hud-missile-warning"
                  className="text-center font-display text-xs font-bold tracking-widest uppercase text-red-300 bg-[rgba(45,8,12,0.88)] border border-red-500/70 px-2.5 py-0.5 whitespace-nowrap"
                >
                  Missile Incoming
                </div>
              )}
              {isCombat && hud.enemyLockWarning && (
                <div
                  data-testid="hud-enemy-lock-warning"
                  className="text-center font-mono-hud text-[11px] font-bold tracking-wider uppercase text-amber-200 bg-[rgba(48,22,8,0.88)] border border-amber-400/70 px-2.5 py-0.5 whitespace-nowrap"
                >
                  Enemy Lock: {hud.lockingEnemyCallsign ?? 'Hostile'}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Landing Guidance Indicator (shown during approach or low altitude) */}
      {isFlyingPhase && hud.landing.guidanceActive && (
        <div
          data-testid="hud-landing-guidance"
          className={`fixed top-20 left-1/2 -translate-x-1/2 px-4 py-2 border font-mono-hud text-xs bg-[rgba(10,16,26,0.9)] ${
            hud.landing.suitableSurface
              ? hud.landing.speedOk
                ? 'border-emerald-400/70 text-emerald-200'
                : 'border-amber-400/70 text-amber-200'
              : 'border-red-400/70 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2 font-bold uppercase">
            <PlaneLanding className="w-4 h-4 shrink-0" />
            <span>{hud.landing.surfaceReason}</span>
          </div>
          <div className="flex items-center gap-4 mt-1 text-[11px]">
            <span>AGL: {hud.landing.altitudeAboveGround}m</span>
            <span>
              {hud.landing.speedOk
                ? 'SPEED OK — DESCEND TO LAND'
                : `REDUCE SPEED [HOLD S / SHIFT] <= ${hud.landing.targetSpeedKts} KTS`}
            </span>
          </div>
        </div>
      )}

      {/* Ground / Landed / Walking / Shop Interaction Prompt */}
      {(hud.interactionPrompt || isLanded) && hud.gameplayPhase !== 'shopping' && (
        <div
          data-testid="hud-interaction-prompt"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-auto"
        >
          {hud.purchaseMessage && (
            <div className="bg-[rgba(45,12,16,0.92)] border border-red-400/70 px-4 py-1.5 text-xs font-mono-hud text-red-200">
              {hud.purchaseMessage}
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {hud.interactionPrompt && (
              <button
                type="button"
                data-testid="hud-interact-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onInteract();
                }}
                className="bg-[rgba(10,16,26,0.92)] hover:bg-[rgba(20,34,52,0.96)] border-2 border-amber-400 px-5 py-2.5 text-xs font-mono-hud font-bold text-amber-300 tracking-wider uppercase cursor-pointer shadow-lg"
              >
                {hud.interactionPrompt}
              </button>
            )}

            {isLanded && (
              <button
                type="button"
                data-testid="hud-takeoff-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTakeoff();
                }}
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2.5 text-xs font-mono-hud font-bold tracking-wider uppercase flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                <PlaneTakeoff className="w-4 h-4" />
                <span>Take Off [W / Enter]</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top-Left Cluster: Flight Telemetry, World & Camera Controls */}
      <div className="fixed top-4 left-4 flex flex-col gap-2">
        <div className="bg-[rgba(10,16,26,0.84)] border border-emerald-400/25 px-4 py-2.5 flex items-center gap-4">
          <div>
            <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-300/80 flex items-center gap-1">
              <span>{onGroundWalking ? 'Mode' : 'Speed'}</span>
              {hud.flight.boostActive && isFlyingPhase && (
                <span className="text-sky-300 font-bold">BOOST</span>
              )}
              {hud.flight.brakeActive && isFlyingPhase && (
                <span className="text-amber-300 font-bold">BRAKE</span>
              )}
            </div>
            <div
              className={`font-mono-hud text-2xl font-bold leading-none mt-0.5 ${
                hud.flight.boostActive ? 'text-sky-300' : 'text-white'
              }`}
              data-testid="hud-speed"
            >
              {onGroundWalking ? 'ON FOOT' : isLanded ? 'PARKED' : hud.flight.speed}
              {!onGroundWalking && !isLanded && (
                <span className="text-xs font-normal text-slate-300 ml-1">KTS</span>
              )}
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          <div>
            <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-300/80 flex items-center gap-1.5">
              <span>Altitude</span>
              {hud.flight.inSpace && (
                <span data-testid="hud-space-badge" className="text-indigo-300 font-bold">
                  SPACE
                </span>
              )}
            </div>
            <div
              className="font-mono-hud text-2xl font-bold text-white leading-none mt-0.5"
              data-testid="hud-altitude"
            >
              {hud.flight.altitude}
              <span className="text-xs font-normal text-slate-300 ml-1">FT</span>
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          <div>
            <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-300/80">
              Heading
            </div>
            <div
              className="font-mono-hud text-2xl font-bold text-white leading-none mt-0.5"
              data-testid="hud-heading"
            >
              {String(hud.flight.headingDeg).padStart(3, '0')}°
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          <div>
            <div className="text-[10px] font-mono-hud uppercase tracking-wider text-emerald-300/80">
              Time
            </div>
            <div
              className="font-mono-hud text-sm font-bold text-white leading-none mt-1.5 flex items-center gap-1.5"
              data-testid="hud-time-of-day"
            >
              {renderTimeIcon(hud.timeOfDay)}
              <span>{hud.timeOfDay}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {!onGroundWalking && (
            <button
              type="button"
              data-testid="hud-camera-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCamera();
              }}
              className="bg-[rgba(10,16,26,0.84)] hover:bg-[rgba(20,32,48,0.92)] border border-white/15 px-3 py-1.5 text-xs font-mono-hud text-slate-100 flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5 text-sky-300" />
              <span>
                Camera: {hud.cameraMode === 'chase' ? 'Chase' : 'Cockpit'} [C]
              </span>
            </button>
          )}
          <span
            className="bg-[rgba(10,16,26,0.84)] border border-white/15 px-2.5 py-1.5 text-[11px] font-mono-hud text-slate-200 whitespace-nowrap"
            data-testid="hud-pitch-roll"
          >
            Roll {Math.round((rollRad * 180) / Math.PI)}° · Pitch {hud.flight.pitchDeg}°
          </span>
          {!isEsp32Active && isFlyingPhase && (
            <button
              type="button"
              data-testid="hud-recenter-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                pointerController.recenter();
              }}
              className="bg-[rgba(10,16,26,0.84)] hover:bg-[rgba(20,32,48,0.92)] border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-mono-hud text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3 h-3" />
              <span>Recenter [R]</span>
            </button>
          )}
          <span
            data-testid="hud-world-badge"
            className="bg-[rgba(10,16,26,0.84)] border border-sky-400/30 px-2.5 py-1.5 text-[11px] font-mono-hud text-sky-300 flex items-center gap-1 whitespace-nowrap"
          >
            <Globe className="w-3 h-3" />
            <span>{formatWorldName(hud.worldId)}</span>
          </span>
          <span
            data-testid="hud-credits"
            className="bg-[rgba(10,16,26,0.84)] border border-amber-400/35 px-2.5 py-1.5 text-[11px] font-mono-hud text-amber-300 font-bold flex items-center gap-1 whitespace-nowrap"
          >
            <Coins className="w-3 h-3" />
            <span>{hud.credits} CR</span>
          </span>
        </div>
      </div>

      {/* Top-Right Cluster: Controls Mode, Hull, Shield & Fuel */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div
            className="bg-[rgba(10,16,26,0.84)] border border-white/15 p-0.5 flex items-center"
            role="group"
            aria-label="Active control mode"
          >
            <button
              type="button"
              data-testid="hud-mode-touchpad"
              onClick={(e) => {
                e.currentTarget.blur();
                esp32Controller.setControlMode('touchpad');
              }}
              className={`px-2.5 py-1.5 text-[11px] font-mono-hud flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                !isEsp32Active
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <MousePointer2 className="w-3 h-3" />
              <span>Touchpad</span>
            </button>
            <button
              type="button"
              data-testid="hud-mode-esp32"
              onClick={(e) => {
                e.currentTarget.blur();
                if (serialConnected) {
                  esp32Controller.setControlMode('esp32');
                } else {
                  onOpenController();
                }
              }}
              className={`px-2.5 py-1.5 text-[11px] font-mono-hud flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                isEsp32Active
                  ? 'bg-emerald-400 text-slate-950 font-bold'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <Usb className="w-3 h-3" />
              <span>ESP32</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="hud-settings-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenController();
            }}
            aria-label="Open controls and ESP32 settings"
            className={`bg-[rgba(10,16,26,0.84)] hover:bg-[rgba(20,32,48,0.94)] border px-2.5 py-2 text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              serialConnected
                ? 'border-emerald-400/50 text-emerald-300'
                : 'border-white/15 text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{serialConnected ? 'USB Online' : 'Settings'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-9 h-9 bg-[rgba(10,16,26,0.84)] hover:bg-[rgba(20,32,48,0.94)] border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            data-testid="hud-pause-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause mission"
            className="w-9 h-9 bg-[rgba(10,16,26,0.84)] hover:bg-[rgba(20,32,48,0.94)] border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Hull, Auto-Shield & Fuel Meter */}
        <div className="bg-[rgba(10,16,26,0.84)] border border-white/15 px-4 py-2.5 w-64 space-y-2">
          <div>
            <div className="flex items-center justify-between text-xs font-mono-hud mb-1">
              <span className="text-slate-300 uppercase">Hull Integrity</span>
              <span className={healthLow ? 'text-red-400 font-bold' : 'text-white font-bold'}>
                {hud.health}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  healthLow ? 'bg-red-500' : 'bg-emerald-400'
                }`}
                style={{ width: `${healthPct}%` }}
              />
            </div>
          </div>

          <div className="border-t border-white/10 pt-2">
            <div className="flex items-center justify-between text-xs font-mono-hud mb-1">
              <span className="flex items-center gap-1.5 text-slate-300 uppercase">
                <Fuel className="w-3.5 h-3.5 text-sky-300" />
                <span>Fuel</span>
              </span>
              <span
                data-testid="hud-fuel"
                className={
                  hud.fuel.criticalFuel
                    ? 'text-red-400 font-bold'
                    : hud.fuel.lowFuel
                      ? 'text-amber-300 font-bold'
                      : 'text-sky-300 font-bold'
                }
              >
                {hud.fuel.level}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  hud.fuel.criticalFuel
                    ? 'bg-red-500'
                    : hud.fuel.lowFuel
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                }`}
                style={{ width: `${hud.fuel.level}%` }}
              />
            </div>
            {hud.fuel.lowFuel && (
              <div className="mt-1 flex items-center gap-1 text-[10px] font-mono-hud text-amber-300 font-bold">
                <AlertTriangle className="w-3 h-3" />
                <span>
                  {hud.fuel.criticalFuel
                    ? 'CRITICAL FUEL — LAND AT FUEL STATION'
                    : 'LOW FUEL — REFUEL AT AIRPORT / SKYPORT'}
                </span>
              </div>
            )}
          </div>

          {isCombat && (
            <div
              className={`flex items-center justify-between text-[11px] font-mono-hud border-t pt-2 ${shieldColor}`}
            >
              <span className="flex items-center gap-1.5 uppercase">
                <Shield className="w-3.5 h-3.5" />
                <span>Auto Shield</span>
              </span>
              <span className="font-semibold">{shieldLabel}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Left Cluster: Difficulty Progress Graph, Score & Squadron */}
      <div className="fixed bottom-4 left-4 flex flex-col gap-2">
        {isCombat && (
          <div
            data-testid="hud-progression"
            className={`bg-[rgba(10,16,26,0.86)] border px-4 py-2.5 w-72 ${levelTone}`}
          >
            <div className="flex items-center justify-between text-[11px] font-mono-hud font-bold">
              <span>{hud.progression.tierLabel}</span>
              <span className="text-slate-200">{hud.progression.kills} KILLS</span>
            </div>
            <div className="text-[10px] font-mono-hud text-slate-300 mt-0.5">
              {hud.progression.message} ·{' '}
              {hud.progression.nextLevelThreshold !== null
                ? `${hud.progression.killsToNextLevel} to Level ${hud.progression.level + 1}`
                : 'MAX TIER'}
            </div>

            {/* 3-Stage Milestone Graph */}
            <div className="mt-2 relative">
              <div className="w-full h-2 bg-slate-900 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    hud.progression.level === 3
                      ? 'bg-rose-400'
                      : hud.progression.level === 2
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                  style={{ width: `${hud.progression.overallPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[9px] font-mono-hud text-slate-400 mt-1">
                <span>0</span>
                <span className={hud.progression.level >= 2 ? 'text-amber-300 font-bold' : ''}>
                  10 (MED)
                </span>
                <span className={hud.progression.level >= 3 ? 'text-rose-300 font-bold' : ''}>
                  20+ (HARD)
                </span>
              </div>
            </div>
          </div>
        )}

        {isCombat && hud.lockedTarget && isFlyingPhase && (
          <div className="bg-[rgba(35,10,14,0.86)] border border-red-400/55 px-3.5 py-2 w-72">
            <div className="flex items-center justify-between text-[11px] font-mono-hud text-red-300 uppercase">
              <span>Target Lock · {hud.lockedTarget.callsign}</span>
              <span>{hud.lockedTarget.distance}m</span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono-hud text-slate-200 mt-1">
              <span className="capitalize">{hud.lockedTarget.archetype}</span>
              <span>
                HP {hud.lockedTarget.hp}/{hud.lockedTarget.maxHp}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-900 mt-1 overflow-hidden">
              <div
                className="h-full bg-red-400"
                style={{
                  width: `${(hud.lockedTarget.hp / hud.lockedTarget.maxHp) * 100}%`,
                }}
              />
            </div>
          </div>
        )}

        {isCombat ? (
          <div className="bg-[rgba(10,16,26,0.84)] border border-white/15 px-4 py-2.5 flex items-center gap-5 w-72">
            <div>
              <div className="text-[10px] font-mono-hud uppercase tracking-wider text-slate-300">
                Score
              </div>
              <div
                className="font-mono-hud text-2xl font-bold text-amber-400 leading-none mt-0.5"
                data-testid="hud-score"
              >
                {hud.score}
              </div>
            </div>
            <div className="h-8 w-px bg-white/15" />
            <div>
              <div className="text-[10px] font-mono-hud uppercase tracking-wider text-slate-300">
                Wave
              </div>
              <div className="font-mono-hud text-2xl font-bold text-white leading-none mt-0.5">
                {hud.wave}
              </div>
            </div>
            <div className="h-8 w-px bg-white/15" />
            <div>
              <div className="text-[10px] font-mono-hud uppercase tracking-wider text-slate-300">
                Hostiles
              </div>
              <div className="font-mono-hud text-2xl font-bold text-red-400 leading-none mt-0.5">
                {hud.enemiesRemaining}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[rgba(10,16,26,0.84)] border border-white/15 px-4 py-2.5 flex items-center gap-4 font-mono-hud text-xs text-slate-200">
            <span className="text-sky-300 font-bold uppercase">Free Flight</span>
            <span aria-hidden="true">·</span>
            <span>Explore Airfields, Shops &amp; Worlds</span>
          </div>
        )}
      </div>

      {/* Advanced Weapons Selection Bar */}
      {isFlyingPhase && hud.weapons && (
        <div
          data-testid="weapons-selection-bar"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 bg-[rgba(10,16,26,0.92)] border border-cyan-400/40 p-2 flex items-center gap-1.5 shadow-2xl pointer-events-auto"
        >
          {hud.weapons.map((w, index) => {
            const isActive = hud.activeWeapon === w.id;
            return (
              <button
                key={w.id}
                type="button"
                data-testid={`weapon-btn-${w.id}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectWeapon(w.id);
                }}
                className={`px-2.5 py-1.5 flex flex-col items-center border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-amber-500/25 border-amber-400 text-amber-300 font-bold shadow-md'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:bg-slate-800'
                }`}
                title={`${w.name} [${index + 1}]`}
              >
                <div className="text-[9px] font-mono-hud uppercase tracking-wider text-slate-400">
                  [{index + 1}]
                </div>
                <div className="text-[11px] font-mono-hud font-bold mt-0.5 whitespace-nowrap">
                  {w.name.split(' ')[0]}
                </div>
                <div className="text-[9px] font-mono-hud text-amber-200 mt-0.5">
                  {w.cooldownRemaining > 0
                    ? `${w.cooldownRemaining.toFixed(1)}s`
                    : w.maxAmmo > 0
                      ? `${w.ammo}/${w.maxAmmo}`
                      : 'READY'}
                </div>
              </button>
            );
          })}

          <div className="h-7 w-px bg-white/20 mx-1" />

          <button
            type="button"
            data-testid="drop-bomb-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onDropBomb();
            }}
            className="bg-red-500/30 hover:bg-red-500/50 border border-red-400 px-3 py-2 text-[11px] font-mono-hud font-bold text-red-200 uppercase flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Drop Selected Bomb [B]"
          >
            <span>DROP [B]</span>
          </button>
        </div>
      )}

      {/* Enemy Spawn Debug Box */}
      {isCombat && isFlyingPhase && hud.targetMarkers && (
        <div
          data-testid="enemy-spawn-debug"
          className="fixed top-20 right-4 bg-[rgba(10,16,26,0.85)] border border-amber-400/40 p-2 text-[10px] font-mono-hud text-amber-200 z-20"
        >
          <div className="font-bold uppercase">
            Active Enemies: {hud.enemiesRemaining}
          </div>
          {hud.targetMarkers.slice(0, 4).map((m) => (
            <div key={m.id} className="mt-0.5 whitespace-nowrap">
              {m.callsign}: {Math.round(m.distance)}m · {m.combatState}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Center Controls Legend synced to Gameplay Phase */}
      <div
        data-testid="hud-controls-hint"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-[rgba(8,14,24,0.84)] border border-white/15 px-3.5 py-1.5 text-[11px] font-mono-hud text-slate-200 whitespace-nowrap"
      >
        {onGroundWalking
          ? 'W/A/S/D: Walk · E: Enter Shop / Board Aircraft · Esc: Pause'
          : isLanded
            ? 'E: Exit Aircraft · W or Enter: Take Off · Esc: Pause'
            : 'F1-F6: Camera Views (F3: Rear) · 1-8: Weapons · Space: Fire · B: Bomb · Enter: Boost'}
      </div>

      {/* Bottom-Right Cluster: Cannon Ammunition & Afterburner Boost */}
      <div className="fixed bottom-4 right-4 bg-[rgba(10,16,26,0.84)] border border-white/15 px-4 py-2.5 w-64">
        <div className="flex items-center justify-between text-[11px] font-mono-hud text-slate-300 uppercase">
          <span>20mm Vulcan</span>
          <span>{hud.weapon.fireRateHz} rds/s</span>
        </div>
        {hud.weapon.isReloading ? (
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-xs font-mono-hud text-amber-300 font-semibold">
              <span>RELOADING</span>
              <span>{Math.round(hud.weapon.reloadProgress * 100)}%</span>
            </div>
            <div className="w-full h-2 bg-slate-900 mt-1 overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${hud.weapon.reloadProgress * 100}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-1 flex items-baseline justify-between">
            <div
              className="font-mono-hud text-2xl font-bold text-white leading-none"
              data-testid="hud-ammo"
            >
              {hud.weapon.ammo}
              <span className="text-xs font-normal text-slate-400 ml-1">
                / {hud.weapon.maxAmmo}
              </span>
            </div>
            <span className="text-[11px] font-mono-hud text-emerald-300">
              {onGroundWalking
                ? 'On Foot'
                : isEsp32Active
                  ? 'ESP32 Trigger'
                  : 'Space to Fire'}
            </span>
          </div>
        )}

        <div className="mt-2 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-[10px] font-mono-hud text-slate-300 mb-1">
            <span className="flex items-center gap-1 uppercase">
              <Zap className="w-3 h-3 text-sky-300" />
              <span>Afterburner [Enter]</span>
            </span>
            <span
              className={hud.flight.boostActive ? 'text-sky-300 font-bold' : 'text-slate-200'}
              data-testid="hud-boost-energy"
            >
              {hud.flight.boostEnergy}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-900 overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                hud.flight.boostActive ? 'bg-sky-300' : 'bg-sky-500'
              }`}
              style={{ width: `${hud.flight.boostEnergy}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
