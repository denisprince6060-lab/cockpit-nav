import { DEFAULT_PROFILES } from "./profiles";
import type { PlottedRoute, ShipProfile } from "./types";

const KEYS = {
  profiles: "ednav.profiles",
  activeProfile: "ednav.activeProfileId",
  activeRoute: "ednav.activeRoute",
  recent: "ednav.recentRoutes",
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadProfiles(): ShipProfile[] {
  const stored = readJson<ShipProfile[] | null>(KEYS.profiles, null);
  if (!stored || !Array.isArray(stored) || stored.length === 0) {
    writeJson(KEYS.profiles, DEFAULT_PROFILES);
    return DEFAULT_PROFILES;
  }
  return stored;
}

export function saveProfiles(profiles: ShipProfile[]) {
  writeJson(KEYS.profiles, profiles);
}

export function loadActiveProfileId(profiles: ShipProfile[]): string {
  const id = readJson<string | null>(KEYS.activeProfile, null);
  if (id && profiles.some((p) => p.id === id)) return id;
  return profiles[0]?.id ?? DEFAULT_PROFILES[0].id;
}

export function saveActiveProfileId(id: string) {
  writeJson(KEYS.activeProfile, id);
}

export function loadActiveRoute(): PlottedRoute | null {
  return readJson<PlottedRoute | null>(KEYS.activeRoute, null);
}

export function saveActiveRoute(route: PlottedRoute | null) {
  if (!route) {
    localStorage.removeItem(KEYS.activeRoute);
    return;
  }
  writeJson(KEYS.activeRoute, route);
}

export function loadRecentRoutes(): PlottedRoute[] {
  const routes = readJson<PlottedRoute[]>(KEYS.recent, []);
  return Array.isArray(routes) ? routes : [];
}

export function saveRecentRoutes(routes: PlottedRoute[]) {
  writeJson(KEYS.recent, routes.slice(0, 8));
}

export function rememberRoute(route: PlottedRoute) {
  const recent = loadRecentRoutes().filter((r) => r.id !== route.id);
  recent.unshift(route);
  saveRecentRoutes(recent);
  saveActiveRoute(route);
}
