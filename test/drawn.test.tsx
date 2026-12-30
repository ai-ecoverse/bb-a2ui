// @vitest-environment jsdom
// Surfaces with calculations, films and models, as the page draws them.
import { readFileSync } from "node:fs";
import { Worker as Thread } from "node:worker_threads";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

// The page gets three.js from the server, and there is none here.
vi.mock("../lib/three", async () => ({ loadThree: async () => ({ ...await import("three"), ...await import("three/examples/jsm/loaders/STLLoader.js") }) }));

let app: Awaited<ReturnType<typeof loadPluginApp>>;
const threads: Thread[] = [];
/** What the worker has said while it is held back. */
let held: (() => void)[] | null = null;
function release() {
  for (const say of held ?? []) say();
  held = null;
}

beforeAll(async () => {
  // jsdom has no workers. The one of `bb a2ui check` has the same sandbox.
  vi.stubGlobal("Worker", class {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    thread = new Thread("./lib/js-check-worker.mjs");
    constructor() {
      threads.push(this.thread);
      this.thread.on("message", (data) => {
        const say = () => this.onmessage?.({ data });
        if (held === null) say();
        else held.push(say);
      });
    }
    postMessage(task: unknown) { this.thread.postMessage(task); }
    terminate() { void this.thread.terminate(); }
  });
  app = await loadPluginApp(() => import("../app"));
});
afterEach(cleanup);
afterAll(async () => { await Promise.all(threads.map((thread) => thread.terminate())); });

function draw(code: string) {
  const message = { id: "msg_1", threadId: "thr_1", turnId: "turn_1", projectId: "proj_1" };
  const slot = renderSlot(app.codeFenceRenderers[0]!, { code, language: "a2ui", status: "complete", index: 0, message, Original: () => null } as never);
  const { container } = slot;
  return {
    container,
    says: (text: string) => waitFor(() => expect(container.textContent).toContain(text)),
    text: () => container.querySelector(".a2ui-surface")!.textContent!,
    isBusy: () => container.querySelector("[aria-busy]") !== null,
    rows: () => [...container.querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent)),
    plotHeight: () => container.querySelector<HTMLElement>(".a2-plot > div")!.style.height,
    move: (label: string, value: number) => fireEvent.input(slot.getByLabelText(label), { target: { value } }),
  };
}

it("calculates, and again when a slider moves", async () => {
  held = [];
  const { says, text, isBusy, rows, plotHeight, move } = draw(readFileSync("spec/samples/surfaces/calculator.a2ui.json", "utf8"));
  await says("Calculating…");
  expect([isBusy(), plotHeight(), rows()]).toEqual([true, "220px", []]);
  expect(text()).not.toMatch(/No data|can't be shown/);
  release();
  await says("€1,000 become €1125");
  await waitFor(() => expect(rows()).toEqual([["0", "€1,000"], ["1", "€1,040"], ["2", "€1,082"], ["3", "€1,125"]]));
  await waitFor(() => expect(isBusy()).toBe(false));
  expect(text()).not.toContain("Calculating…");

  held = [];
  move("Years", 2);
  await waitFor(() => expect(isBusy()).toBe(true));
  // The old result stays until the new one is there.
  expect(text()).toContain("€1,000 become €1125");
  expect(rows()).toHaveLength(4);
  release();
  await says("€1,000 become €1082");
  await waitFor(() => expect(rows()).toHaveLength(3));
  await waitFor(() => expect(isBusy()).toBe(false));
});

it("says when a call fails, and takes that back when it works again", async () => {
  const { says, text, move } = draw(JSON.stringify({
    createSurface: {
      surfaceId: "s",
      dataModel: { years: 5 },
      components: [
        { id: "root", component: "Column", children: ["years", "end"] },
        { id: "years", component: "Slider", label: "Years", max: 40, value: { "@path": "/years" } },
        { id: "end", component: "Text", text: { "@call": "js", args: { code: "({years}) => { if (years > 5) throw new Error('Too far'); return `After ${years} years`; }", input: { years: { "@path": "/years" } } } } },
      ],
    },
  }));
  await says("After 5 years");
  expect(text()).not.toContain("can't be shown");
  move("Years", 6);
  await says("Part of this can't be shown.");
  expect(text()).not.toMatch(/After|Too far/);
  move("Years", 4);
  await says("After 4 years");
  await waitFor(() => expect(text()).not.toContain("can't be shown"));
});

it("shows a film with the browser's controls, and starts nothing", () => {
  const { container } = draw(JSON.stringify({ createSurface: { surfaceId: "s", components: [{ id: "root", component: "Video", url: "thread-storage:films/a.mp4" }] } }));
  const film = container.querySelector("video")!;
  expect([film.getAttribute("src"), film.controls, film.autoplay]).toEqual([`${window.location.origin}/api/v1/threads/thr_1/thread-storage/files/films/a.mp4`, true, false]);
});

it("fetches a model once it comes into view, and links to what it can't draw", async () => {
  let comeIntoView = () => {};
  vi.stubGlobal("IntersectionObserver", class {
    constructor(tell: (entries: unknown[]) => void) { comeIntoView = () => tell([{ isIntersecting: true }]); }
    observe() {}
    disconnect() {}
  });
  const fetched = vi.fn(async (url: string) => new Response(url.endsWith("gone.glb") ? null : "no model", { status: url.endsWith("gone.glb") ? 404 : 200 }));
  vi.stubGlobal("fetch", fetched);
  const model = (url: string) => draw(JSON.stringify({ createSurface: { surfaceId: "s", components: [{ id: "root", component: "Model", url, description: "The bracket" }] } })).container;
  const address = `${window.location.origin}/api/v1/threads/thr_1/thread-storage/files/parts`;

  const glb = model("thread-storage:parts/a.glb");
  expect(glb.querySelector("canvas")).not.toBeNull();
  expect(fetched).not.toHaveBeenCalled();
  comeIntoView();
  await waitFor(() => expect(glb.querySelector("a")?.getAttribute("href")).toBe(`${address}/a.glb`));
  expect(fetched).toHaveBeenCalledTimes(1);

  const gone = model("thread-storage:parts/gone.glb");
  comeIntoView();
  await waitFor(() => expect(gone.textContent).toContain("This model can't be shown."));
  expect(gone.querySelector("a")).toBeNull();

  const usdz = model("thread-storage:parts/a.usdz");
  expect([usdz.querySelector("a")?.getAttribute("href"), usdz.querySelector("canvas")]).toEqual([`${address}/a.usdz`, null]);
  const outside = model("thread-storage:../a.usdz");
  expect([outside.querySelector("a"), outside.textContent]).toEqual([null, expect.stringContaining("This model can't be shown.")]);
});
