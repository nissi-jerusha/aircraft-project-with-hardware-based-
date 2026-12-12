import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  MousePointer2,
  RefreshCw,
  SlidersHorizontal,
  Usb,
  X,
} from 'lucide-react';
import {
  DEFAULT_POINTER_SETTINGS,
  pointerController,
  type PointerControllerSnapshot,
} from '../game/pointerController';
import {
  esp32Controller,
  type SerialControllerState,
} from '../game/serialController';

interface ControllerPanelProps {
  serialState: SerialControllerState;
  onClose: () => void;
}

const ARDUINO_SKETCH = `#include <Wire.h>
#include <math.h>

// =====================================
// ESP32-C3 SUPER MINI PIN CONFIGURATION
// =====================================

#define SDA_PIN       8
#define SCL_PIN       9
#define BUTTON_PIN    4

// MPU6500 address confirmed by I2C scanner
#define MPU_ADDR      0x68

// =====================================
// MPU6500 REGISTER ADDRESSES
// =====================================

#define WHO_AM_I_REG  0x75
#define PWR_MGMT_1    0x6B
#define CONFIG_REG    0x1A
#define SMPLRT_DIV    0x19
#define GYRO_CONFIG   0x1B
#define ACCEL_CONFIG  0x1C
#define ACCEL_XOUT_H  0x3B

// =====================================
// GLOBAL VARIABLES
// =====================================

bool sensorReady = false;

int buttonState = HIGH;
int lastButtonReading = HIGH;

unsigned long lastDebounceTime = 0;
const unsigned long debounceDelay = 30;

// =====================================
// WRITE MPU6500 REGISTER
// =====================================

bool writeRegister(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

// =====================================
// READ MPU6500 REGISTERS
// =====================================

bool readRegisters(uint8_t reg, uint8_t *data, uint8_t count) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);

  if (Wire.endTransmission(false) != 0) {
    return false;
  }

  uint8_t received = Wire.requestFrom((uint8_t)MPU_ADDR, (size_t)count, true);

  if (received != count) {
    return false;
  }

  for (int i = 0; i < count; i++) {
    data[i] = Wire.read();
  }

  return true;
}

// =====================================
// READ SENSOR IDENTIFICATION
// =====================================

uint8_t readWhoAmI() {
  uint8_t id = 0;
  if (!readRegisters(WHO_AM_I_REG, &id, 1)) {
    return 0;
  }
  return id;
}

// =====================================
// CONVERT TWO BYTES TO SIGNED VALUE
// =====================================

int16_t readSignedWord(uint8_t highByte, uint8_t lowByte) {
  uint16_t combined = ((uint16_t)highByte << 8) | lowByte;
  return (int16_t)combined;
}

// =====================================
// INITIALIZE MPU6500
// =====================================

bool initializeMPU6500() {
  if (!writeRegister(PWR_MGMT_1, 0x01)) {
    return false;
  }
  delay(100);
  if (!writeRegister(CONFIG_REG, 0x03)) {
    return false;
  }
  if (!writeRegister(SMPLRT_DIV, 0x04)) {
    return false;
  }
  if (!writeRegister(GYRO_CONFIG, 0x08)) {
    return false;
  }
  if (!writeRegister(ACCEL_CONFIG, 0x08)) {
    return false;
  }
  delay(100);
  return true;
}

// =====================================
// SETUP
// =====================================

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(100000);
  delay(500);

  Serial.println();
  Serial.println("ESP32-C3 AIRPLANE CONTROLLER");
  Serial.println("Initializing MPU6500...");

  uint8_t sensorID = readWhoAmI();
  Serial.print("WHO_AM_I: 0x");
  Serial.println(sensorID, HEX);

  if (sensorID != 0x70) {
    Serial.println("ERROR: MPU6500 NOT DETECTED");
    while (true) {
      delay(1000);
    }
  }

  if (!initializeMPU6500()) {
    Serial.println("ERROR: SENSOR INITIALIZATION FAILED");
    while (true) {
      delay(1000);
    }
  }

  sensorReady = true;
  Serial.println("MPU6500 READY");
  Serial.println("roll,pitch,btn");
}

// =====================================
// MAIN LOOP
// =====================================

void loop() {
  if (!sensorReady) {
    return;
  }

  uint8_t data[14];
  if (!readRegisters(ACCEL_XOUT_H, data, 14)) {
    Serial.println("SENSOR_READ_ERROR");
    delay(100);
    return;
  }

  int16_t axRaw = readSignedWord(data[0], data[1]);
  int16_t ayRaw = readSignedWord(data[2], data[3]);
  int16_t azRaw = readSignedWord(data[4], data[5]);

  float ax = axRaw / 8192.0f;
  float ay = ayRaw / 8192.0f;
  float az = azRaw / 8192.0f;

  float roll = atan2(ay, az) * 180.0f / PI;
  float pitch = atan2(-ax, sqrt(ay * ay + az * az)) * 180.0f / PI;

  int reading = digitalRead(BUTTON_PIN);
  if (reading != lastButtonReading) {
    lastDebounceTime = millis();
  }

  if (millis() - lastDebounceTime > debounceDelay) {
    buttonState = reading;
  }
  lastButtonReading = reading;

  int fire = (buttonState == LOW) ? 1 : 0;

  Serial.print(roll, 2);
  Serial.print(",");
  Serial.print(pitch, 2);
  Serial.print(",");
  Serial.println(fire);

  delay(20);
}`;

export const ControllerPanel: React.FC<ControllerPanelProps> = ({
  serialState,
  onClose,
}) => {
  const [tab, setTab] = useState<'touchpad' | 'telemetry' | 'firmware'>('touchpad');
  const [pointerSnap, setPointerSnap] = useState<PointerControllerSnapshot>(() =>
    pointerController.getSnapshot(),
  );

  useEffect(() => {
    return pointerController.subscribe((snap) => setPointerSnap(snap));
  }, []);

  const isConnected = serialState.status === 'connected';
  const isConnecting = serialState.status === 'connecting';
  const isUnsupported = serialState.status === 'unsupported';

  const isEsp32Active = serialState.controlMode === 'esp32' && isConnected;

  const statusText =
    serialState.status === 'connected'
      ? `Connected (${serialState.portLabel ?? 'Serial Port'})`
      : serialState.status === 'connecting'
        ? 'Requesting Serial Port...'
        : serialState.status === 'unsupported'
          ? 'Web Serial Unsupported (Use Desktop Chrome or Edge)'
          : serialState.status === 'error'
            ? `Error: ${serialState.errorMessage ?? 'Connection failed'}`
            : 'Disconnected (Touchpad / Mouse Mode Active)';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="controller-panel-title"
    >
      <div className="w-full max-w-2xl bg-[#0d1624] border border-slate-600/40 shadow-2xl text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/60">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-sky-400" />
            <h2
              id="controller-panel-title"
              className="font-display text-lg font-bold tracking-wide uppercase"
            >
              Flight Controls &amp; ESP32-C3 Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controller panel"
            className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-700/60 px-6 gap-6 text-sm overflow-x-auto">
          <button
            type="button"
            data-testid="tab-touchpad-settings"
            onClick={() => setTab('touchpad')}
            className={`py-3 border-b-2 font-medium cursor-pointer whitespace-nowrap ${
              tab === 'touchpad'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Touchpad / Mouse &amp; Keys
          </button>
          <button
            type="button"
            data-testid="tab-esp32-telemetry"
            onClick={() => setTab('telemetry')}
            className={`py-3 border-b-2 font-medium cursor-pointer whitespace-nowrap ${
              tab === 'telemetry'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            ESP32-C3 USB Link
          </button>
          <button
            type="button"
            onClick={() => setTab('firmware')}
            className={`py-3 border-b-2 font-medium cursor-pointer whitespace-nowrap ${
              tab === 'firmware'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Wiring &amp; Sketch
          </button>
        </div>

        {/* Shared Active Control Mode Switcher */}
        <div className="px-6 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 border border-slate-700/50 px-4 py-3">
            <div>
              <div className="text-[11px] font-mono-hud uppercase text-slate-400">
                Active Flight Control Mode
              </div>
              <div className="text-xs font-mono-hud text-slate-200 mt-0.5">
                {isEsp32Active
                  ? 'MODE 2: ESP32 Motion Controller (MPU6050 + Push Button)'
                  : 'MODE 1: Touchpad / Mouse Steering + Keyboard Actions'}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => esp32Controller.setControlMode('touchpad')}
                className={`px-3 py-1.5 text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer ${
                  !isEsp32Active
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>Touchpad</span>
              </button>
              <button
                type="button"
                disabled={!isConnected}
                onClick={() => esp32Controller.setControlMode('esp32')}
                className={`px-3 py-1.5 text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isEsp32Active
                    ? 'bg-emerald-400 text-slate-950 font-bold'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Usb className="w-3.5 h-3.5" />
                <span>ESP32</span>
              </button>
            </div>
          </div>
        </div>

        {tab === 'touchpad' ? (
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-hud bg-slate-900/75 border border-slate-700/50 p-4">
              <div>
                <div className="text-sky-300 font-bold mb-1.5 uppercase">
                  Touchpad / Mouse + Arrow Keys
                </div>
                <p className="text-slate-200">Mouse or ← / → → Turn &amp; Bank</p>
                <p className="text-slate-200 mt-1">Mouse or ↑ / ↓ → Climb / Descend</p>
              </div>
              <div>
                <div className="text-amber-300 font-bold mb-1.5 uppercase">
                  Keyboard Actions
                </div>
                <p className="text-slate-200">Space → Shoot · Enter → Speed Boost</p>
                <p className="text-slate-200 mt-1">C → Camera · R → Recenter · Esc → Pause</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Touchpad / Mouse Sensitivity</span>
                  <span data-testid="pointer-sensitivity-val">
                    {pointerSnap.settings.sensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="pointer-sensitivity-slider"
                  min={0.3}
                  max={2.5}
                  step={0.05}
                  value={pointerSnap.settings.sensitivity}
                  onChange={(e) =>
                    pointerController.updateSettings({
                      sensitivity: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Auto-Level Return Rate</span>
                  <span>
                    {pointerSnap.settings.autoCenterRate === 0
                      ? 'Hold Trim'
                      : `${pointerSnap.settings.autoCenterRate.toFixed(1)}/s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3.5}
                  step={0.15}
                  value={pointerSnap.settings.autoCenterRate}
                  onChange={(e) =>
                    pointerController.updateSettings({
                      autoCenterRate: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Center Deadband</span>
                  <span>{Math.round(pointerSnap.settings.deadband * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.2}
                  step={0.01}
                  value={pointerSnap.settings.deadband}
                  onChange={(e) =>
                    pointerController.updateSettings({
                      deadband: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Cannon Fire Rate</span>
                  <span>{serialState.settings.fireRateHz} rds/s</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={20}
                  step={1}
                  value={serialState.settings.fireRateHz}
                  onChange={(e) =>
                    esp32Controller.updateSettings({
                      fireRateHz: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-700/60">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pointerSnap.settings.invertVertical}
                    onChange={(e) =>
                      pointerController.updateSettings({
                        invertVertical: e.target.checked,
                      })
                    }
                    className="accent-amber-400"
                  />
                  <span>Invert Vertical Climb</span>
                </label>

                <button
                  type="button"
                  data-testid="recenter-pointer-btn"
                  onClick={() => pointerController.recenter()}
                  className="px-3 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Reset Neutral</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    pointerController.updateSettings({ ...DEFAULT_POINTER_SETTINGS })
                  }
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Defaults</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : tab === 'telemetry' ? (
          <div className="p-6 space-y-5">
            {/* Connection Status & Connect/Disconnect CTA */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 border border-slate-700/60 p-4">
              <div>
                <div className="text-xs font-mono-hud uppercase text-slate-400">
                  USB Serial Link (115200 Baud)
                </div>
                <div
                  className={`text-sm font-medium mt-0.5 ${
                    isConnected
                      ? 'text-emerald-300'
                      : serialState.status === 'error' || isUnsupported
                        ? 'text-amber-300'
                        : 'text-slate-200'
                  }`}
                >
                  {statusText}
                </div>
                {isConnected && (
                  <div className="text-xs font-mono-hud text-slate-400 mt-1">
                    Packets received: {serialState.packetsReceived}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isConnected ? (
                  <button
                    type="button"
                    disabled={isConnecting || isUnsupported}
                    onClick={() => void esp32Controller.connect(115200)}
                    className="px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm cursor-pointer whitespace-nowrap"
                  >
                    {isConnecting ? 'Connecting...' : 'Connect Serial Port'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void esp32Controller.disconnect()}
                    className="px-4 py-2 bg-red-500/90 hover:bg-red-400 text-white font-semibold text-sm cursor-pointer whitespace-nowrap"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </div>

            {/* Live Sensor Telemetry */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono-hud uppercase tracking-wider text-slate-300">
                  Live Sensor Telemetry
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!isConnected}
                    onClick={() => esp32Controller.calibrateNeutral()}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Calibrate Neutral</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => esp32Controller.resetCalibration()}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 font-mono-hud">
                <div className="bg-slate-900/70 border border-slate-700/50 p-3">
                  <div className="text-[11px] text-slate-400">PITCH</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {serialState.rawSample.pitch.toFixed(1)}°
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Zero: {serialState.calibration.pitchOffset.toFixed(1)}°
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-700/50 p-3">
                  <div className="text-[11px] text-slate-400">ROLL</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {serialState.rawSample.roll.toFixed(1)}°
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Zero: {serialState.calibration.rollOffset.toFixed(1)}°
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-700/50 p-3">
                  <div className="text-[11px] text-slate-400">YAW</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {serialState.rawSample.yaw.toFixed(1)}°
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Zero: {serialState.calibration.yawOffset.toFixed(1)}°
                  </div>
                </div>
                <div className="bg-slate-900/70 border border-slate-700/50 p-3">
                  <div className="text-[11px] text-slate-400">FIRE BTN</div>
                  <div
                    className={`text-lg font-bold mt-0.5 ${
                      serialState.rawSample.fire
                        ? 'text-red-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {serialState.rawSample.fire ? 'PRESSED' : 'IDLE'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    FIRE:{serialState.rawSample.fire ? 1 : 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Deadband, Smoothing & Deflection Tuning */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Input Deadband</span>
                  <span>{serialState.settings.deadbandDeg.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={0.5}
                  value={serialState.settings.deadbandDeg}
                  onChange={(e) =>
                    esp32Controller.updateSettings({
                      deadbandDeg: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Motion Smoothing</span>
                  <span>{Math.round(serialState.settings.smoothing * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  value={serialState.settings.smoothing}
                  onChange={(e) =>
                    esp32Controller.updateSettings({
                      smoothing: parseFloat(e.target.value),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between text-slate-300 mb-1 font-mono-hud">
                  <span>Full Deflection Angle</span>
                  <span>{serialState.settings.maxAngleDeg}°</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={60}
                  step={1}
                  value={serialState.settings.maxAngleDeg}
                  onChange={(e) =>
                    esp32Controller.updateSettings({
                      maxAngleDeg: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer self-end pb-1">
                <input
                  type="checkbox"
                  checked={serialState.settings.invertPitch}
                  onChange={(e) =>
                    esp32Controller.updateSettings({
                      invertPitch: e.target.checked,
                    })
                  }
                  className="accent-amber-400"
                />
                <span>Invert ESP32 Pitch Axis</span>
              </label>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-700/60">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4 text-sm text-slate-300">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono-hud">
              <div className="bg-slate-900/80 border border-slate-700/60 p-3">
                <div className="text-amber-300 font-bold mb-1">
                  MPU6500 → ESP32-C3 SuperMini
                </div>
                <p>VCC → 3.3V · GND → GND</p>
                <p>SDA → GPIO 8 · SCL → GPIO 9 (0x68)</p>
              </div>
              <div className="bg-slate-900/80 border border-slate-700/60 p-3">
                <div className="text-amber-300 font-bold mb-1">
                  Fire Button &amp; CSV Format
                </div>
                <p>Push Button → GPIO 4 &amp; GND (Active-LOW)</p>
                <p>Serial Output: roll,pitch,btn (115200 Baud)</p>
              </div>
            </div>

            <pre className="bg-slate-950 border border-slate-700/70 p-3.5 text-[11px] font-mono-hud text-emerald-300 overflow-x-auto max-h-60 leading-relaxed">
              {ARDUINO_SKETCH}
            </pre>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
