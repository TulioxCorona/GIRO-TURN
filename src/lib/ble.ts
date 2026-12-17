// Capa que traduce la API Web Bluetooth (la que usa gan-web-bluetooth)
// al Bluetooth nativo de Android mediante @capacitor-community/bluetooth-le.
import { BleClient, type ScanResult } from '@capacitor-community/bluetooth-le';
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();

/** Por ahora solo cubos GAN. */
const CUBE_PREFIXES = ['GAN', 'gan', 'Gan'];
let initialized = false;

export async function initBle() {
  if (initialized) return;
  await BleClient.initialize({ androidNeverForLocation: true });
  initialized = true;
}

export async function bluetoothEnabled(): Promise<boolean> {
  try { return await BleClient.isEnabled(); } catch { return false; }
}

export async function askEnableBluetooth() {
  try { await BleClient.requestEnable(); } catch { /* el usuario lo rechazó */ }
}

export interface FoundCube { id: string; name: string; rssi: number }

/** Busca cubos cercanos. Llama onFound por cada cubo nuevo o actualizado. */
export async function scanCubes(onFound: (c: FoundCube) => void): Promise<() => Promise<void>> {
  await initBle();
  await BleClient.requestLEScan({ allowDuplicates: false }, (r: ScanResult) => {
    const name = r.device.name || r.localName || '';
    if (!CUBE_PREFIXES.some((p) => name.startsWith(p))) return;
    onFound({ id: r.device.deviceId, name, rssi: r.rssi ?? -100 });
  });
  return async () => { try { await BleClient.stopLEScan(); } catch { /* ya detenido */ } };
}

// ---------- Objetos con la forma de Web Bluetooth ----------

type Listener = (evt: any) => void;

class Emitter {
  private ls = new Map<string, Set<Listener>>();
  addEventListener(t: string, f: Listener) {
    if (!this.ls.has(t)) this.ls.set(t, new Set());
    this.ls.get(t)!.add(f);
  }
  removeEventListener(t: string, f: Listener) { this.ls.get(t)?.delete(f); }
  emit(t: string, evt: any) { this.ls.get(t)?.forEach((f) => f(evt)); }
}

class ShimCharacteristic extends Emitter {
  value: DataView | null = null;
  constructor(
    private deviceId: string,
    private serviceUuid: string,
    public uuid: string,
    public properties: { write?: boolean; writeWithoutResponse?: boolean; read?: boolean; notify?: boolean },
  ) { super(); }

  async readValue() {
    const v = await BleClient.read(this.deviceId, this.serviceUuid, this.uuid);
    this.value = v;
    return v;
  }
  async writeValueWithResponse(data: BufferSource) {
    await BleClient.write(this.deviceId, this.serviceUuid, this.uuid, toView(data));
  }
  async writeValueWithoutResponse(data: BufferSource) {
    await BleClient.writeWithoutResponse(this.deviceId, this.serviceUuid, this.uuid, toView(data));
  }

  async startNotifications() {
    await BleClient.startNotifications(this.deviceId, this.serviceUuid, this.uuid, (v) => {
      this.value = v;
      this.emit('characteristicvaluechanged', { target: this });
    });
    return this;
  }
  async stopNotifications() {
    try { await BleClient.stopNotifications(this.deviceId, this.serviceUuid, this.uuid); } catch { /* sin conexión */ }
    return this;
  }
  async writeValue(data: BufferSource) {
    const dv = toView(data);
    if (this.properties.write || !this.properties.writeWithoutResponse) {
      await BleClient.write(this.deviceId, this.serviceUuid, this.uuid, dv);
    } else {
      await BleClient.writeWithoutResponse(this.deviceId, this.serviceUuid, this.uuid, dv);
    }
  }
}

function toView(data: BufferSource): DataView {
  if (data instanceof ArrayBuffer) return new DataView(data);
  const v = data as ArrayBufferView;
  return new DataView(v.buffer, v.byteOffset, v.byteLength);
}

/** UUID de 16 bits o de 128 bits a 128 bits en minúsculas. */
const uuid128 = (u: string) => (/^[0-9a-f]{4}$/i.test(u) ? `0000${u}-0000-1000-8000-00805f9b34fb` : u).toLowerCase();

class ShimService {
  private cache = new Map<string, ShimCharacteristic>();
  constructor(private deviceId: string, public uuid: string, private chars: any[]) {}
  private make(c: any) {
    if (!this.cache.has(c.uuid)) this.cache.set(c.uuid, new ShimCharacteristic(this.deviceId, this.uuid, c.uuid, c.properties || {}));
    return this.cache.get(c.uuid)!;
  }
  async getCharacteristic(uuid: string) {
    const c = this.chars.find((x) => uuid128(x.uuid) === uuid128(uuid));
    if (!c) throw new Error('Característica no encontrada: ' + uuid);
    return this.make(c);
  }
  async getCharacteristics() { return this.chars.map((c) => this.make(c)); }
}

export class ShimDevice extends Emitter {
  connected = false;
  gatt: any;
  /** Un solo objeto por servicio: así las notificaciones siempre llegan a quien las escucha. */
  private services: ShimService[] | null = null;
  constructor(public id: string, public name: string) {
    super();
    const self = this;
    const loadServices = async () => {
      if (!self.services) {
        const list = await BleClient.getServices(self.id);
        self.services = list.map((s) => new ShimService(self.id, s.uuid, s.characteristics));
      }
      return self.services;
    };
    this.gatt = {
      get connected() { return self.connected; },
      device: self,
      async connect() {
        // Algunas librerías piden conectar dos veces; la segunda no debe reconectar.
        if (self.connected) return self.gatt;
        self.services = null;
        await initBle();
        await BleClient.connect(self.id, () => {
          self.connected = false;
          self.emit('gattserverdisconnected', { target: self });
        }, { timeout: 12000 });
        self.connected = true;
        return self.gatt;
      },
      disconnect() { self.connected = false; self.services = null; BleClient.disconnect(self.id).catch(() => {}); },
      async getPrimaryServices() { return loadServices(); },
      async getPrimaryService(uuid: string) {
        const s = (await loadServices()).find((x) => uuid128(x.uuid) === uuid128(uuid));
        if (!s) throw new Error('Servicio no encontrado: ' + uuid);
        return s;
      },
    };
  }
}

/** Instala un navigator.bluetooth falso que entrega el dispositivo ya elegido. */
export function installBluetoothShim(device: ShimDevice) {
  (navigator as any).bluetooth = {
    requestDevice: async () => device,
    getAvailability: async () => true,
  };
}
