// bb's catalog: A2UI's basic components as they are, and the few that agents'
// pages need and the basic catalog lacks.
import { renderMarkdown } from "@a2ui/markdown-it";
import { createComponentImplementation, type ReactCatalogComponent } from "@a2ui/react";
import { Catalog, sanitizeMediaUrl } from "@a2ui/web_core";
import { BASIC_FUNCTIONS, basicCatalog, ButtonApi, TextApi } from "@a2ui/web_core/catalogs/basic/v1";
import { CommonSchemas } from "@a2ui/web_core/v1_0";
import { useLayoutEffect, useState } from "react";
import { z } from "zod";
import { Chart } from "@/components/chart";
import { useSending } from "@/lib/sending";
import { BB_CATALOG_ID } from "@/lib/surface";

const weight = z.number().optional();
const inline = (text: unknown) =>
  String(text ?? "").split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) =>
    part.startsWith("**") ? <b key={index}>{part.slice(2, -2)}</b> : part.startsWith("`") && part.length > 1 ? <code key={index}>{part.slice(1, -1)}</code> : part);

const Text = createComponentImplementation(TextApi, ({ props }) => {
  const text = String(props.text ?? "");
  const [html, setHtml] = useState("");
  useLayoutEffect(() => {
    let live = true;
    void renderMarkdown(text).then((made) => { if (live) setHtml(made); });
    return () => { live = false; };
  }, [text]);
  return (
    <div
      className={`a2-text a2-${props.variant ?? "body"}`}
      onClick={(event) => {
        const link = (event.target as Element).closest("a");
        if (link === null) return;
        event.preventDefault();
        if (event.isTrusted && /^(https?:|mailto:)/i.test(link.href)) window.open(link.href, "_blank", "noopener,noreferrer");
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

const TableApi = {
  name: "Table",
  schema: z.object({
    columns: z.array(z.object({ label: z.string(), align: z.enum(["start", "center", "end"]).optional() }).strict()).min(1).max(12),
    rows: CommonSchemas.DynamicValue.describe("An array of rows, each an array of texts and numbers in the columns' order."),
    weight,
  }).strict(),
};
const Table = createComponentImplementation(TableApi, ({ props }) => {
  const rows = (Array.isArray(props.rows) ? props.rows : []).filter(Array.isArray).slice(0, 500) as unknown[][];
  return (
    <div className="a2-table" tabIndex={0}>
      <table>
        <thead><tr>{props.columns.map((column, index) => <th key={index} style={{ textAlign: column.align ?? "start" }}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>{props.columns.map((column, place) => <td key={place} style={{ textAlign: column.align ?? "start" }}>{inline(row[place])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
});

const ChartApi = {
  name: "Chart",
  schema: z.object({
    kind: z.enum(["bar", "line", "area", "point"]),
    data: CommonSchemas.DynamicValue.describe("An array of objects."),
    x: z.string(),
    y: z.string(),
    series: z.string().optional(),
    title: CommonSchemas.DynamicString.optional(),
    unit: z.string().max(12).optional(),
    horizontal: z.boolean().optional(),
    height: z.number().min(120).max(480).optional(),
    weight,
  }).strict(),
};
const ChartView = createComponentImplementation(ChartApi, ({ props }) => (
  <Chart kind={props.kind} data={props.data} x={props.x} y={props.y} series={props.series} title={props.title ?? ""} unit={props.unit ?? ""} horizontal={props.horizontal ?? false} height={props.height ?? 220} />
));

const picture = z.object({ url: CommonSchemas.DynamicString, label: CommonSchemas.DynamicString }).strict();
const CompareApi = { name: "Compare", schema: z.object({ before: picture, after: picture, description: CommonSchemas.DynamicString.optional(), weight }).strict() };
const Compare = createComponentImplementation(CompareApi, ({ props }) => {
  const [at, setAt] = useState(50);
  return (
    <div className="a2-compare">
      <img src={sanitizeMediaUrl(props.after.url)} alt={String(props.after.label ?? "")} />
      <img src={sanitizeMediaUrl(props.before.url)} alt={String(props.before.label ?? "")} style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
      <span className="a2-label" style={{ left: 10 }}>{props.before.label}</span>
      <span className="a2-label" style={{ right: 10 }}>{props.after.label}</span>
      <i style={{ left: `${at}%` }} />
      <input type="range" min={0} max={100} value={at} aria-label={props.description ?? "Compare"} onChange={(event) => setAt(Number(event.target.value))} />
    </div>
  );
});

const BadgeApi = { name: "Badge", schema: z.object({ text: CommonSchemas.DynamicString, tone: z.enum(["neutral", "good", "warning", "bad", "accent"]).optional(), weight }).strict() };
const MARKS = { neutral: "", good: "✓", warning: "!", bad: "✕", accent: "" };
const Badge = createComponentImplementation(BadgeApi, ({ props }) => {
  const tone = props.tone ?? "neutral";
  return <span className={`a2-badge a2-${tone}`}>{MARKS[tone] === "" ? null : <span aria-hidden="true">{MARKS[tone]}</span>}{props.text}</span>;
});

const Button = createComponentImplementation(ButtonApi, ({ props, buildChild, context }) => {
  const sending = useSending();
  const component = context.componentModel.id + (context.dataContext.path === "/" ? "" : context.dataContext.path);
  const state = sending.stateOf(component);
  const isValid = (props as { isValid?: boolean }).isValid !== false;
  return (
    <button
      type="button"
      className={`a2-button a2-${props.variant ?? "default"}`}
      disabled={!isValid || state === "sending" || state === "sent"}
      aria-live="polite"
      onClick={(event) => {
        if (!event.isTrusted) return;
        sending.begin(component, event.currentTarget.textContent ?? "");
        props.action();
      }}
    >
      {state === "sent" ? <span aria-hidden="true">✓</span> : null}
      {buildChild(props.child as string)}
      {state === "sent" ? <small>Sent</small> : null}
    </button>
  );
});

const own: ReactCatalogComponent[] = [Text, Table, ChartView, Compare, Badge, Button];
const names = new Set(own.map((component) => component.name));

export const bbCatalog = new Catalog<ReactCatalogComponent>(
  BB_CATALOG_ID,
  "1.0",
  [...[...basicCatalog.components.values()].filter((component) => !names.has(component.name)), ...own] as ReactCatalogComponent[],
  BASIC_FUNCTIONS,
);

// A page keeps one class per element name for good. After an update of the
// plugin, under a page that stays open, its new classes need names of their own.
interface Named { tagName?: string; element?: unknown }
function withOwnName<T>(component: T): T {
  const it = component as Named;
  if (it.tagName === undefined) return component;
  const taken = customElements.get(it.tagName);
  if (taken !== undefined && taken !== it.element) it.tagName = `${it.tagName}-${Math.random().toString(36).slice(2, 8)}`;
  return component;
}
for (const catalog of [basicCatalog, bbCatalog]) {
  const components = catalog.components as Map<string, ReactCatalogComponent>;
  components.forEach(withOwnName);
  // The renderer gives React components their element here, when it first draws.
  const set = components.set.bind(components);
  components.set = (name, component) => set(name, withOwnName(component));
}
export { basicCatalog };
