// `js` for `bb a2ui check`: makes every call of a surface as drawing it would,
// and also those that wait for a tap, and says what came out.
import { Worker } from "node:worker_threads";
import { createFunctionImplementation, isComponentNode, MessageProcessor, NodeResolver, peekValue, type ComponentNode } from "@a2ui/web_core";
import { BASIC_FUNCTIONS } from "@a2ui/web_core/catalogs/basic/v1";
import { createCatalog } from "@/lib/components";
import { call, createRunner, JsApi, type Port, type Said } from "@/lib/js";
import type { SurfaceText } from "@/lib/surface";

/**
 * Less than any reader's device allows, so that what is fine here is fine there:
 * a phone takes a few times as long, and Safari has less room for calls within
 * one another. These are about 115 of them.
 */
const MILLISECONDS = 1000;
const STACK_BYTES = 32 * 1024;
const MILLISECONDS_IN_ALL = 20_000;
const SHOWN = 200;

export function startWorker(hear: (said: Said) => void): Port {
  // The same way from lib/ and from dist/, where bb's build puts this.
  const worker = new Worker(new URL("../lib/js-check-worker.mjs", import.meta.url));
  worker.on("message", hear);
  worker.on("error", (error: Error) => hear({ lost: `The sandbox stopped: ${error.message}` }));
  return { post: (task) => worker.postMessage(task), end: () => void worker.terminate() };
}

const PLACE = "(place)";
/** Lets every call say where it stands. */
function placed(value: unknown, place: string): unknown {
  if (Array.isArray(value)) return value.map((item) => placed(item, place));
  if (typeof value !== "object" || value === null) return value;
  const inner = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, placed(item, place)]));
  return inner["@call"] === JsApi.name ? { ...inner, args: { ...(inner["args"] as object), [PLACE]: place } } : inner;
}

function nodesIn(value: unknown): ComponentNode[] {
  if (isComponentNode(value)) return [value, ...nodesIn(Object.values(peekValue(value.props) ?? {}))];
  if (Array.isArray(value)) return value.flatMap(nodesIn);
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype ? nodesIn(Object.values(value)) : [];
}

export async function checkCalls({ surfaceId, messages }: SurfaceText): Promise<{ problems: string[]; results: string[] }> {
  if (!JSON.stringify(messages).includes('"@call":"js"')) return { problems: [], results: [] };
  const problems = new Set<string>();
  const results = new Map<string, string>();
  const pending = new Set<Promise<void>>();
  const runner = createRunner(startWorker, { milliseconds: MILLISECONDS, stackBytes: STACK_BYTES });
  const js = createFunctionImplementation(JsApi, ({ [PLACE]: place, ...args }) => {
    const result = call(args, (program) => runner.run(program));
    const heard: Promise<void> = result.then(
      // Of calls within one another the outer one comes last.
      (value) => { results.set(String(place), shortened(JSON.stringify(value))); },
      (error: Error) => { problems.add(`${place}: ${error.message}`); },
    ).finally(() => pending.delete(heard));
    pending.add(heard);
    return result;
  });
  const timer = setTimeout(() => runner.end(`All calculations together take longer than ${MILLISECONDS_IN_ALL / 1000} s`), MILLISECONDS_IN_ALL);
  try {
    const processor = new MessageProcessor([createCatalog([...BASIC_FUNCTIONS, js])], () => undefined);
    processor.processMessages(messages as unknown as Parameters<typeof processor.processMessages>[0]);
    const surface = processor.model.surfacesMap.get(surfaceId);
    if (surface === undefined) throw new Error("The calculations of this surface can't be tried");
    for (const model of surface.componentsModel.values) {
      model.properties = Object.fromEntries(Object.entries(model.properties).map(([key, value]) => [key, placed(value, `${model.id}.${key}`)]));
    }
    const tree = new NodeResolver(surface);
    for (const node of nodesIn(peekValue(tree.rootNode))) {
      const action = surface.componentsModel.get(node.componentId)?.properties["action"];
      if (typeof action === "object" && action !== null) void node.context?.dataContext.resolveAction(action);
    }
    while (pending.size > 0) {
      await Promise.all(pending);
      // A call around another one is made only now.
      await new Promise(setImmediate);
    }
    tree.dispose();
  } catch (error) {
    problems.add((error as Error).message);
  } finally {
    clearTimeout(timer);
    runner.end("Ended");
  }
  return { problems: [...problems], results: [...results].map(([place, text]) => `${place}: ${text}`) };
}

const shortened = (text: string) => (text.length > SHOWN ? `${text.slice(0, SHOWN)}… (${text.length} characters)` : text);
