import {
  experimental_BbHttpError as BbHttpError,
  experimental_isHostPathWithin as isHostPathWithin,
  experimental_resolveHostPath as resolveHostPath,
  type BbPluginApi,
} from "@get-bb/plugin-sdk";
import { actionForAgent, actionWords, CONTEXT_BYTES } from "./lib/action";
import { LIMITS } from "./lib/surface";
import { rpcContract, type Sent, type SurfaceTarget } from "./contract";

export type { rpcContract } from "./contract";

const FILE = /\.a2ui\.jsonl?$/i;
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
    async find({ threadId, file, source }) {
      const path = relativePath(file);
      if (source === "thread-storage") return { target: { kind: source, threadId, path } };
      const thread = await bb.sdk.threads.get({ threadId });
      if (thread.environmentId === null) throw new Error("This thread has no folder.");
      return { target: { kind: source, environmentId: thread.environmentId, path } };
    },
    async read({ target }) {
      const { rootPath, hostId } = await rootOf(target);
      const path = resolveHostPath({ rootPath, path: relativePath(target.path) });
      if (path === null || !isHostPathWithin({ rootPath, candidatePath: path })) throw new Error("A surface file stays inside its folder.");
      try {
        const file = await bb.sdk.files.read({ path, rootPath, hostId });
        if (file.contentEncoding !== "utf8" || file.sizeBytes > LIMITS.fileBytes) throw new Error("This file is not a surface.");
        return { text: file.content };
      } catch (error) {
        if (error instanceof BbHttpError && error.status === 404) return { text: null };
        throw error;
      }
    },
  });

  // An agent changes a surface's file while it works; those on screen are read again when it stops.
  bb.events.on("thread.idle", ({ thread }) => bb.realtime.publish("changed", { threadId: thread.id }));

  bb.background.schedule("prune", "17 4 * * *", async () => {
    for (const name of await bb.storage.kv.list("sent:")) {
      const entries = (await bb.storage.kv.get<Sent[]>(name)) ?? [];
      if (entries.every((entry) => entry.at < Date.now() - KEEP_MS)) await bb.storage.kv.delete(name);
    }
  });
}
