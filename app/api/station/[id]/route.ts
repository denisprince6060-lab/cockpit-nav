import { clientIp, jsonError, marketId, rateLimit, spanshJson } from "@/lib/spansh";
import { normalizeStation } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    rateLimit(clientIp(req), 60, 60_000, "lookup");
    const { id } = await ctx.params;
    const { status, data } = await spanshJson<{ record?: Record<string, unknown>; error?: string }>(
      `/api/station/${marketId(id)}`,
    );
    if (status === 404 || !data.record) {
      return Response.json({ error: data.error || "Station not found." }, { status: 404 });
    }
    return Response.json({ station: normalizeStation(data.record) });
  } catch (err) {
    return jsonError(err);
  }
}
