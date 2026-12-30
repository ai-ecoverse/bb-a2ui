import { useId, useState } from "react";
import { arrange, numberText, readRows, ticks, type ChartKind } from "@/lib/chart";
import { useWidth } from "@/lib/use-width";

const LEFT = 44;
const TOP = 14;
const BOTTOM = 24;

export interface ChartProps {
  kind: ChartKind;
  data: unknown;
  x: string;
  y: string;
  series?: string | undefined;
  unit: string;
  title: string;
  height: number;
  horizontal: boolean;
  /** Whether its rows are still being calculated: it keeps their place then. */
  isWaiting: boolean;
}

export function Chart(props: ChartProps) {
  const { kind, unit, title, horizontal } = props;
  const data = arrange(readRows(props.data, props));
  const [box, width] = useWidth<HTMLDivElement>();
  const [over, setOver] = useState<string | null>(null);
  const label = useId();
  const isEmpty = data.xs.length === 0;
  if (isEmpty && !props.isWaiting) return <div className="a2-note">No data</div>;
  const names = data.series.filter((name) => name !== "");
  const shown = over === null ? null : data.series.map((name) => ({ name, value: data.value(over, name) }));

  return (
    <figure className="a2-chart" aria-labelledby={title === "" ? undefined : label}>
      {title === "" ? null : <figcaption id={label}>{title}</figcaption>}
      <div ref={box} className="a2-plot" onPointerLeave={() => setOver(null)}>
        {width === 0 || isEmpty ? <div style={{ height: horizontal && kind === "bar" && !isEmpty ? data.xs.length * 30 : props.height }} /> : horizontal && kind === "bar" ? (
          <Rows data={data} width={width} unit={unit} onOver={setOver} />
        ) : (
          <Plot {...props} arranged={data} width={width} over={over} onOver={setOver} />
        )}
        {shown === null || (horizontal && kind === "bar" && names.length === 0) ? null : (
          <div className="a2-tip" role="status">
            <b>{over}</b>
            {shown.map(({ name, value }, index) => (
              <span key={name}>
                {names.length > 1 ? <i style={{ background: `var(--a2-series-${index + 1})` }} /> : null}
                {name} {value === null ? "–" : numberText(value, unit)}
              </span>
            ))}
          </div>
        )}
      </div>
      {names.length > 1 ? (
        <div className="a2-legend">
          {data.series.map((name, index) => (
            <span key={name}><i style={{ background: `var(--a2-series-${index + 1})` }} />{name}</span>
          ))}
        </div>
      ) : null}
      <table className="a2-hidden">
        <caption>{title}</caption>
        <thead><tr><th>{props.x}</th>{data.series.map((name) => <th key={name}>{name || props.y}</th>)}</tr></thead>
        <tbody>{data.xs.map((x) => <tr key={x}><th>{x}</th>{data.series.map((name) => { const value = data.value(x, name); return <td key={name}>{value === null ? "" : numberText(value, unit)}</td>; })}</tr>)}</tbody>
      </table>
    </figure>
  );
}

type Arranged = ReturnType<typeof arrange>;

function Rows({ data, width, unit, onOver }: { data: Arranged; width: number; unit: string; onOver: (x: string) => void }) {
  const count = data.series.length;
  const row = count === 1 ? 30 : count * 18 + 12;
  const longest = Math.max(...data.xs.map((x) => x.length));
  const names = Math.min(width * 0.4, Math.max(60, longest * 7.2 + 12));
  const room = Math.max(40, width - names - 64);
  const span = data.high - data.low || 1;
  const zero = names + (-data.low / span) * room;
  return (
    <svg width={width} height={data.xs.length * row} aria-hidden="true">
      {data.xs.map((x, index) => (
        <g key={x} onPointerEnter={() => onOver(x)}>
          <rect x={0} y={index * row} width={width} height={row} fill="transparent" />
          <text x={names - 10} y={index * row + row / 2} textAnchor="end" dominantBaseline="central">{x.length > names / 7 ? `${x.slice(0, Math.floor(names / 7) - 1)}…` : x}</text>
          {data.series.map((name, place) => {
            const value = data.value(x, name);
            if (value === null) return null;
            const size = (Math.abs(value) / span) * room;
            const thick = count === 1 ? 16 : 14;
            const y = index * row + (row - count * (thick + 2) + 2) / 2 + place * (thick + 2);
            const left = value < 0 ? zero - size : zero;
            return (
              <g key={name}>
                <path d={bar(left, y, size, thick, value < 0 ? "left" : "right")} fill={`var(--a2-series-${place + 1})`} />
                <text className="a2-ink" x={value < 0 ? left - 6 : left + size + 6} y={y + thick / 2} textAnchor={value < 0 ? "end" : "start"} dominantBaseline="central">{numberText(value, unit)}</text>
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function Plot({ arranged: data, width, height, kind, unit, over, onOver }: ChartProps & { arranged: Arranged; width: number; over: string | null; onOver: (x: string) => void }) {
  const steps = ticks(data.low, data.high);
  const low = steps[0]!;
  const high = steps.at(-1)!;
  const right = width - 8;
  const bottom = height - BOTTOM;
  const y = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - TOP);
  const band = (right - LEFT) / data.xs.length;
  const x = (index: number) => LEFT + band * (index + 0.5);
  const every = Math.max(1, Math.ceil((Math.max(...data.xs.map((name) => name.length)) * 7 + 12) / band));
  const count = data.series.length;
  const thick = Math.max(1, Math.min(24, (band * 0.72 - (count - 1) * 2) / count));
  const top = kind === "bar" && count === 1 ? data.xs.reduce((best, name) => ((data.value(name, data.series[0]!) ?? -Infinity) > (data.value(best, data.series[0]!) ?? -Infinity) ? name : best)) : null;
  return (
    <svg width={width} height={height} aria-hidden="true">
      {steps.map((step) => (
        <g key={step}>
          <line x1={LEFT} x2={right} y1={y(step)} y2={y(step)} className={step === 0 ? "a2-base" : "a2-grid"} />
          <text x={LEFT - 8} y={y(step)} textAnchor="end" dominantBaseline="central">{numberText(step, unit === "$" || unit === "€" || unit === "%" ? unit : "")}</text>
        </g>
      ))}
      {data.xs.map((name, index) => (index % every === 0 ? <text key={name} x={x(index)} y={height - 6} textAnchor="middle">{name}</text> : null))}
      {over !== null && kind !== "bar" ? <line x1={x(data.xs.indexOf(over))} x2={x(data.xs.indexOf(over))} y1={TOP} y2={bottom} className="a2-cross" /> : null}
      {data.series.map((name, place) => {
        const colour = `var(--a2-series-${place + 1})`;
        const points = data.xs.map((at, index) => ({ at, x: x(index), value: data.value(at, name) }));
        if (kind === "bar") {
          return points.map((point, index) => {
            if (point.value === null) return null;
            const left = x(index) - (count * thick + (count - 1) * 2) / 2 + place * (thick + 2);
            const from = y(Math.max(0, low));
            const to = y(point.value);
            return (
              <g key={`${name}${point.at}`} opacity={over === null || over === point.at ? 1 : 0.55}>
                <path d={bar(left, Math.min(from, to), thick, Math.abs(from - to), point.value < 0 ? "bottom" : "top")} fill={colour} />
                {point.at === top ? <text className="a2-ink" x={x(index)} y={to - 6} textAnchor="middle">{numberText(point.value, unit)}</text> : null}
              </g>
            );
          });
        }
        const line = points.reduce((path, point, index) => (point.value === null ? path : `${path}${index === 0 || points[index - 1]!.value === null ? "M" : "L"}${point.x.toFixed(1)} ${y(point.value).toFixed(1)}`), "");
        const known = points.filter((point) => point.value !== null);
        const last = known.at(-1);
        const dots = kind === "point" ? known : known.filter((point) => point.at === over || (over === null && point === last));
        return (
          <g key={name}>
            {kind === "area" && known.length > 1 ? <path d={`${line}L${last!.x} ${y(Math.max(0, low))}L${known[0]!.x} ${y(Math.max(0, low))}Z`} fill={colour} opacity={0.1} /> : null}
            {kind === "point" ? null : <path d={line} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
            {dots.map((point) => <circle key={point.at} cx={point.x} cy={y(point.value!)} r={4.5} fill={colour} stroke="var(--background)" strokeWidth={2} />)}
          </g>
        );
      })}
      {data.xs.map((name, index) => <rect key={name} x={x(index) - band / 2} y={0} width={band} height={height} fill="transparent" onPointerEnter={() => onOver(name)} onPointerDown={() => onOver(name)} />)}
    </svg>
  );
}

function bar(x: number, y: number, width: number, height: number, end: "top" | "bottom" | "left" | "right"): string {
  const r = Math.min(4, end === "top" || end === "bottom" ? height : width, Math.min(width, height) / 2);
  const [a, b, c, d] = [end === "top" || end === "left" ? r : 0, end === "top" || end === "right" ? r : 0, end === "bottom" || end === "right" ? r : 0, end === "bottom" || end === "left" ? r : 0];
  return `M${x + a} ${y}H${x + width - b}Q${x + width} ${y} ${x + width} ${y + b}V${y + height - c}Q${x + width} ${y + height} ${x + width - c} ${y + height}H${x + d}Q${x} ${y + height} ${x} ${y + height - d}V${y + a}Q${x} ${y} ${x + a} ${y}Z`;
}
