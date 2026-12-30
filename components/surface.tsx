import { A2uiSurface, MarkdownContext, type ReactCatalogComponent } from "@a2ui/react";
import { renderMarkdown } from "@a2ui/markdown-it";
import { MessageProcessor, type SurfaceModel } from "@a2ui/web_core";
import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract, Sent } from "@/contract";
import type { SurfaceAction } from "@/lib/action";
import { basicCatalog, bbCatalog } from "@/lib/catalog";
import { checkComponent } from "@/lib/components";
import { callsOf, WaitingContext } from "@/lib/js-page";
import { SendingContext, type Sending } from "@/lib/sending";
import { mapFileAddresses, readSurface, type SurfaceText } from "@/lib/surface";
import { STYLES } from "@/lib/styles";
import { useIsDark } from "@/lib/use-is-dark";

export interface Place { threadId: string; messageId: string; index: number }
export type Address = (source: "workspace" | "thread-storage", path: string) => string | null;

export function Note({ children }: { children: ReactNode }) {
  return <div className="my-2 text-sm text-muted-foreground" role="note" data-a2ui-note="">{children}</div>;
}

class Guard extends Component<{ children: ReactNode; onBroken: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? this.props.onBroken : this.props.children; }
}

const WAITS = "Waits until the agent is done";
const BROKEN = "This surface can't be shown.";

export function Surface({ text, maxBytes, place, address }: { text: string; maxBytes?: number; place: Place; address: Address }) {
  const read = useMemo(() => readSurface(text, { ...(maxBytes === undefined ? {} : { maxBytes }), check: checkComponent }), [text, maxBytes]);
  if (!read.ok) return <Note>{BROKEN}</Note>;
  return (
    <Guard key={text} onBroken={<Note>{BROKEN}</Note>}>
      <Drawn read={read} place={place} address={address} />
    </Guard>
  );
}

type Model = SurfaceModel<ReactCatalogComponent>;

function Drawn({ read, place, address }: { read: SurfaceText; place: Place; address: Address }) {
  const rpc = useRpc<typeof rpcContract>();
  const isDark = useIsDark();
  const [sent, setSent] = useState<ReadonlyMap<string, "sending" | "sent">>(new Map());
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const tapped = useRef<{ component: string; label: string } | null>(null);
  const listener = useRef<(action: SurfaceAction) => void>(() => undefined);

  const surface = useMemo(() => {
    const made = new MessageProcessor<ReactCatalogComponent>([bbCatalog, basicCatalog], (action) => listener.current(action as SurfaceAction));
    made.processMessages(mapFileAddresses(read.messages, address) as Parameters<typeof made.processMessages>[0]);
    const model = made.model.surfacesMap.get(read.surfaceId) as Model | undefined;
    if (model === undefined || model.componentsModel.get("root") === undefined) throw new Error("No root");
    return model;
  }, [read, address]);

  useEffect(() => {
    const errors = surface.onError.subscribe((error) => {
      console.warn("[a2ui]", error.code, error.message);
      setProblem(error.message);
    });
    return () => errors.unsubscribe();
  }, [surface]);

  const calls = callsOf(surface);
  const { isWaiting, hasFailed } = useSyncExternalStore(calls.subscribe, () => calls.state);

  const { threadId, messageId, index } = place;
  useRealtime("changed", (payload) => {
    if ((payload as { threadId?: string }).threadId === threadId) setNotice((before) => (before === WAITS ? null : before));
  });
  useEffect(() => {
    if (!read.hasActions) return;
    let live = true;
    rpc.call("sent", { threadId, messageId, index }).then(({ sent: before }) => {
      if (!live || before.length === 0) return;
      const data = before.at(-1)?.data;
      if (data !== undefined) surface.dataModel.set("/", data);
      setSent(new Map(before.map((entry: Sent) => [entry.component, "sent" as const])));
    }, () => undefined);
    return () => { live = false; };
  }, [rpc, read, surface, threadId, messageId, index]);

  listener.current = (action) => {
    const tap = tapped.current;
    tapped.current = null;
    if (tap === null) return;
    const mark = (state: "sending" | "sent" | null) => setSent((before) => {
      const next = new Map(before);
      if (state === null) next.delete(tap.component);
      else next.set(tap.component, state);
      return next;
    });
    mark("sending");
    setNotice(null);
    const { name, surfaceId, timestamp, context, userMessage } = action;
    const data = surface.dataModel.get("/");
    rpc.call("send", {
      place: { threadId, messageId, index },
      label: tap.label,
      ...(data === undefined ? {} : { data }),
      action: { name, surfaceId, sourceComponentId: tap.component, timestamp, context: JSON.parse(JSON.stringify(context)), ...(userMessage === undefined ? {} : { userMessage }) },
    }).then(({ delivery }) => {
      mark(delivery === "archived" ? null : "sent");
      if (delivery === "archived") setNotice("Thread is archived");
      if (delivery === "queued") setNotice(WAITS);
    }, () => { mark(null); setNotice("Not sent"); });
  };

  // A changed answer can be sent again.
  useEffect(() => {
    const change = surface.dataModel.subscribe("/", () => setSent((before) => ([...before.values()].includes("sent") ? new Map() : before)));
    return () => change.unsubscribe();
  }, [surface]);

  const begin = useCallback((component: string, label: string) => { tapped.current = { component, label }; }, []);
  const sending = useMemo<Sending>(() => ({ stateOf: (component) => sent.get(component) ?? "ready", begin }), [sent, begin]);

  return (
    <div className={`a2ui-surface ${isDark ? "a2ui-dark" : "a2ui-light"}`} aria-busy={isWaiting || undefined} data-a2ui-problem={problem ?? undefined}>
      <style>{STYLES}</style>
      <MarkdownContext.Provider value={renderMarkdown}>
        <SendingContext.Provider value={sending}>
          <WaitingContext.Provider value={isWaiting}>
            <A2uiSurface surface={surface} />
          </WaitingContext.Provider>
        </SendingContext.Provider>
      </MarkdownContext.Provider>
      {isWaiting ? <div className="a2-busy">Calculating…</div> : null}
      {!read.hasMissing && !hasFailed ? null : <div className="a2-note" role="note">Part of this can't be shown.</div>}
      {notice === null ? null : <div className="a2-note" role="status">{notice}</div>}
    </div>
  );
}
