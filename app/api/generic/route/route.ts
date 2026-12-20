import { cleanName, clientIp, jsonError, num, rateLimit, startFormJob } from "@/lib/spansh";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(clientIp(req), 12, 60_000, "plot");
    const body = (await req.json()) as Record<string, unknown>;
    const source = cleanName(body.source ?? body.from, "Source system");
    const destination = cleanName(body.destination ?? body.to, "Destination system");
    const form = new URLSearchParams();
    form.set("source", source);
    form.set("destination", destination);
    form.set("is_supercharged", body.is_supercharged ? "1" : "0");
    form.set("use_supercharge", body.use_supercharge === false ? "0" : "1");
    form.set("use_injections", "0");
    form.set("exclude_secondary", "0");
    form.set("refuel_every_scoopable", "1");
    form.set("fuel_power", String(num(body.fuel_power, "Fuel power", 1, 4, 2.45)));
    form.set("fuel_multiplier", String(num(body.fuel_multiplier, "Fuel multiplier", 0.001, 0.05, 0.012)));
    form.set("optimal_mass", String(num(body.optimal_mass, "Optimal mass", 50, 5000, 1050)));
    form.set("base_mass", String(num(body.base_mass, "Base mass", 20, 5000, 400)));
    form.set("tank_size", String(num(body.tank_size, "Fuel tank", 2, 256, 32)));
    form.set("internal_tank_size", String(num(body.internal_tank_size, "Reserve tank", 0.1, 5, 0.63)));
    form.set("reserve_size", "0");
    form.set("max_fuel_per_jump", String(num(body.max_fuel_per_jump, "Max fuel per jump", 0.2, 16, 5)));
    form.set("range_boost", String(num(body.range_boost, "Range boost", 0, 20, 0)));
    form.set("supercharge_multiplier", String(num(body.supercharge_multiplier, "Supercharge multiplier", 4, 6, 4)));
    form.set("cargo", String(Math.round(num(body.cargo, "Cargo", 0, 2000, 0))));
    form.set("algorithm", "optimistic");
    form.set("max_time", "60");
    const job = await startFormJob("/api/generic/route", form);
    return Response.json(job);
  } catch (err) {
    return jsonError(err);
  }
}
