export type Role = "resident" | "admin";

export type DeviceType =
  | "light"
  | "thermostat"
  | "curtains"
  | "vacuum"
  | "lock"
  | "alarm"
  | "kettle"
  | "washer"
  | "purifier"
  | "tv"
  | "speaker"
  | "socket"
  | "water";

export type DeviceState = { [key: string]: any };

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface Session {
  token: string;
  user: User;
}

export interface Room {
  id: number;
  slug: string;
  name: string;
  icon: string;
  plan_x: number;
  plan_y: number;
  plan_w: number;
  plan_h: number;
  sort_order: number;
}

export interface Device {
  id: number;
  room_id: number;
  room: string;
  room_name: string;
  name: string;
  type: DeviceType;
  state: DeviceState;
  power_w: number;
  is_online: boolean;
  plan_x: number | null;
  plan_y: number | null;
  updated_at: string;
  power: number;
  active: boolean;
}

export interface Target {
  type?: DeviceType;
  room?: string;
  name?: string;
  id?: number;
}

export interface SceneAction {
  target: Target;
  state: DeviceState;
}

export interface Scene {
  id: number;
  name: string;
  icon: string;
  description: string;
  color: string;
  actions: SceneAction[];
}

export interface Automation {
  id: number;
  name: string;
  run_at: string;
  target: Target;
  state: DeviceState;
  enabled: boolean;
  last_run_on: string | null;
  created_by: number | null;
  created_by_name: string | null;
}

export type EventKind = "info" | "success" | "warning" | "danger";
export type EventSource = "user" | "scene" | "automation" | "system" | "assistant";

export interface HomeEvent {
  id: number;
  created_at: string;
  kind: EventKind;
  source: EventSource;
  message: string;
  device_id: number | null;
  user_name: string | null;
}

export interface Dashboard {
  lights_on: number;
  lights_total: number;
  avg_temp: number | null;
  avg_humidity: number | null;
  power: number;
  devices_total: number;
  devices_active: number;
  outside_temp: number;
  phase: string;
  security: { locked: boolean | null; alarm: string | null; triggered: boolean; leak: boolean };
}

export interface TimelineMark {
  time: string;
  name: string;
  hour?: number;
}

export interface Timeline {
  hour: number;
  phase: string;
  kelvin: number;
  outside_temp: number;
  power: number;
  devices: Device[];
  fired: TimelineMark[];
  next: TimelineMark | null;
  markers: TimelineMark[];
}

export interface Meta {
  types: Record<DeviceType, string>;
  thermostat_modes: Record<string, string>;
  alarm_modes: Record<string, string>;
  purifier_modes: Record<string, string>;
  vacuum_statuses: Record<string, string>;
  washer_statuses: Record<string, string>;
  tv_sources: string[];
  stations: string[];
  washer_programs: Record<string, number>;
  kettle_targets: number[];
}

export interface GalleryPhoto {
  url: string;
  title: string;
}

export interface BulkResult {
  updated: Device[];
  errors: string[];
}

export interface EnergyPoint {
  t: string;
  label: string;
  kwh: number;
  current: boolean;
}

export interface EnergyCategory {
  key: string;
  label: string;
  kwh: number;
  share: number;
}

export interface EnergyDevice {
  id: number;
  name: string;
  type: DeviceType;
  room: string;
  room_name: string;
  kwh: number;
  cost: number;
  share: number;
  power_now: number;
}

export interface EnergyTip {
  icon: string;
  title: string;
  text: string;
  saving: number | null;
}

export interface EnergySummary {
  period: "day" | "week" | "month";
  period_label: string;
  unit: "hour" | "day";
  tariff: number;
  series: EnergyPoint[];
  total_kwh: number;
  cost: number;
  previous_kwh: number;
  change: number | null;
  average_kwh: number;
  daily_kwh: number;
  daily_plan: number;
  forecast_month_cost: number;
  rating: { letter: string; index: number; limit: number | null };
  rating_scale: Array<{ letter: string; limit: number | null }>;
  power_now: number;
  categories: EnergyCategory[];
  top: EnergyDevice[];
  rooms: Array<{ room: string; room_name: string; kwh: number }>;
  tips: EnergyTip[];
}

export interface ClimatePoint {
  t: string;
  temperature: number;
  humidity: number;
  target: number;
}

export interface ClimateSeries {
  device_id: number;
  name: string;
  room: string;
  room_name: string;
  floor: boolean;
  min: number;
  max: number;
  points: ClimatePoint[];
}

export interface AssistantResult {
  understood: boolean;
  reply: string;
  actions: string[];
  errors?: string[];
  devices: Device[];
  examples?: string[];
}

export interface PlanSave {
  rooms: Array<{ id: number; name?: string; icon?: string; plan_x: number; plan_y: number; plan_w: number; plan_h: number }>;
  devices: Array<{ id: number; room_id: number; plan_x: number | null; plan_y: number | null }>;
}
