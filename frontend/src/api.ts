import type {
  AssistantResult,
  Automation,
  ClimateSeries,
  EnergySummary,
  PlanSave,
  BulkResult,
  Dashboard,
  Device,
  DeviceState,
  GalleryPhoto,
  HomeEvent,
  Meta,
  Room,
  Scene,
  Session,
  Target,
  Timeline,
  User,
} from "./types.js";

const TOKEN_KEY = "domovoy-token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    return;
  }
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(handler: () => void): void {
  unauthorizedHandler = handler;
}

function detailMessage(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: any) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : "";
        return field ? `${field}: ${d.msg}` : d.msg;
      })
      .join("; ");
  }
  return "Ошибка запроса к серверу";
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Сервер недоступен — проверьте, что бэкенд запущен");
  }
  const text = await response.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    if (response.status === 401 && token && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(response.status, detailMessage(data && data.detail));
  }
  return data as T;
}

function query(params: Record<string, string | number | undefined | null>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export const api = {
  login: (email: string, password: string) => request<Session>("POST", "/auth/login", { email, password }),
  register: (full_name: string, email: string, password: string) =>
    request<Session>("POST", "/auth/register", { full_name, email, password }),
  demoLogin: (role: "resident" | "admin") => request<Session>("POST", "/auth/demo-login", { role }),
  me: () => request<User>("GET", "/auth/me"),

  rooms: () => request<Room[]>("GET", "/rooms"),
  meta: () => request<Meta>("GET", "/meta"),
  dashboard: () => request<Dashboard>("GET", "/dashboard"),
  timeline: (hour: number) => request<Timeline>("GET", `/timeline${query({ hour: hour.toFixed(3) })}`),
  gallery: () => request<GalleryPhoto[]>("GET", "/gallery"),

  devices: (room?: string, type?: string) => request<Device[]>("GET", `/devices${query({ room, type })}`),
  device: (id: number) => request<Device>("GET", `/devices/${id}`),
  setState: (id: number, state: DeviceState) => request<Device>("PATCH", `/devices/${id}/state`, { state }),
  bulk: (target: Target, state: DeviceState) => request<BulkResult>("POST", "/devices/bulk", { target, state }),

  scenes: () => request<Scene[]>("GET", "/scenes"),
  runScene: (id: number) =>
    request<{ scene: string; changed: number; errors: string[]; devices: Device[] }>("POST", `/scenes/${id}/run`),

  automations: () => request<Automation[]>("GET", "/automations"),
  createAutomation: (data: { name: string; time: string; target: Target; state: DeviceState }) =>
    request<Automation>("POST", "/automations", data),
  toggleAutomation: (id: number, enabled: boolean) => request<Automation>("PATCH", `/automations/${id}`, { enabled }),
  deleteAutomation: (id: number) => request<{ ok: boolean }>("DELETE", `/automations/${id}`),
  runAutomation: (id: number) =>
    request<{ changed: number; errors: string[]; devices: Device[] }>("POST", `/automations/${id}/run`),

  events: (limit = 50, kind?: string, source?: string) =>
    request<HomeEvent[]>("GET", `/events${query({ limit, kind, source })}`),

  adminUsers: () => request<User[]>("GET", "/admin/users"),
  adminCreateUser: (data: { full_name: string; email: string; password: string; role: string }) =>
    request<User>("POST", "/admin/users", data),
  adminUpdateUser: (id: number, data: Partial<{ full_name: string; role: string; is_active: boolean; password: string }>) =>
    request<User>("PATCH", `/admin/users/${id}`, data),
  adminDeleteUser: (id: number) => request<{ ok: boolean }>("DELETE", `/admin/users/${id}`),
  adminCreateDevice: (data: { room_id: number; name: string; type: string; power_w: number; rgb: boolean }) =>
    request<Device>("POST", "/admin/devices", data),
  adminUpdateDevice: (id: number, data: Partial<{ name: string; room_id: number; power_w: number; is_online: boolean }>) =>
    request<Device>("PATCH", `/admin/devices/${id}`, data),
  adminDeleteDevice: (id: number) => request<{ ok: boolean }>("DELETE", `/admin/devices/${id}`),
  adminUpdateRoom: (id: number, name: string) => request<Room>("PATCH", `/admin/rooms/${id}`, { name }),
  adminCreateRoom: (data: { name: string; icon: string; plan_x?: number; plan_y?: number; plan_w?: number; plan_h?: number }) =>
    request<Room>("POST", "/admin/rooms", data),
  adminDeleteRoom: (id: number) => request<{ ok: boolean }>("DELETE", `/admin/rooms/${id}`),
  adminSavePlan: (data: PlanSave) => request<{ rooms: Room[]; devices: Device[] }>("PUT", "/admin/plan", data),
  adminSettings: () => request<{ tariff: number; energy_plan: { daily_kwh: number } }>("GET", "/admin/settings"),
  adminSaveSettings: (tariff: number, daily_kwh?: number) =>
    request<{ tariff: number; energy_plan: { daily_kwh: number } }>("PUT", "/admin/settings", { tariff, daily_kwh }),

  assistant: (text: string) => request<AssistantResult>("POST", "/assistant/command", { text }),
  assistantExamples: () => request<string[]>("GET", "/assistant/examples"),
  energy: (period: "day" | "week" | "month") => request<EnergySummary>("GET", `/energy?period=${period}`),
  climateHistory: (hours: number) => request<ClimateSeries[]>("GET", `/climate/history?hours=${hours}`),
};
