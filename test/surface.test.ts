// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { MessageProcessor } from "@a2ui/web_core";
import { describe, expect, it } from "vitest";
import { LIMITS, mapFileAddresses, readSurface, readValues } from "../lib/surface";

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
    expect(reason(update)).toMatch(/createSurface/);
    expect(reason([create(), create()])).toMatch(/more than one/);
    expect(reason([create(), { updateDataModel: { surfaceId: "t" } }])).toMatch(/more than one/);
    expect(reason([create(), { callRendererFunction: { surfaceId: "s" } }])).toMatch(/doesn't know/);
    expect(reason([1])).toMatch(/not an object/);
  });
  it("holds its limits", () => {
    expect(readSurface(`"${"x".repeat(LIMITS.fenceBytes)}"`)).toMatchObject({ reason: "It is too large." });
    expect(reason(create(Array.from({ length: LIMITS.components + 1 }, (_, index) => ({ id: `c${index}`, component: "Divider" }))))).toMatch(/too many parts/);
    let deep: unknown = 1;
    for (let index = 0; index < 5000; index += 1) deep = [deep];
    expect(reason(create(undefined, { dataModel: deep }))).toMatch(/nested/);
    expect(reason([create(), ...Array.from({ length: LIMITS.messages }, () => update)])).toMatch(/too many messages/);
  });
  it("repairs ids with a hyphen wherever they are named, and nothing else", () => {
    const result = read(create([
      { id: "root", component: "Column", children: ["save-it", "save_it"] },
      { id: "save-it", component: "Button", child: "save-text", action: { event: { name: "save-it", context: { id: "save-it" } } } },
      { id: "save_it", component: "Text", text: "save-it" },
      { id: "save-text", component: "Text", text: { "@path": "/save-it" } },
    ]));
    expect(result.ok && (result.messages[0]!["createSurface"] as { components: unknown }).components).toEqual([
      { id: "root", component: "Column", children: ["save_it_", "save_it"] },
      { id: "save_it_", component: "Button", child: "save_text", action: { event: { name: "save-it", context: { id: "save-it" } } } },
      { id: "save_it", component: "Text", text: "save-it" },
      { id: "save_text", component: "Text", text: { "@path": "/save-it" } },
    ]);
  });
  it("notices what is missing or contains itself", () => {
    const column = (children: string[], ...more: unknown[]) => create([{ id: "root", component: "Column", children }, ...more]);
    expect(read(column(["a", "gone"], { id: "a", component: "Sparkle" }))).toMatchObject({ ok: true, hasMissing: true, kinds: ["Column", "Sparkle"] });
    expect(read(column(["a", "a"], { id: "a", component: "Divider" }))).toMatchObject({ ok: true, hasMissing: false });
    expect(reason(column(["a"], { id: "a", component: "Tabs", tabs: [{ title: "x", child: "root" }] }))).toMatch(/contains itself/);
    expect(reason(create([{ id: "a", component: "Divider" }]))).toMatch(/no root/);
  });
  it("keeps braces and quotes inside texts apart from structure", () => {
    expect(readValues('{"a":"} {\\""}\n{"b":1}')).toEqual([{ a: '} {"' }, { b: 1 }]);
    expect(() => readValues('{"a":1} and {"b":1}')).toThrow();
  });
});

describe("mapFileAddresses", () => {
  const map = (value: unknown) => mapFileAddresses(value, (source, path) => `${source}|${path}`);
  it("maps addresses of the thread's own files only", () => {
    expect(map({ a: ["thread-storage:x/a.png"], b: "workspace:b.png", c: "https://example.com/a.png", d: "workspace: a word" })).toEqual({ a: ["thread-storage|x/a.png"], b: "workspace|b.png", c: "https://example.com/a.png", d: "workspace: a word" });
  });
  it("drops addresses that leave the folder", () => {
    expect(map(["workspace:../a.png", "thread-storage:/etc/a.png", "workspace:a/../../b.png"])).toEqual(["", "", ""]);
  });
});

describe("examples and the skill", () => {
  const blocks = [...readFileSync("skills/a2ui/SKILL.md", "utf8").matchAll(/```a2ui\n([\s\S]*?)\n```/g)].map((match) => match[1]!);
  const files = readdirSync("examples").map((name) => readFileSync(`examples/${name}`, "utf8"));
  it("are surfaces A2UI accepts", async () => {
    const { bbCatalog } = await import("../lib/catalog");
    expect(blocks.length).toBe(2);
    for (const text of [...blocks, ...files]) {
      const result = readSurface(text);
      if (!result.ok) throw new Error(result.reason);
      const processor = new MessageProcessor([bbCatalog], () => undefined);
      processor.processMessages(result.messages as never);
      const surface = processor.model.surfacesMap.get(result.surfaceId)!;
      expect(surface.componentsModel.get("root")).toBeDefined();
    }
  });
});
