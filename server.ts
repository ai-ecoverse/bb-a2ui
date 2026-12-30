import {
  experimental_BbHttpError as BbHttpError,
  cliCommand,
  defineCli,
  experimental_isHostPathWithin as isHostPathWithin,
  experimental_resolveHostPath as resolveHostPath,
  type BbPluginApi,
} from "@get-bb/plugin-sdk";
import { actionForAgent, actionWords, CONTEXT_BYTES } from "./lib/action";
import { checkComponent } from "./lib/components";
import { checkCalls } from "./lib/js-check";
import { LIMITS, mapFileAddresses, readPath, readSurface } from "./lib/surface";
import { serveThree } from "./lib/three-files";
import { rpcContract, type Sent, type SurfaceTarget } from "./contract";

export type { rpcContract } from "./contract";

const FILE = /\.a2ui\.jsonl?$/i;
const TEACH = [
  "To show the user something (a table, chart, report, diagram, mockup, comparison, calculator, choice or form), answer with an A2UI surface as the `a2ui` skill says.",
  "Make no new HTML pages for that, no `inline-vis` block and no `::inline-vis` line, even if another skill offers them. What a surface can't draw is a picture in it.",
  "A surface never asks for a password, key or token: what is typed there is stored in the thread. `bb secret request` asks for those.",
].join(" ");
const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

function relativePath(file: string): string {
  const path = file.replaceAll("\\", "/");
  if (!FILE.test(path)) throw new Error("A surface file ends in .a2ui.json or .a2ui.jsonl.");
  if (path.startsWith("/") || path.includes("\0") || path.split("/").includes("..")) {
    throw new Error("A surface file stays inside its folder.");
  }
  return path;
}

export default async function plugin(bb: BbPluginApi) {
  const key = (place: { threadId: string; messageId: string; index: number }) =>
    `sent:${place.threadId}:${place.messageId}:${place.index}`;

  async function rootOf(target: SurfaceTarget): Promise<{ rootPath: string; hostId: string }> {
    if (target.kind === "thread-storage") {
      const storage = await bb.sdk.threads.storageLocation({ threadId: target.threadId });
      return { rootPath: storage.storageRootPath, hostId: storage.hostId };
    }
    const environment = await bb.sdk.environments.get({ environmentId: target.environmentId });
    if (environment.path === null || environment.hostId === null) throw new Error("This thread has no folder.");
    return { rootPath: environment.path, hostId: environment.hostId };
  }

  async function find({ threadId, file, source }: { threadId: string; file: string; source: "workspace" | "thread-storage" }): Promise<SurfaceTarget> {
    const written = readPath(file.replaceAll("\\", "/"));
    if (written === null) throw new Error("A surface file stays inside its folder.");
    const path = relativePath(written);
    if (source === "thread-storage") return { kind: source, threadId, path };
    const thread = await bb.sdk.threads.get({ threadId });
    if (thread.environmentId === null) throw new Error("This thread has no folder.");
    return { kind: source, environmentId: thread.environmentId, path };
  }

  async function textOf(target: SurfaceTarget): Promise<string | null> {
    const { rootPath, hostId } = await rootOf(target);
    const path = resolveHostPath({ rootPath, path: relativePath(target.path) });
    if (path === null || !isHostPathWithin({ rootPath, candidatePath: path })) throw new Error("A surface file stays inside its folder.");
    try {
      const file = await bb.sdk.files.read({ path, rootPath, hostId });
      if (file.contentEncoding !== "utf8" || file.sizeBytes > LIMITS.fileBytes) throw new Error("This file is not a surface.");
      return file.content;
    } catch (error) {
      if (error instanceof BbHttpError && error.status === 404) return null;
      throw error;
    }
  }

  /** What a reader would see no picture, film or model for, in bb or in DoubbleVision. */
  async function picturesMissing(threadId: string, messages: unknown[]): Promise<string[]> {
    const wanted = new Map<string, () => Promise<string | null>>();
    mapFileAddresses(messages, (source, path) => {
      const name = `${source}:${path}`;
      wanted.set(name, async () => {
        if (/\.svg$/i.test(path)) return `${name}: Make it a PNG. The app can't draw SVG.`;
        const target: SurfaceTarget | null = source === "thread-storage" ? { kind: source, threadId, path } : await find({ threadId, file: "a.a2ui.json", source }).then((found) => ({ ...found, path }), () => null);
        if (target === null) return `${name}: This thread has no folder.`;
        const { rootPath, hostId } = await rootOf(target);
        const at = resolveHostPath({ rootPath, path });
        // A film may be longer than what `read` gives out, but it is there.
        return at !== null && (await bb.sdk.files.read({ path: at, rootPath, hostId }).then(() => true, (error: unknown) => error instanceof BbHttpError && error.status === 413)) ? null : `${name}: There is no such file.`;
      });
      return name;
    });
    return (await Promise.all([...wanted.values()].map((look) => look()))).filter((problem) => problem !== null);
  }

  bb.rpc.register(rpcContract, {
    async sent(place) {
      return { sent: (await bb.storage.kv.get<Sent[]>(key(place))) ?? [] };
    },
    async send({ place, label, data, action }) {
      if (JSON.stringify(action.context).length > CONTEXT_BYTES) throw new Error("This answer is too long.");
      const thread = await bb.sdk.threads.get({ threadId: place.threadId });
      if (thread.archivedAt !== null) return { delivery: "archived" as const, sent: null };
      const words = actionWords(action, label);
      const result = await bb.sdk.threads.send({
        threadId: place.threadId,
        mode: "queue-if-active",
        input: [
          { type: "text", text: words, mentions: [] },
          { type: "text", text: actionForAgent(action), mentions: [], visibility: "agent-only" },
        ],
        pluginSubmission: { pluginId: bb.pluginId, data: { kind: "a2ui-action", surfaceId: action.surfaceId, name: action.name } },
      });
      const keepsData = data !== undefined && JSON.stringify(data).length <= CONTEXT_BYTES;
      const sent: Sent = { component: action.sourceComponentId, words, at: Date.now(), ...(keepsData ? { data } : {}) };
      const before = (await bb.storage.kv.get<Sent[]>(key(place))) ?? [];
      await bb.storage.kv.set(key(place), [...before.filter((entry) => entry.component !== sent.component), sent].slice(-20));
      bb.realtime.publish("sent", { threadId: place.threadId });
      return { delivery: result.delivery, sent };
    },
    async folder({ threadId }) {
      return { environmentId: (await bb.sdk.threads.get({ threadId })).environmentId };
    },
    async find(place) {
      return { target: await find(place) };
    },
    async read({ target }) {
      return { text: await textOf(target) };
    },
  });

  serveThree(bb);

  bb.cli.register(
    defineCli({
      name: "a2ui",
      summary: "Check a surface before showing it.",
      commands: {
        check: cliCommand({
          summary: "Say whether a surface file can be drawn, and what is wrong with it.",
          positionals: [{ name: "file", description: "Its place in the thread's storage, as in the a2ui line", required: true }],
          options: {
            source: { type: "enum", values: ["thread-storage", "workspace"], default: "thread-storage", description: "Where the file is" },
            thread: { type: "string", description: "The thread it belongs to; this one if left out" },
          },
          async run({ positionals, options }, context) {
            const threadId = options.thread ?? context.threadId;
            if (threadId === undefined) return { exitCode: 2, stderr: "Name the thread with --thread.\n" };
            const text = await textOf(await find({ threadId, file: positionals.file, source: options.source }));
            if (text === null) return { exitCode: 1, stdout: "There is no such file.\n" };
            const read = readSurface(text, { maxBytes: LIMITS.fileBytes, check: checkComponent });
            if (!read.ok) return { exitCode: 1, stdout: `${[`Not drawn: ${read.reason}`, ...read.problems].join("\n")}\n` };
            const left = read.hasMissing && read.problems.length === 0 ? ["A component names a child that isn't there."] : read.problems;
            const [pictures, calls] = await Promise.all([picturesMissing(threadId, read.messages), checkCalls(read)]);
            const problems = [...left, ...pictures, ...calls.problems];
            if (problems.length > 0) return { exitCode: 1, stdout: `${["Drawn in part", ...problems].join("\n")}\n` };
            return { exitCode: 0, stdout: `${["Fine", ...calls.results].join("\n")}\n` };
          },
        }),
      },
    }),
  );

  bb.agents.contributeInstructions(() => TEACH);

  // An agent changes a surface's file while it works; those on screen are read again when it stops.
  bb.events.on("thread.idle", ({ thread }) => bb.realtime.publish("changed", { threadId: thread.id }));

  bb.background.schedule("prune", "17 4 * * *", async () => {
    for (const name of await bb.storage.kv.list("sent:")) {
      const entries = (await bb.storage.kv.get<Sent[]>(name)) ?? [];
      if (entries.every((entry) => entry.at < Date.now() - KEEP_MS)) await bb.storage.kv.delete(name);
    }
  });
}
