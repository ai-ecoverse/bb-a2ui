// @ts-check
// The worker behind `bb a2ui check`. Agents' code never runs in bb's own thread.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parentPort } from "node:worker_threads";
import { answer } from "./js-sandbox.mjs";

const wasm = await WebAssembly.compile(await readFile(fileURLToPath(import.meta.resolve("quickjs-wasi/quickjs.wasm"))));
parentPort?.on("message", async (task) => parentPort?.postMessage(await answer(wasm, task)));
parentPort?.postMessage("ready");
