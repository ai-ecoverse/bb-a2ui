// The arithmetic of a chart, apart from its drawing.
export type ChartKind = "bar" | "line" | "area" | "point";
export interface ChartRow { x: string; y: number | null; series: string }
export interface ChartData { xs: string[]; series: string[]; value: (x: string, series: string) => number | null; low: number; high: number }

export const MAX_SERIES = 6;
export const MAX_POINTS = 400;

export function readRows(data: unknown, keys: { x: string; y: string; series?: string | undefined }): ChartRow[] {
  if (!Array.isArray(data)) return [];
  return data.slice(0, MAX_POINTS * MAX_SERIES).flatMap((row: unknown) => {
    if (typeof row !== "object" || row === null) return [];
    const record = row as Record<string, unknown>;
    const x = record[keys.x];
    if (typeof x !== "string" && typeof x !== "number") return [];
    const y = record[keys.y];
    const number = typeof y === "number" ? y : typeof y === "string" && y.trim() !== "" ? Number(y) : Number.NaN;
    return [{ x: String(x), y: Number.isFinite(number) ? number : null, series: keys.series === undefined ? "" : String(record[keys.series] ?? "") }];
  });
}

export function arrange(rows: ChartRow[]): ChartData {
  const xs = [...new Set(rows.map((row) => row.x))].slice(0, MAX_POINTS);
  const series = [...new Set(rows.map((row) => row.series))].slice(0, MAX_SERIES);
  const values = new Map(rows.map((row) => [`${row.series}\u0000${row.x}`, row.y]));
  const numbers = rows.flatMap((row) => (row.y === null || !series.includes(row.series) || !xs.includes(row.x) ? [] : [row.y]));
  return {
    xs, series,
    value: (x, name) => values.get(`${name}\u0000${x}`) ?? null,
    low: Math.min(0, ...numbers), high: Math.max(0, ...numbers),
  };
}

/** Round steps that take in both ends. */
export function ticks(low: number, high: number, count = 4): number[] {
  const span = high - low || 1;
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((size) => size >= raw) ?? 10 * power;
  const first = Math.floor(low / step);
  const last = Math.max(first + 1, Math.ceil(high / step));
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
}

export function numberText(value: number, unit = ""): string {
  const compact = Math.abs(value) >= 10_000;
  const text = new Intl.NumberFormat("en-US", compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 }).format(value);
  if (/^[$€£]$/.test(unit)) return `${unit}${text}`;
  return unit === "%" ? `${text}%` : unit === "" ? text : `${text} ${unit}`;
}
