import { sortByRank } from "@/lib/rank";
import { cleanQuery, clientIp, jsonError, rateLimit, spanshJson } from "@/lib/spansh";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    rateLimit(clientIp(req), 80, 60_000, "search");
    const q = cleanQuery(new URL(req.url).searchParams.get("q"));
    const { data } = await spanshJson<string[]>(`/api/systems?q=${encodeURIComponent(q)}`);
    const names = Array.isArray(data) ? data.filter((n) => typeof n === "string") : [];
    const results = sortByRank(
      names.map((name) => ({ kind: "system" as const, name, system: name })),
      q,
    ).slice(0, 12);
    return Response.json({ results });
  } catch (err) {
    return jsonError(err);
  }
}
