# A2UI for bb

Agents answer with small interfaces: tables, charts, before/after pictures,
options to pick from, and forms whose answer comes back to the agent. They
describe them in [A2UI](https://a2ui.org) v1.0, and bb draws them in its own
look. No HTML and no script from the agent runs.

## In a thread

- An `a2ui` fenced block is drawn in the message when it closes.
- `::a2ui{file="reports/builds.a2ui.json" title="Build times"}` shows one row
  that opens the file beside the thread. It is read again when the agent stops.
- A tap on a button sends a message: the person reads its words, the agent
  also gets the A2UI action. While the agent works, the message waits.

The skill in `skills/a2ui` teaches this to every agent.

## Catalog

`https://getbb.app/a2ui/catalogs/bb/v1` is A2UI's basic catalog plus `Table`,
`Chart`, `Compare` and `Badge`. The identifier is a name, not an address.

## Parts

- `lib/surface.ts` reads and checks what an agent wrote. It has no
  dependencies, so that other clients can follow the same rules.
- `lib/action.ts` turns a tap into a message.
- `lib/catalog.tsx`, `lib/styles.ts` hold the components and bb's theme.
- `server.ts` sends, remembers what was sent, and reads files.

## Work on it

```sh
npm install
npm test
npm run typecheck
npm run build
```

Try it on a bb of its own:
`bb-app --data-dir <dir> --server-port <port> --host-daemon-port <port>`.
