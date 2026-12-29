// `js` in the page: the function for the catalog, the worker behind it, and how
// the calls of a surface are doing.
import { createFunctionImplementation, type FunctionImplementation } from "@a2ui/web_core";
import { createContext } from "react";
import { call, createRunner, JsApi, type Port, type Said } from "@/lib/js";

/** Whether a surface still waits for a result. */
export const WaitingContext = createContext(false);

interface CallState { isWaiting: boolean; hasFailed: boolean }

/** What the calls of one surface amount to, for `useSyncExternalStore`. */
class Calls {
  state: CallState = { isWaiting: false, hasFailed: false };
  #waiting = 0;
  #failed = 0;
  #listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  };

  /** Counts a call until its result is there, and one that failed until it is made anew or its component goes. */
  follow<T>(result: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
    if (signal?.aborted) return result;
    let waits = 1;
    let fails = 0;
    const become = (nowWaits: number, nowFails: number) => {
      this.#waiting += nowWaits - waits;
      this.#failed += nowFails - fails;
      waits = nowWaits;
      fails = nowFails;
      this.#tell();
    };
    this.#waiting += 1;
    this.#tell();
    signal?.addEventListener("abort", () => become(0, 0), { once: true });
    result.then(() => become(0, 0), () => become(0, signal?.aborted ? 0 : 1));
    return result;
  }

  /** Not at once: components are asked while React draws. */
  #tell() {
    queueMicrotask(() => {
      const state = { isWaiting: this.#waiting > 0, hasFailed: this.#failed > 0 };
      if (state.isWaiting === this.state.isWaiting && state.hasFailed === this.state.hasFailed) return;
      this.state = state;
      for (const listener of this.#listeners) listener();
    });
  }
}

const known = new WeakMap<object, Calls>();
export function callsOf(surface: object): Calls {
  const calls = known.get(surface) ?? new Calls();
  known.set(surface, calls);
  return calls;
}

export function createJs(run: (program: string, signal?: AbortSignal) => Promise<string>): FunctionImplementation {
  return createFunctionImplementation(JsApi, (args, context, signal) => callsOf(context.surface ?? context.dataModel).follow(call(args, (program) => run(program, signal)), signal));
}

function startWorker(hear: (said: Said) => void): Port {
  let worker: Worker | null = null;
  let hasEnded = false;
  import("@/lib/js-page-worker").then(({ address }) => {
    if (hasEnded) return;
    worker = new Worker(address, { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Said>) => hear(data);
    worker.onerror = (event) => hear({ lost: event.message || "The sandbox didn't start" });
  }).catch((error: unknown) => hear({ lost: String(error) }));
  return {
    post: (task) => worker?.postMessage(task),
    end: () => { hasEnded = true; worker?.terminate(); },
  };
}

export const js = createJs(createRunner(startWorker).run);
