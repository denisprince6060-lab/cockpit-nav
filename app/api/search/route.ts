import { cleanQuery, clientIp, jsonError, rateLimit, spanshJson } from "@/lib/spansh";
import { normalizeStation } from "@/lib/normalize";
import { sortByRank } from "@/lib/rank";

export const dynamic = "force-dynamic";

type SearchPayload = {
  results?: Array<{ type?: string; record?: Record<string, unknown> }>;
};

export async function GET(req: Request) {
  try {
    rateLimit(clientIp(req), 80, 60_000, "search");
    const q = cleanQuery(new URL(req.url).searchParams.get("q"));
    const { data } = await spanshJson<SearchPayload>(`/api/search?q=${encodeURIComponent(q)}`);
    const results = sortByRank((data.results || []).map((row) => {
      const rec = row.record || {};
      if (row.type === "station") {
        const station = normalizeStation(rec);
        return {
          kind: "station" as const,
          name: station.name,
          system: station.system,
          marketId: station.marketId,
          stationType: station.type,
          distanceLs: station.distanceLs,
        };
      }
      const name = String(rec.name || "");
      return { kind: "system" as const, name, system: name, id64: rec.id64 };
    }), q).slice(0, 12);
    return Response.json({ results });
  } catch (err) {
    return jsonError(err);
  }
}
