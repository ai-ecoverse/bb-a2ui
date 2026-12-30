import { experimental_BbHttpError as BbHttpError } from "@get-bb/plugin-sdk";
import { gunzipSync } from "node:zlib";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MODULES, THREE_PATH } from "../lib/three";
import plugin from "../server";

const place = { threadId: "thr_abcd2345", messageId: "msg_1", index: 0 };
const action = { name: "choose", surfaceId: "s", sourceComponentId: "take", timestamp: "2026-01-01T00:00:00Z", context: { choice: "table" }, userMessage: "Take the table" };
let dispose: (() => Promise<void>) | null = null;
afterEach(async () => { await dispose?.(); dispose = null; });

async function host({ archivedAt = null as number | null, delivery = "sent" } = {}) {
  const send = vi.fn(async () => ({ ok: true, delivery }) as never);
  const read = vi.fn(async ({ path }: { path: string }) => ({ content: path, contentEncoding: "utf8", sizeBytes: 10 }) as never);
  const { bb, harness } = createFakePluginHost({
    pluginId: "a2ui",
    sdk: {
      threads: {
        get: async () => ({ id: place.threadId, archivedAt, environmentId: "env_1" }) as never,
        storageLocation: async () => ({ storageRootPath: "/data/thr", hostId: "h" }) as never,
        send: send as never,
      },
      environments: { get: async () => ({ path: "/work", hostId: "h" }) as never },
      files: { read: read as never },
    },
  });
  await plugin(bb);
  dispose = () => harness.lifecycle.dispose();
  return { harness, call: (method: string, input: unknown) => harness.behavior.callRpc(method, input) as Promise<any>, send, read };
}

describe("sending an answer", () => {
  it("shows the person their words, gives the agent the action, and remembers it", async () => {
    const { call, send } = await host();
    expect(await call("send", { place, label: "Take this", data: { a: 1 }, action })).toMatchObject({ delivery: "sent" });
    const sent = (send.mock.calls as any)[0][0];
    expect(sent).toMatchObject({ threadId: place.threadId, mode: "queue-if-active" });
    expect(sent.input[0]).toEqual({ type: "text", text: "Take the table", mentions: [] });
    expect(sent.input[1].visibility).toBe("agent-only");
    expect(JSON.parse(sent.input[1].text.split("\n")[1])).toMatchObject({ version: "1.0", action: { name: "choose", context: { choice: "table" } } });
    expect((await call("sent", place)).sent).toMatchObject([{ component: "take", words: "Take the table", data: { a: 1 } }]);
    expect((await call("sent", { ...place, index: 1 })).sent).toEqual([]);
  });
  it("uses the button's own text when the action has no words", async () => {
    const { call, send } = await host();
    const { userMessage: _, ...silent } = action;
    await call("send", { place, label: "Take this", action: silent });
    expect((send.mock.calls as any)[0][0].input[0].text).toBe("Take this");
  });
  it("sends nothing to an archived thread and remembers nothing", async () => {
    const { call, send } = await host({ archivedAt: 1 });
    expect(await call("send", { place, label: "x", action })).toEqual({ delivery: "archived", sent: null });
    expect(send).not.toHaveBeenCalled();
    expect((await call("sent", place)).sent).toEqual([]);
  });
  it("says when the agent is still at work, and refuses an answer that is too long", async () => {
    const { call } = await host({ delivery: "queued" });
    expect(await call("send", { place, label: "x", action })).toMatchObject({ delivery: "queued" });
    await expect(call("send", { place, label: "x", action: { ...action, context: { a: "x".repeat(40_000) } } })).rejects.toThrow(/too long/);
  });
});

describe("files", () => {
  it("finds and reads a surface in thread storage and in the project", async () => {
    const { call } = await host();
    const storage = await call("find", { threadId: place.threadId, file: "reports/a.a2ui.json", source: "thread-storage" });
    expect((await call("read", storage)).text).toBe("/data/thr/reports/a.a2ui.json");
    const workspace = await call("find", { threadId: place.threadId, file: "a.a2ui.jsonl", source: "workspace" });
    expect((await call("read", workspace)).text).toBe("/work/a.a2ui.jsonl");
  });
  it("reads nothing outside the folder and no other kind of file", async () => {
    const { call, read } = await host();
    for (const path of ["../a.a2ui.json", "/etc/a.a2ui.json", "x/../../a.a2ui.json", "secret.json", ".env"]) {
      await expect(call("read", { target: { kind: "thread-storage", threadId: place.threadId, path } })).rejects.toThrow();
    }
    for (const file of ["%2e%2e/a.a2ui.json", "x%2f..%2F..%2fa.a2ui.json", "%252e%252e/a.a2ui.json", "%2fetc/a.a2ui.json", "a%zz.a2ui.json"]) {
      await expect(call("find", { threadId: place.threadId, file, source: "workspace" })).rejects.toThrow();
    }
    expect(read).not.toHaveBeenCalled();
  });
});

describe("bb a2ui check", () => {
  it("tells an agent what is wrong with its file", async () => {
    const { harness, read } = await host();
    const check = async (surface: unknown) => {
      read.mockResolvedValueOnce({ content: JSON.stringify(surface), contentEncoding: "utf8", sizeBytes: 10 } as never);
      const result = await harness.behavior.runCli(["check", "reports/a.a2ui.json"], { threadId: place.threadId });
      return [result.exitCode, result.stdout];
    };
    const create = (...components: unknown[]) => ({ createSurface: { surfaceId: "s", components } });
    expect(await check(create({ id: "root", component: "Divider" }))).toEqual([0, "Fine\n"]);
    expect(read).toHaveBeenLastCalledWith({ path: "/data/thr/reports/a.a2ui.json", rootPath: "/data/thr", hostId: "h" });
    expect(await check(create({ id: "root", component: "Column", children: ["a"] }, { id: "a", component: "Slider", value: 1 }))).toEqual([1, expect.stringMatching(/^Drawn in part\na: .*max/)]);
    expect(await check({})).toEqual([1, "Not drawn: not-a-message\n"]);
    expect(await check(create({ id: "root", component: "Chart", kind: "line", data: [], x: "day", y: ["before", "now"] }))).toEqual([1, expect.stringMatching(/^Not drawn: no-root\nroot: .*\by\b/)]);
    expect((await harness.behavior.runCli(["check", "a.a2ui.json"])).exitCode).toBe(2);
  });
  it("makes the calls of a surface and says what they give, or where they fail", async () => {
    const { harness, read } = await host();
    const text = (code: string, input?: unknown) => ({ "@call": "js", args: { code, input } });
    const check = async (...components: unknown[]) => {
      const surface = { createSurface: { surfaceId: "s", dataModel: { years: 10 }, components } };
      read.mockResolvedValueOnce({ content: JSON.stringify(surface), contentEncoding: "utf8", sizeBytes: 10 } as never);
      const { exitCode, stdout } = await harness.behavior.runCli(["check", "a.a2ui.json"], { threadId: place.threadId });
      return [exitCode, ...stdout.trimEnd().split("\n")];
    };
    const years = { years: { "@path": "/years" } };
    const label = { id: "label", component: "Text", text: "Send" };
    expect(await check(
      { id: "root", component: "Column", children: ["sum", "send"] },
      { id: "sum", component: "Text", text: { "@call": "formatNumber", args: { value: text("({years}) => years * 1000", years) } } },
      { id: "send", component: "Button", child: "label", action: { event: { name: "send", context: { sum: text("({years}) => years + 1", years) } } } },
      label,
    )).toEqual([0, "Fine", "sum.text: 10000", "send.action: 11"]);
    expect(await check(
      { id: "root", component: "Column", children: ["name", "beside", "loop", "label"] },
      { id: "name", component: "Text", text: text("({years}) => yaers * 2", years) },
      { id: "beside", component: "Text", text: { "@call": "js", args: { code: "({years}) => years", ...years } } },
      { id: "loop", component: "Text", text: text("() => {\n  for (;;);\n}") },
      label,
    )).toEqual([1, "Drawn in part",
      "beside.text: js takes only code and input. years belongs in input",
      "name.text: ReferenceError: yaers is not defined (1:14)",
      "loop.text: It takes longer than 1 s",
    ]);
  });
  it("names pictures that nobody would see", async () => {
    const { harness, read } = await host();
    const image = (url: string) => ({ createSurface: { surfaceId: "s", components: [{ id: "root", component: "Image", url }] } });
    const check = async (url: string, isThere = true) => {
      read.mockResolvedValueOnce({ content: JSON.stringify(image(url)), contentEncoding: "utf8", sizeBytes: 10 } as never);
      if (!isThere) read.mockRejectedValueOnce(new Error("Not found"));
      return (await harness.behavior.runCli(["check", "a.a2ui.json"], { threadId: place.threadId })).stdout;
    };
    expect(await check("thread-storage:shots/a.png")).toBe("Fine\n");
    expect(read).toHaveBeenLastCalledWith({ path: "/data/thr/shots/a.png", rootPath: "/data/thr", hostId: "h" });
    expect(await check("workspace:docs/a.png", false)).toContain("workspace:docs/a.png: There is no such file.");
    expect(await check("workspace:docs/a.svg")).toContain("Make it a PNG");
    expect(await check("https://example.com/a.png")).toBe("Fine\n");
  });
  it("takes films and models, also a film too long to be read whole", async () => {
    const { harness, read } = await host();
    const check = async (component: string, url: string, status: number | null = null) => {
      read.mockResolvedValueOnce({ content: JSON.stringify({ createSurface: { surfaceId: "s", components: [{ id: "root", component, url }] } }), contentEncoding: "utf8", sizeBytes: 10 } as never);
      if (status !== null) read.mockRejectedValueOnce(new BbHttpError({ status, code: null, message: "", body: null } as never));
      return (await harness.behavior.runCli(["check", "a.a2ui.json"], { threadId: place.threadId })).stdout;
    };
    expect(await check("Video", "thread-storage:a.mov")).toBe("Fine\n");
    expect(await check("Video", "thread-storage:a.mp4", 413)).toBe("Fine\n");
    expect(await check("Video", "thread-storage:a.mp4", 404)).toContain("There is no such file.");
    expect(await check("Model", "workspace:parts/a.glb")).toBe("Fine\n");
    expect(await check("Model", "workspace:parts/a.glb", 404)).toContain("There is no such file.");
  });
});

it("gives the page three.js, with every file that its files import", async () => {
  const { harness } = await host();
  const seen = new Set<string>();
  const visit = async (path: string): Promise<void> => {
    if (seen.has(path)) return;
    seen.add(path);
    const answer = await harness.behavior.fetchHttp("GET", path);
    expect([path, answer.status, answer.headers.get("content-type")]).toEqual([path, 200, "text/javascript; charset=utf-8"]);
    const code = gunzipSync(await answer.arrayBuffer()).toString();
    for (const [, name] of code.matchAll(/^(?:import|export|\}).* from '([^']+)';/gm)) {
      expect(name).toMatch(/^\.\.?\//);
      await visit(new URL(name!, `http://bb${path}`).pathname);
    }
  };
  for (const file of Object.values(MODULES)) await visit(`${THREE_PATH}/${file}`);
  expect(seen.size).toBe(8);
});
