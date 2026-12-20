export function rankName(name: string, query: string, system = ""): number {
  const n = name.toLowerCase();
  const q = query.toLowerCase();
  let score = 0;
  if (n === q) score += 1000;
  else if (n.startsWith(q)) score += 600;
  else if (n.includes(q)) score += 250;
  if (system && system.toLowerCase() === q) score += 80;
  score -= Math.max(0, name.length - 28) * 4;
  if (system.length <= 2) score -= 120;
  return score;
}

export function sortByRank<T extends { name: string; system?: string }>(rows: T[], query: string): T[] {
  return [...rows].sort((a, b) => rankName(b.name, query, b.system || "") - rankName(a.name, query, a.system || ""));
}
