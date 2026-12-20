import { clientIp, jsonError, rateLimit, spanshJson, systemId } from "@/lib/spansh";
import { normalizeStation } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    rateLimit(clientIp(req), 40, 60_000, "lookup");
    const { id } = await ctx.params;
    const { status, data } = await spanshJson<{ record?: Record<string, unknown>; error?: string }>(
      `/api/system/${systemId(id)}`,
    );
    if (status === 404 || !data.record) {
      return Response.json({ error: data.error || "System not found." }, { status: 404 });
    }
    const rec = data.record;
    const stations = Array.isArray(rec.stations)
      ? (rec.stations as Record<string, unknown>[]).map((s) =>
          normalizeStation({ ...s, system_name: rec.name }),
        )
      : [];
    return Response.json({
      system: {
        name: rec.name,
        id64: rec.id64,
        stations,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
