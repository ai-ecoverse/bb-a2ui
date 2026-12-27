import { describe, expect, it } from "vitest";
import { arrange, MAX_SERIES, numberText, readRows, ticks } from "../lib/chart";

describe("chart arithmetic", () => {
  it("keeps gaps and leaves out what is no row", () => {
    const rows = readRows([{ d: "Mon", v: 1 }, { d: "Tue", v: null }, { d: 3, v: "4.5" }, "x", { v: 2 }], { x: "d", y: "v" });
    expect(rows.map((row) => [row.x, row.y])).toEqual([["Mon", 1], ["Tue", null], ["3", 4.5]]);
    expect(readRows("nothing", { x: "a", y: "b" })).toEqual([]);
  });
  it("starts at zero and takes in negative values", () => {
    expect(arrange(readRows([{ x: "a", y: 5 }, { x: "b", y: 9 }], { x: "x", y: "y" }))).toMatchObject({ low: 0, high: 9 });
    expect(arrange(readRows([{ x: "a", y: -5 }], { x: "x", y: "y" }))).toMatchObject({ low: -5, high: 0 });
  });
  it("never invents a seventh colour", () => {
    const data = Array.from({ length: 9 }, (_, index) => ({ x: "a", y: index, s: `s${index}` }));
    expect(arrange(readRows(data, { x: "x", y: "y", series: "s" })).series).toHaveLength(MAX_SERIES);
  });
  it("has round steps around both ends", () => {
    expect(ticks(0, 15.1)).toEqual([0, 5, 10, 15, 20]);
    expect(ticks(0, 0).length).toBeGreaterThan(1);
    const steps = ticks(-3, 0.2);
    expect(steps[0]).toBeLessThanOrEqual(-3);
    expect(steps.at(-1)).toBeGreaterThanOrEqual(0.2);
  });
  it("writes numbers with their unit", () => {
    expect([numberText(1234.5, "$"), numberText(60, "%"), numberText(3.14159, "min"), numberText(1_250_000)]).toEqual(["$1,234.5", "60%", "3.14 min", "1.3M"]);
  });
});
