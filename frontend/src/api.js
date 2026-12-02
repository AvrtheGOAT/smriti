const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TOKEN_KEY = "smriti_token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: stay logged in for this tab only */
  }
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body, { raw = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Cannot reach the Smriti server. Is the backend running?");
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = await res.json();
      detail = typeof j.detail === "string" ? j.detail : "Some details are not valid. Please check and try again.";
    } catch {
      /* not JSON */
    }
    if (res.status === 401) setToken(null);
    throw new ApiError(res.status, detail);
  }
  return raw ? res : res.json();
}

export const api = {
  login: (email, password) => request("POST", "/auth/login", { email, password }),
  acceptInvite: (body) => request("POST", "/auth/accept-invite", body),
  me: () => request("GET", "/auth/me"),
  elders: () => request("GET", "/elders"),
  elder: (id) => request("GET", `/elders/${id}`),
  results: (id) => request("GET", `/elders/${id}/results`),
  alerts: (id) => request("GET", `/elders/${id}/alerts`),
  summary: (id) => request("GET", `/elders/${id}/summary`),
  members: (id) => request("GET", `/elders/${id}/members`),
  invite: (id, email, role) => request("POST", `/elders/${id}/invites`, { email, role }),
  ack: (alertId) => request("POST", `/alerts/${alertId}/ack`, {}),
  resolve: (alertId) => request("POST", `/alerts/${alertId}/resolve`, {}),
  reminders: (id) => request("GET", `/elders/${id}/reminders`),
  saveReminders: (id, reminders) => request("PUT", `/elders/${id}/reminders`, { reminders }),
  report: (id, month) => request("GET", `/elders/${id}/report.pdf?month=${month}`, undefined, { raw: true }),
  reminderLog: (id, start, end) => request("GET", `/elders/${id}/reminder-log?start=${start}&end=${end}`),
  vitals: (id, start, end) => request("GET", `/elders/${id}/vitals?start=${start}&end=${end}`),
  updateProfile: (id, body) => request("PATCH", `/elders/${id}/profile`, body),
  updateMe: (body) => request("PATCH", "/auth/me", body),
  records: (id) => request("GET", `/elders/${id}/records`),
  addRecord: (id, form) => request("POST", `/elders/${id}/records`, form),
  recordFile: (rid) => request("GET", `/records/${rid}/file`, undefined, { raw: true }),
  deleteRecord: (rid) => request("DELETE", `/records/${rid}`),
};
