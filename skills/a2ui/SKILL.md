---
name: a2ui
description: "Answer with a drawn interface in the chat instead of an HTML page: a table, chart, before/after pictures, options to pick from, or a form whose answer comes back to you. Use an a2ui fenced block, or an .a2ui.json file for something large or lasting. Try this before inline-vis, which is only for what must be clicked through or moved."
---

# A2UI surfaces

A surface is a small interface you describe as JSON. bb and DoubbleVision draw
it in their own look, with dark mode, phone width and accessibility done for
you. There is no HTML, CSS or script in it.

Use one when the reader should **see** numbers or pictures, or **pick or fill
in** something. Plain text stays plain text.

| The reader should … | Use |
| --- | --- |
| compare two pictures | `Compare` |
| look through pictures | `Image` in a `Row` or `List` |
| see how a number changes or differs | `Chart` |
| read values in rows | `Table` |
| choose one of a few things | a `Card` with a `Button` each |
| answer several questions at once | `ChoicePicker`, `CheckBox`, `TextField`, `Slider`, one `Button` |

Try a surface first. HTML (the `inline-vis` skill) is right only for what the
reader must click through or move and these components can't do: an explorer,
a calculator, 3D, a prototype to try. Then say in one line what to do with it.

A mockup or diagram that is only looked at is a picture: make one and show it
with `Image`. For two or more, use `Compare` or a `Card` each with a `Button`.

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
| `Video`, `AudioPlayer` | `url`* |
| `Table` | `columns`* `[{"label","align"}]`, `rows`* (rows of texts and numbers) |
| `Chart` | `kind`* `bar`, `line`, `area`, `point`; `data`* (objects), `x`*, `y`* (their keys), `series`, `title`, `unit`, `horizontal`, `height` |
| `Compare` | `before`*, `after`* `{"url","label"}`, `description` |
| `Badge` | `text`*, `tone`: `neutral`, `good`, `warning`, `bad`, `accent` |
| `Button` | `child`* (id of a `Text`), `action`*, `variant`: `primary`, `borderless` |
| `TextField` | `label`*, `value`*, `placeholder`, `variant`: `shortText`, `longText`, `number` |
| `ChoicePicker` | `options`* `[{"label","value"}]`, `value`* (a list), `variant`: `mutuallyExclusive`, `multipleSelection`; `displayStyle`: `chips`, `checkbox` |
| `CheckBox` | `label`*, `value`* |
| `Slider` | `label`, `min`, `max`*, `value`*, `steps` |
| `DateTimeInput` | `label`, `value`*, `enableDate`, `enableTime` |

A chart takes up to six series. Two measures of different size are two charts.

## Pictures

Save the picture in thread storage or the project and name it by its place:
`thread-storage:shots/before.png` or `workspace:docs/diagram.png`. `https://`
addresses work too. Always give a `description` or `label`.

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
surface: use the `secrets` skill.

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
Properties a component doesn't have are ignored. A faulty component is left
out, and the reader sees "Part of this can't be shown." If the message itself
is wrong, they see only "This surface can't be shown."

`bb a2ui check reports/builds.a2ui.json` says what is wrong with a file
(`--source workspace` for one in the project).
