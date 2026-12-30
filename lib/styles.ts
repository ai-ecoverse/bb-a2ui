// bb's theme for A2UI's own components, through the variables they offer, and
// the few components bb adds.
export const STYLES = `
@property --a2-size{syntax:"<length>";inherits:true;initial-value:15px}
.a2ui-surface{
--a2ui-color-background:var(--background);--a2ui-color-on-background:var(--foreground);
--a2ui-color-surface:var(--card);--a2ui-color-on-surface:var(--card-foreground);
--a2ui-color-primary:var(--primary);--a2ui-color-on-primary:var(--primary-foreground);
--a2ui-color-secondary:var(--secondary);--a2ui-color-on-secondary:var(--secondary-foreground);
--a2ui-color-border:var(--border);--a2ui-border:1px solid var(--border);--a2ui-border-radius:var(--radius);
--a2ui-color-input:var(--background);--a2ui-color-on-input:var(--foreground);
--a2ui-font-family-title:inherit;--a2ui-font-family-monospace:var(--font-mono);
--a2-size:1em;--a2-small:max(12px,calc(var(--a2-size)*.875));--a2ui-font-size:var(--a2-size);--a2ui-font-scale:1.15;--a2ui-font-size-xs:var(--a2-small);--a2ui-line-height-body:1.45;
--a2ui-grid-base:.625rem;--a2ui-text-caption-color:var(--muted-foreground);
--a2ui-card-box-shadow:none;--a2ui-card-padding:.875rem;--a2ui-card-margin:0;--a2ui-row-margin:0;--a2ui-column-margin:0;
--a2ui-textfield-border:1px solid var(--input);
--a2-series-1:#257de0;--a2-series-2:#f47230;--a2-series-3:#00b894;--a2-series-4:#f2a600;--a2-series-5:#ee7fac;--a2-series-6:#008a17;
display:block;position:relative;min-width:0;color:var(--foreground);line-height:1.5}
.a2ui-surface.a2ui-dark{--a2-series-1:#338ced;--a2-series-2:#e76624;--a2-series-3:#00a888;--a2-series-4:#d28e05;--a2-series-5:#e24d8b;--a2-series-6:#0aac23}
.a2-note{font-size:var(--a2-small);color:var(--muted-foreground);margin-top:.5rem}
.a2-busy{position:absolute;top:0;right:0;pointer-events:none;background:var(--popover);color:var(--popover-foreground);border:1px solid var(--border);border-radius:99px;padding:.0625rem .625rem;font-size:var(--a2-small);animation:a2-late .6s step-end both}
@keyframes a2-late{from{opacity:0}}
.a2-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.a2-text{min-width:0;overflow-wrap:anywhere}.a2-text>*{margin:0}.a2-text>*+*{margin-top:.5rem}
.a2-text h1{font-size:1.45em;font-weight:600;line-height:1.25}.a2-text h2{font-size:1.25em;font-weight:600;line-height:1.3}
.a2-text :is(h3,h4,h5,h6){font-size:1.12em;font-weight:600;line-height:1.35}
.a2-text ul{list-style:disc;padding-left:1.25rem}.a2-text ol{list-style:decimal;padding-left:1.5rem}
.a2-text a{text-decoration:underline;text-underline-offset:2px}.a2-text code{font-family:var(--font-mono);font-size:.875em}
.a2-text.a2-caption{font-size:var(--a2-small);color:var(--muted-foreground)}
.a2-table{overflow-x:auto;width:100%}
.a2-table table{border-collapse:collapse;width:100%;font-size:inherit;font-variant-numeric:tabular-nums}
.a2-table th{font-weight:500;color:var(--muted-foreground);font-size:var(--a2-small)}
.a2-table th,.a2-table td{padding:.5rem .75rem;border-bottom:1px solid var(--border);vertical-align:top;min-width:4rem}
.a2-table th:first-child,.a2-table td:first-child{padding-left:0}.a2-table tr:last-child td{border-bottom:0}
.a2-table code{font-family:var(--font-mono);font-size:.875em}
.a2-chart{margin:0;width:100%;min-width:0}.a2-chart figcaption{font-weight:600;margin-bottom:.375rem}
.a2-plot{position:relative;min-width:0}.a2-chart svg{display:block;touch-action:pan-y}
.a2-chart svg text{font-size:12px;fill:var(--muted-foreground);font-variant-numeric:tabular-nums}.a2-chart svg text.a2-ink{fill:var(--foreground)}
.a2-grid{stroke:var(--border);opacity:.6}.a2-base{stroke:var(--border)}.a2-cross{stroke:var(--muted-foreground)}
.a2-tip{position:absolute;top:0;right:0;pointer-events:none;background:var(--popover);color:var(--popover-foreground);border:1px solid var(--border);border-radius:calc(var(--radius) - 2px);padding:.25rem .5rem;font-size:var(--a2-small);display:flex;flex-direction:column}
.a2-legend{display:flex;flex-wrap:wrap;gap:.25rem 1rem;font-size:var(--a2-small);margin-top:.375rem}
.a2-legend i,.a2-tip i{display:inline-block;width:.625rem;height:.625rem;border-radius:3px;margin-right:.375rem}
.a2-image{display:block;max-width:100%;height:auto;border-radius:var(--radius)}.a2-image-icon{width:24px;height:24px}.a2-image-avatar{width:40px;height:40px;border-radius:50%}.a2-image-smallFeature{max-width:100px}.a2-image-largeFeature{max-height:400px}.a2-image-header{height:200px}
.a2-picture{display:block;max-width:100%;padding:0;border:0;background:none;border-radius:var(--radius);cursor:zoom-in;align-self:flex-start}
.a2-picture:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
.a2-large{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000c;cursor:zoom-out}
.a2-large::backdrop{background:none}
.a2-large img{width:100%;height:100%;object-fit:contain}
.a2-large button{position:absolute;top:12px;right:12px;width:44px;height:44px;border:0;border-radius:50%;background:#0009;color:#fff;font-size:18px;cursor:pointer}
.a2-compare{position:relative;border-radius:var(--radius);overflow:hidden;width:fit-content;max-width:100%;align-self:flex-start;border:1px solid var(--border)}
.a2-compare img{display:block;max-width:100%;max-height:30rem;width:auto;height:auto}.a2-compare img+img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.a2-compare>i{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 4px #0006;pointer-events:none}
.a2-compare>i::after{content:"";position:absolute;top:50%;left:50%;width:28px;height:28px;margin:-14px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #0006}
.a2-compare input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0;touch-action:pan-y}
.a2-compare:focus-within{outline:2px solid var(--ring)}
.a2-label{position:absolute;bottom:10px;background:#000a;color:#fff;border-radius:99px;padding:.125rem .625rem;font-size:var(--a2-small)}
.a2-video{display:block;max-width:100%;max-height:30rem;border-radius:var(--radius);align-self:flex-start;background:#000}
.a2-model{margin:0;width:100%;min-width:0}.a2-model>div{position:relative}
.a2-model canvas{display:block;width:100%;aspect-ratio:4/3;max-height:22rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--muted);cursor:grab}
.a2-model canvas:active{cursor:grabbing}.a2-model canvas:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
.a2-model .a2-note{position:absolute;inset:0;display:grid;place-items:center;margin:0;pointer-events:none}
.a2-model figcaption{font-size:var(--a2-small);color:var(--muted-foreground);margin-top:.375rem}
.a2-file{display:flex;align-items:center;gap:.75rem;min-height:2.75rem;padding:.5rem .75rem;border:1px solid var(--border);border-radius:var(--radius);color:var(--foreground);text-decoration:none}
.a2-file:hover{background:var(--accent)}.a2-file:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
.a2-file span{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:500}.a2-file small{font-size:var(--a2-small);color:var(--muted-foreground)}
.a2-badge{display:inline-flex;align-items:center;gap:.25rem;align-self:flex-start;white-space:nowrap;border-radius:99px;padding:.0625rem .625rem;font-size:var(--a2-small);font-weight:500;background:var(--muted);color:var(--foreground)}
.a2-good{background:color-mix(in oklab,var(--success,#16a34a) 16%,transparent)}
.a2-warning{background:color-mix(in oklab,var(--warning,#d97706) 18%,transparent)}
.a2-bad{background:color-mix(in oklab,var(--destructive) 16%,transparent)}
.a2-accent{background:color-mix(in oklab,var(--a2-series-1) 16%,transparent)}
.a2-button{align-self:flex-start;display:inline-flex;align-items:center;justify-content:center;gap:.375rem;min-height:2.25rem;padding:.25rem .875rem;border-radius:var(--radius);border:1px solid var(--border);background:var(--background);color:var(--foreground);font:inherit;font-weight:500;cursor:pointer;--a2ui-text-color-text:currentColor}
.a2-button:hover:not(:disabled){background:var(--accent)}
.a2-button.a2-primary{background:var(--primary);border-color:transparent;color:var(--primary-foreground)}
.a2-button.a2-primary:hover:not(:disabled){background:color-mix(in oklab,var(--primary) 88%,var(--background))}
.a2-button.a2-borderless{border-color:transparent;background:none}
.a2-button:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
.a2-button:disabled{cursor:default;opacity:.6}.a2-button small{font-size:var(--a2-small);opacity:.8}
@media (pointer:coarse){.a2-button{min-height:2.75rem}.a2ui-surface{--a2ui-choicepicker-chip-padding:.75rem 1rem}}
`;
