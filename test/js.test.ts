import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkComponent } from "../lib/components";
import { call, createRunner, type Said, type Task } from "../lib/js";
import { checkCalls, startWorker } from "../lib/js-check";
import { readSurface } from "../lib/surface";

const index = JSON.parse(readFileSync("spec/samples/index.json", "utf8"));

describe("calls, as DoubbleVision tests them too", () => {
  const runner = createRunner(startWorker, { milliseconds: 500 });
  afterAll(() => runner.end("Done"));
  it.each(index.calls as any[])("$why", async ({ args, value, fails }) => {
    // Twice, for nothing may be left of the first time.
    for (let time = 0; time < 2; time += 1) {
      const gone = new AbortController();
      const result = call(args, (program) => runner.run(program, gone.signal));
      if (fails) await expect(result).rejects.toThrow();
      else expect(await result).toEqual(value);
      gone.abort();
    }
  });
});

describe("the calls of a surface", () => {
  const read = (text: string) => {
    const surface = readSurface(text, { check: checkComponent });
    if (!surface.ok) throw new Error(surface.reason);
    return surface;
  };
  it("give what the sample says", async () => {
    const { file, results } = index.surfaces.find((surface: any) => surface.results !== undefined);
    const lines = Object.entries(results).map(([place, value]) => `${place}: ${JSON.stringify(value)}`);
    expect(await checkCalls(read(readFileSync(`spec/samples/surfaces/${file}`, "utf8")))).toEqual({ problems: [], results: lines });
  });
  it("work in the skill's own example", async () => {
    const [example] = [...readFileSync("skills/a2ui/SKILL.md", "utf8").matchAll(/```a2ui\n([\s\S]*?)\n```/g)].map((match) => match[1]!).filter((block) => block.includes('"js"'));
    const { problems, results } = await checkCalls(read(example!));
    expect(problems).toEqual([]);
    expect(results).toEqual(["end.text: \"€1,000 become **€1629**\"", expect.stringMatching(/^chart\.data: \[\{"year":0,"amount":1000\}/)]);
  });
  it("go no deeper than they can in Safari, which has the least room", async () => {
    const code = "function sum(n) { return n === 0 ? 0 : n + sum(n - 1); }";
    const surface = (input: number) => read(JSON.stringify({ createSurface: { surfaceId: "s", components: [{ id: "root", component: "Text", text: { "@call": "js", args: { code, input } } }] } }));
    expect(await checkCalls(surface(100))).toEqual({ problems: [], results: ["root.text: 5050"] });
    expect(await checkCalls(surface(200))).toEqual({ problems: [expect.stringContaining("Maximum call stack size exceeded")], results: [] });
  });
  it("end from outside in the middle of a step that the engine can't interrupt", async () => {
    const code = "() => Array.prototype.reverse.call({ length: 2 ** 53 - 1 })";
    const surface = read(JSON.stringify({ createSurface: { surfaceId: "s", components: [{ id: "root", component: "Text", text: { "@call": "js", args: { code } } }] } }));
    expect(await checkCalls(surface)).toEqual({ problems: ["root.text: It takes longer than 1 s"], results: [] });
  });
});

/** A worker that only does what the test says. */
function made() {
  const seen = { programs: [] as string[], started: 0, ended: 0 };
  let last: Task;
  let hear: (said: Said) => void = () => undefined;
  const runner = createRunner((listener) => {
    seen.started += 1;
    hear = listener;
    return { post: (task) => { last = task; seen.programs.push(task.program); }, end: () => { seen.ended += 1; } };
  });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  return {
    seen,
    runner,
    settle,
    say: async (said: Said) => { hear(said); await settle(); },
    answer: async (text: string) => { hear({ id: last.id, text }); await settle(); },
  };
}

describe("the runner", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("runs one program after another, and the same one once for all who ask", async () => {
    const { seen, runner, settle, say, answer } = made();
    const texts = Promise.all([runner.run("a"), runner.run("b"), runner.run("a")]);
    await settle();
    expect(seen).toMatchObject({ programs: [], started: 1 });
    await say("ready");
    expect(seen.programs).toEqual(["a"]);
    await answer("1");
    await answer("2");
    expect(await texts).toEqual(["1", "2", "1"]);
    expect(await runner.run("a")).toBe("1");
    expect(seen).toMatchObject({ programs: ["a", "b"], started: 1 });
  });

  it("leaves out what nobody waits for any more, and forgets what nobody shows", async () => {
    const { seen, runner, settle, say, answer } = made();
    const [first, second] = [new AbortController(), new AbortController()];
    const text = runner.run("a", first.signal);
    void runner.run("b", second.signal);
    const third = runner.run("c");
    await settle();
    second.abort();
    await say("ready");
    await answer("1");
    await answer("3");
    expect([await text, await third]).toEqual(["1", "3"]);
    first.abort();
    void runner.run("a");
    void runner.run("c");
    await settle();
    expect(seen.programs).toEqual(["a", "c", "a"]);
  });

  it("ends a worker that can't be stopped from inside, and goes on with the next one", async () => {
    const { seen, runner, settle, say, answer } = made();
    const stuck = expect(runner.run("a")).rejects.toThrow("It takes longer than 5 s");
    const next = runner.run("b");
    await settle();
    await say("ready");
    await vi.advanceTimersByTimeAsync(5999);
    expect(seen.ended).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    await stuck;
    expect(seen).toMatchObject({ started: 2, ended: 1 });
    await say("ready");
    await answer("2");
    expect(await next).toBe("2");
  });

  it("tries again after a worker is lost", async () => {
    const { seen, runner, settle, say, answer } = made();
    const lost = expect(runner.run("a")).rejects.toThrow("Offline");
    await settle();
    await say({ lost: "Offline" });
    await lost;
    const again = runner.run("a");
    await settle();
    await say("ready");
    await answer("1");
    expect(await again).toBe("1");
    expect(seen).toMatchObject({ programs: ["a"], started: 2, ended: 1 });
  });

  it("keeps an idle worker for a minute", async () => {
    const { seen, runner, settle, say, answer } = made();
    const text = runner.run("a");
    await settle();
    await say("ready");
    await answer("1");
    await text;
    await vi.advanceTimersByTimeAsync(59_000);
    expect(seen.ended).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(seen.ended).toBe(1);
  });

  it("tells all who still wait when it ends", async () => {
    const { runner, settle, say } = made();
    const all = Promise.allSettled([runner.run("a"), runner.run("b")]);
    await settle();
    await say("ready");
    runner.end("Too long");
    expect((await all).map((result) => result.status === "rejected" && result.reason.message)).toEqual(["Too long", "Too long"]);
  });
});
