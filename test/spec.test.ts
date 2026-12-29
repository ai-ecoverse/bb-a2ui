// @vitest-environment jsdom
// The same samples are read by DoubbleVision's tests.
import { readdirSync, readFileSync } from "node:fs";
import { MessageProcessor } from "@a2ui/web_core";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { actionForAgent, actionWords, type SurfaceAction } from "../lib/action";
import { bbCatalog } from "../lib/catalog";
import { arrange, numberText, readRows } from "../lib/chart";
import { checkComponent, OWN_APIS } from "../lib/components";
import { JsApi } from "../lib/js";
import { BB_CATALOG_ID, filePlace, LIMITS, mapFileAddresses, readSurface, readValues } from "../lib/surface";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8")) as any;
const index = json("spec/samples/index.json");
const catalog = json("spec/catalog.json");
const text = (file: string) => readFileSync(`spec/samples/surfaces/${file}`, "utf8");
const parts = (messages: any[]) => messages.flatMap((message) => (message.createSurface ?? message.updateComponents)?.components ?? []);

describe("surfaces", () => {
  it("covers every sample and the limits", () => {
    expect(index.surfaces.map((surface: any) => surface.file).sort()).toEqual(readdirSync("spec/samples/surfaces").sort());
    const { drawnComponents: _, ...limits } = LIMITS;
    expect(limits).toEqual(index.limits);
  });
  it.each(index.surfaces.map((surface: any) => [surface.file, surface]) as [string, any][])("%s", (file, expected: any) => {
    const read = readSurface(text(file), { check: checkComponent });
    if (!expected.ok) return expect(read).toMatchObject({ ok: false, reason: expected.reason });
    if (!read.ok) throw new Error(read.reason);
    expect([...read.kinds].sort()).toEqual(expected.kinds);
    expect([read.hasMissing, read.hasActions]).toEqual([expected.hasMissing, expected.hasActions]);
    if (expected.ids !== undefined) expect(parts(read.messages).map((part) => part.id)).toEqual(expected.ids);
    if (expected.messages !== undefined) expect(read.messages).toHaveLength(expected.messages);
    const processor = new MessageProcessor([bbCatalog], () => undefined);
    processor.processMessages(read.messages as never);
    expect(processor.model.surfacesMap.get(read.surfaceId)!.componentsModel.get("root")).toBeDefined();
  });
  it("keeps the names in actions and paths when it repairs ids", () => {
    const read = readSurface(text("hyphens.a2ui.json"), { check: checkComponent });
    const [root, button, , label] = parts(read.ok ? read.messages : []);
    expect(root.children).toEqual(["save_it_", "save_it"]);
    expect(button).toMatchObject({ child: "save_text", action: { event: { name: "save-it", context: { id: "save-it" } } } });
    expect(label.text).toEqual({ "@path": "/save-it" });
  });
  it("drops a property a component doesn't have", () => {
    const read = readSurface(text("extra-property.a2ui.json"), { check: checkComponent });
    expect(parts(read.ok ? read.messages : [])[0]).not.toHaveProperty("title");
  });
  it("reads the skill's own examples whole", () => {
    const blocks = [...readFileSync("skills/a2ui/SKILL.md", "utf8").matchAll(/```a2ui\n([\s\S]*?)\n```/g)].map((match) => match[1]!);
    expect(blocks).toHaveLength(3);
    for (const block of blocks) expect(readSurface(block, { check: checkComponent })).toMatchObject({ ok: true, hasMissing: false });
  });
});

describe("messages", () => {
  const validate = new Ajv2020({ strict: false }).compile(json("spec/message.schema.json"));
  it.each(index.surfaces.filter((surface: any) => surface.ok).map((surface: any) => surface.file) as string[])("%s follows the schema", (file) => {
    expect(readValues(text(file)).every((value) => validate(value))).toBe(true);
  });
  it("refuses other messages", () => expect(validate(readValues(text("agent-message.a2ui.json"))[1])).toBe(false));
});

describe("components", () => {
  const ajv = new Ajv2020({ strict: false });
  ajv.addSchema(json("spec/a2ui/common_types.json"));
  ajv.addSchema(catalog);
  it("are the same in the catalog and in the code", () => {
    expect(catalog.catalogId).toBe(BB_CATALOG_ID);
    expect(Object.keys(catalog.components).sort()).toEqual(OWN_APIS.map((api) => api.name).sort());
    for (const api of OWN_APIS) {
      const { component: _, ...properties } = catalog.components[api.name].allOf[1].properties;
      expect(Object.keys(api.schema.shape).sort()).toEqual(Object.keys(properties).sort());
    }
  });
  it("have one function beside them, the same in the catalog and in the code", () => {
    expect(Object.keys(catalog.functions)).toEqual([JsApi.name]);
    const { properties, returnType } = catalog.functions[JsApi.name];
    expect([Object.keys(properties.args.properties), returnType]).toEqual([Object.keys(JsApi.schema.shape), JsApi.returnType]);
    const validate = ajv.getSchema(`${catalog.$id}#/functions/${JsApi.name}`)!;
    for (const { args, fails } of index.calls) if (!fails) expect(validate({ "@call": "js", args })).toBe(true);
    for (const args of [{ input: 1 }, { code: "() => 1", rate: 5 }]) expect(validate({ "@call": "js", args })).toBe(false);
  });
  it.each(index.components.map((sample: any) => [`${sample.component.component}: ${sample.why ?? "fine"}`, sample]) as [string, any][])("%s", (_name, sample: any) => {
    const validate = ajv.getSchema(`${catalog.$id}#/components/${sample.component.component}`)!;
    expect(validate(sample.component)).toBe(sample.valid);
    expect("component" in checkComponent(sample.component)).toBe(sample.valid);
  });
});

it.each(index.charts.map((chart: any) => [chart.name, chart]) as [string, any][])("chart: %s", (_name, chart: any) => {
  const data = arrange(readRows(chart.data, chart));
  expect([data.xs, data.series, data.low, data.high]).toEqual([chart.xs, chart.names, chart.low, chart.high]);
  expect(data.series.map((name) => data.xs.map((x) => data.value(x, name)))).toEqual(chart.values);
});

it.each(index.numbers as [number, string | undefined, string][])("number: %s %s", (value, unit, expected) => expect(numberText(value, unit)).toBe(expected));

it.each(index.addresses.map((address: any) => [address.text, address]) as [string, any][])("address: %s", (given, expected: any) => {
  const mapped = mapFileAddresses(given, (source, path) => `${source}|${path}`);
  expect(mapped).toBe(expected.refused ? "" : expected.source === undefined ? given : `${expected.source}|${expected.path}`);
});

it("names the place of a file by what it says", () => {
  for (const { path, text: said, place } of index.places) expect(filePlace(path, said)).toBe(place);
});

it.each(index.actions as any[])("action: $words", (sample: any) => {
  const action = sample.action as SurfaceAction;
  expect(actionWords(action, sample.label)).toBe(sample.words);
  const sent = JSON.parse(actionForAgent(action).split("\n")[1]!);
  const { userMessage: _, ...rest } = action;
  expect(sent).toEqual({ version: "1.0", action: rest });
});
