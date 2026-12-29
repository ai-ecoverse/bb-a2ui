// `js`, the function whose code an agent writes: what it takes, what it gives
// back and how far it may go, by the rules in spec/README.md. The code runs in
// a QuickJS of its own, in a worker: lib/js-page.ts has the one of the page,
// lib/js-check.ts the one of `bb a2ui check`.
import { z } from "zod";
import { depthOf, LIMITS } from "@/lib/surface";
// Not a .js: bb takes every one of those as a module when it loads a plugin from a folder.
import RUN from "@/spec/run.js.txt";

/** Takes anything, so that a wrong call is answered here and doesn't get lost before. */
export const JsApi = { name: "js", returnType: "any", schema: z.object({ code: z.any(), input: z.any() }).passthrough() } as const;

export async function call(args: Record<string, unknown>, run: (program: string) => Promise<string>): Promise<unknown> {
  const { code, input = null, ...rest } = args;
  const [other] = Object.keys(rest);
  if (other !== undefined) throw new TypeError(`js takes only code and input. ${other} belongs in input`);
  if (typeof code !== "string") throw new TypeError("js has no code");
  if (code.length > LIMITS.codeBytes) throw new RangeError("The code is too long");
  const text = await run(`(${RUN})(${JSON.stringify(code)}, ${JSON.stringify(JSON.stringify(input))})`);
  if (text.length > LIMITS.resultBytes) throw new RangeError("The result is too long");
  const result: unknown = JSON.parse(text);
  if (depthOf(result, LIMITS.resultDepth + 1) > LIMITS.resultDepth) throw new RangeError("The result is nested too deeply");
  return result;
}

/** What a worker gets, and what it says: that it is ready, then for each task a text or what went wrong. */
export interface Task { id: number; program: string; milliseconds: number; memoryBytes: number; stackBytes: number }
export type Said = "ready" | { lost: string } | { id: number; text: string } | { id: number; problem: string };
export interface Port { post: (task: Task) => void; end: () => void }

interface Job { program: string; wanted: number; isDone: boolean; text: Promise<string>; resolve: (text: string) => void; reject: (error: Error) => void }

/** After its time is up a program is stopped from inside. One that can't be, in the middle of a large number, loses its worker. */
const GRACE = 1000;
const IDLE = 60_000;
/** Enough for about 450 calls within one another. Safari's workers end at about 200. */
const STACK_BYTES = 128 * 1024;

/**
 * Runs one program after another in a worker. The same program runs once for all
 * who wait for its text or still show it; what nobody waits for any more is left out.
 */
export function createRunner(start: (hear: (said: Said) => void) => Port, { milliseconds = LIMITS.callMilliseconds as number, stackBytes = STACK_BYTES } = {}) {
  const jobs = new Map<string, Job>();
  const queue: Job[] = [];
  let now: Job | null = null;
  let port: Port | null = null;
  let isReady = false;
  let id = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function close() {
    clearTimeout(timer);
    port?.end();
    port = null;
    isReady = false;
  }

  function finish(settle: (job: Job) => void) {
    clearTimeout(timer);
    const job = now;
    now = null;
    if (job !== null) {
      job.isDone = true;
      if (job.wanted === 0) jobs.delete(job.program);
      settle(job);
    }
    next();
  }

  function next() {
    if (now !== null) return;
    clearTimeout(timer);
    now = queue.shift() ?? null;
    while (now !== null && now.wanted === 0) {
      jobs.delete(now.program);
      now = queue.shift() ?? null;
    }
    if (now === null) timer = setTimeout(close, IDLE);
    else if (port === null) open();
    else ask();
  }

  function open() {
    const mine = start((said) => {
      if (port !== mine) return;
      if (said === "ready") {
        isReady = true;
        ask();
      } else if ("lost" in said) {
        close();
        // Not the program's fault: whoever asks next tries again.
        finish((job) => { jobs.delete(job.program); job.reject(new Error(said.lost)); });
      } else if (said.id === id) {
        finish((job) => ("text" in said ? job.resolve(said.text) : job.reject(new Error(said.problem))));
      }
    });
    port = mine;
  }

  function ask() {
    if (now === null || port === null || !isReady) return;
    id += 1;
    port.post({ id, program: now.program, milliseconds, memoryBytes: LIMITS.callMemoryBytes, stackBytes });
    timer = setTimeout(() => {
      close();
      finish((job) => job.reject(new Error(tooSlow(milliseconds))));
    }, milliseconds + GRACE);
  }

  return {
    run(program: string, signal?: AbortSignal): Promise<string> {
      const job = jobs.get(program) ?? newJob(program);
      if (!jobs.has(program)) {
        jobs.set(program, job);
        queue.push(job);
        // Not at once: what the renderer only asks in passing is given up by then.
        queueMicrotask(next);
      }
      job.wanted += 1;
      signal?.addEventListener("abort", () => {
        job.wanted -= 1;
        if (job.wanted === 0 && job.isDone) jobs.delete(program);
      }, { once: true });
      return job.text;
    },
    /** Stops all, and tells those who still wait why. */
    end(problem: string) {
      const left = now === null ? queue.splice(0) : [now, ...queue.splice(0)];
      now = null;
      close();
      jobs.clear();
      for (const job of left) job.reject(new Error(problem));
    },
  };
}

function newJob(program: string): Job {
  const job = { program, wanted: 0, isDone: false } as Job;
  job.text = new Promise((resolve, reject) => Object.assign(job, { resolve, reject }));
  return job;
}

export const tooSlow = (milliseconds: number) => `It takes longer than ${milliseconds / 1000} s`;
