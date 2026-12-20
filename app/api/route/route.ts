import { cleanName, clientIp, jsonError, num, rateLimit, startFormJob } from "@/lib/spansh";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    rateLimit(clientIp(req), 12, 60_000, "plot");
    const body = (await req.json()) as Record<string, unknown>;
    const from = cleanName(body.from, "From system");
    const to = cleanName(body.to, "To system");
    const range = num(body.range, "Jump range", 1, 500);
    const efficiency = num(body.efficiency, "Efficiency", 1, 100, 60);
    const supercharge = num(body.supercharge_multiplier, "Supercharge multiplier", 4, 6, 4);
    if (supercharge !== 4 && supercharge !== 6) {
      return Response.json({ error: "Supercharge multiplier must be 4 or 6." }, { status: 400 });
    }
    // Live Spansh neutron plotter no longer applies efficiency server-side.
    // Convert the requested efficiency into the plotted jump range.
    const plottedRange = Math.max(1, Number((range * (efficiency / 100)).toFixed(2)));
    const form = new URLSearchParams();
    form.set("from", from);
    form.set("to", to);
    form.set("range", String(plottedRange));
    form.set("efficiency", String(efficiency));
    form.set("supercharge_multiplier", String(supercharge));
    const job = await startFormJob("/api/route", form);
    return Response.json({ ...job, plottedRange, efficiency });
  } catch (err) {
    return jsonError(err);
  }
}
