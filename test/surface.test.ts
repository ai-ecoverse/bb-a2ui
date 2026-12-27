import { describe, expect, it } from "vitest";
import { LIMITS, readSurface, readValues } from "../lib/surface";

const create = (components: unknown[] = [{ id: "root", component: "Text", text: "Hi" }], more = {}) => ({ createSurface: { surfaceId: "s", components, ...more } });
const update = { updateDataModel: { surfaceId: "s", path: "/a", value: 1 } };
const read = (value: unknown) => readSurface(JSON.stringify(value));
const reason = (value: unknown) => { const result = read(value); return result.ok ? null : result.reason; };

describe("readSurface", () => {
  it("reads one message, an array, a messages object and lines alike", () => {
    const lines = `${JSON.stringify(create(), null, 2)}\n${JSON.stringify(update)}\n`;
    for (const text of [JSON.stringify([create(), update]), JSON.stringify({ messages: [create(), update] }), lines]) {
      const result = readSurface(text);
      expect(result.ok && result.messages.map((message) => Object.keys(message)[0])).toEqual(["createSurface", "updateDataModel"]);
    }
    expect(read(create()).ok).toBe(true);
  });
  it("fills in the version and bb's catalog, and keeps what is given", () => {
    const result = read([create(undefined, { catalogId: "other" }), update]);
    expect(result.ok && (result.messages[0]!["createSurface"] as { catalogId: string }).catalogId).toBe("other");
    expect(result.ok && result.messages[1]!["version"]).toBe("1.0");
  });
  it("says what is wrong instead of guessing", () => {
    expect(readSurface("{oops").ok).toBe(false);
    expect(readSurface("").ok).toBe(false);
    expect(reason(update)).toBe("no-create");
    expect(reason([create(), create()])).toBe("several-surfaces");
    expect(reason([create(), { updateDataModel: { surfaceId: "t" } }])).toBe("several-surfaces");
    expect(reason([create(), { callRendererFunction: { surfaceId: "s" } }])).toBe("not-a-message");
    expect(reason([1])).toBe("not-a-message");
  });
  it("holds its limits", () => {
    expect(readSurface(`"${"x".repeat(LIMITS.fenceBytes)}"`)).toMatchObject({ reason: "too-large" });
    expect(reason(create(Array.from({ length: LIMITS.components + 1 }, (_, index) => ({ id: `c${index}`, component: "Divider" }))))).toBe("too-many-components");
    let deep: unknown = 1;
    for (let index = 0; index < 5000; index += 1) deep = [deep];
    expect(reason(create(undefined, { dataModel: deep }))).toBe("too-deep");
    expect(reason([create(), ...Array.from({ length: LIMITS.messages }, () => update)])).toBe("too-many-messages");
  });
  it("notices what is missing or contains itself", () => {
    const column = (children: string[], ...more: unknown[]) => create([{ id: "root", component: "Column", children }, ...more]);
    expect(read(column(["a", "gone"], { id: "a", component: "Sparkle" }))).toMatchObject({ ok: true, hasMissing: true, kinds: ["Column", "Sparkle"] });
    expect(read(column(["a", "a"], { id: "a", component: "Divider" }))).toMatchObject({ ok: true, hasMissing: false });
    expect(reason(column(["a"], { id: "a", component: "Tabs", tabs: [{ title: "x", child: "root" }] }))).toBe("endless");
    expect(reason(create([{ id: "a", component: "Divider" }]))).toBe("no-root");
  });
  it("leaves out a field for a secret, also one that becomes one later", () => {
    const sound = { check: (component: Record<string, unknown>) => ({ component }) };
    const field = { id: "field", component: "TextField", label: "Code" };
    const later = { updateComponents: { surfaceId: "s", components: [{ id: "field", variant: "obscured" }] } };
    const column = { id: "root", component: "Column", children: ["field"] };
    const first = readSurface(JSON.stringify(create([column, { ...field, variant: "obscured" }])), sound);
    expect(first).toMatchObject({ ok: true, hasMissing: true, kinds: ["Column"] });
    expect(first.ok && first.problems[0]).toContain("bb secret request");
    const second = readSurface(JSON.stringify([create([column, field]), later]), sound);
    expect(second).toMatchObject({ ok: true, hasMissing: true });
    expect(JSON.stringify(second)).not.toContain('"obscured"');
  });
  it("keeps braces and quotes inside texts apart from structure", () => {
    expect(readValues('{"a":"} {\\""}\n{"b":1}')).toEqual([{ a: '} {"' }, { b: 1 }]);
    expect(() => readValues('{"a":1} and {"b":1}')).toThrow();
  });
});
