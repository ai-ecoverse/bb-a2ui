// The worker of the page. The page itself imports this file only to learn its
// address; the interpreter is loaded in the worker alone.
import type { Said, Task } from "@/lib/js";

export const address = import.meta.url;

if (typeof document === "undefined") {
  const say = (said: Said) => self.postMessage(said);
  const engine = Promise.all([
    import("@/lib/js-sandbox.mjs"),
    import("quickjs-wasi/quickjs.wasm", { with: { type: "bytes" } }).then(({ default: bytes }) => WebAssembly.compile(bytes)),
  ]);
  self.onmessage = async ({ data }: MessageEvent<Task>) => {
    const [{ answer }, wasm] = await engine;
    say(await answer(wasm, data));
  };
  engine.then(() => say("ready"), (error: unknown) => say({ lost: String(error) }));
}
