import { cleanName, clientIp, HttpError, jsonError, num, rateLimit, startFormJob } from "@/lib/spansh";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(clientIp(req), 12, 60_000, "plot");
    const body = (await req.json()) as Record<string, unknown>;
    const source = cleanName(body.source ?? body.from, "Source system");
    const destination = cleanName(body.destination ?? body.to, "Destination system");
    const waypoints = Array.isArray(body.waypoints)
      ? body.waypoints.map((w, i) => cleanName(w, `Waypoint ${i + 1}`))
      : [];
    if (waypoints.length > 12) throw new HttpError(400, "Too many waypoints.");
    const carrierType = body.carrier_type === "squadron" ? "squadron" : "fleet";
    const capacity = carrierType === "squadron" ? 60000 : 25000;
    const mass = carrierType === "squadron" ? 15000 : 25000;
    const capacityUsed = num(body.capacity_used, "Capacity used", 0, capacity, 0);
    const fuelLoaded = num(body.fuel_loaded ?? body.tritium_in_tank, "Tritium in tank", 0, 1000, 1000);
    const tritiumStored = num(body.tritium_stored ?? body.tritium_in_market, "Tritium in market", 0, capacity, 0);
    if (tritiumStored > capacityUsed) {
      throw new HttpError(400, "Tritium in market cannot exceed carrier capacity used.");
    }
    const form = new URLSearchParams();
    form.set("source", source);
    for (const wp of waypoints) form.append("destinations", wp);
    form.append("destinations", destination);
    form.set("capacity", String(capacity));
    form.set("mass", String(mass));
    form.set("capacity_used", String(Math.round(capacityUsed)));
    form.set("calculate_starting_fuel", "0");
    form.set("fuel_loaded", String(Math.round(fuelLoaded)));
    form.set("tritium_stored", String(Math.round(tritiumStored)));
    const job = await startFormJob("/api/fleetcarrier/route", form);
    return Response.json(job);
  } catch (err) {
    return jsonError(err);
  }
}
