"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ly, ls, tons } from "@/lib/format";
import { DEFAULT_PROFILES, newProfileId } from "@/lib/profiles";
import {
  loadActiveProfileId,
  loadActiveRoute,
  loadProfiles,
  loadRecentRoutes,
  rememberRoute,
  saveActiveProfileId,
  saveActiveRoute,
  saveProfiles,
  saveRecentRoutes,
} from "@/lib/storage";
import type { Place, PlotMode, PlottedRoute, ShipProfile, StationDetails, ViewId } from "@/lib/types";

type Suggest = Place & { stationType?: string; distanceLs?: number };

const emptyPlace = (): Place => ({ kind: "system", name: "", system: "" });

function placeSystem(p: Place): string {
  return (p.system || p.name).trim();
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function Autocomplete({
  label,
  value,
  placeholder,
  mode,
  onChange,
  onPick,
}: {
  label: string;
  value: string;
  placeholder: string;
  mode: "system" | "any";
  onChange: (v: string) => void;
  onPick: (p: Place) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [hits, setHits] = useState<Suggest[]>([]);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    const q = value.trim();
    if (!focused || q.length < 2) {
      setHits([]);
      return;
    }
    timer.current = window.setTimeout(async () => {
      try {
        if (mode === "any") {
          const [search, stations, systems] = await Promise.all([
            api<{ results: Suggest[] }>(`/api/search?q=${encodeURIComponent(q)}`),
            api<{ results: Suggest[] }>(`/api/stations?q=${encodeURIComponent(q)}`),
            api<{ results: Suggest[] }>(`/api/systems?q=${encodeURIComponent(q)}`),
          ]);
          const merged: Suggest[] = [];
          const seen = new Set<string>();
          for (const row of [...(stations.results || []), ...(search.results || []), ...(systems.results || [])]) {
            const key = `${row.kind}:${row.name}:${row.system || ""}`;
            if (seen.has(key) || !row.name) continue;
            seen.add(key);
            merged.push(row);
          }
          merged.sort((a, b) => {
            const score = (row: Suggest) => {
              const n = row.name.toLowerCase();
              const query = q.toLowerCase();
              let s = n === query ? 1000 : n.startsWith(query) ? 600 : n.includes(query) ? 250 : 0;
              s -= Math.max(0, row.name.length - 28) * 4;
              if ((row.system || "").length <= 2) s -= 120;
              if (row.kind === "station") s += 20;
              return s;
            };
            return score(b) - score(a);
          });
          setHits(merged.slice(0, 12));
        } else {
          const data = await api<{ results: Suggest[] }>(`/api/systems?q=${encodeURIComponent(q)}`);
          setHits(data.results || []);
        }
      } catch {
        setHits([]);
      }
    }, 220);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [value, mode, focused]);

  return (
    <div className="field">
      <label>{label}</label>
      <input
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 150)}
      />
      {focused && hits.length > 0 && (
        <div className="suggest">
          {hits.map((h, i) => (
            <button
              key={`${h.kind}-${h.name}-${h.system}-${i}`}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick({
                  kind: h.kind,
                  name: h.name,
                  system: h.system || h.name,
                  marketId: h.marketId,
                  stationType: h.stationType,
                  distanceLs: h.distanceLs,
                });
                setFocused(false);
              }}
            >
              {h.kind === "station" ? h.name : h.name}
              <span className="sub">
                {h.kind === "station" ? `${h.system} · ${h.stationType || "Station"}` : "Star system"}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<ViewId>("plot");
  const [profiles, setProfiles] = useState<ShipProfile[]>(DEFAULT_PROFILES);
  const [activeId, setActiveId] = useState(DEFAULT_PROFILES[0].id);
  const [mode, setMode] = useState<PlotMode>("neutron");
  const [fromText, setFromText] = useState("Sol");
  const [toText, setToText] = useState("Colonia");
  const [from, setFrom] = useState<Place>({ kind: "system", name: "Sol", system: "Sol" });
  const [to, setTo] = useState<Place>({ kind: "system", name: "Colonia", system: "Colonia" });
  const [range, setRange] = useState(72);
  const [efficiency, setEfficiency] = useState(60);
  const [supercharge, setSupercharge] = useState<4 | 6>(4);
  const [capacityUsed, setCapacityUsed] = useState(0);
  const [tritiumTank, setTritiumTank] = useState(1000);
  const [tritiumMarket, setTritiumMarket] = useState(0);
  const [waypoints, setWaypoints] = useState<string[]>([]);
  const [cargo, setCargo] = useState(0);
  const [plotting, setPlotting] = useState(false);
  const [plotStatus, setPlotStatus] = useState("");
  const [error, setError] = useState("");
  const [route, setRoute] = useState<PlottedRoute | null>(null);
  const [recent, setRecent] = useState<PlottedRoute[]>([]);
  const [sheet, setSheet] = useState(false);
  const [toast, setToast] = useState("");
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [editing, setEditing] = useState<ShipProfile | null>(null);
  const editRef = useRef<HTMLDivElement | null>(null);

  const profile = profiles.find((p) => p.id === activeId) || profiles[0];

  useEffect(() => {
    const loaded = loadProfiles();
    const id = loadActiveProfileId(loaded);
    setProfiles(loaded);
    setActiveId(id);
    const active = loaded.find((p) => p.id === id) || loaded[0];
    applyProfile(active);
    const saved = loadActiveRoute();
    if (saved) {
      setRoute(saved);
      setView("nav");
    }
    setRecent(loadRecentRoutes());
    setReady(true);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 1600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (editing && editRef.current) {
      editRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [editing]);

  function applyProfile(p: ShipProfile) {
    setRange(p.jumpRange);
    setSupercharge(p.supercharge);
    setCapacityUsed(p.capacityUsed);
    setTritiumTank(p.tritiumTank);
    setTritiumMarket(p.tritiumMarket);
    setCargo(p.cargo);
    if (p.kind === "carrier") setMode("carrier");
  }

  function persistRoute(next: PlottedRoute) {
    setRoute(next);
    rememberRoute(next);
    setRecent(loadRecentRoutes());
  }

  function updateIndex(index: number) {
    if (!route) return;
    const next = { ...route, currentIndex: Math.max(0, Math.min(route.jumps.length - 1, index)) };
    persistRoute(next);
  }

  async function copySystem(name: string) {
    try {
      await navigator.clipboard.writeText(name);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = name;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    if (navigator.vibrate) navigator.vibrate(20);
    setToast("Copied!");
  }

  async function pollJob(job: string) {
    const started = Date.now();
    while (Date.now() - started < 180000) {
      const data = await api<{ status: string; state?: string; error?: string; route?: PlottedRoute }>(`/api/results/${job}`);
      if (data.status === "ok" && data.route) return data.route;
      if (data.status === "error") throw new Error(data.error || "Route failed.");
      setPlotStatus(data.state === "started" ? "Spansh is plotting…" : "Waiting for Spansh…");
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error("Plot timed out. Try a shorter route or try again.");
  }

  async function plot() {
    setError("");
    const src = fromText.trim();
    const dst = toText.trim();
    if (!src || !dst) {
      setError("Enter both a start and a destination.");
      return;
    }
    setPlotting(true);
    setPlotStatus("Sending route to Spansh…");
    try {
      let job: string;
      if (mode === "neutron") {
        const started = await api<{ job: string }>("/api/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            from: placeSystem({ ...from, name: src, system: from.system || src }),
            to: placeSystem({ ...to, name: dst, system: to.system || dst }),
            range,
            efficiency,
            supercharge_multiplier: supercharge,
          }),
        });
        job = started.job;
      } else if (mode === "carrier") {
        const started = await api<{ job: string }>("/api/fleetcarrier/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: placeSystem({ ...from, name: src, system: from.system || src }),
            destination: placeSystem({ ...to, name: dst, system: to.system || dst }),
            waypoints: waypoints.map((w) => w.trim()).filter(Boolean),
            capacity_used: capacityUsed,
            fuel_loaded: tritiumTank,
            tritium_stored: tritiumMarket,
          }),
        });
        job = started.job;
      } else {
        const started = await api<{ job: string }>("/api/generic/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: placeSystem({ ...from, name: src, system: from.system || src }),
            destination: placeSystem({ ...to, name: dst, system: to.system || dst }),
            fuel_power: profile.fuelPower,
            fuel_multiplier: profile.fuelMultiplier,
            optimal_mass: profile.optimalMass,
            base_mass: profile.baseMass,
            tank_size: profile.fuelTank,
            internal_tank_size: profile.internalTank,
            max_fuel_per_jump: profile.maxFuelPerJump,
            range_boost: profile.rangeBoost,
            supercharge_multiplier: supercharge,
            cargo,
            use_supercharge: true,
          }),
        });
        job = started.job;
      }

      setPlotStatus("Spansh accepted the job…");
      const plotted = await pollJob(job);
      let destinationStation: StationDetails | null = null;
      if (to.kind === "station" && to.marketId) {
        try {
          const st = await api<{ station: StationDetails }>(`/api/station/${to.marketId}`);
          destinationStation = st.station;
        } catch {
          destinationStation = null;
        }
      }
      const saved: PlottedRoute = {
        id: `${Date.now()}`,
        mode,
        createdAt: Date.now(),
        from: { ...from, name: from.name || src, system: placeSystem({ ...from, name: src, system: from.system || src }) },
        to: { ...to, name: to.name || dst, system: placeSystem({ ...to, name: dst, system: to.system || dst }) },
        waypoints: waypoints.filter(Boolean).map((name) => ({ kind: "system", name, system: name })),
        profileName: profile.name,
        totalDistanceLy: plotted.totalDistanceLy,
        totalJumps: plotted.totalJumps,
        totalTritium: plotted.totalTritium,
        jumps: plotted.jumps,
        destinationStation,
        currentIndex: Math.min(1, plotted.jumps.length - 1),
        summary: plotted.summary,
      };
      persistRoute(saved);
      setView("nav");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not plot that route.");
    } finally {
      setPlotting(false);
      setPlotStatus("");
    }
  }

  const nextJump = route ? route.jumps[Math.min(route.currentIndex, route.jumps.length - 1)] : null;
  const progress = route ? route.currentIndex / Math.max(1, route.jumps.length - 1) : 0;
  const remainingJumps = route ? Math.max(0, route.jumps.length - 1 - route.currentIndex) : 0;
  const remainingLy = nextJump?.remainingLy ?? 0;

  const searchMode = mode === "standard" ? "any" : "system";

  if (!ready) {
    return (
      <div className="app">
        <div className="loading">
          <div className="spinner" />
          Loading cockpit…
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      {view !== "nav" && (
        <header className="topbar">
          <div className="brand">
            <img src="/icons/icon-192.png" alt="" />
            <div>
              <h1>Cockpit Nav</h1>
              <p>Elite Dangerous navigator</p>
            </div>
          </div>
          {installEvt && (
            <button
              className="install-btn"
              onClick={async () => {
                await installEvt.prompt();
                setInstallEvt(null);
              }}
            >
              Install
            </button>
          )}
        </header>
      )}

      {view === "plot" && (
        <>
          {route && (
            <div className="banner">
              Active trip: {route.from.system} → {route.to.system}
              <div className="inline-actions" style={{ marginTop: 8 }}>
                <button className="primary" onClick={() => setView("nav")}>
                  Resume navigator
                </button>
              </div>
            </div>
          )}
          <div className="profile-bar">
            <select
              value={activeId}
              onChange={(e) => {
                const id = e.target.value;
                setActiveId(id);
                saveActiveProfileId(id);
                const p = profiles.find((x) => x.id === id);
                if (p) applyProfile(p);
              }}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mode-row">
            {(["neutron", "carrier", "standard"] as PlotMode[]).map((m) => (
              <button key={m} className={`chip ${mode === m ? "active" : ""}`} onClick={() => setMode(m)}>
                {m === "neutron" ? "Neutron" : m === "carrier" ? "Carrier" : "Standard"}
              </button>
            ))}
          </div>
          <div className="card">
            <Autocomplete
              label="From"
              value={fromText}
              placeholder="System or station"
              mode={searchMode}
              onChange={(v) => {
                setFromText(v);
                setFrom({ kind: "system", name: v, system: v });
              }}
              onPick={(p) => {
                setFrom(p);
                setFromText(p.kind === "station" ? `${p.name} (${p.system})` : p.name);
              }}
            />
            <Autocomplete
              label="To"
              value={toText}
              placeholder="System or station"
              mode={searchMode}
              onChange={(v) => {
                setToText(v);
                setTo({ kind: "system", name: v, system: v });
              }}
              onPick={(p) => {
                setTo(p);
                setToText(p.kind === "station" ? `${p.name} (${p.system})` : p.name);
              }}
            />

            {mode === "neutron" && (
              <>
                <div className="row-2">
                  <div className="field">
                    <label>Jump range (LY)</label>
                    <input type="number" inputMode="decimal" value={range} onChange={(e) => setRange(Number(e.target.value))} />
                  </div>
                  <div className="field">
                    <label>Efficiency %</label>
                    <input type="number" inputMode="numeric" value={efficiency} onChange={(e) => setEfficiency(Number(e.target.value))} />
                  </div>
                </div>
                <div className="field">
                  <label>Supercharge</label>
                  <select value={supercharge} onChange={(e) => setSupercharge(Number(e.target.value) as 4 | 6)}>
                    <option value={4}>4x standard neutron</option>
                    <option value={6}>6x Caspian / overcharge</option>
                  </select>
                </div>
                <p className="muted small">Plotting range {(range * (efficiency / 100)).toFixed(1)} LY after efficiency.</p>
              </>
            )}

            {mode === "carrier" && (
              <>
                <div className="row-2">
                  <div className="field">
                    <label>Capacity used (t)</label>
                    <input type="number" inputMode="numeric" value={capacityUsed} onChange={(e) => setCapacityUsed(Number(e.target.value))} />
                  </div>
                  <div className="field">
                    <label>Tritium in tank</label>
                    <input type="number" inputMode="numeric" value={tritiumTank} onChange={(e) => setTritiumTank(Number(e.target.value))} />
                  </div>
                </div>
                <div className="field">
                  <label>Tritium in market / cargo</label>
                  <input type="number" inputMode="numeric" value={tritiumMarket} onChange={(e) => setTritiumMarket(Number(e.target.value))} />
                </div>
                <div className="field">
                  <label>Waypoints</label>
                  {waypoints.map((wp, i) => (
                    <div className="waypoint-row" key={i}>
                      <input
                        value={wp}
                        placeholder="Intermediate system"
                        onChange={(e) => setWaypoints((all) => all.map((x, idx) => (idx === i ? e.target.value : x)))}
                      />
                      <button className="ghost" type="button" onClick={() => setWaypoints((all) => all.filter((_, idx) => idx !== i))}>
                        ✕
                      </button>
                    </div>
                  ))}
                  <button className="secondary" type="button" onClick={() => setWaypoints((all) => [...all, ""])}>
                    Add waypoint
                  </button>
                </div>
              </>
            )}

            {mode === "standard" && (
              <>
                <div className="row-2">
                  <div className="field">
                    <label>Cargo (t)</label>
                    <input type="number" inputMode="numeric" value={cargo} onChange={(e) => setCargo(Number(e.target.value))} />
                  </div>
                  <div className="field">
                    <label>Supercharge</label>
                    <select value={supercharge} onChange={(e) => setSupercharge(Number(e.target.value) as 4 | 6)}>
                      <option value={4}>4x</option>
                      <option value={6}>6x</option>
                    </select>
                  </div>
                </div>
                <p className="muted small">
                  Uses {profile.name}: tank {profile.fuelTank} t, max {profile.maxFuelPerJump} t/jump.
                </p>
              </>
            )}

            {error && <div className="error">{error}</div>}
            {plotting ? (
              <div className="loading">
                <div className="spinner" />
                {plotStatus || "Plotting…"}
              </div>
            ) : (
              <button className="primary" onClick={plot}>
                Plot route
              </button>
            )}
          </div>
        </>
      )}

      {view === "nav" && route && nextJump && (
        <div className="nav-screen">
          <div className="nav-switch">
            <button className="ghost" onClick={() => setView("plot")}>Plot</button>
            <button className="ghost" onClick={() => setView("ships")}>Ships</button>
            <button className="ghost" onClick={() => setView("saved")}>Saved</button>
          </div>
          <div className="progress-meta">
            <span>
              Jump {route.currentIndex} / {route.jumps.length - 1}
            </span>
            <span>{route.mode}</span>
          </div>
          <div className="bar">
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="next-card">
            <div className="kicker">{route.currentIndex >= route.jumps.length - 1 ? "DESTINATION" : "NEXT JUMP"}</div>
            <h2>{nextJump.system}</h2>
            <button className="copy-btn" onClick={() => copySystem(nextJump.system)}>
              Copy system
            </button>
            <div className="stats">
              <div className="stat">
                <b>{nextJump.distanceLy.toFixed(1)}</b>
                <span>Jump LY</span>
              </div>
              <div className="stat">
                <b>{remainingJumps}</b>
                <span>Jumps left</span>
              </div>
              <div className="stat">
                <b>{remainingLy.toFixed(0)}</b>
                <span>LY left</span>
              </div>
            </div>
            <div className="badges">
              {nextJump.neutron && <span className="badge neutron">Neutron boost</span>}
              {nextJump.scoopable && <span className="badge scoop">Fuel scoop</span>}
              {nextJump.mustRefuel && !nextJump.mustRestock && <span className="badge warn">Refuel</span>}
              {typeof nextJump.tritiumUsed === "number" && route.mode === "carrier" && nextJump.index > 0 && (
                <span className="badge warn">Tritium {Math.round(nextJump.tritiumUsed)} t</span>
              )}
              {nextJump.hasIcyRing && <span className="badge scoop">Icy ring</span>}
              {nextJump.mustRestock && (
                <span className="badge warn">Restock {Math.round(nextJump.restockAmount || 0)} t</span>
              )}
              {route.currentIndex >= route.jumps.length - 1 && route.to.kind === "station" && (
                <span className="badge dest">{route.to.name}</span>
              )}
            </div>
            {route.currentIndex >= route.jumps.length - 1 && route.destinationStation && (
              <div className="station-box">
                <b>{route.destinationStation.name}</b>
                <div className="muted small">
                  {route.destinationStation.type} · {ls(route.destinationStation.distanceLs)} · pad {route.destinationStation.pad}
                </div>
                <div className="services">
                  {route.destinationStation.services.slice(0, 10).map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </div>
              </div>
            )}
            {route.mode === "carrier" && (
              <p className="muted small" style={{ marginTop: 10 }}>
                Tank {tons(nextJump.tritiumInTank)} · market {tons(nextJump.tritiumInMarket)}
                {route.totalTritium != null ? ` · trip ${tons(route.totalTritium)}` : ""}
              </p>
            )}
          </div>
        </div>
      )}

      {view === "nav" && !route && (
        <div className="card">
          <h2>No active route</h2>
          <p className="muted">Plot a neutron, carrier, or standard route to start navigating.</p>
          <button className="primary" onClick={() => setView("plot")}>
            Open plotter
          </button>
        </div>
      )}

      {view === "ships" && (
        <div className="card">
          <h2>Ship profiles</h2>
          {profiles.map((p) => (
            <div className={`list-item ${p.id === activeId ? "active-profile" : ""}`} key={p.id}>
              <div>
                <b>{p.name}</b>
                {p.id === activeId && <div className="muted small">Active profile</div>}
                <div className="muted small">
                  {p.kind === "carrier" ? `Carrier · ${p.tritiumTank} t tank` : `${p.jumpRange} LY · tank ${p.fuelTank} t`}
                </div>
              </div>
              <div className="inline-actions" style={{ width: 160 }}>
                <button
                  className="ghost"
                  onClick={() => {
                    setActiveId(p.id);
                    saveActiveProfileId(p.id);
                    applyProfile(p);
                    setToast("Profile active");
                  }}
                >
                  Use
                </button>
                <button className="ghost" onClick={() => setEditing(p)}>
                  Edit
                </button>
              </div>
            </div>
          ))}
          <button
            className="primary"
            style={{ marginTop: 12 }}
            onClick={() =>
              setEditing({
                ...DEFAULT_PROFILES[0],
                id: newProfileId(),
                name: "New ship",
              })
            }
          >
            Add profile
          </button>
          {editing && (
            <div ref={editRef} style={{ marginTop: 14, paddingBottom: 24 }}>
              <div className="field">
                <label>Name</label>
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Type</label>
                <select
                  value={editing.kind}
                  onChange={(e) => setEditing({ ...editing, kind: e.target.value as ShipProfile["kind"] })}
                >
                  <option value="ship">Ship</option>
                  <option value="carrier">Fleet carrier</option>
                </select>
              </div>
              {editing.kind === "ship" ? (
                <>
                  <div className="row-2">
                    <div className="field">
                      <label>Jump range</label>
                      <input type="number" value={editing.jumpRange} onChange={(e) => setEditing({ ...editing, jumpRange: Number(e.target.value) })} />
                    </div>
                    <div className="field">
                      <label>Fuel tank</label>
                      <input type="number" value={editing.fuelTank} onChange={(e) => setEditing({ ...editing, fuelTank: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div className="row-2">
                    <div className="field">
                      <label>Max fuel / jump</label>
                      <input
                        type="number"
                        value={editing.maxFuelPerJump}
                        onChange={(e) => setEditing({ ...editing, maxFuelPerJump: Number(e.target.value) })}
                      />
                    </div>
                    <div className="field">
                      <label>Cargo</label>
                      <input type="number" value={editing.cargo} onChange={(e) => setEditing({ ...editing, cargo: Number(e.target.value) })} />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="row-2">
                    <div className="field">
                      <label>Capacity used</label>
                      <input
                        type="number"
                        value={editing.capacityUsed}
                        onChange={(e) => setEditing({ ...editing, capacityUsed: Number(e.target.value) })}
                      />
                    </div>
                    <div className="field">
                      <label>Tritium tank</label>
                      <input
                        type="number"
                        value={editing.tritiumTank}
                        onChange={(e) => setEditing({ ...editing, tritiumTank: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Tritium market</label>
                    <input
                      type="number"
                      value={editing.tritiumMarket}
                      onChange={(e) => setEditing({ ...editing, tritiumMarket: Number(e.target.value) })}
                    />
                  </div>
                </>
              )}
              <div className="inline-actions">
                <button
                  className="primary"
                  onClick={() => {
                    const next = profiles.some((p) => p.id === editing.id)
                      ? profiles.map((p) => (p.id === editing.id ? editing : p))
                      : [...profiles, editing];
                    setProfiles(next);
                    saveProfiles(next);
                    setEditing(null);
                    setToast("Saved");
                  }}
                >
                  Save
                </button>
                <button className="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </button>
              </div>
              {profiles.length > 1 && profiles.some((p) => p.id === editing.id) && (
                <button
                  className="danger"
                  style={{ marginTop: 8 }}
                  onClick={() => {
                    const next = profiles.filter((p) => p.id !== editing.id);
                    setProfiles(next);
                    saveProfiles(next);
                    if (activeId === editing.id) {
                      setActiveId(next[0].id);
                      saveActiveProfileId(next[0].id);
                    }
                    setEditing(null);
                  }}
                >
                  Delete profile
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {view === "saved" && (
        <div className="card">
          <h2>Saved routes</h2>
          {route && (
            <div className="banner">
              Current: {route.from.system} → {route.to.system}
              <div className="muted small">{route.summary}</div>
              <div className="inline-actions" style={{ marginTop: 8 }}>
                <button className="primary" onClick={() => setView("nav")}>
                  Resume
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    saveActiveRoute(null);
                    setRoute(null);
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          )}
          {recent.length === 0 && <p className="muted">No recent routes yet.</p>}
          {recent.map((r) => (
            <button
              key={r.id}
              className="leg"
              onClick={() => {
                persistRoute(r);
                setView("nav");
              }}
            >
              <b>
                {r.from.system} → {r.to.system}
              </b>
              <div className="sub">
                {r.mode} · {r.summary} · jump {r.currentIndex}/{Math.max(0, r.jumps.length - 1)}
              </div>
            </button>
          ))}
          {recent.length > 0 && (
            <button
              className="danger"
              onClick={() => {
                saveRecentRoutes([]);
                setRecent([]);
              }}
            >
              Clear history
            </button>
          )}
        </div>
      )}

      {view === "nav" && route ? (
        <div className="thumbbar">
          <button className="prev" onClick={() => updateIndex(route.currentIndex - 1)} disabled={route.currentIndex <= 0}>
            Previous
          </button>
          <button
            className="next"
            onClick={() => updateIndex(Math.min(route.jumps.length - 1, route.currentIndex + 1))}
          >
            {route.currentIndex >= route.jumps.length - 1 ? "Arrived" : "Arrived / Next"}
          </button>
          <button className="list" onClick={() => setSheet(true)}>
            Route
          </button>
        </div>
      ) : (
        <nav className="bottom-nav">
          {(
            [
              ["plot", "Plot"],
              ["nav", "Navigate"],
              ["ships", "Ships"],
              ["saved", "Saved"],
            ] as [ViewId, string][]
          ).map(([id, label]) => (
            <button key={id} className={view === id ? "active" : ""} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </nav>
      )}

      {sheet && route && (
        <div className="sheet">
          <header>
            <b>Full route</b>
            <button className="ghost" onClick={() => setSheet(false)}>
              Close
            </button>
          </header>
          <div className="legs">
            {route.jumps.map((j) => (
              <button
                key={`${j.index}-${j.system}`}
                className={`leg ${j.index === route.currentIndex ? "current" : ""}`}
                onClick={() => {
                  updateIndex(j.index);
                  setSheet(false);
                }}
              >
                <b>
                  {j.index}. {j.system}
                </b>
                <div className="sub">
                  {ly(j.distanceLy)} · {j.remainingLy.toFixed(0)} LY left
                  {j.neutron ? " · neutron" : ""}
                  {j.mustRefuel ? " · refuel" : ""}
                  {j.mustRestock ? " · restock" : ""}
                  {j.hasIcyRing ? " · icy ring" : ""}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}
