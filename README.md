# A2UI for bb

Agents answer with small interfaces: tables, charts, before/after pictures,
films, 3D models, options to pick from, and forms whose answer comes back to the
agent. They describe them in [A2UI](https://a2ui.org) v1.0, and bb draws them in
its own look. No HTML from the agent is shown and no script of it runs in the
page. What a surface calculates runs in a sandbox.

![A comparison of two pictures, a report, a form and two options, light](docs/surfaces-light.png)
![The same in the dark](docs/surfaces-dark.png)

## In a thread

- An `a2ui` fenced block is drawn in the message when it closes.
- `::a2ui{file="reports/builds.a2ui.json" title="Build times"}` shows one row
  that opens the file beside the thread. It is read again when the agent stops.
- A tap on a button sends a message: the person reads its words, the agent
  also gets the A2UI action. While the agent works, the message waits.
- A surface can calculate. The function `js` calls a small JavaScript function
  from the agent, again with every move of a slider. It runs in QuickJS in a
  worker, without the page, the network or files, and for five seconds at most.
- `bb a2ui check reports/builds.a2ui.json` says what is wrong with a file and
  what its calculations give.

The skill in `skills/a2ui` teaches this to every agent, and the plugin tells
them to make no new HTML pages. What a surface can't draw goes in as a picture.
Pages in older messages are drawn by bb's own `inline-vis` plugin; leave it on.

## Install

```sh
bb plugin install git:github.com/ai-ecoverse/bb-a2ui
```

It needs bb 0.52 or newer.

## Parts

- `spec/` is the format, bb's five components `Table`, `Chart`, `Compare`,
  `Badge` and `Model` and its function `js` as JSON Schema, and samples.
  DoubbleVision reads the same.
- `lib/surface.ts` reads and checks what an agent wrote; `lib/components.ts`
  checks each component. Neither draws anything.
- `lib/action.ts` turns a tap into a message.
- `lib/js.ts` makes the calls of `js`, one after another in a worker:
  `lib/js-page.ts` has the one of the page, `lib/js-check.ts` the one of
  `bb a2ui check`. Both run the code in `lib/js-sandbox.mjs`.
- `lib/model-viewer.ts` draws `glb` and `stl` models with three.js. That is not
  in the built page: `lib/three-files.ts` serves its files, and the page asks for
  them when the first `Model` comes into view.
- `lib/catalog.tsx`, `lib/styles.ts` hold the components and bb's theme.
- `server.ts` sends, remembers what was sent, and reads files.

The catalog's identifier, `https://getbb.app/a2ui/catalogs/bb/v1`, is a name,
not an address.

## Work on it

```sh
npm install
npm test
npm run typecheck
npm run build
```

Try it on a bb of its own:
`bb-app --data-dir <dir> --server-port <port> --host-daemon-port <port>`.
