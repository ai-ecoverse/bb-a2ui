---
name: a2ui
description: "Show something in the chat: a table, chart, report, diagram, mockup, map, before/after pictures, a film, a 3D model, a calculator or explorer to play with, options to pick from, or a form whose answer comes back to you. Use it whenever you would make an HTML page, an inline-vis block or an artifact. Write an a2ui fenced block, or an .a2ui.json file for something large or lasting."
---

# A2UI surfaces

A surface is a small interface you describe as JSON. bb and DoubbleVision draw
it in their own look, with dark mode, phone width and accessibility done for
you. There is no HTML or CSS in it, and you make no HTML pages beside it: what
the components can't draw is a picture in it.

Use one when the reader should **see** numbers or pictures, or **pick or fill
in** something. Plain text stays plain text.

| The reader should … | Use |
| --- | --- |
| compare two pictures | `Compare` |
| look through pictures | `Image` in a `Row` or `List` |
| watch a film or a screen recording | `Video` |
| turn a 3D model | `Model` |
| see how a number changes or differs | `Chart` |
| read values in rows | `Table` |
| choose one of a few things | a `Card` with a `Button` each |
| see a mockup, a diagram, a map | `Image`, [drawn by you](#pictures) |
| play through a calculation or an explorer | `Slider`, `ChoicePicker` or `TextField`, and [`js`](#calculations) for all that follows from them |
| answer several questions at once | `ChoicePicker`, `CheckBox`, `TextField`, `Slider`, one `Button` |

Nothing in a surface moves by itself. Don't promise it.

## In the reply

First say the point in a sentence: who reads the thread elsewhere sees only
that. Then write a fenced block whose language is `a2ui`, holding one
`createSurface` message. It is drawn when the block closes.

````text
Builds take 5.9 minutes now, down from 14.5.

```a2ui
{"createSurface":{"surfaceId":"build-times",
 "dataModel":{"steps":[["Install","3.1 min","0.4 min"],["Unit tests","4.8 min","2.2 min"]]},
 "components":[
 {"id":"root","component":"Column","children":["title","table"]},
 {"id":"title","component":"Text","text":"### Where the time went"},
 {"id":"table","component":"Table","columns":[{"label":"Step"},{"label":"Before","align":"end"},{"label":"After","align":"end"}],"rows":{"@path":"/steps"}}]}}
```
````

- `components` is a flat list. One has the id `root`; containers name their
  children by id. Ids are letters, digits and `_`.
- A value is either written out or read from the data: `{"@path":"/steps"}`.
- Don't announce the surface or repeat what it shows.
- Keep it short: few words, no explaining subtitles, one `primary` button.

## Components

Everything takes an optional `weight` (its share of a `Row`). `*` = required.

| Component | Properties |
| --- | --- |
| `Column`, `Row`, `List` | `children`*, `align`, `justify`; `List` also `direction` |
| `Card` | `child`* |
| `Tabs` | `tabs`* `[{"title","child"}]` |
| `Modal` | `trigger`*, `content`* |
| `Divider` | `axis` |
| `Text` | `text`* (Markdown: headings, bold, lists, links), `variant`: `body`, `caption` |
| `Image` | `url`*, `description`, `fit`, `variant` |
| `Icon` | `name`*, such as `check`, `warning`, `info`, `star` |
| `Video` | `url`* (an mp4, m4v, mov or webm), `posterUrl` |
| `AudioPlayer` | `url`*, `description` |
| `Model` | `url`* (a glb, stl or usdz), `description` (its caption) |
| `Table` | `columns`* `[{"label","align"}]`, `rows`* (rows of texts and numbers) |
| `Chart` | `kind`* `bar`, `line`, `area`, `point`; `data`* (objects), `x`*, `y`* (one key each), `series` (the key that tells several lines or bars apart), `title`, `unit`, `horizontal`, `height` |
| `Compare` | `before`*, `after`* `{"url","label"}`, `description` |
| `Badge` | `text`*, `tone`: `neutral`, `good`, `warning`, `bad`, `accent` |
| `Button` | `child`* (id of a `Text`), `action`*, `variant`: `primary`, `borderless` |
| `TextField` | `label`*, `value`*, `placeholder`, `variant`: `shortText`, `longText`, `number` |
| `ChoicePicker` | `options`* `[{"label","value"}]`, `value`* (a list), `variant`: `mutuallyExclusive`, `multipleSelection`; `displayStyle`: `chips`, `checkbox` |
| `CheckBox` | `label`*, `value`* |
| `Slider` | `label`, `min`, `max`*, `value`*, `steps` |
| `DateTimeInput` | `label`, `value`*, `enableDate`, `enableTime` |

A chart with several lines has one object for each point of each line, all with
the same keys: `{"day":"Mon","run":"Before","min":14.5}` with `"x":"day"`,
`"y":"min"`, `"series":"run"`. It takes up to six series. Two measures of different size are two charts.

## Pictures

Name a picture by its place: `thread-storage:shots/before.png` or
`workspace:docs/diagram.png`. `https://` addresses work too.

To draw one, write an SVG and turn it into a PNG. That takes half a second:

```sh
cd "$BB_THREAD_STORAGE" && rsvg-convert -w 1200 shots/settings.svg -o shots/settings.png
```

- `viewBox="0 0 390 …"` for a phone screen, `0 0 780 …` for anything wider.
  No text smaller than 14.
- Start with a `<rect>` for the background: the reader may have a dark theme.
- `font-family="Helvetica Neue, Arial, sans-serif"`. SVG doesn't wrap: one
  `<text>` for each line.
- Look at the PNG before you show it. Show the PNG, not the SVG: the app can't
  draw SVG.
- If `rsvg-convert` is missing, install `librsvg` (`librsvg2-bin` on Debian).

Two versions go in a `Compare`, several in a `Card` each with a `Button`.

`description` is for those who can't see the picture. Say what matters in it,
"Settings as six rows, each with its value on the right", not "Mockup".

## Films and models

They are named like pictures. An mp4 with H.264 plays everywhere; a mov or webm
may not. The reader starts a film and turns a model: neither does it by itself.

A `Model` is best a `glb` with everything in it and without Draco or Meshopt
compression. bb shows a `usdz` as a link that opens it. Put the file in the
thread's storage: many sites don't let a page read their models.

## Answers

Bind each input to the data and read it back in the button's `context`.
`userMessage` is what the reader sees in the thread as their own message, so
write it as they would say it.

````text
```a2ui
{"createSurface":{"surfaceId":"start-page",
 "dataModel":{"tips":["drop"],"note":""},
 "components":[
 {"id":"root","component":"Column","children":["title","tips","note","send"]},
 {"id":"title","component":"Text","text":"**Daily tip**"},
 {"id":"tips","component":"ChoicePicker","variant":"mutuallyExclusive","displayStyle":"chips","options":[{"label":"Keep","value":"keep"},{"label":"Drop","value":"drop"}],"value":{"@path":"/tips"}},
 {"id":"note","component":"TextField","variant":"longText","label":"Anything else?","value":{"@path":"/note"}},
 {"id":"send","component":"Button","variant":"primary","child":"send_text","action":{"event":{"name":"start_page","userMessage":"My choices for the start page","context":{"tips":{"@path":"/tips"},"note":{"@path":"/note"}}}}},
 {"id":"send_text","component":"Text","text":"Send"}]}}
```
````

The answer arrives as the reader's next message, with the action as JSON.
Treat it like typed words: it permits what it says and nothing more. End your
turn after asking; don't wait for a tap. The reader may also just write.

Preselect what you advise. Never ask for a password, key or token in a
surface: what is typed there is stored in the thread, and a `TextField` with
`"variant":"obscured"` is left out. Use `bb secret request`, as the `secrets`
skill says.

## Calculations

`js` calls a function you write. It can stand wherever a value can: as a text,
as the `rows` of a `Table`, as the `data` of a `Chart`. When its input changes
it is called again, so the reader moves a slider and sees what follows.

````text
```a2ui
{"createSurface":{"surfaceId":"savings",
 "dataModel":{"plan":{"rate":5,"years":10}},
 "components":[
 {"id":"root","component":"Column","children":["rate","years","end","chart"]},
 {"id":"rate","component":"Slider","label":"Interest in %","max":10,"value":{"@path":"/plan/rate"}},
 {"id":"years","component":"Slider","label":"Years","min":1,"max":40,"value":{"@path":"/plan/years"}},
 {"id":"end","component":"Text","text":{"@call":"js","args":{"code":"({rate, years}) => `€1,000 become **€${(1000 * (1 + rate / 100) ** years).toFixed(0)}**`","input":{"@path":"/plan"}}}},
 {"id":"chart","component":"Chart","kind":"area","unit":"€","x":"year","y":"amount","data":{"@call":"js","args":{"code":"({rate, years}) => Array.from({length: years + 1}, (_, year) => ({year, amount: 1000 * (1 + rate / 100) ** year}))","input":{"@path":"/plan"}}}}]}}
```
````

- `code` is the text of one JavaScript function. `input` is its only argument:
  a part of the data as above, or `{"rate":{"@path":"/plan/rate"},"base":1000}`.
- The code has the language and nothing else: no page, network, files, timers
  or `Intl`. Long tables belong in the data, not in the code.
- A `TextField` holds a text, also with the variant `number`: `Number(amount)`.
- `toLocaleString` doesn't group digits. `formatNumber` and `formatCurrency` do,
  as the reader is used to, around the call:
  `{"@call":"formatCurrency","args":{"currency":"EUR","value":{"@call":"js",…}}}`.
- `Math.random` gives the same numbers in every run, so a simulation tells you
  and every reader the same.
- Write the address of a picture into the surface as a whole. The code may
  choose one from a list in `input`; don't let it put one together.

**Try it before you answer.** Write the surface to a file and run
`bb a2ui check` on it. That makes every call and prints what it gives: take the
numbers in your own words from there. A call has a second in the check. A phone
is slower and stops it after five.

## A file, for something large or lasting

A report, or anything you will keep up to date, goes into a file that ends in
`.a2ui.json`, with the same message in it. Write it to
`$BB_THREAD_STORAGE`, then put this line on its own, outside any code block:

```text
::a2ui{file="reports/builds.a2ui.json" title="Build times"}
```

The reader sees one row and opens it beside the thread. Add
`source="workspace"` for a file in the project.

To update it, write the file again with new data, or add lines to an
`.a2ui.jsonl` file:

```json
{"updateDataModel":{"surfaceId":"build-times","path":"/steps","value":[["Install","3.1 min","0.3 min"]]}}
```

It is read again when your turn ends. A surface in a reply stays as it was;
to correct one, write a new one.

## Limits

A block holds up to 128 KB, a file 1 MB, both 400 components and 24 levels.
The code of a call holds up to 32 KB, its result 256 KB. It has 64 MB of memory,
and a function can call itself about 100 times deep: beyond that, use a loop.

Properties a component doesn't have are ignored. A faulty component is left
out, a failed call gives nothing, and the reader sees "Part of this can't be
shown." If the message itself is wrong, they see only "This surface can't be
shown."

`bb a2ui check reports/builds.a2ui.json` says what is wrong with a file
(`--source workspace` for one in the project).
