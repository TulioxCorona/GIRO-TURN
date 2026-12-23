// Estado global de la conexión con el cubo.
import { connectGanCube, type GanCubeEvent } from 'gan-web-bluetooth';
import type { Observable } from 'rxjs';

type Cmd = 'REQUEST_HARDWARE' | 'REQUEST_FACELETS' | 'REQUEST_BATTERY' | 'REQUEST_RESET';

/** Lo mismo para cualquier marca: eventos del cubo, comandos y desconexión. */
interface Conn {
  brand: 'GAN';
  events$: Observable<GanCubeEvent>;
  send(type: Cmd): Promise<void>;
  disconnect(): Promise<void>;
}

async function openConnection(id: string, _name: string, _onStatus?: (t: string) => void): Promise<Conn> {
  // En Android el id del dispositivo es su MAC: la librería la usa para la llave de cifrado.
  const g = await connectGanCube(async () => id);
  return { brand: 'GAN', events$: g.events$, send: (type) => g.sendCubeCommand({ type }), disconnect: () => g.disconnect() };
}
import { ShimDevice, installBluetoothShim, isNative, initBle, bluetoothEnabled, askEnableBluetooth } from './ble';
import { SOLVED, applyMove, parseMove, applyMoves, invertMove } from './cube-state';

export type Status = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'demo';

export interface MoveEntry { id: number; move: string; face: string; t: number; cubeTs: number | null; localTs: number | null }
export interface HwInfo { name?: string; sw?: string; hw?: string; date?: string; gyro?: boolean }
export interface LogEntry { t: number; text: string }

type Listener = {
  move?: (move: string, next: string, entry: MoveEntry) => void;
  /** Giro que se perdió y llegó tarde: el estado ya lo incluía, pero falta en la lista de giros. */
  late?: (move: string, entry: MoveEntry) => void;
  facelets?: (s: string) => void;
  corrected?: () => void;
  gyro?: (q: { x: number; y: number; z: number; w: number }) => void;
};

const SAVED_KEY = 'giro.lastCube';

function loadSaved(): { id: string; name: string } | null {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) || 'null'); } catch { return null; }
}

class CubeStore {
  status = $state<Status>('idle');
  deviceName = $state('');
  deviceId = $state('');
  battery = $state<number | null>(null);
  hw = $state<HwInfo>({});
  facelets = $state(SOLVED);
  moves = $state<MoveEntry[]>([]);
  moveCount = $state(0);
  gyroOn = $state(localStorage.getItem('giro.gyro') !== 'off');
  setGyro(on: boolean) { this.gyroOn = on; localStorage.setItem('giro.gyro', on ? 'on' : 'off'); }
  message = $state('');
  /** Texto técnico del último fallo, para poder reportarlo. */
  lastError = $state('');
  log = $state<LogEntry[]>([]);
  saved = $state(loadSaved());

  private conn: Conn | null = null;
  private listeners = new Set<Listener>();
  /** Número de serie del último estado completo que mandó el cubo (0–255, circular). */
  private stateSerial: number | null = null;
  private userDisconnect = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private batteryTimer: ReturnType<typeof setInterval> | null = null;
  private demoTimer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;
  /** En modo de prueba, de dónde sacar la mezcla (el cronómetro la pone). */
  demoSource: (() => string) | null = null;

  on(l: Listener) { this.listeners.add(l); return () => this.listeners.delete(l); }

  private note(text: string) {
    this.log = [{ t: Date.now(), text }, ...this.log].slice(0, 40);
  }

  // ---------- Conexión ----------

  async ensureBluetooth(): Promise<boolean> {
    if (!isNative) return true;
    await initBle();
    if (await bluetoothEnabled()) return true;
    await askEnableBluetooth();
    return bluetoothEnabled();
  }

  async connect(id: string, name: string, quiet = false) {
    this.stopDemo();
    this.clearRetry();
    this.userDisconnect = false;
    if (!quiet) this.status = 'connecting';
    this.message = '';
    try {
      const device = new ShimDevice(id, name);
      installBluetoothShim(device);
      const conn = await openConnection(id, name);
      this.conn = conn;
      this.deviceId = id;
      this.deviceName = name;
      this.status = 'connected';
      this.saved = { id, name };
      localStorage.setItem(SAVED_KEY, JSON.stringify(this.saved));
      this.note('Conectado a ' + name);
      conn.events$.subscribe((e) => this.onEvent(e));
      await conn.send('REQUEST_HARDWARE').catch(() => {});
      await conn.send('REQUEST_FACELETS').catch(() => {});
      await conn.send('REQUEST_BATTERY').catch(() => {});
      this.batteryTimer = setInterval(() => this.conn?.send('REQUEST_BATTERY').catch(() => {}), 60000);
    } catch (err: any) {
      this.conn = null;
      if (this.status === 'reconnecting') throw err;
      this.status = 'idle';
      this.message = quiet ? '' : 'No se pudo conectar. Gira una cara para despertar el cubo y vuelve a intentarlo.';
      this.lastError = quiet ? '' : String(err?.message || err);
      this.note('Fallo al conectar: ' + (err?.message || err));
    }
  }

  /** Al abrir la app intenta reconectar al último cubo sin molestar. */
  async autoConnect() {
    if (!isNative || !this.saved || this.status !== 'idle') return;
    if (!(await bluetoothEnabled())) return;
    await this.connect(this.saved.id, this.saved.name, true);
  }

  async disconnect() {
    this.userDisconnect = true;
    this.clearRetry();
    this.stopDemo();
    const c = this.conn;
    this.conn = null;
    this.cleanupTimers();
    this.status = 'idle';
    if (c) await c.disconnect().catch(() => {});
    this.note('Desconectado por ti');
  }

  forget() {
    localStorage.removeItem(SAVED_KEY);
    this.saved = null;
  }

  private cleanupTimers() {
    if (this.batteryTimer) clearInterval(this.batteryTimer);
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.batteryTimer = this.syncTimer = null;
  }

  private clearRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private startReconnect() {
    this.status = 'reconnecting';
    this.note('Se perdió la conexión, reconectando');
    const delays = [800, 1500, 2500, 4000, 6000, 8000, 10000, 15000, 15000, 20000];
    let attempt = 0;
    const tryOnce = async () => {
      if (this.status !== 'reconnecting') return;
      try {
        await this.connect(this.deviceId, this.deviceName, true);
      } catch {
        attempt++;
        if (attempt >= delays.length) {
          this.status = 'idle';
          this.message = 'El cubo no respondió. Puede estar apagado o con poca batería.';
          this.note('Reconexión abandonada');
          return;
        }
        this.retryTimer = setTimeout(tryOnce, delays[attempt]);
      }
    };
    this.retryTimer = setTimeout(tryOnce, delays[0]);
  }

  // ---------- Eventos del cubo ----------

  private onEvent(e: GanCubeEvent) {
    switch (e.type) {
      case 'MOVE': {
        // Un giro recuperado (llega después del estado) que ya va incluido en el último estado
        // que mandó el cubo no se vuelve a aplicar: eso duplicaba giros y volvía loca la vista.
        const ser = (e as any).serial;
        if (this.stateSerial != null && typeof ser === 'number') {
          const d = (ser - this.stateSerial + 256) % 256;
          if (d === 0 || d > 128) {
            const p = parseMove(e.move);
            const late: MoveEntry = { id: ++this.seq, move: e.move, face: p?.face ?? '', t: performance.now(), cubeTs: e.cubeTimestamp ?? null, localTs: e.localTimestamp ?? null };
            if (p) this.listeners.forEach((l) => l.late?.(e.move, late));
            break;
          }
        }
        this.handleMove(e.move, e.cubeTimestamp ?? null, e.localTimestamp ?? null, true);
        break;
      }
      case 'FACELETS':
        if (typeof (e as any).serial === 'number') this.stateSerial = (e as any).serial;
        if (e.facelets !== this.facelets) {
          this.listeners.forEach((l) => l.corrected?.());
          if (this.moveCount > 0 && this.facelets !== SOLVED) this.note('Estado corregido con el cubo');
          this.facelets = e.facelets;
          this.listeners.forEach((l) => l.facelets?.(e.facelets));
        }
        break;
      case 'GYRO':
        // Siempre se reparte: la vista decide si lo usa, el cronómetro lo graba para las repeticiones.
        this.listeners.forEach((l) => l.gyro?.(e.quaternion));
        break;
      case 'BATTERY': this.battery = e.batteryLevel; break;
      case 'HARDWARE':
        this.hw = { name: e.hardwareName, sw: e.softwareVersion, hw: e.hardwareVersion, date: e.productDate, gyro: e.gyroSupported };
        break;
      case 'DISCONNECT':
        this.conn = null;
        this.stateSerial = null;
        this.cleanupTimers();
        if (this.userDisconnect) { this.status = 'idle'; return; }
        this.startReconnect();
        break;
    }
  }

  private handleMove(move: string, cubeTs: number | null = null, localTs: number | null = null, real = false) {
    const p = parseMove(move);
    if (!p) return;
    const next = applyMove(this.facelets, p);
    this.facelets = next;
    this.moveCount++;
    const now = performance.now();
    const entry: MoveEntry = { id: ++this.seq, move, face: p.face, t: now, cubeTs: cubeTs ?? (real ? null : now), localTs: localTs ?? (real ? null : now) };
    this.moves = [...this.moves.slice(-59), entry];
    this.listeners.forEach((l) => l.move?.(move, next, entry));
    // Tras una pausa, se compara con el estado real del cubo para corregir desfases.
    if (this.conn) {
      if (this.syncTimer) clearTimeout(this.syncTimer);
      this.syncTimer = setTimeout(() => this.conn?.send('REQUEST_FACELETS').catch(() => {}), 700);
    }
  }

  // ---------- Acciones ----------

  /** El cubo físico está resuelto: se reinicia el estado en el cubo y en la app. */
  async markSolved() {
    if (this.conn) await this.conn.send('REQUEST_RESET').catch(() => {});
    this.facelets = SOLVED;
    this.listeners.forEach((l) => l.facelets?.(SOLVED));
    this.note('Marcado como resuelto');
  }

  clearMoves() { this.moves = []; this.moveCount = 0; }

  // ---------- Demostración sin cubo ----------

  startDemo() {
    this.stopDemo();
    this.status = 'demo';
    this.deviceName = 'Cubo de prueba';
    this.battery = 82;
    this.hw = { name: 'Simulado', gyro: false };
    this.facelets = SOLVED;
    this.listeners.forEach((l) => l.facelets?.(SOLVED));
    const faces = ['U', 'R', 'F', 'D', 'L', 'B'];
    const suf = ['', "'", '2'];
    const run = () => {
      const fromTimer = this.demoSource?.() || '';
      const scramble: string[] = fromTimer ? fromTimer.split(' ') : [];
      let last = '';
      for (let i = 0; !fromTimer && i < 18; i++) {
        let f; do { f = faces[Math.floor(Math.random() * 6)]; } while (f === last);
        last = f;
        scramble.push(f + suf[Math.floor(Math.random() * 3)]);
      }
      const seq = [...scramble, ...scramble.slice().reverse().map(invertMove)];
      let i = 0;
      const step = () => {
        if (this.status !== 'demo') return;
        if (i < seq.length) {
          for (const m of seq[i].endsWith('2') ? [seq[i][0], seq[i][0]] : [seq[i]]) this.handleMove(m);
          i++;
          this.demoTimer = setTimeout(step, i === scramble.length ? 2600 : 150 + Math.random() * 120);
        } else {
          this.demoTimer = setTimeout(run, 1800);
        }
      };
      step();
    };
    this.demoTimer = setTimeout(run, 400);
  }

  stopDemo() {
    if (this.demoTimer) clearTimeout(this.demoTimer);
    this.demoTimer = null;
    if (this.status === 'demo') {
      this.status = 'idle';
      this.facelets = SOLVED;
      this.listeners.forEach((l) => l.facelets?.(SOLVED));
      this.clearMoves();
    }
  }
}

export const cube = new CubeStore();
export { applyMoves };
