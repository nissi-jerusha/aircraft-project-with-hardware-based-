/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { CombatHud } from './components/CombatHud';
import { ControllerPanel } from './components/ControllerPanel';
import { ShopModal } from './components/ShopModal';
import { StatusModals } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { MotionStrikeEngine } from './game/gameEngine';
import {
  esp32Controller,
  type SerialControllerState,
} from './game/serialController';
import { soundEngine } from './game/soundEffects';
import type {
  GameState,
  HudSnapshot,
  MissionMode,
  RunSummary,
  WorldId,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MotionStrikeEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('title');
  const [missionMode, setMissionMode] = useState<MissionMode>('combat');
  const [worldId, setWorldId] = useState<WorldId>('earth');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [showController, setShowController] = useState(false);
  const [muted, setMuted] = useState(false);
  const [serialState, setSerialState] = useState<SerialControllerState>(() =>
    esp32Controller.getSnapshot(),
  );

  useEffect(() => {
    const unsub = esp32Controller.subscribe((snap) => {
      setSerialState(snap);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new MotionStrikeEngine(container, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameStateChange: (nextState, summary) => {
        setGameState(nextState);
        if (summary) setRunSummary(summary);
      },
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const cycleParam = params.get('cycle');
    if (cycleParam !== null) {
      const parsedCycle = parseFloat(cycleParam);
      if (Number.isFinite(parsedCycle)) engine.setTimeCycle(parsedCycle);
    }

    const rawWorld = params.get('world');
    const selectedWorld: WorldId =
      rawWorld === 'alien' || rawWorld === 'space' ? rawWorld : 'earth';
    if (selectedWorld !== 'earth') {
      setWorldId(selectedWorld);
      engine.setWorldId(selectedWorld);
    }

    if (params.get('autostart') === '1') {
      const modeParam =
        params.get('mode') === 'freeflight' ? 'freeflight' : 'combat';
      const altParam = params.get('alt');
      const killsParam = params.get('kills');
      const nearStrip = params.get('nearstrip') === '1';
      const startLanded = params.get('landed') === '1';
      const parsedAlt = altParam !== null ? parseFloat(altParam) : undefined;
      const parsedKills =
        killsParam !== null ? Math.max(0, parseInt(killsParam, 10) || 0) : 0;
      setMissionMode(modeParam);
      engine.startMission(modeParam, selectedWorld, {
        initialAltitudeY: parsedAlt,
        initialKills: parsedKills,
        nearStrip,
        startLanded,
      });
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectMissionMode = (mode: MissionMode) => {
    setMissionMode(mode);
    engineRef.current?.setMissionMode(mode);
  };

  const handleSelectWorld = (nextWorld: WorldId) => {
    setWorldId(nextWorld);
    engineRef.current?.setWorldId(nextWorld);
  };

  const handleToggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {gameState === 'title' && (
        <TitleOverlay
          bestScore={hud?.bestScore ?? 0}
          serialState={serialState}
          missionMode={missionMode}
          worldId={worldId}
          onSelectMissionMode={handleSelectMissionMode}
          onSelectWorld={handleSelectWorld}
          onStart={() => engineRef.current?.startMission(missionMode, worldId)}
          onOpenController={() => setShowController(true)}
        />
      )}

      {gameState === 'playing' && hud && (
        <>
          <CombatHud
            hud={hud}
            serialState={serialState}
            muted={muted}
            onToggleCamera={() => engineRef.current?.toggleCameraMode()}
            onToggleMute={handleToggleMute}
            onPause={() => engineRef.current?.pauseMission()}
            onOpenController={() => setShowController(true)}
            onInteract={() => engineRef.current?.handleInteractE()}
            onTakeoff={() => engineRef.current?.triggerTakeoff()}
            onSelectWeapon={(id) => engineRef.current?.setActiveWeapon(id)}
            onDropBomb={() => engineRef.current?.dropBomb()}
          />
          <ShopModal
            hud={hud}
            onBuy={(itemId) => engineRef.current?.buyShopItem(itemId)}
            onClose={() => engineRef.current?.closeShop()}
          />
        </>
      )}

      <StatusModals
        gameState={gameState}
        missionMode={missionMode}
        worldId={worldId}
        runSummary={runSummary}
        onSelectWorld={handleSelectWorld}
        onResume={() => engineRef.current?.resumeMission()}
        onRestart={() => engineRef.current?.startMission(missionMode, worldId)}
        onMainMenu={() => engineRef.current?.returnToTitle()}
        onOpenController={() => setShowController(true)}
      />

      {showController && (
        <div data-modal="controller">
          <ControllerPanel
            serialState={serialState}
            onClose={() => setShowController(false)}
          />
        </div>
      )}
    </main>
  );
}
