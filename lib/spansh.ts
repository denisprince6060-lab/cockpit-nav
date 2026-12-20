const SPANSH = "https://spansh.co.uk";
const UA = "CockpitNav/1.0 (mobile Elite Dangerous navigator; spansh proxy)";

const hits = new Map<string, number[]>();

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") || "local";
}

export function rateLimit(ip: string, limit = 40, windowMs = 60_000, bucket = "default") {
  const now = Date.now();
  const key = `${ip}:${bucket}`;
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    throw new HttpError(429, "Too many requests. Wait a moment and try again.");
  }
  recent.push(now);
  hits.set(key, recent);
}

export function jsonError(err: unknown) {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Unexpected server error";
  return Response.json({ error: message }, { status: 502 });
}

export function cleanName(value: unknown, field: string, max = 80): string {
  if (typeof value !== "string") throw new HttpError(400, `${field} is required.`);
  const name = value.trim();
  if (!name) throw new HttpError(400, `${field} is required.`);
  if (name.length > max) throw new HttpError(400, `${field} is too long.`);
  if (/[\u0000-\u001f]/.test(name)) throw new HttpError(400, `${field} contains invalid characters.`);
  return name;
}

export function cleanQuery(value: string | null, min = 2, max = 64): string {
  const q = (value || "").trim();
  if (q.length < min) throw new HttpError(400, `Type at least ${min} characters.`);
  if (q.length > max) throw new HttpError(400, "Search text is too long.");
  return q;
}

export function num(value: unknown, field: string, min: number, max: number, fallback?: number): number {
  if (value == null || value === "") {
    if (fallback != null) return fallback;
    throw new HttpError(400, `${field} is required.`);
  }
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) throw new HttpError(400, `${field} must be a number.`);
  if (n < min || n > max) throw new HttpError(400, `${field} must be between ${min} and ${max}.`);
  return n;
}

export function jobId(value: string): string {
  const id = value.trim();
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) throw new HttpError(400, "Invalid job id.");
  return id;
}

export function marketId(value: string): string {
  if (!/^\d{1,20}$/.test(value)) throw new HttpError(400, "Invalid station id.");
  return value;
}

export function systemId(value: string): string {
  if (!/^\d{1,20}$/.test(value)) throw new HttpError(400, "Invalid system id.");
  return value;
}

async function spanshFetch(path: string, init: RequestInit = {}, timeoutMs = 20000): Promise<Response> {
  if (!path.startsWith("/api/")) throw new HttpError(500, "Invalid upstream path.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${SPANSH}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": UA,
        ...(init.headers || {}),
      },
      cache: "no-store",
    });
    return res;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new HttpError(504, "Spansh took too long to respond. Try again.");
    }
    throw new HttpError(502, "Could not reach Spansh. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}

export async function spanshJson<T>(path: string, init: RequestInit = {}, timeoutMs = 20000): Promise<{ status: number; data: T }> {
  const res = await spanshFetch(path, init, timeoutMs);
  const text = await res.text();
  let data: T;
  try {
    data = text ? (JSON.parse(text) as T) : ({} as T);
  } catch {
    throw new HttpError(502, "Spansh returned an unreadable response.");
  }
  return { status: res.status, data };
}

export async function startFormJob(path: string, form: URLSearchParams): Promise<{ job: string; status: string }> {
  const { status, data } = await spanshJson<{ job?: string; status?: string; error?: string }>(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    },
    25000,
  );
  if (status === 400 || data.error) {
    throw new HttpError(400, data.error || "Spansh rejected that route request.");
  }
  if (!data.job) {
    throw new HttpError(502, data.error || "Spansh did not return a routing job.");
  }
  return { job: data.job, status: data.status || "queued" };
}

export { SPANSH };
