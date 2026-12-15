/* Thin fetch wrapper for the Django REST API (session auth + CSRF). */

const BASE = import.meta.env.VITE_API_BASE ?? "/api";

export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: unknown) {
    super(message);
  }
}

function getCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Makes sure Django has set the csrftoken cookie (call once before the first POST). */
export async function ensureCsrf(): Promise<void> {
  if (!getCookie("csrftoken")) await fetch(`${BASE}/auth/csrf/`, { credentials: "include" });
}

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const url = new URL(`${BASE}${path}`, location.origin);
  Object.entries(opts.query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  });

  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    body = opts.body; // browser sets multipart boundary
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers["Content-Type"] = "application/json";
  }

  const method = opts.method ?? (body ? "POST" : "GET");
  if (method !== "GET") {
    await ensureCsrf();
    headers["X-CSRFToken"] = getCookie("csrftoken") ?? "";
  }

  const res = await fetch(url, { method, headers, body, credentials: "include" });
  const data: unknown = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok) {
    const detail = (data as { detail?: string } | null)?.detail ?? res.statusText;
    // Session expired mid-use → tell the app (AuthContext sends the user to /login)
    if ((res.status === 401 || res.status === 403) && /credentials|authenticated/i.test(detail)) {
      window.dispatchEvent(new CustomEvent("auth:expired"));
    }
    throw new ApiError(res.status, detail, data);
  }
  return data as T;
}
