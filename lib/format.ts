export function ly(n: number | undefined | null, digits = 1): string {
  if (n == null || Number.isNaN(n)) return "—";
  return `${n.toFixed(digits)} LY`;
}

export function ls(n: number | undefined | null): string {
  if (n == null || Number.isNaN(n)) return "—";
  if (n >= 1000) return `${Math.round(n).toLocaleString()} ls`;
  return `${n.toFixed(n >= 100 ? 0 : 1)} ls`;
}

export function tons(n: number | undefined | null): string {
  if (n == null || Number.isNaN(n)) return "—";
  return `${Math.round(n).toLocaleString()} t`;
}

export function padLabel(large: number, medium: number, small: number): "L" | "M" | "S" | "?" {
  if (large > 0) return "L";
  if (medium > 0) return "M";
  if (small > 0) return "S";
  return "?";
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
