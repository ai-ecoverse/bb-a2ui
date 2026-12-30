// Reads the text of a surface: what an agent wrote in an `a2ui` fence or an
// `.a2ui.json` file, by the rules in spec/README.md. Pure and without
// dependencies.

export const FENCE_LANGUAGE = "a2ui";
export const BB_CATALOG_ID = "https://getbb.app/a2ui/catalogs/bb/v1";

export const LIMITS = {
  fenceBytes: 128 * 1024,
  fileBytes: 1024 * 1024,
  messages: 200,
  components: 400,
  depth: 24,
  // Of a call of `js`: its code, its result, and what it may use up.
  codeBytes: 32 * 1024,
  resultBytes: 256 * 1024,
  resultDepth: 256,
  callMemoryBytes: 64 * 1024 * 1024,
  callMilliseconds: 5000,
  drawnComponents: 3000,
} as const;

type Json = Record<string, unknown>;

export interface SurfaceText {
  ok: true;
  surfaceId: string;
  messages: Json[];
  /** Whether anything in it can be sent to the agent. */
  hasActions: boolean;
  /** The kinds of component in use, and whether one is named that isn't there. */
  kinds: string[];
  hasMissing: boolean;
  /** For whoever wrote it; the reader only learns that a part is missing. */
  problems: string[];
}

export type Reason = "too-large" | "not-json" | "too-many-messages" | "not-a-message" | "too-deep" | "no-create" | "several-surfaces" | "too-many-components" | "no-root" | "endless";

export interface BrokenSurface {
  ok: false;
  reason: Reason;
  /** What is wrong with the parts of it, as in `SurfaceText`. */
  problems: string[];
}

/** Looks at one component: gives it back as it is used, or says what is wrong with it. */
export type ComponentCheck = (component: Json) => { component: Json; ignored?: string[] } | { problem: string };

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

/** How many lists and objects are within one another. It stops counting at the limit. */
export function depthOf(value: unknown, limit: number): number {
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

const SECRET = "a surface can't ask for a secret; use `bb secret request`";

/** What is typed into a surface goes into the thread as text, so there is no field for a secret. */
function asksForSecret(component: Json): boolean {
  return component["component"] === "TextField" && component["variant"] === "obscured";
}

function checked(messages: Json[], check: ComponentCheck | undefined, problems: string[]): Json[] {
  if (check === undefined) return messages;
  const kinds = new Map<unknown, unknown>();
  return messages.flatMap((message) => {
    const kind = KINDS.find((name) => name in message)!;
    const body = message[kind] as Json;
    if (!Array.isArray(body["components"])) return [message];
    const components = body["components"].flatMap((item: unknown) => {
      if (!isObject(item) || typeof item["id"] !== "string") {
        problems.push("A component has no id.");
        return [];
      }
      // An update may leave out what kind of component it is.
      const component = "component" in item ? item : { ...item, component: kinds.get(item["id"]) };
      const result = asksForSecret(component) ? { problem: SECRET } : check(component);
      if ("problem" in result) {
        problems.push(`${item["id"]}: ${result.problem}`);
        return [];
      }
      kinds.set(item["id"], component["component"]);
      return [result.component];
    });
    // A2UI refuses an update of nothing, and the rest of the surface with it.
    if (kind === "updateComponents" && components.length === 0) return [];
    return [{ ...message, [kind]: { ...body, components } }];
  });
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

function broken(reason: Reason, problems: string[] = []): BrokenSurface {
  return { ok: false, reason, problems };
}

export function readSurface(
  text: string,
  { maxBytes = LIMITS.fenceBytes, check }: { maxBytes?: number; check?: ComponentCheck } = {},
): SurfaceText | BrokenSurface {
  if (text.length > maxBytes) return broken("too-large");
  let values: unknown[];
  try {
    values = readValues(text);
  } catch {
    return broken("not-json");
  }
  if (values.length > LIMITS.messages) return broken("too-many-messages");
  const messages: Json[] = [];
  let surfaceId: string | null = null;
  let components = 0;
  for (const value of values) {
    if (!isObject(value)) return broken("not-a-message");
    if (depthOf(value, LIMITS.depth + 1) > LIMITS.depth) return broken("too-deep");
    const kind = KINDS.find((name) => name in value);
    if (kind === undefined) return broken("not-a-message");
    const body = value[kind];
    if (!isObject(body) || typeof body["surfaceId"] !== "string") {
      return broken("not-a-message");
    }
    if (surfaceId === null) {
      if (kind !== "createSurface") return broken("no-create");
      surfaceId = body["surfaceId"];
    } else if (kind === "createSurface" || body["surfaceId"] !== surfaceId) {
      return broken("several-surfaces");
    }
    if (Array.isArray(body["components"])) components += body["components"].length;
    if (components > LIMITS.components) return broken("too-many-components");
    messages.push({
      ...value,
      version: value["version"] ?? "1.0",
      [kind]: kind === "createSurface" ? { ...body, catalogId: body["catalogId"] ?? BB_CATALOG_ID } : body,
    });
  }
  if (surfaceId === null) return broken("no-create");
  const problems: string[] = [];
  const repaired = checked(repairIds(messages), check, problems);
  const { kinds, hasMissing, isEndless, hasRoot } = follow(repaired);
  if (!hasRoot) return broken("no-root", problems);
  if (isEndless) return broken("endless");
  return {
    ok: true,
    surfaceId,
    messages: repaired,
    hasActions: JSON.stringify(repaired).includes('"event":{'),
    kinds,
    hasMissing: hasMissing || problems.length > 0,
    problems,
  };
}

/**
 * A path an agent wrote, without its percent-encoding. Null for one that leaves its folder, also
 * once it is decoded a second time: whoever gets the request may read `%2e%2e` as `..`.
 */
export function readPath(written: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(written);
  } catch {
    return null;
  }
  if (path === "" || path.startsWith("/") || /%(?:2e|2f|5c)/i.test(path) || /[\\\p{Cc}]/u.test(path)) return null;
  return path.split("/").includes("..") ? null : path;
}

/** Addresses of the thread's own files, as `thread-storage:reports/a.png` or `workspace:docs/a.png`. */
export function mapFileAddresses(value: unknown, address: (source: "workspace" | "thread-storage", path: string) => string | null): unknown {
  if (typeof value === "string") {
    const match = /^(workspace|thread-storage):(?!\/\/)([^\s?#]+)$/.exec(value);
    if (match === null) return value;
    const path = readPath(match[2]!);
    if (path === null) return "";
    return address(match[1] as "workspace" | "thread-storage", path) ?? "";
  }
  if (Array.isArray(value)) return value.map((item) => mapFileAddresses(item, address));
  if (isObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapFileAddresses(item, address)]));
  }
  return value;
}

/** What stands for the message when a surface is in a file: another one as soon as the file says something else. */
export function filePlace(path: string, text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return `file:${path}:${(hash >>> 0).toString(36)}`.slice(-200);
}
