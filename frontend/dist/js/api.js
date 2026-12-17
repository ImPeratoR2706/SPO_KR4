const TOKEN_KEY = "domovoy-token";
export function getToken() {
    try {
        return localStorage.getItem(TOKEN_KEY);
    }
    catch {
        return null;
    }
}
export function setToken(token) {
    try {
        if (token)
            localStorage.setItem(TOKEN_KEY, token);
        else
            localStorage.removeItem(TOKEN_KEY);
    }
    catch {
        return;
    }
}
export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
let unauthorizedHandler = null;
export function onUnauthorized(handler) {
    unauthorizedHandler = handler;
}
function detailMessage(detail) {
    if (typeof detail === "string")
        return detail;
    if (Array.isArray(detail)) {
        return detail
            .map((d) => {
            const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : "";
            return field ? `${field}: ${d.msg}` : d.msg;
        })
            .join("; ");
    }
    return "Ошибка запроса к серверу";
}
async function request(method, path, body) {
    const headers = { Accept: "application/json" };
    if (body !== undefined)
        headers["Content-Type"] = "application/json";
    const token = getToken();
    if (token)
        headers["Authorization"] = `Bearer ${token}`;
    let response;
    try {
        response = await fetch(`/api${path}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    }
    catch {
        throw new ApiError(0, "Сервер недоступен — проверьте, что бэкенд запущен");
    }
    const text = await response.text();
    let data = null;
    if (text) {
        try {
            data = JSON.parse(text);
        }
        catch {
            data = null;
        }
    }
    if (!response.ok) {
        if (response.status === 401 && token && unauthorizedHandler)
            unauthorizedHandler();
        throw new ApiError(response.status, detailMessage(data && data.detail));
    }
    return data;
}
function query(params) {
    const parts = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    return parts.length ? `?${parts.join("&")}` : "";
}
export const api = {
    login: (email, password) => request("POST", "/auth/login", { email, password }),
    register: (full_name, email, password) => request("POST", "/auth/register", { full_name, email, password }),
    demoLogin: (role) => request("POST", "/auth/demo-login", { role }),
    me: () => request("GET", "/auth/me"),
    rooms: () => request("GET", "/rooms"),
    meta: () => request("GET", "/meta"),
    dashboard: () => request("GET", "/dashboard"),
    timeline: (hour) => request("GET", `/timeline${query({ hour: hour.toFixed(3) })}`),
    gallery: () => request("GET", "/gallery"),
    devices: (room, type) => request("GET", `/devices${query({ room, type })}`),
    device: (id) => request("GET", `/devices/${id}`),
    setState: (id, state) => request("PATCH", `/devices/${id}/state`, { state }),
    bulk: (target, state) => request("POST", "/devices/bulk", { target, state }),
    scenes: () => request("GET", "/scenes"),
    runScene: (id) => request("POST", `/scenes/${id}/run`),
    automations: () => request("GET", "/automations"),
    createAutomation: (data) => request("POST", "/automations", data),
    toggleAutomation: (id, enabled) => request("PATCH", `/automations/${id}`, { enabled }),
    deleteAutomation: (id) => request("DELETE", `/automations/${id}`),
    runAutomation: (id) => request("POST", `/automations/${id}/run`),
    events: (limit = 50, kind, source) => request("GET", `/events${query({ limit, kind, source })}`),
    adminUsers: () => request("GET", "/admin/users"),
    adminCreateUser: (data) => request("POST", "/admin/users", data),
    adminUpdateUser: (id, data) => request("PATCH", `/admin/users/${id}`, data),
    adminDeleteUser: (id) => request("DELETE", `/admin/users/${id}`),
    adminCreateDevice: (data) => request("POST", "/admin/devices", data),
    adminUpdateDevice: (id, data) => request("PATCH", `/admin/devices/${id}`, data),
    adminDeleteDevice: (id) => request("DELETE", `/admin/devices/${id}`),
    adminUpdateRoom: (id, name) => request("PATCH", `/admin/rooms/${id}`, { name }),
    adminCreateRoom: (data) => request("POST", "/admin/rooms", data),
    adminDeleteRoom: (id) => request("DELETE", `/admin/rooms/${id}`),
    adminSavePlan: (data) => request("PUT", "/admin/plan", data),
    adminSettings: () => request("GET", "/admin/settings"),
    adminSaveSettings: (tariff, daily_kwh) => request("PUT", "/admin/settings", { tariff, daily_kwh }),
    assistant: (text) => request("POST", "/assistant/command", { text }),
    assistantExamples: () => request("GET", "/assistant/examples"),
    energy: (period) => request("GET", `/energy?period=${period}`),
    climateHistory: (hours) => request("GET", `/climate/history?hours=${hours}`),
};
