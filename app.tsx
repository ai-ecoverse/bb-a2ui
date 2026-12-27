import {
  definePluginApp,
  useBbNavigate,
  useRealtime,
  useRpc,
  type ExperimentalCodeFenceRendererProps,
  type PluginFileOpenerProps,
  type PluginMessageDirectiveProps,
} from "@get-bb/plugin-sdk/app";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Note, Surface, type Address } from "@/components/surface";
import type { rpcContract, SurfaceTarget } from "@/contract";
import { FENCE_LANGUAGE, LIMITS } from "@/lib/surface";

const OPENER = "surface";

function encoded(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** Where the thread's own files are served. */
function useAddress(threadId: string, environmentId: string | null): Address {
  return useCallback((source, path) => {
    if (source === "thread-storage") return `${window.location.origin}/api/v1/threads/${encodeURIComponent(threadId)}/thread-storage/files/${encoded(path)}`;
    return environmentId === null ? null : `${window.location.origin}/api/v1/environments/${encodeURIComponent(environmentId)}/files/${encoded(path)}`;
  }, [threadId, environmentId]);
}

/** The environment behind `workspace:` addresses, asked for only by a surface that has one. */
function useFolder(threadId: string, wanted: boolean): string | null {
  const rpc = useRpc<typeof rpcContract>();
  const [environmentId, setEnvironmentId] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    rpc.call("folder", { threadId }).then((found) => setEnvironmentId(found.environmentId), () => undefined);
  }, [rpc, threadId, wanted]);
  return environmentId;
}

function Fence({ code, status, index, message, Original }: ExperimentalCodeFenceRendererProps) {
  const address = useAddress(message.threadId, useFolder(message.threadId, code.includes('"workspace:')));
  const place = useMemo(() => ({ threadId: message.threadId, messageId: message.id, index }), [message.threadId, message.id, index]);
  if (status === "streaming") return <Note>Drawing…</Note>;
  if (status === "unclosed" || code.trim() === "") return <Original />;
  return (
    <div className="my-3">
      <Surface text={code} place={place} address={address} />
    </div>
  );
}

/** The text of a surface's file, read again when its thread stops. */
function useFile(target: SurfaceTarget | null): { text: string | null; failed: boolean; loading: boolean } {
  const rpc = useRpc<typeof rpcContract>();
  const [state, setState] = useState<{ text: string | null; failed: boolean; loading: boolean }>({ text: null, failed: false, loading: true });
  const key = JSON.stringify(target);
  const load = useCallback(() => {
    const at = JSON.parse(key) as SurfaceTarget | null;
    if (at === null) return;
    rpc.call("read", { target: at }).then(
      ({ text }) => setState({ text, failed: text === null, loading: false }),
      () => setState({ text: null, failed: true, loading: false }),
    );
  }, [rpc, key]);
  useEffect(load, [load]);
  useRealtime("changed", (payload) => {
    const { threadId } = payload as { threadId?: string };
    if (target?.kind !== "thread-storage" || target.threadId === threadId) load();
  });
  return state;
}

function Directive({ attributes, message }: PluginMessageDirectiveProps) {
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const [target, setTarget] = useState<SurfaceTarget | null | undefined>(undefined);
  const file = attributes["file"]?.trim() ?? "";
  const source = attributes["source"] === "workspace" ? "workspace" : "thread-storage";
  useEffect(() => {
    rpc.call("find", { threadId: message.threadId, file, source }).then((found) => setTarget(found.target), () => setTarget(null));
  }, [rpc, message.threadId, file, source]);
  if (target === null) return <Note>This surface can't be found.</Note>;
  const name = file.split("/").at(-1)!.replace(/\.a2ui\.jsonl?$/i, "").replaceAll("-", " ");
  const title = attributes["title"]?.trim() || name;
  return (
    <button
      type="button"
      disabled={target === undefined}
      className="my-2 flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm text-card-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      onClick={() => { if (target) navigate.experimental_openFilePreview({ target, location: null, opener: OPENER }); }}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M14 4v16" /></svg>
      <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
      <span className="text-muted-foreground">Open</span>
    </button>
  );
}

function hash(text: string): string {
  let value = 5381;
  for (let index = 0; index < text.length; index += 1) value = ((value << 5) + value + text.charCodeAt(index)) | 0;
  return (value >>> 0).toString(36);
}

function Opener({ path, source, Original }: PluginFileOpenerProps) {
  const threadId = "threadId" in source ? source.threadId : null;
  const environmentId = "environmentId" in source ? source.environmentId : null;
  const target = useMemo<SurfaceTarget | null>(() => {
    if (source.kind === "thread-storage" && threadId !== null) return { kind: "thread-storage", threadId, path };
    if (source.kind === "workspace" && environmentId !== null) return { kind: "workspace", environmentId, path };
    return null;
  }, [source.kind, threadId, environmentId, path]);
  const { text, failed, loading } = useFile(target);
  const address = useAddress(threadId ?? "", environmentId);
  const place = useMemo(() => ({ threadId: threadId ?? "", messageId: `file:${path}:${hash(text ?? "")}`.slice(-200), index: 0 }), [threadId, path, text]);
  if (target === null || threadId === null) return <Original />;
  if (loading) return null;
  if (failed || text === null) return <div className="p-4"><Note>This surface can't be found.</Note></div>;
  return (
    <div className="h-full overflow-y-auto p-4">
      <Surface text={text} maxBytes={LIMITS.fileBytes} place={place} address={address} />
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.experimental_codeFenceRenderer({ id: "a2ui", languages: [FENCE_LANGUAGE], component: Fence });
  app.slots.messageDirective({ id: "a2ui", component: Directive });
  app.slots.fileOpener({ id: OPENER, title: "Surface", extensions: [], experimental_filenames: ["*.a2ui.json", "*.a2ui.jsonl"], component: Opener });
});
