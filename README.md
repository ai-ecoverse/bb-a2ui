# A2UI for bb

Agents answer with small interfaces: tables, charts, before/after pictures,
options to pick from, and forms whose answer comes back to the agent. They
describe them in [A2UI](https://a2ui.org) v1.0, and bb draws them in its own
look. No HTML and no script from the agent runs.

![A comparison of two pictures, a report, a form and two options, light](docs/surfaces-light.png)
![The same in the dark](docs/surfaces-dark.png)

## In a thread

- An `a2ui` fenced block is drawn in the message when it closes.
- `::a2ui{file="reports/builds.a2ui.json" title="Build times"}` shows one row
  that opens the file beside the thread. It is read again when the agent stops.
- A tap on a button sends a message: the person reads its words, the agent
  also gets the A2UI action. While the agent works, the message waits.

- `bb a2ui check reports/builds.a2ui.json` says what is wrong with a file.

The skill in `skills/a2ui` teaches this to every agent, and the plugin tells
them to make no new HTML pages. What a surface can't draw goes in as a picture.
Pages in older messages are drawn by bb's own `inline-vis` plugin; leave it on.

## Install

```sh
bb plugin install git:github.com/ai-ecoverse/bb-a2ui
```

It needs bb 0.52 or newer.

## Parts

- `spec/` is the format, bb's four components `Table`, `Chart`, `Compare` and
  `Badge` as JSON Schema, and samples. DoubbleVision reads the same.
- `lib/surface.ts` reads and checks what an agent wrote; `lib/components.ts`
  checks each component. Neither draws anything.
- `lib/action.ts` turns a tap into a message.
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
