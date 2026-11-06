// Typed API client for the Box Manager backend (FastAPI, /api prefix).

export type Role = "manager" | "technician";

export type Session = { name: string; role: Role };

export type MaterialItem = { name: string; qty: number; note: string };

export type BoxSummary = {
  id: string;
  name: string;
  color: string;
  icon: string;
  assigned: string[];
  total: number;
};

export type BoxDetail = BoxSummary & { materials: MaterialItem[] };

export type HistoryEntry = {
  id: string;
  box_name: string;
  user: string;
  role: string;
  material: string;
  action: "add" | "sub" | "set";
  delta: number;
  before: number;
  after: number;
  created_at: string;
};

export type SearchRow = { box_name: string; box_color: string; material: string; qty: number };

const BASE = `${process.env.EXPO_PUBLIC_BACKEND_URL}/api`;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const raw = data && (data.detail ?? data.message);
    const detail = typeof raw === "string" ? raw : "حدث خطأ، حاول مرة أخرى";
    throw new ApiError(detail, res.status);
  }
  return data as T;
}

export const api = {
  login: (body: { role: Role; name: string; pin?: string }) =>
    request<Session>("/auth/login", { method: "POST", body: JSON.stringify(body) }),

  technicians: () => request<{ technicians: string[] }>("/technicians"),

  boxes: (role: Role, name: string) =>
    request<BoxSummary[]>(`/boxes?role=${encodeURIComponent(role)}&name=${encodeURIComponent(name)}`),

  box: (id: string, role: Role, name: string, code: string) =>
    request<BoxDetail>(
      `/boxes/${id}?role=${encodeURIComponent(role)}&name=${encodeURIComponent(name)}&code=${encodeURIComponent(code)}`,
    ),

  changeQty: (
    id: string,
    body: { material: string; action: "inc" | "dec" | "set"; value: number; user: string; role: Role; code: string },
  ) => request<{ changed: boolean; qty: number; total: number }>(`/boxes/${id}/qty`, { method: "POST", body: JSON.stringify(body) }),

  verifyCode: (id: string, code: string) =>
    request<{ ok: boolean }>(`/boxes/${id}/verify-code`, { method: "POST", body: JSON.stringify({ code }) }),

  verifyMaster: (code: string) =>
    request<{ ok: boolean }>("/auth/master", { method: "POST", body: JSON.stringify({ code }) }),

  changeMasterCode: (current: string, next: string) =>
    request<{ ok: boolean }>("/settings/master-code?role=manager", {
      method: "PUT",
      body: JSON.stringify({ current, new: next }),
    }),

  history: (boxName: string) =>
    request<HistoryEntry[]>(`/history?role=manager&box_name=${encodeURIComponent(boxName)}`),

  search: (q: string) => request<SearchRow[]>(`/search?role=manager&q=${encodeURIComponent(q)}`),

  materials: () => request<{ name: string }[]>("/materials"),

  createMaterial: (name: string) =>
    request<{ ok: boolean }>("/materials", { method: "POST", body: JSON.stringify({ name }) }),

  createBox: (body: { name: string }) =>
    request<BoxSummary>("/boxes", { method: "POST", body: JSON.stringify(body) }),

  updateBox: (id: string, body: { name?: string; assigned?: string[] }) =>
    request<BoxSummary>(`/boxes/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
};

export const qk = {
  boxes: (role: Role, name: string) => ["boxes", role, name] as const,
  box: (id: string, code: string) => ["box", id, code] as const,
  history: (box: string) => ["history", box] as const,
  search: (q: string) => ["search", q] as const,
  materials: () => ["materials"] as const,
  technicians: () => ["technicians"] as const,
};
