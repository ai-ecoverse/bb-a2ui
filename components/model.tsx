import { useEffect, useId, useRef, useState } from "react";
import { readModel, showModel } from "@/lib/model-viewer";
import { loadThree } from "@/lib/three";

/** A model to turn, or a link to its file where it can't be drawn: a usdz, a faulty file, a browser without WebGL. */
export function Model({ url, description }: { url: string | undefined; description: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useId();
  const [state, setState] = useState<"loading" | "shown" | "failed" | "gone">("loading");
  const isDrawn = url !== undefined && !/\.usdz$/i.test(url.split(/[?#]/)[0]!) && state !== "failed" && state !== "gone";

  useEffect(() => {
    const at = canvas.current;
    if (!isDrawn || at === null) return;
    const stopped = new AbortController();
    let stop = () => {};
    const show = async () => {
      const [three, answer] = await Promise.all([loadThree(), fetch(url, { signal: stopped.signal })]);
      if (!answer.ok) return setState("gone");
      const model = await readModel(three, await answer.arrayBuffer());
      if (stopped.signal.aborted) return;
      stop = showModel(three, at, model);
      setState("shown");
    };
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      show().catch((error: unknown) => {
        if (stopped.signal.aborted) return;
        console.warn("[a2ui]", error);
        setState("failed");
      });
    }, { rootMargin: "200px" });
    seen.observe(at);
    return () => {
      seen.disconnect();
      stopped.abort();
      stop();
    };
  }, [url, isDrawn]);

  if (url === undefined || state === "gone") return <div className="a2-note" role="note">This model can't be shown.</div>;
  if (!isDrawn) {
    return (
      <a className="a2-file" href={url} target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" /></svg>
        <span>{description || "3D model"}</span>
        <small>Open</small>
      </a>
    );
  }
  return (
    <figure className="a2-model" aria-busy={state === "loading" || undefined}>
      <div>
        <canvas ref={canvas} role="img" tabIndex={0} aria-label={description === "" ? "3D model" : undefined} aria-labelledby={description === "" ? undefined : label} />
        {state === "loading" ? <span className="a2-note">Loading…</span> : null}
      </div>
      {description === "" ? null : <figcaption id={label}>{description}</figcaption>}
    </figure>
  );
}
