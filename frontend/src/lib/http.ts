/* Thin fetch wrapper for the Django REST API (session cookie + CSRF header). */
const BASE = "/api";

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

function cookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export async function ensureCsrf() {
  if (!cookie("csrftoken")) await fetch(`${BASE}/auth/csrf/`, { credentials: "same-origin" });
}

type Query = Record<string, string | number | boolean | undefined | null>;

export async function request<T>(path: string, opts: { method?: string; body?: unknown; query?: Query } = {}): Promise<T> {
  const url = new URL(`${BASE}${path}`, location.origin);
  Object.entries(opts.query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  });
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers["Content-Type"] = "application/json";
  }
  const method = opts.method ?? (body ? "POST" : "GET");
  if (method !== "GET") {
    await ensureCsrf();
    headers["X-CSRFToken"] = cookie("csrftoken") ?? "";
  }
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "Can’t reach the server. Check your connection and try again.");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const detail = (data as { detail?: string } | null)?.detail ?? (res.status === 413 ? "This file is too large to upload." : res.statusText);
    if (res.status === 403 && /credentials|authenticat/i.test(detail)) window.dispatchEvent(new Event("auth:expired"));
    throw new ApiError(res.status, detail, (data as { fields?: Record<string, string> } | null)?.fields);
  }
  return data as T;
}

/** Tell every page to reload its data (after a change). */
export const refreshAll = () => window.dispatchEvent(new Event("cc:data"));
