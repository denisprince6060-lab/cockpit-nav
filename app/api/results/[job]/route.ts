import { clientIp, jsonError, jobId, rateLimit, spanshJson } from "@/lib/spansh";
import { normalizeJobResult } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ job: string }> }) {
  try {
    rateLimit(clientIp(req), 120, 60_000, "poll");
    const { job } = await ctx.params;
    const id = jobId(job);
    const { status, data } = await spanshJson<Record<string, unknown>>(`/api/results/${id}`, {}, 20000);
    if (status === 202 || data.status === "queued") {
      return Response.json({
        job: id,
        status: "queued",
        state: data.state || "started",
      });
    }
    if (status >= 400 || data.status === "error" || data.error) {
      return Response.json(
        { job: id, status: "error", error: String(data.error || "Route calculation failed.") },
        { status: 400 },
      );
    }
    if (!data.result) {
      return Response.json({ job: id, status: "queued", state: data.state || "started" });
    }
    const route = normalizeJobResult(data);
    if (!route.jumps.length) {
      return Response.json({ job: id, status: "error", error: "Spansh returned an empty route." }, { status: 502 });
    }
    return Response.json({ job: id, status: "ok", state: "completed", route });
  } catch (err) {
    return jsonError(err);
  }
}
