import { padLabel } from "./format";
import type { PlotMode, RouteJump, StationDetails } from "./types";

type AnyRec = Record<string, unknown>;

function asNum(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asStr(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : v == null ? fallback : String(v);
}

function asBool(v: unknown): boolean {
  return v === true || v === 1 || v === "1" || v === "true";
}

export function normalizeStation(raw: AnyRec): StationDetails {
  const servicesRaw = raw.services;
  const services = Array.isArray(servicesRaw)
    ? servicesRaw
        .map((s) => (typeof s === "string" ? s : asStr((s as AnyRec)?.name)))
        .filter(Boolean)
    : [];
  const large = asNum(raw.large_pads);
  const medium = asNum(raw.medium_pads);
  const small = asNum(raw.small_pads);
  return {
    name: asStr(raw.name),
    system: asStr(raw.system_name || raw.system),
    type: asStr(raw.type, "Station"),
    distanceLs: raw.distance_to_arrival == null ? null : asNum(raw.distance_to_arrival),
    pad: padLabel(large, medium, small) === "?" && raw.has_large_pad ? "L" : padLabel(large, medium, small),
    largePads: large,
    mediumPads: medium,
    smallPads: small,
    isPlanetary: asBool(raw.is_planetary),
    services,
    marketId: raw.market_id == null ? undefined : asNum(raw.market_id),
  };
}

function remainingFrom(jumps: RouteJump[], i: number, total: number): number {
  if (jumps[i]?.remainingLy) return jumps[i].remainingLy;
  let left = 0;
  for (let k = i + 1; k < jumps.length; k++) left += jumps[k].distanceLy;
  return left || Math.max(0, total);
}

export function normalizeNeutron(result: AnyRec): { jumps: RouteJump[]; totalDistanceLy: number; totalJumps: number; summary: string } {
  const every = Array.isArray(result.every_jump) ? (result.every_jump as AnyRec[]) : [];
  const waypoints = Array.isArray(result.system_jumps) ? (result.system_jumps as AnyRec[]) : [];
  const source = every.length ? every : waypoints;
  const waypointNames = new Set(waypoints.map((w) => asStr(w.system)));
  const jumps: RouteJump[] = source.map((row, index) => ({
    index,
    system: asStr(row.system || row.name),
    id64: row.id64 == null ? undefined : String(row.id64),
    distanceLy: asNum(row.distance_jumped ?? row.distance),
    remainingLy: asNum(row.distance_left),
    neutron: asBool(row.neutron_star),
    scoopable: false,
    mustRefuel: false,
    waypoint: waypointNames.has(asStr(row.system || row.name)),
    jumpsInLeg: row.jumps == null ? undefined : asNum(row.jumps),
  }));
  const totalDistanceLy = asNum(result.distance, jumps.reduce((s, j) => s + j.distanceLy, 0));
  jumps.forEach((j, i) => {
    if (!j.remainingLy && i < jumps.length - 1) j.remainingLy = remainingFrom(jumps, i, totalDistanceLy);
  });
  const totalJumps = asNum(result.total_jumps, Math.max(0, jumps.length - 1));
  return {
    jumps,
    totalDistanceLy,
    totalJumps,
    summary: `${totalJumps} jumps · ${totalDistanceLy.toFixed(0)} LY`,
  };
}

export function normalizeCarrier(result: AnyRec): {
  jumps: RouteJump[];
  totalDistanceLy: number;
  totalJumps: number;
  totalTritium: number;
  summary: string;
} {
  const rows = Array.isArray(result.jumps) ? (result.jumps as AnyRec[]) : [];
  const jumps: RouteJump[] = rows.map((row, index) => ({
    index,
    system: asStr(row.name || row.system),
    id64: row.id64 == null ? undefined : String(row.id64),
    distanceLy: asNum(row.distance),
    remainingLy: asNum(row.distance_to_destination),
    neutron: false,
    scoopable: false,
    mustRefuel: asBool(row.must_restock),
    tritiumUsed: asNum(row.fuel_used),
    tritiumInTank: asNum(row.fuel_in_tank),
    tritiumInMarket: asNum(row.tritium_in_market),
    hasIcyRing: asBool(row.has_icy_ring),
    mustRestock: asBool(row.must_restock),
    restockAmount: asNum(row.restock_amount),
  }));
  const totalDistanceLy = jumps.reduce((s, j) => s + j.distanceLy, 0);
  const totalTritium = jumps.reduce((s, j) => s + (j.tritiumUsed || 0), 0);
  const restocks = jumps.filter((j) => j.mustRestock).length;
  return {
    jumps,
    totalDistanceLy,
    totalJumps: Math.max(0, jumps.length - 1),
    totalTritium,
    summary: `${Math.max(0, jumps.length - 1)} jumps · ${Math.round(totalTritium)} t tritium${restocks ? ` · ${restocks} restock` : ""}`,
  };
}

export function normalizeGeneric(result: AnyRec): { jumps: RouteJump[]; totalDistanceLy: number; totalJumps: number; summary: string } {
  const rows = Array.isArray(result.jumps) ? (result.jumps as AnyRec[]) : [];
  const jumps: RouteJump[] = rows.map((row, index) => ({
    index,
    system: asStr(row.name || row.system),
    id64: row.id64 == null ? undefined : String(row.id64),
    distanceLy: asNum(row.distance),
    remainingLy: asNum(row.distance_to_destination),
    neutron: asBool(row.has_neutron),
    scoopable: asBool(row.is_scoopable),
    mustRefuel: asBool(row.must_refuel),
  }));
  const totalDistanceLy = jumps.reduce((s, j) => s + j.distanceLy, 0);
  const refuels = jumps.filter((j) => j.mustRefuel).length;
  return {
    jumps,
    totalDistanceLy,
    totalJumps: Math.max(0, jumps.length - 1),
    summary: `${Math.max(0, jumps.length - 1)} jumps · ${totalDistanceLy.toFixed(0)} LY${refuels ? ` · ${refuels} scoop` : ""}`,
  };
}

export function detectMode(parameters: AnyRec | undefined, result: AnyRec): PlotMode {
  if (result.system_jumps || result.every_jump) return "neutron";
  if (parameters && ("capacity_used" in parameters || "fuel_loaded" in parameters || "destination_systems" in parameters)) {
    return "carrier";
  }
  if (Array.isArray(result.jumps) && result.jumps[0] && typeof result.jumps[0] === "object" && "fuel_used" in (result.jumps[0] as AnyRec) && "has_icy_ring" in (result.jumps[0] as AnyRec)) {
    return "carrier";
  }
  return "standard";
}

export function normalizeJobResult(payload: AnyRec) {
  const result = (payload.result || {}) as AnyRec;
  const parameters = (payload.parameters || {}) as AnyRec;
  const mode = detectMode(parameters, result);
  if (mode === "neutron") return { mode, ...normalizeNeutron(result) };
  if (mode === "carrier") return { mode, ...normalizeCarrier(result) };
  return { mode, ...normalizeGeneric(result) };
}
