# Surfaces in bb

How an [A2UI v1.0](https://a2ui.org) surface gets into a bb thread, is read,
and is answered. bb's web app and DoubbleVision both follow this. Both test
against `samples/`.

| File | Holds |
| --- | --- |
| `message.schema.json` | one message of a surface |
| `catalog.json` | bb's five components and its function |
| `run.js.txt` | what a client evaluates for the function `js` |
| `a2ui/common_types.json` | A2UI's own types, which the catalog refers to |
| `samples/index.json` | limits, and what must come out of every sample |
| `samples/surfaces/` | surfaces, sound and faulty |

## Where a surface stands

**In a message**, as a fenced block with the language `a2ui`:

````text
```a2ui
{"createSurface":{"surfaceId":"s","components":[{"id":"root","component":"Text","text":"Hello"}]}}
```
````

**Beside the thread**, as a file ending in `.a2ui.json` or `.a2ui.jsonl`,
named by a line of its own:

```text
::a2ui{file="reports/builds.a2ui.json" title="Build times"}
```

`file` is a relative path without `..`. It is in the thread's storage, or in
the project with `source="workspace"`. The line is one row; the file opens
only by a tap. An open file is read again when its thread stops.

A block is drawn once, when it closes. Until then a short note stands there. A
block that never closes stays code.

## Reading

The text is one message, an array of them, `{"messages": [...]}`, or messages
one after another. In this order:

1. Too long a text, or one that isn't JSON, is refused.
2. Every value has to be one of `createSurface`, `updateComponents`,
   `updateDataModel`. The first creates the surface, the rest belong to it.
   `version` and `catalogId` are filled in.
3. **Ids are repaired.** A2UI wants identifiers; agents also write
   `save-it`. Every character that isn't allowed becomes `_`, and `_` is added
   until the id is free. References in `child`, `children`, `trigger`,
   `content` and `componentId` follow. Actions, paths and texts stay.
4. **Every component is checked** against its schema. A property it doesn't
   have is dropped. A faulty or unknown component is left out. So is a
   `TextField` with the variant `obscured`: what is typed into a surface goes
   into the thread as text, so a surface can't ask for a secret. An
   `updateComponents` with nothing left in it is left out as a whole.
5. The components are followed from `root`. Without a root, or if one contains
   itself, the surface is refused.

| The reader sees | When |
| --- | --- |
| the surface | all is well |
| the surface and "Part of this can't be shown." | a component is faulty, a child isn't there, or a call of `js` failed |
| "This surface can't be shown." | it is refused |

`samples/index.json` has the limits and names the reason for each refusal.
Of what an agent writes, only the code for [`js`](#functions) is ever run.

## Addresses

`thread-storage:shots/a.png` and `workspace:docs/a.png` name the thread's own
files, wherever a text is nothing but such an address. Percent-encoding is taken
out first, here and in the `file` of a line. A path that is not valid then, still
hides a `.`, `/` or `\` behind a second encoding, or leaves its folder becomes
empty. A client loads these files the way it loads its other
files. Links open by a tap only.

## Components

All of A2UI's basic catalog, and:

| | |
| --- | --- |
| `Table` | Rows of texts and numbers. Wider than the screen, it scrolls by itself. |
| `Chart` | Bars, lines, areas or points, up to six series. Names and numbers can be read without telling colours apart. |
| `Compare` | Two pictures on top of each other with a divider to move. |
| `Badge` | A word or two. `good`, `warning` and `bad` also have a sign. |
| `Model` | A 3D model from a `glb`, `stl` or `usdz` file, turned by the reader and never by itself. What a client can't draw is a link that opens the file. |

`charts` and `numbers` in `samples/index.json` say how rows become marks and
how numbers are written.

A tap on a picture opens it large, except in a `Button` and with the variants
`icon` and `avatar`.

## Functions

All of A2UI's basic catalog, and `js`. It calls a function that the agent wrote:

```json
{"@call":"js","args":{
 "code":"({rate, years}) => 1000 * (1 + rate / 100) ** years",
 "input":{"rate":{"@path":"/rate"},"years":{"@path":"/years"}}}}
```

`code` is the text of one JavaScript function, `input` is its only argument,
and what it returns is the value. Both cross over as JSON. There are no other
arguments.

- **Where it runs.** In [QuickJS-NG](https://github.com/quickjs-ng/quickjs),
  off the main thread, and in a new runtime for every call. It has the language
  and nothing else: no page, network, files, timers or `Intl`.
- **What is evaluated.** `run.js.txt` as it is, called with two texts: the code,
  and the input as JSON. So `Math.random` gives the same numbers in every run
  and in every client. `Date` knows the reader's time zone.
- **When.** At the latest when its component is drawn, and again when the input
  changes. The old value stays until the new one is there. The reader is told
  when that takes a while.
- **How far.** `codeBytes`, `resultBytes`, `resultDepth`, `callMemoryBytes` and
  `callMilliseconds` in `samples/index.json`, and at least 100 calls within one
  another. A call that goes beyond them has failed. The engine can't interrupt
  every step from inside, so a client also needs a way to end it from outside.
- **A failed call** has the value null. The reader is told that a part can't be
  shown, until the call works again.

The [addresses](#addresses) `thread-storage:` and `workspace:` are filled in
before any call. A function can choose one from its input, but not put one
together.

`calls` in `samples/index.json` says what comes out of a call, and `results`
what the calls of a sample surface give. `bb a2ui check` makes all calls of a
file and prints what they give. It is stricter than any reader's device: each
call has one second, and room for little more than those 100 calls.

## Answers

Only a tap on a `Button` with an `event` sends something. As the `trigger` of a
`Modal` it only opens that. The plugin's `send`
takes it, with the place of the surface:

```json
{
 "place": { "threadId": "thr_abcd2345", "messageId": "msg_1", "index": 0 },
 "label": "Send",
 "data": { "note": "" },
 "action": { "name": "start_page", "surfaceId": "start-page", "sourceComponentId": "send", "timestamp": "2026-01-01T00:00:00Z", "context": { "note": "" }, "userMessage": "My choices" }
}
```

`index` counts the `a2ui` blocks of a message from 0. For a file,
`messageId` is `file:<path>:<hash>` and `index` is 0: a changed file can be
answered again. `places` in `samples/index.json` has examples of the hash.

The thread gets one message. The person reads `userMessage`, or the button's
label. The agent also gets one line of explanation and then
`{"version":"1.0","action":{…}}` without the `userMessage`. While the agent
works, the message waits (`queued`); an archived thread gets none
(`archived`).

`sent` gives back what was sent from a place, with the data, so that the
button says "Sent" in every client and after a reload. When the person changes
an answer, the button can be tapped again.
