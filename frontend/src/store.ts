import { api, ApiError } from "./api.js";
import type { Device, DeviceState, Meta, Room, Target, User } from "./types.js";
import { toast } from "./ui.js";

type DeviceListener = (changed: Device[]) => void;
type TickListener = () => void;

const OPTIMISTIC = new Set(["light", "curtains", "thermostat", "lock", "purifier", "tv", "speaker", "socket", "alarm", "kettle"]);

class Store {
  user: User | null = null;
  rooms: Room[] = [];
  meta: Meta | null = null;
  devices = new Map<number, Device>();
  private deviceListeners = new Set<DeviceListener>();
  private tickListeners = new Set<TickListener>();
  private pending = new Map<number, number>();
  private timer: number | undefined;
  private polling = false;

  get isAdmin(): boolean {
    return this.user?.role === "admin";
  }

  async loadBase(): Promise<void> {
    const [rooms, meta, devices] = await Promise.all([api.rooms(), api.meta(), api.devices()]);
    this.rooms = rooms;
    this.meta = meta;
    this.devices.clear();
    devices.forEach((d) => this.devices.set(d.id, d));
  }

  roomName(slug: string): string {
    return this.rooms.find((r) => r.slug === slug)?.name ?? slug;
  }

  list(filter?: (d: Device) => boolean): Device[] {
    const order = new Map(this.rooms.map((r) => [r.slug, r.sort_order]));
    return Array.from(this.devices.values())
      .filter((d) => (filter ? filter(d) : true))
      .sort((a, b) => (order.get(a.room) ?? 99) - (order.get(b.room) ?? 99) || a.id - b.id);
  }

  onDevices(fn: DeviceListener): () => void {
    this.deviceListeners.add(fn);
    return () => this.deviceListeners.delete(fn);
  }

  onTick(fn: TickListener): () => void {
    this.tickListeners.add(fn);
    return () => this.tickListeners.delete(fn);
  }

  clearListeners(): void {
    this.deviceListeners.clear();
    this.tickListeners.clear();
  }

  private emit(changed: Device[]): void {
    if (!changed.length) return;
    this.deviceListeners.forEach((fn) => {
      try {
        fn(changed);
      } catch (e) {
        console.error(e);
      }
    });
  }

  setDevices(list: Device[]): void {
    const changed: Device[] = [];
    const seen = new Set<number>();
    for (const d of list) {
      seen.add(d.id);
      if (this.pending.has(d.id)) continue;
      const prev = this.devices.get(d.id);
      if (!prev || JSON.stringify(prev.state) !== JSON.stringify(d.state) || prev.is_online !== d.is_online || prev.name !== d.name || prev.room !== d.room || prev.room_name !== d.room_name || prev.plan_x !== d.plan_x || prev.plan_y !== d.plan_y) {
        this.devices.set(d.id, d);
        changed.push(d);
      } else {
        prev.power = d.power;
        prev.active = d.active;
      }
    }
    let removed = false;
    for (const id of Array.from(this.devices.keys())) {
      if (!seen.has(id)) {
        this.devices.delete(id);
        removed = true;
      }
    }
    this.emit(changed);
    if (removed) this.emit(this.list());
  }

  upsert(devices: Device[]): void {
    devices.forEach((d) => this.devices.set(d.id, d));
    this.emit(devices);
  }

  private hold(id: number): () => void {
    this.pending.set(id, (this.pending.get(id) ?? 0) + 1);
    return () => {
      const n = (this.pending.get(id) ?? 1) - 1;
      if (n <= 0) this.pending.delete(id);
      else this.pending.set(id, n);
    };
  }

  async control(id: number, patch: DeviceState): Promise<Device | null> {
    const device = this.devices.get(id);
    if (!device) return null;
    const release = this.hold(id);
    const before = device.state;
    if (OPTIMISTIC.has(device.type)) {
      const optimistic = { ...device, state: { ...device.state, ...patch } };
      if (device.type === "thermostat" && typeof patch.target === "number") optimistic.state.target = Math.round(patch.target * 2) / 2;
      this.devices.set(id, optimistic);
      this.emit([optimistic]);
    }
    try {
      const result = await api.setState(id, patch);
      release();
      this.devices.set(id, result);
      this.emit([result]);
      return result;
    } catch (e) {
      release();
      const current = this.devices.get(id);
      if (current) {
        const reverted = { ...current, state: before };
        this.devices.set(id, reverted);
        this.emit([reverted]);
      }
      toast(e instanceof ApiError ? e.message : "Не удалось выполнить команду", "error");
      return null;
    }
  }

  async bulk(target: Target, state: DeviceState, successMessage?: string): Promise<number> {
    try {
      const result = await api.bulk(target, state);
      this.upsert(result.updated);
      if (result.errors.length) toast(result.errors[0], "warning");
      else if (successMessage) toast(successMessage, "success");
      return result.updated.length;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Не удалось выполнить команду", "error");
      return 0;
    }
  }

  async refresh(): Promise<void> {
    try {
      this.setDevices(await api.devices());
    } catch {
      return;
    }
  }

  startPolling(interval = 2500): void {
    if (this.polling) return;
    this.polling = true;
    const loop = async () => {
      if (!this.polling) return;
      if (!document.hidden) {
        await this.refresh();
        this.tickListeners.forEach((fn) => {
          try {
            fn();
          } catch (e) {
            console.error(e);
          }
        });
      }
      this.timer = window.setTimeout(loop, interval);
    };
    this.timer = window.setTimeout(loop, interval);
  }

  stopPolling(): void {
    this.polling = false;
    window.clearTimeout(this.timer);
  }

  reset(): void {
    this.stopPolling();
    this.clearListeners();
    this.user = null;
    this.devices.clear();
    this.rooms = [];
  }
}

export const store = new Store();
