// @ts-check
// One run of a program in a QuickJS of its own, which knows nothing of the
// page, the network or files. Used by both workers, so it stays plain
// JavaScript: `bb a2ui check` loads this file as it is.
import { MAX_STACK_SIZE, QuickJS } from "quickjs-wasi";

/**
 * @param {WebAssembly.Module} wasm
 * @param {import("./js").Task} task
 * @returns {Promise<import("./js").Said>}
 */
export async function answer(wasm, { id, program, milliseconds, memoryBytes }) {
  let end = Infinity;
  const vm = await QuickJS.create({ wasm, memoryLimit: memoryBytes, maxStackSize: MAX_STACK_SIZE, interruptHandler: () => Date.now() > end });
  end = Date.now() + milliseconds;
  try {
    return { id, text: vm.evalCode(program).toString() };
  } catch (error) {
    if (Date.now() > end) return { id, problem: `It takes longer than ${milliseconds / 1000} s` };
    const { name, message, stack } = /** @type {Error} */ (error);
    // Where in the agent's own code. Its first line has a bracket before it.
    const [, line, column] = /<input>:(\d+):(\d+)/.exec(stack ?? "") ?? [];
    return { id, problem: `${name}: ${message}${line === undefined ? "" : ` (${line}:${line === "1" ? Number(column) - 1 : column})`}` };
  }
}
