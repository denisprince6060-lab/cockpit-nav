import { sortByRank } from "@/lib/rank";
import { cleanQuery, clientIp, jsonError, rateLimit, spanshJson } from "@/lib/spansh";

export const dynamic = "force-dynamic";

type StationHit = {
  name?: string;
  system?: string;
  type?: string;
  market_id?: number;
  distance_to_arrival?: number;
  has_large_pad?: boolean;
};

export async function GET(req: Request) {
  try {
    rateLimit(clientIp(req), 80, 60_000, "search");
    const q = cleanQuery(new URL(req.url).searchParams.get("q"));
    const { data } = await spanshJson<StationHit[]>(`/api/stations?q=${encodeURIComponent(q)}`);
    const results = sortByRank(
      (Array.isArray(data) ? data : []).map((s) => ({
        kind: "station" as const,
        name: s.name || "",
        system: s.system || "",
        marketId: s.market_id,
        stationType: s.type,
        distanceLs: s.distance_to_arrival,
        hasLargePad: !!s.has_large_pad,
      })),
      q,
    ).slice(0, 12);
    return Response.json({ results });
  } catch (err) {
    return jsonError(err);
  }
}
