// Reads the text of a surface: what an agent wrote in an `a2ui` fence or an
// `.a2ui.json` file. Pure and without dependencies, so that DoubbleVision can
// use the same rules through packages/vision-timeline.

export const FENCE_LANGUAGE = "a2ui";
export const BB_CATALOG_ID = "https://getbb.app/a2ui/catalogs/bb/v1";

export const LIMITS = {
  fenceBytes: 128 * 1024,
  fileBytes: 1024 * 1024,
  messages: 200,
  components: 400,
  depth: 24,
  drawnComponents: 3000,
} as const;

type Json = Record<string, unknown>;

export interface SurfaceText {
  ok: true;
  surfaceId: string;
  messages: Json[];
  /** Whether anything in it can be sent to the agent. */
  hasActions: boolean;
  hasObscured: boolean;
  /** The kinds of component in use, and whether one is named that isn't there. */
  kinds: string[];
  hasMissing: boolean;
}

export interface BrokenSurface {
  ok: false;
  reason: string;
}

const KINDS = ["createSurface", "updateComponents", "updateDataModel"] as const;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** One JSON value, an array of messages, or messages one after another. */
export function readValues(text: string): unknown[] {
  const trimmed = text.trim();
  try {
    const value: unknown = JSON.parse(trimmed);
    if (Array.isArray(value)) return value;
    if (isObject(value) && Array.isArray(value["messages"])) return value["messages"];
    return [value];
  } catch {
    return readSequence(trimmed);
  }
}

function readSequence(text: string): unknown[] {
  const values: unknown[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (inString) {
      if (character === "\\") index += 1;
      else if (character === '"') inString = false;
    } else if (character === '"') {
      if (depth === 0) throw new SyntaxError("Text between messages");
      inString = true;
    } else if (character === "{" || character === "[") {
      if (depth === 0) start = index;
      depth += 1;
    } else if (character === "}" || character === "]") {
      depth -= 1;
      if (depth < 0) throw new SyntaxError("Unbalanced");
      if (depth === 0) values.push(JSON.parse(text.slice(start, index + 1)));
    } else if (depth === 0 && !/[\s,]/.test(character)) {
      throw new SyntaxError("Text between messages");
    }
  }
  if (depth !== 0 || inString || values.length === 0) throw new SyntaxError("Not complete");
  return values;
}

function depthOf(value: unknown, limit: number): number {
  if (typeof value !== "object" || value === null) return 0;
  if (limit === 0) return 1;
  let deepest = 0;
  for (const inner of Object.values(value)) {
    deepest = Math.max(deepest, depthOf(inner, limit - 1));
    if (deepest >= limit) break;
  }
  return deepest + 1;
}

const ID = /^[\p{ID_Start}_][\p{ID_Continue}]*$/u;
const REFERENCES = new Set(["id", "child", "children", "trigger", "content", "componentId"]);

/** A2UI ids are identifiers; agents also write `save-button`, which can only mean one thing. */
function repairIds(messages: Json[]): Json[] {
  const names = new Set<string>();
  const each = (visit: (component: Json) => Json) => messages.map((message) => {
    const kind = KINDS.find((name) => name in message)!;
    const body = message[kind] as Json;
    if (!Array.isArray(body["components"])) return message;
    return { ...message, [kind]: { ...body, components: body["components"].map((item) => (isObject(item) ? visit(item) : item)) } };
  });
  each((component) => {
    if (typeof component["id"] === "string") names.add(component["id"]);
    return component;
  });
  const repaired = new Map<string, string>();
  for (const name of names) {
    if (ID.test(name)) continue;
    let id = name.replace(/[^\p{ID_Continue}]/gu, "_");
    if (!ID.test(id)) id = `_${id}`;
    while (names.has(id)) id += "_";
    names.add(id);
    repaired.set(name, id);
  }
  if (repaired.size === 0) return messages;
  const walk = (value: unknown, isReference: boolean): unknown => {
    if (typeof value === "string") return isReference ? (repaired.get(value) ?? value) : value;
    if (Array.isArray(value)) return value.map((item) => walk(item, isReference));
    if (!isObject(value) || "@path" in value || "@call" in value) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === "action" ? item : walk(item, REFERENCES.has(key))]));
  };
  return each((component) => walk(component, false) as Json);
}

/** Follows the components from the root, as they are once every message is read. */
function follow(messages: Json[]): { kinds: string[]; hasMissing: boolean; isEndless: boolean; hasRoot: boolean } {
  const parts = new Map<string, Json>();
  for (const message of messages) {
    const body = message[KINDS.find((name) => name in message)!] as Json;
    if (!Array.isArray(body["components"])) continue;
    for (const part of body["components"]) if (isObject(part) && typeof part["id"] === "string") parts.set(part["id"], part);
  }
  const named = (part: unknown): string[] => {
    if (Array.isArray(part)) return part.flatMap(named);
    if (!isObject(part)) return [];
    return Object.entries(part).flatMap(([key, value]) => {
      if (key === "action" || key === "id") return [];
      if (!REFERENCES.has(key)) return named(value);
      if (typeof value === "string") return [value];
      return Array.isArray(value) ? value.filter((item) => typeof item === "string") : named(value);
    });
  };
  const state = new Map<string, "open" | "done">();
  let hasMissing = false;
  const isEndlessFrom = (id: string): boolean => {
    const part = parts.get(id);
    if (part === undefined) {
      hasMissing = true;
      return false;
    }
    if (state.has(id)) return state.get(id) === "open";
    state.set(id, "open");
    const isEndless = named(part).some(isEndlessFrom);
    state.set(id, "done");
    return isEndless;
  };
  const isEndless = parts.has("root") && isEndlessFrom("root");
  return { kinds: [...new Set([...parts.values()].map((part) => String(part["component"])))], hasMissing, isEndless, hasRoot: parts.has("root") };
}

function broken(reason: string): BrokenSurface {
  return { ok: false, reason };
}

export function readSurface(
  text: string,
  maxBytes: number = LIMITS.fenceBytes,
): SurfaceText | BrokenSurface {
  if (text.length > maxBytes) return broken("It is too large.");
  let values: unknown[];
  try {
    values = readValues(text);
  } catch {
    return broken("It is not valid JSON.");
  }
  if (values.length > LIMITS.messages) return broken("It has too many messages.");
  const messages: Json[] = [];
  let surfaceId: string | null = null;
  let components = 0;
  for (const value of values) {
    if (!isObject(value)) return broken("A message is not an object.");
    if (depthOf(value, LIMITS.depth + 1) > LIMITS.depth) return broken("It is nested too deeply.");
    const kind = KINDS.find((name) => name in value);
    if (kind === undefined) return broken("It has a message bb doesn't know.");
    const body = value[kind];
    if (!isObject(body) || typeof body["surfaceId"] !== "string") {
      return broken("A message names no surface.");
    }
    if (surfaceId === null) {
      if (kind !== "createSurface") return broken("It does not begin with createSurface.");
      surfaceId = body["surfaceId"];
    } else if (kind === "createSurface" || body["surfaceId"] !== surfaceId) {
      return broken("It has more than one surface.");
    }
    if (Array.isArray(body["components"])) components += body["components"].length;
    if (components > LIMITS.components) return broken("It has too many parts.");
    messages.push({
      ...value,
      version: value["version"] ?? "1.0",
      [kind]: kind === "createSurface" ? { ...body, catalogId: body["catalogId"] ?? BB_CATALOG_ID } : body,
    });
  }
  if (surfaceId === null) return broken("It is empty.");
  const { kinds, hasMissing, isEndless, hasRoot } = follow(messages);
  if (!hasRoot) return broken("It has no root.");
  if (isEndless) return broken("A part contains itself.");
  const all = JSON.stringify(messages);
  return {
    ok: true,
    surfaceId,
    messages: repairIds(messages),
    hasActions: all.includes('"event":{'),
    hasObscured: all.includes('"variant":"obscured"'),
    kinds,
    hasMissing,
  };
}

/** Addresses of the thread's own files, as `thread-storage:reports/a.png` or `workspace:docs/a.png`. */
export function mapFileAddresses(value: unknown, address: (source: "workspace" | "thread-storage", path: string) => string | null): unknown {
  if (typeof value === "string") {
    const match = /^(workspace|thread-storage):(?!\/\/)([^\s?#]+)$/.exec(value);
    if (match === null) return value;
    const path = match[2]!;
    if (path.startsWith("/") || path.split("/").includes("..")) return "";
    return address(match[1] as "workspace" | "thread-storage", path) ?? "";
  }
  if (Array.isArray(value)) return value.map((item) => mapFileAddresses(item, address));
  if (isObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapFileAddresses(item, address)]));
  }
  return value;
}
