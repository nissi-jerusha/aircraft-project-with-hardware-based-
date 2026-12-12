import {
  DEFAULT_CALIBRATION,
  DEFAULT_CONTROLLER_SETTINGS,
  extractSerialLines,
  parseSerialLine,
  processSerialInput,
} from './serialProtocol';
import type {
  ControlMode,
  ControllerCalibration,
  ControllerSettings,
  ProcessedControlInput,
  RawSerialSample,
  SerialConnectionStatus,
} from './types';

interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
  addEventListener?: (type: string, listener: EventListener) => void;
  removeEventListener?: (type: string, listener: EventListener) => void;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort: (options?: {
      filters?: Array<{ usbVendorId?: number; usbProductId?: number }>;
    }) => Promise<WebSerialPort>;
  };
}

export interface SerialControllerState {
  controlMode: ControlMode;
  status: SerialConnectionStatus;
  errorMessage: string | null;
  portLabel: string | null;
  rawSample: RawSerialSample;
  processed: ProcessedControlInput;
  calibration: ControllerCalibration;
  settings: ControllerSettings;
  packetsReceived: number;
  lastPacketAt: number;
}

type Listener = (state: SerialControllerState) => void;

export class Esp32SerialController {
  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private readAbortRequested = false;
  private listeners = new Set<Listener>();
  private lineBuffer = '';
  private lastNotifyAt = 0;

  private state: SerialControllerState = {
    controlMode: 'touchpad',
    status:
      typeof navigator !== 'undefined' && 'serial' in navigator
        ? 'disconnected'
        : 'unsupported',
    errorMessage: null,
    portLabel: null,
    rawSample: { pitch: 0, roll: 0, yaw: 0, fire: false, timestamp: 0 },
    processed: { pitchAxis: 0, rollAxis: 0, yawAxis: 0, fireHeld: false },
    calibration: { ...DEFAULT_CALIBRATION },
    settings: { ...DEFAULT_CONTROLLER_SETTINGS },
    packetsReceived: 0,
    lastPacketAt: 0,
  };

  private readonly onHardwareDisconnect = () => {
    void this.disconnect('ESP32-C3 USB connection lost.');
  };

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): SerialControllerState {
    return {
      ...this.state,
      rawSample: { ...this.state.rawSample },
      processed: { ...this.state.processed },
      calibration: { ...this.state.calibration },
      settings: { ...this.state.settings },
    };
  }

  public isConnected(): boolean {
    return this.state.status === 'connected';
  }

  public isEsp32Active(): boolean {
    return this.state.controlMode === 'esp32' && this.state.status === 'connected';
  }

  public setControlMode(mode: ControlMode): boolean {
    if (mode === 'esp32' && !this.isConnected()) {
      this.state.controlMode = 'touchpad';
      this.emit(true);
      return false;
    }
    this.state.controlMode = mode;
    this.emit(true);
    return true;
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public updateSettings(partial: Partial<ControllerSettings>): void {
    this.state.settings = { ...this.state.settings, ...partial };
    this.emit(true);
  }

  public calibrateNeutral(): void {
    if (this.state.status !== 'connected') return;
    this.state.calibration = {
      pitchOffset: this.state.rawSample.pitch,
      rollOffset: this.state.rawSample.roll,
      yawOffset: this.state.rawSample.yaw,
    };
    this.state.processed = {
      pitchAxis: 0,
      rollAxis: 0,
      yawAxis: 0,
      fireHeld: false,
    };
    this.emit(true);
  }

  public resetCalibration(): void {
    this.state.calibration = { ...DEFAULT_CALIBRATION };
    this.emit(true);
  }

  public stepSmoothing(dt: number): ProcessedControlInput {
    if (this.state.status !== 'connected') {
      return { pitchAxis: 0, rollAxis: 0, yawAxis: 0, fireHeld: false };
    }
    this.state.processed = processSerialInput(
      this.state.rawSample,
      this.state.processed,
      this.state.calibration,
      this.state.settings,
      dt,
    );
    return this.state.processed;
  }

  public async connect(baudRate = 115200): Promise<void> {
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      this.state.status = 'unsupported';
      this.state.errorMessage =
        'Web Serial API requires Chrome or Microsoft Edge on desktop.';
      this.emit(true);
      return;
    }

    if (this.state.status === 'connected' || this.state.status === 'connecting') {
      return;
    }

    this.state.status = 'connecting';
    this.state.errorMessage = null;
    this.emit(true);

    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate });

      this.port = port;
      this.readAbortRequested = false;
      this.lineBuffer = '';

      const info = port.getInfo?.();
      this.state.portLabel =
        info?.usbVendorId !== undefined
          ? `USB ${info.usbVendorId.toString(16).toUpperCase()}:${(
              info.usbProductId ?? 0
            )
              .toString(16)
              .toUpperCase()}`
          : 'ESP32-C3 Serial Port';

      port.addEventListener?.('disconnect', this.onHardwareDisconnect);
      this.state.status = 'connected';
      this.state.controlMode = 'esp32';
      this.state.packetsReceived = 0;
      this.emit(true);

      // Start non-blocking continuous reader
      void this.readLoop(port);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to open serial port.';
      if (message.toLowerCase().includes('no port selected')) {
        this.state.status = 'disconnected';
        this.state.errorMessage = null;
      } else {
        this.state.status = 'error';
        this.state.errorMessage = message;
      }
      this.emit(true);
    }
  }

  private async readLoop(port: WebSerialPort): Promise<void> {
    if (!port.readable) {
      await this.disconnect('Selected serial port has no readable stream.');
      return;
    }

    const decoder = new TextDecoder();
    const reader = port.readable.getReader();
    this.reader = reader;

    try {
      while (!this.readAbortRequested) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;

        const chunk = decoder.decode(value, { stream: true });
        const { lines, remainder } = extractSerialLines(this.lineBuffer, chunk);
        this.lineBuffer = remainder;

        let updated = false;
        for (const line of lines) {
          const parsed = parseSerialLine(line, Date.now());
          if (parsed) {
            this.state.rawSample = parsed;
            this.state.packetsReceived += 1;
            this.state.lastPacketAt = parsed.timestamp;
            updated = true;
          }
        }
        if (updated) {
          this.emit(false);
        }
      }
    } catch (err) {
      if (!this.readAbortRequested) {
        const msg =
          err instanceof Error ? err.message : 'Serial read interrupted.';
        await this.disconnect(msg);
        return;
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore already released lock
      }
      this.reader = null;
    }
  }

  public async disconnect(reason?: string): Promise<void> {
    this.readAbortRequested = true;
    const activeReader = this.reader;
    const activePort = this.port;

    if (activeReader) {
      try {
        await activeReader.cancel();
      } catch {
        // Ignore cancel failures during abrupt USB unplug
      }
    }

    if (activePort) {
      activePort.removeEventListener?.('disconnect', this.onHardwareDisconnect);
      try {
        await activePort.close();
      } catch {
        // Ignore close errors if port already closed
      }
    }

    this.port = null;
    this.reader = null;
    this.lineBuffer = '';
    this.state.controlMode = 'touchpad';
    this.state.status = reason ? 'error' : this.isSupported() ? 'disconnected' : 'unsupported';
    this.state.errorMessage = reason ?? null;
    this.state.portLabel = null;
    this.state.processed = {
      pitchAxis: 0,
      rollAxis: 0,
      yawAxis: 0,
      fireHeld: false,
    };
    this.emit(true);
  }

  private emit(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastNotifyAt < 75) return;
    this.lastNotifyAt = now;
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const esp32Controller = new Esp32SerialController();

export async function connectESP32(baudRate = 115200): Promise<void> {
  return esp32Controller.connect(baudRate);
}

export async function disconnectESP32(reason?: string): Promise<void> {
  return esp32Controller.disconnect(reason);
}

export async function readSerialData(): Promise<void> {
  // Handled continuously via Esp32SerialController readLoop
}

export function parseControllerData(line: string) {
  return parseSerialLine(line, Date.now());
}

export function updateControllerState(roll: number, pitch: number, button: number) {
  // Manual state injection helper
}

export function applyControllerInput(deltaTime: number) {
  return esp32Controller.stepSmoothing(deltaTime);
}

